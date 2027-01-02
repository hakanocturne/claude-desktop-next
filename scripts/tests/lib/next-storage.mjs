// Scratch-only checks for the local storage window. Never inspect real CLI
// binaries, process links, desktop profiles, the system trash or VM images.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import data from "../../../js/maintenance/local_data.js";
import storage from "../../../js/maintenance/storage.js";
import files from "../../../js/virtual_desktop/files.js";
import volumes from "../../../js/virtual_desktop/volume.js";

async function put(file, body, mode = 0o600) {
  await fs.mkdir(dirname(file), { recursive: true, mode: 0o700 });
  await fs.writeFile(file, body, { mode });
}
async function present(file) {
  try { await fs.lstat(file); return true; }
  catch (e) { if (e.code !== "ENOENT") throw e; return false; }
}
async function cleanup(p, ok) {
  const log = join(p.logs, "claude-patches.log");
  const old = join(p.cache, "launcher.log.old");
  const web = join(p.userData, "Cache", "data_1");
  const upstream = join(p.logs, "main.log");
  const fonts = join(p.cache, "fontconfig/cache");
  const font = join(fonts, "a".repeat(32) + "-le64.cache-8");
  const unknown = join(fonts, "user-file");
  for (const target of [log, old, web, upstream, font, unknown]) await put(target, "test");
  await fs.symlink(web, join(p.logs, "custom-models.log"));
  await fs.link(web, join(p.cache, "stdout.log"));
  await fs.utimes(old, 10, 10);
  await fs.utimes(log, 10, 10);
  const service = data.periodic(() => p);
  try {
    const summary = await data.cacheSummary(p);
    assert.deepEqual(summary.totals, { logs: 4, rotated: 4, fonts: 4 });
    await service.tick();
    ok(summary.eligible === 0 && await present(old), "automatic cleanup stays off with no policy");
    await assert.rejects(data.setPolicy(p, { days: 1, limit: -1 }));
    await data.setPolicy(p, { days: 30, limit: 0 });
    await service.tick();
    ok(!await present(old) && await present(font) && await present(log), "age cutoff skips current diagnostics and new fonts");
    const before = await data.cacheFiles(p);
    const sample = [{ group: "logs", bytes: 9e6 }, { group: "rotated", bytes: 6e6 }, { group: "fonts", bytes: 4e6 }];
    assert.deepEqual(data.candidates(sample, { days: 0, limit: 8 }), [sample[1]]);
    await fs.appendFile(log, "later");
    const result = await data.clearFiles(before);
    ok(result.skipped === 1 && !await present(font) && (await fs.readFile(log, "utf8")) === "testlater",
      "volume rule removes oldest eligible files first and cleanup rechecks each selection");
    await data.clearFiles(await data.cacheFiles(p));
    ok((await fs.stat(log)).size === 0 && (await fs.readFile(web, "utf8")) === "test" &&
      await present(unknown) && await present(upstream), "manual cleanup excludes web cache, links, unknown files and upstream logs");
    await put(old, "stay");
    await fs.utimes(old, 10, 10);
    await put(p.policy, "bad json");
    await service.tick();
    ok(await present(old), "invalid policy cannot authorize removal");
    await data.setPolicy(p, { days: 0, limit: 0 });
  } finally { service.close(); }
}

