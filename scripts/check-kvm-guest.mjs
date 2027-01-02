#!/usr/bin/env node
// Explicit integration check for the optional local guest. Never run it as
// part of a regular build. No host display, Claude profile or network needed.
import assert from "node:assert/strict";
import { access, mkdtemp, readFile, writeFile, rename, rm } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { constants } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import kvm from "../js/virtual_desktop/kvm.js";
import volumes from "../js/virtual_desktop/volume.js";
import files from "../js/virtual_desktop/files.js";

const checkStorage = process.argv[3] === "--storage";
if (process.argv.length !== (checkStorage ? 4 : 3) || process.getuid() === 0) {
  console.error("Usage: run node scripts/check-kvm-guest.mjs GUEST_DIR [--storage] as an ordinary user");
  process.exit(2);
}
const dir = resolve(process.argv[2]);
async function findTool(name) {
  for (const path of ["/usr/bin", "/bin", "/run/current-system/sw/bin"]) {
    const file = resolve(path, name);
    try { await access(file, constants.X_OK); return file; } catch {}
  }
  return null;
}
const missing = await kvm.missing(findTool, dir);
assert.deepEqual(missing, [], "Missing prerequisites: " + missing.join(", "));
let lost = false;
const vm = kvm.createKvmRuntime({ findTool, dir, onExit: () => { lost = true; } });
const call = (...args) => vm.call(args);
async function opened(app, expected) {
  await call("open", app);
  for (let n = 0; n < 60; n++) {
    const match = (await call("windows")).find(w => w.desktop_file_name === expected);
    if (match) return match;
    await wait(170);
  }
  throw new Error("No guest window for " + expected);
}
try {
  await vm.start({ width: 1280, height: 800, network: false, locale: "zh-Hans" });
  const caps = await call("doctor");
  assert.equal(caps.compositor, "sway");
  assert.equal(caps.backend_reachable, true);
  assert.equal(caps.screenshot_mask_mode, "output");
  assert.equal((await call("screens"))[0].geometry.width, 1280);
  assert.equal(await call("read-clipboard"), "");
  await assert.rejects(call("open", "/bin/sh"));
  await assert.rejects(call("unknown"));
  const editor = await opened("org.xfce.mousepad", "org.xfce.mousepad");
  await call("pointer-click", "--x", "100", "--y", "120", "--button", "left", "--count", "1");
  await call("type", "--text=Next · 虚拟桌面", "--delay-ms", "4");
  await call("write-clipboard", "guest-test");
  assert.equal(await call("read-clipboard"), "guest-test");
  await call("left-mouse-down");
  await call("left-mouse-up");
  const term = await opened("foot", "foot");
  const one = await call("screenshot", "--keep-window", String(term.id));
  const none = await call("screenshot", "--mask-all");
  assert(one.base64.startsWith("/9j/") && one.base64 !== none.base64);
  await call("activate-window", "--window", String(editor.id));
  await vm.resize({ width: 1600, height: 900 });
  assert.equal((await call("screens"))[0].geometry.height, 900);
  await assert.rejects(vm.resize({ width: -1, height: 900 }));
  assert(vm.alive() && !lost);
} finally {
  await vm.stop();
}
assert(!vm.alive() && !lost);
await assert.rejects(call("screenshot"));
console.log("KVM guest passed: offline boot, app launch, input, masking, clipboard, resize and shutdown.");

