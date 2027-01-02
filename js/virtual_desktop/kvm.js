"use strict";

const { spawn } = require("node:child_process");
const { access, lstat, readFile } = require("node:fs/promises");
const { constants, createReadStream } = require("node:fs");
const { createHash } = require("node:crypto");
const { join, isAbsolute } = require("node:path");
const { setTimeout: sleep } = require("node:timers/promises");

const ARCH = { x64: "x86_64", arm64: "aarch64" }[process.arch];
const QEMU = "qemu-system-" + ARCH;
const MEMORY_MIB = 1536;
const MAX_RESPONSE = 10 * 1024 * 1024;
const BRIDGE = new Set([
  "windows", "screens", "screenshot", "zoom", "doctor", "cursor-position", "activate-window",
  "pointer-click", "pointer-move", "pointer-scroll", "pointer-drag", "left-mouse-up",
  "left-mouse-down", "hold-key", "key-sequence", "type", "read-clipboard", "write-clipboard", "open"
]);
const FILE_COMMANDS = new Set(["file-list", "file-send", "file-receive", "file-write", "file-read", "file-finish", "file-abort"]);
const FILES = ["vmlinuz", "initrd.gz", "root.squashfs"];
const SIZE = new Set(["1280x800", "1600x900", "1920x1080"]);

// Exec in place. A killed Electron process must not leave a detached VM
// running. The parent check covers the gap between fork and prctl.
const LAUNCHER = [
  "import ctypes, os, signal, sys",
  "if ctypes.CDLL(None).prctl(1, signal.SIGKILL, 0, 0, 0) or os.getppid() != int(sys.argv[1]): sys.exit(1)",
  "os.nice(10)",
  "os.execv(sys.argv[2], sys.argv[2:])"
].join("\n");

function guestPath() {
  return join(process.resourcesPath, "next-kvm");
}

async function checkImage(dir, verify = false) {
  if (!isAbsolute(dir)) throw new Error("Missing guest location");
  for (const name of ["", "guest.json", ...FILES]) {
    const file = join(dir, name);
    const st = await lstat(file);
    if ((name ? !st.isFile() || !st.size : !st.isDirectory()) || st.mode & 0o022 ||
        (st.uid !== 0 && st.uid !== process.getuid()) || (name === "guest.json" && st.size > 4096)) {
      throw new Error("Invalid guest installation");
    }
    await access(file, constants.R_OK);
  }
  const manifest = JSON.parse(await readFile(join(dir, "guest.json"), "utf8"));
  if (![1, 2].includes(manifest.abi) || manifest.arch !== ARCH || !FILES.every(name => /^[a-f0-9]{64}$/.test(manifest.files?.[name]))) {
    throw new Error("Incompatible guest");
  }
  // Do not scan the root disk on startup or while opening Settings. Stream
  // each image only when the user actually starts this guest.
  if (verify) {
    for (const name of FILES) {
      const hash = createHash("sha256");
      for await (const data of createReadStream(join(dir, name), { highWaterMark: 256 * 1024 })) hash.update(data);
      if (hash.digest("hex") !== manifest.files[name]) throw new Error("Guest image changed");
    }
  }
  return manifest.abi;
}

async function missing(findTool, dir = guestPath(), persistent = false) {
  const issues = [];
  if (!ARCH || !await findTool(QEMU)) issues.push(QEMU);
  if (!await findTool("python3")) issues.push("python3");
  try {
    const node = await lstat("/dev/kvm");
    if (!node.isCharacterDevice()) throw new Error();
    await access("/dev/kvm", constants.R_OK | constants.W_OK);
  } catch { issues.push("/dev/kvm"); }
  try {
    if (await checkImage(dir) < 2 && persistent) issues.push("claude-desktop-next-kvm (ABI 2)");
  } catch { issues.push("claude-desktop-next-kvm"); }
  return issues;
}