async function cli(p, ok) {
  const { desktop, cowork, terminal } = p.cli;
  const selected = join(terminal, "2.0.8");
  const running = join(desktop, "2.0.7", "a".repeat(12), "claude");
  const older = join(desktop, "2.0.9");
  for (const cli of [running, join(older, "claude"), join(desktop, "2.0.10/claude"), join(cowork, "1.2.3/claude")]) {
    await put(cli, "fixture", 0o700);
    await put(join(dirname(cli), ".verified"), "ok");
  }
  for (const target of [selected, join(terminal, "2.1.1"), join(terminal, "1.3.2")]) await put(target, "cli", 0o700);
  await fs.mkdir(join(p.proc, "245"), { recursive: true });
  await fs.symlink(running, join(p.proc, "245/exe"));
  await fs.mkdir(dirname(p.active[0]), { recursive: true });
  await fs.symlink(selected, p.active[0]);
  await fs.symlink(older, join(desktop, "0.9.2"));
  const choices = await data.cliFiles(p);
  const row = version => choices.find(x => x.version === version);
  ok(choices.length === 7 && row("2.0.10").reason === "latest" && row("1.2.3").reason === "latest" &&
      row("2.0.7").reason === "active" && row("2.0.8").reason === "active" && !row("2.0.9").reason,
    "CLI scan protects newest, running and symlink-selected builds in independent stores");
  const trash = [];
  const shell = { trashItem: async file => trash.push(file) };
  await assert.rejects(data.trashCli(p, row("2.0.10"), shell));
  await assert.rejects(data.trashCli(p, row("2.0.7"), shell));
  await assert.rejects(data.trashCli(p, { ...row("2.0.9"), version: "../unknown" }, shell));
  await put(join(older, "notes.txt"), "keep");
  await assert.rejects(data.trashCli(p, row("2.0.9"), shell));
  await data.trashCli(p, row("1.3.2"), shell);
  ok(trash.length === 1 && trash[0] === join(terminal, "1.3.2"), "only an unchanged old version reaches the trash API");
  const closed = await data.cliFiles({ ...p, proc: join(p.proc, "none") });
  ok(closed.length && closed.every(item => item.reason === "unknown"), "unreadable process table locks CLI removal");
}

async function backup(p, home, ok) {
  const picked = join(home, "backup.json");
  const raw = { themePicker: false, activeTheme: "nord", systemInfoTempUnit: "C",
    customShortcuts: { enabled: true, bindings: { readAloud: { accelerator: "Alt+4", scope: "app", digitShifted: true } } },
    apiKey: "private-string", customModels: { apiKey: "private-string" }, codeInstructions: "private-string",
    computerUseBackgroundDisplay: { enabled: true }, growthbookOverrides: { "123": true }, themeOverlay: "body{color:red}" };
  await put(p.settings, JSON.stringify(raw));
  const count = await data.exportPrefs(p, picked);
  const contents = await fs.readFile(picked, "utf8");
  ok(count === 4 && !/private-string|computerUse|growthbook|color:red/.test(contents) &&
    (await fs.stat(picked)).mode % 512 === 0o600, "portable settings exclude credentials, prompts, CSS, grants and display choices");
  await assert.rejects(data.exportPrefs(p, picked), { code: "EEXIST" });
  await put(p.settings + "c", '{"themePicker": true}');
  const prior = { themePicker: true, computerUseBackgroundDisplay: { enabled: false }, other: "preserve" };
  await put(p.settings, JSON.stringify(prior));
  const change = await data.prepareRestore(p, picked, x => x);
  assert(!change.changes.includes("themePicker"));
  await fs.appendFile(p.settings + "c", " ");
  await assert.rejects(change.apply(), /changed/);
  await (await data.prepareRestore(p, picked, x => x)).apply();
  const restored = JSON.parse(await fs.readFile(p.settings, "utf8"));
  ok(restored.themePicker && restored.activeTheme === "nord" && restored.other === "preserve" &&
    restored.computerUseBackgroundDisplay.enabled === false, "restore is a merge, honors JSONC locks and rechecks edits");
  await (await data.prepareRestore(p, null, x => x, true)).apply();
  assert.deepEqual(JSON.parse(await fs.readFile(p.settings, "utf8")), prior);
  const invalid = JSON.parse(contents);
  invalid.values.__unknown = "sensitive";
  await put(picked, JSON.stringify(invalid));
  await assert.rejects(data.prepareRestore(p, picked, x => x), /invalid/);
  ok(true, "undo removes previously absent keys and unsupported imports are rejected");
}