// Opt-in because a real home disk requires extra tools and several boots.
// All paths come from the empty test directory, including the simulated
// native pickers. The installed profile and disk registry are never opened.
if (checkStorage) {
  const root = await mkdtemp(join(tmpdir(), "next-kvm-"));
  const volume = volumes.createVolume({ getRoot: () => join(root, "profile"), findTool });
  const guest = kvm.createKvmRuntime({ findTool, dir, volume, onExit: () => { lost = true; } });
  const change = async (action, input = {}) =>
    volume.change({ action, generation: (await volume.status()).generation, ...input });
  const source = join(root, "文件-test.bin"), target = join(root, "returned.bin");
  const dialog = {
    showOpenDialog: async () => ({ filePaths: [source] }),
    showSaveDialog: async () => ({ filePath: target })
  };
  const transfer = (action, row) => files.transfer({
    action, ...row, dialog, request: args => guest.file(args), valid: () => true
  });
  const boot = async () => {
    const state = await volume.status();
    const result = await guest.start({ width: 1280, height: 800, network: false, volumeGeneration: state.generation });
    assert.equal(result.persistent, state.enabled);
    assert(result.canTransfer && !lost);
  };
  try {
    assert.equal(await volume.launch(""), null);
    const created = await change("create", { size: 1 });
    await rename(created.path, join(root, "unplugged"));
    assert((await volume.status()).unavailable);
    await assert.rejects(volume.launch(created.generation), /offline/);
    await assert.rejects(change("delete"), /destination/);
    await change("mode", { enabled: false });
    assert(!(await volume.launch()).enabled);
    await rename(join(root, "unplugged"), created.path);
    await change("mode", { enabled: true });
    await assert.rejects(volume.launch(created.generation), /changed/);
    await boot();
    await assert.rejects(change("delete"), /busy/);
    await assert.rejects(guest.call(["file-list"]));
    await assert.rejects(guest.file(["file-receive", "../outside", "0"]));
    await writeFile(source, randomBytes(650001));
    const file = await transfer("import");
    await assert.rejects(transfer("import"), /exists/);
    await guest.stop();
    const original = (await change("snapshot")).snapshots[0];
    await boot();
    assert.deepEqual(await transfer("list"), [file]);
    await transfer("export", file);
    assert((await readFile(target)).equals(await readFile(source)));
    await assert.rejects(transfer("export", file), /exists/);
    await guest.stop();
    const grown = await change("grow", { size: 2 });
    assert.equal(grown.disk.size, 2);
    assert(grown.snapshots.some(s => s.id.startsWith("grow-")));
    await boot();
    assert.deepEqual(await transfer("list"), [file]);
    await guest.stop();
    await change("mode", { enabled: false });
    await boot();
    assert.deepEqual(await transfer("list"), []);
    await guest.stop();
    await change("mode", { enabled: true });
    const moved = await change("move", { parent: root });
    assert.equal(dirname(moved.path), root);
    await assert.rejects(change("restore", { id: original.id, stamp: original.stamp }), /changed/);
    const { id, stamp } = moved.snapshots.find(s => s.id === original.id);
    const restored = await change("restore", { id, stamp });
    assert.equal(restored.disk.size, 1);
    assert(restored.snapshots.some(s => s.id.startsWith("restore-")));
    await boot();
    assert.deepEqual(await transfer("list"), [file]);
    await guest.stop();
    const reset = await change("reset");
    assert(reset.snapshots.some(s => s.id.startsWith("reset-")));
    await boot();
    assert.deepEqual(await transfer("list"), []);
    await guest.stop();
    assert.equal((await change("drop", { id, stamp })).snapshots.length, reset.snapshots.length - 1);
    await change("delete");
    assert(!(await volume.status()).disk && !lost);
    console.log("KVM storage passed: locks, transfer, persistence, growth, temporary boot, move, restore, reset and deletion.");

    const alice = volume.forSession("local_fixture_a"), bob = volume.forSession("local_fixture_b");
    const scopedChange = async (disk, action, extras = {}) =>
      disk.change({ action, ...extras, generation: (await disk.status()).generation });
    const scope = name => change("scope", { scope: name });
    const visit = async (disk, before, filename) => {
      const vm = kvm.createKvmRuntime({ findTool, dir, volume: disk, onExit: () => { lost = true; } });
      const list = () => vm.file(["file-list"]).then(rows => rows.map(row => row.name));
      try {
        const state = await disk.status();
        const up = await vm.start({ width: 1280, height: 800, network: false, volumeGeneration: state.generation });
        assert.equal(up.persistent, state.enabled);
        assert.deepEqual(await list(), before);
        await assert.rejects(scope("temporary"), /busy/);
        if (filename) {
          const filePath = join(root, filename);
          await writeFile(filePath, filename);
          await files.transfer({ action: "import", dialog: { showOpenDialog: async () => ({ filePaths: [filePath] }) },
            request: cmd => vm.file(cmd), valid: () => true });
          assert.deepEqual(await list(), [...before, filename].sort());
        }
      } finally {
        await vm.stop();
        assert(!vm.alive() && !lost);
      }
    };
    assert.equal((await volume.status()).scope, "temporary");
    assert.equal((await scope("shared")).scope, "shared");
    await visit(volume, [], "shared.txt");
    assert.equal((await scope("session")).scope, "session");
    await assert.rejects(volume.launch(), /changed/);
    await assert.rejects(alice.launch(), /changed/);
    assert.deepEqual(await volume.slots(), []);
    const first = await scopedChange(alice, "create", { size: 4 });
    await visit(alice, [], "session-a.txt");
    const second = await scopedChange(bob, "create", { size: 4 });
    assert.notEqual(first.path, second.path);
    assert(!first.path.includes("local_fixture_a"));
    await visit(bob, [], "session-b.txt");
    await visit(alice, ["session-a.txt"]);
    assert.equal((await volume.slots()).length, 2);
    await scopedChange(alice, "snapshot");
    assert.equal((await bob.status()).snapshots.length, 0);
    await scope("temporary");
    await assert.rejects(alice.launch(), /changed/);
    await visit(volume, [], "discard.txt");
    await visit(volume, []);
    await scope("shared");
    await visit(volume, ["shared.txt"]);
    await scope("session");
    await assert.rejects(bob.launch(second.generation), /changed/);
    await scopedChange(alice, "delete");
    assert.deepEqual(await volume.slots(), [volumes.sessionSlot("local_fixture_b")]);
    await visit(bob, ["session-b.txt"]);
    await scopedChange(bob, "delete");
    await scope("shared");
    await change("delete");
    console.log("PASS shared → per-session A/B/A → temporary → shared → B. Disks and snapshots remain separate.");
  } finally {
    await guest.stop();
    await rm(root, { recursive: true, force: true });
  }
}