function qemuArgs(dir, network, locale) {
  if (!ARCH) throw new Error("Unsupported KVM architecture");
  const machine = ARCH === "x86_64" ? "q35,sata=off,usb=off" : "virt,gic-version=host";
  const lang = ["zh-Hans", "zh-Hant"].includes(locale) ? locale : "en";
  // The base image is always read-only. Only the local volume supervisor
  // can attach a second block device. No home directory or clipboard share.
  const args = [
    "-no-user-config", "-nodefaults", "-no-reboot",
    "-machine", machine + ",accel=kvm,mem-merge=off", "-cpu", "host", "-smp", "1", "-m", String(MEMORY_MIB),
    "-sandbox", "on,obsolete=deny,elevateprivileges=deny,spawn=deny,resourcecontrol=deny",
    "-display", "none", "-monitor", "none", "-serial", "none",
    "-kernel", join(dir, "vmlinuz"), "-initrd", join(dir, "initrd.gz"),
    "-append", "quiet panic=1 rdinit=/init next.lang=" + lang,
    "-blockdev", JSON.stringify({ driver: "raw", "node-name": "guest", "read-only": true,
      file: { driver: "file", filename: join(dir, "root.squashfs"), "read-only": true } }),
    "-device", "virtio-blk-pci,drive=guest", "-device", "virtio-rng-pci",
    "-device", "virtio-balloon-pci,free-page-reporting=on",
    "-chardev", "stdio,id=bridge,signal=off", "-device", "virtio-serial-pci",
    "-device", "virtserialport,nr=1,chardev=bridge,name=org.claude.next.desktop"
  ];
  if (network === true) args.push("-netdev", "user,id=out,ipv6=off", "-device", "virtio-net-pci,netdev=out");
  else args.push("-nic", "none");
  return args;
}