async function localWindow(p, ok) {
  let win, action, allow = false, phase = "stopped", filtered, change;
  const handlers = {};
  const session = Object.assign(new EventEmitter(), {
    setPermissionCheckHandler() {}, setPermissionRequestHandler() {},
    protocol: { handle(scheme, serve) { assert.equal(scheme, "file"); this.serve = serve; } },
    webRequest: { onBeforeRequest(fn) { filtered = fn; } }
  });
  class Window extends EventEmitter {
    constructor(options) {
      super();
      win = this;
      this.options = options;
      this.webContents = Object.assign(new EventEmitter(), {
        mainFrame: {}, getURL() { return this.mainFrame.url; }, isDestroyed() { return false; },
        ipc: { handle(name, handler) { handlers[name] = handler; } },
        send() {}, setWindowOpenHandler() {}
      });
    }
    isVisible() { return true; }
    isMinimized() { return false; }
    isDestroyed() { return false; }
    isFocused() { return true; }
    async loadFile(file) { this.webContents.mainFrame.url = pathToFileURL(file).href; }
    show() {}
    setMenu() {}
    destroy() { this.emit("closed"); }
  }
  const ctrl = storage.createStorage({
    electron: { BrowserWindow: Window, session: { fromPartition: () => session }, app: { getPath: () => p.userData },
      dialog: { showMessageBox: async (_window, options) => {
        assert.equal(options.defaultId, 0);
        assert(!options.detail.includes("undefined"));
        action = options;
        return { response: allow ? 1 : 0 };
      } } },
    desktop: { getState: () => ({ phase }) },
    volume: { root: () => p.userData, status: async () => ({ generation: "current", snapshots: [] }),
      change: async value => { change = value; return {}; } },
    withDisplayLock: fn => fn(), stripComments: x => x
  });
  try {
    assert(await ctrl.open("volume", "zh-Hans"));
    const prefs = win.options.webPreferences;
    const wc = win.webContents;
    const event = { sender: wc, senderFrame: wc.mainFrame };
    const invoke = (op, value, sender = event) => handlers["next-storage:action"](sender, op, value);
    const cancel = url => { let answer; filtered({ url }, result => { answer = result.cancel; }); return answer; };
    const init = (await invoke("init")).value;
    ok(prefs.sandbox && prefs.contextIsolation && !prefs.nodeIntegration && init.words.title === "数据与存储" &&
      !cancel(wc.getURL()) && cancel("https://claude.ai/") && cancel("file:///tmp/unrelated.html"),
      "storage uses an isolated, local-only session and its own dictionary");
    for (const [name, type] of [["storage.html", "text/html"], ["storage.css", "text/css"], ["storage_page.js", "text/javascript"]]) {
      const url = new URL(name, wc.getURL());
      const response = await session.protocol.serve({ url: url.href, method: "GET" });
      ok(response.ok && response.headers.get("content-type").startsWith(type) &&
        (await response.text()) === await fs.readFile(url, "utf8"), "storage serves only its packaged " + name);
    }
    for (const item of ["storage_preload.js", "../virtual_desktop/viewer.html", "file:///etc/passwd", "https://claude.ai/"]) {
      const url = new URL(item, wc.getURL()).href;
      ok(cancel(url) && (await session.protocol.serve({ method: "GET", url })).status === 404,
        "storage rejects unrelated content: " + item);
    }
    const input = { generation: "current", parent: "/never", size: 1 };
    assert(!(await invoke("create", input, { sender: wc, senderFrame: { url: wc.getURL() } })).ok);
    assert(!(await invoke("delete", { generation: "old" })).ok);
    assert(!action && !change);
    phase = "manual";
    assert(!(await invoke("delete", input)).ok);
    phase = "stopped";
    assert.equal((await invoke("create", input)).error, "cancelled");
    ok(!!action && !change, "wrong frame, running VM, stale generation and native cancellation cannot change a disk");
    allow = true;
    assert((await invoke("create", input)).ok);
    assert.deepEqual(change, { action: "create", generation: "current", size: 1 });
    win.isFocused = () => false;
    ok(!(await invoke("delete", input)).ok && change.action === "create",
      "a disk operation takes no caller path and requires focus");
  } finally { ctrl.close(); }
}

export async function testNextStorage(ok) {
  const home = await fs.mkdtemp(join(tmpdir(), "next-data-"));
  try {
    const p = { ...data.paths(join(home, "profile"), home, {}), proc: join(home, "processes") };
    const a = volumes.profileRoot(join(home, "a/Claude")), b = volumes.profileRoot(join(home, "b/Claude"));
    ok(a !== b && !files.validName("../foo") && !files.validName(".env") && !files.validName("x\u202eexe") &&
      files.validName("本地文档.txt"), "profile separation and transfer name validation");
    await cleanup(p, ok);
    await cli(p, ok);
    await backup(p, home, ok);
    await localWindow(p, ok);
  } finally {
    await fs.rm(home, { recursive: true, force: true });
  }
}