function createKvmRuntime({ findTool, onExit, dir = guestPath(), volume }) {
  let current;
  function alive() {
    return !!current?.ready && !current.stopping && !current.ended && current.child.exitCode === null && current.child.signalCode === null;
  }

  function terminate(vm) {
    if (vm.ended) return;
    vm.ended = true;
    clearTimeout(vm.timer);
    vm.pending?.reject(new Error("Virtual desktop disconnected"));
    vm.pending = null;
    vm.child.stdin.destroy();
    if (vm.child.exitCode === null && vm.child.signalCode === null) {
      vm.child.kill("SIGTERM");
      vm.force = setTimeout(() => {
        if (vm.child.exitCode === null && vm.child.signalCode === null) vm.child.kill("SIGKILL");
      }, 1500);
      vm.force.unref();
    }
    if (current === vm) {
      current = null;
      if (vm.ready && !vm.stopping) onExit();
    }
  }

  // Treat every byte from the VM as untrusted. There is exactly one
  // outstanding command. Extra messages and oversized replies end the link.
  function receive(vm, chunk) {
    if (vm.ended) return;
    const offset = chunk.indexOf(10);
    if (!vm.pending || vm.bytes + chunk.length > MAX_RESPONSE || (offset >= 0 && offset + 1 !== chunk.length)) {
      return terminate(vm);
    }
    vm.parts.push(chunk);
    vm.bytes += chunk.length;
    if (offset < 0) return;
    let message;
    try { message = JSON.parse(Buffer.concat(vm.parts, vm.bytes).toString("utf8")); }
    catch { return terminate(vm); }
    vm.parts = [];
    vm.bytes = 0;
    const pending = vm.pending;
    const invalid = pending.id === 0
      ? message?.ready !== vm.abi || (vm.abi >= 2 && message.persistent !== vm.persistent)
      : message?.id !== pending.id || (!Object.hasOwn(message, "result") && !message.error);
    if (invalid) return terminate(vm);
    clearTimeout(vm.timer);
    vm.pending = null;
    if (message.error) pending.reject(new Error("Guest command failed"));
    else pending.resolve(message.result);
  }

  function exchange(vm, args, timeout) {
    if (current !== vm || vm.ended || vm.pending) throw new Error("Guest unavailable");
    const id = args ? ++vm.serial : 0;
    const data = args && JSON.stringify({ id, args }) + "\n";
    if (data && Buffer.byteLength(data) > 1024 * 1024) throw new Error("Guest request too large");
    return new Promise((resolve, reject) => {
      vm.pending = { id, resolve, reject };
      vm.timer = setTimeout(() => terminate(vm), timeout);
      if (data) vm.child.stdin.write(data);
    });
  }

  function enqueue(vm, args, valid) {
    if (!vm || vm.ended || vm.waiting >= 24) return Promise.reject(new Error("Guest unavailable"));
    vm.waiting++;
    const operation = vm.tail.then(() => {
      if (valid && !valid()) throw new Error("Virtual desktop changed");
      return exchange(vm, args, 18000);
    });
    vm.tail = operation.then(() => {}, () => {}).finally(() => { vm.waiting--; });
    return operation;
  }

  async function applyMode(vm, size) {
    const mode = size.width + "x" + size.height;
    if (!vm || !SIZE.has(mode)) throw new Error("Invalid display mode");
    if (await enqueue(vm, ["resize", mode]) !== true) throw new Error("Guest resize failed");
    for (let i = 0; i < 14; i++) {
      const screens = await enqueue(vm, ["screens"]);
      const rect = screens?.[0]?.geometry;
      if (screens?.length === 1 && rect?.width === size.width && rect?.height === size.height) {
        const frame = await enqueue(vm, ["screenshot"]);
        if (frame?.displayWidth === size.width && frame.displayHeight === size.height &&
            frame.displayId === screens[0].id && frame.base64?.startsWith("/9j/")) return;
      }
      await sleep(120);
    }
    throw new Error("Guest dimensions changed");
  }

  async function resize(size) {
    const vm = current;
    if (!vm || !SIZE.has(size.width + "x" + size.height)) throw new Error("Invalid display mode");
    if (vm.size?.width === size.width && vm.size.height === size.height) return;
    try {
      await applyMode(vm, size);
      vm.size = { width: size.width, height: size.height };
    } catch (error) {
      if (current === vm && vm.ready && vm.size && !vm.ended) {
        try { await applyMode(vm, vm.size); }
        catch { terminate(vm); }
      }
      throw error;
    }
  }

  async function start(size) {
    if (current) throw new Error("Desktop already running");
    const [python, qemu] = await Promise.all([findTool("python3"), findTool(QEMU)]);
    if (!python || !qemu || !isAbsolute(python) || !isAbsolute(qemu)) throw new Error("Missing virtual machine tools");
    const abi = await checkImage(dir, true);
    const disk = await volume?.launch(size.volumeGeneration);
    const persistent = disk?.enabled === true;
    if (persistent && abi < 2) throw new Error("Update the KVM guest package.");
    const wrapper = disk ? [disk.source, disk.root, "launch", disk.slot || "", String(process.pid), disk.generation]
      : [LAUNCHER, String(process.pid)];
    const child = spawn(python, ["-ISc", ...wrapper, qemu, ...qemuArgs(dir, size.network, size.locale)], {
      cwd: "/", stdio: ["pipe", "pipe", "ignore"],
      env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8", GSETTINGS_BACKEND: "memory" }
    });
    const vm = current = { child, abi, persistent, serial: 0, waiting: 0, parts: [], bytes: 0, tail: Promise.resolve() };
    vm.closed = new Promise(resolve => child.once("close", () => {
      terminate(vm);
      clearTimeout(vm.force);
      resolve();
    }));
    for (const stream of [child, child.stdin, child.stdout]) stream.on("error", () => terminate(vm));
    child.stdout.on("end", () => terminate(vm));
    child.stdout.on("data", chunk => receive(vm, chunk));
    try {
      await exchange(vm, null, 30000);
      await resize(size);
      if (vm.ended || vm !== current) throw new Error("Guest unavailable");
      vm.ready = true;
      return { kvm: true, display: "KVM", width: size.width, height: size.height, persistent, canTransfer: abi >= 2 };
    } catch (err) {
      terminate(vm);
      await vm.closed;
      throw err;
    }
  }

  async function stop() {
    const vm = current;
    if (!vm) return;
    if (vm.stopping) return vm.closed;
    vm.stopping = true;
    // Give the guest a chance to close applications, flush and unmount /home.
    if (vm.abi >= 2 && vm.ready) {
      let timer;
      try {
        await Promise.race([
          enqueue(vm, ["shutdown"]).then(() => vm.closed),
          new Promise(resolve => { timer = setTimeout(resolve, 7000); })
        ]);
      } catch { /* A disconnected channel is closed below. */ }
      finally { clearTimeout(timer); }
    }
    terminate(vm);
    await vm.closed;
  }

  function call(args, valid) {
    if (!alive() || !Array.isArray(args) || !BRIDGE.has(args[0]) || args.length > 1024 ||
        !args.every(v => typeof v === "string" && !v.includes("\0"))) return Promise.reject(new Error("Invalid guest request"));
    return enqueue(current, args, valid);
  }
  // Separate from call(): file operations are local viewer actions only.
  function file(args, valid) {
    if (!alive() || current.abi < 2 || !Array.isArray(args) || !FILE_COMMANDS.has(args[0]) ||
        !args.every(v => typeof v === "string")) return Promise.reject(new Error("Invalid file request"));
    return enqueue(current, args, valid);
  }
  return { alive, start, resize, stop, call, file, holdingDisk: () => !!current?.persistent };
}

module.exports = { createKvmRuntime, checkImage, missing, qemuArgs, MEMORY_MIB, QEMU };
