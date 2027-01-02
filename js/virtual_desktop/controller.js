"use strict";

const { execFile } = require("node:child_process");
const { AsyncLocalStorage } = require("node:async_hooks");
const { cleanEnv, createRuntime } = require("./runtime");

const LIVE = new Set(["running", "paused", "manual"]);
const INPUT = new Set(["pointer-move", "pointer-click", "pointer-scroll", "pointer-drag", "key-sequence", "type"]);
const SIZES = [[1280, 800], [1600, 900], [1920, 1080]];

function isolation(config) {
  return config?.isolation === undefined ? "sway" : config.isolation;
}

function preferences(options) {
  const result = { width: options.width, height: options.height, autoStart: options.autoStart === true };
  if (isolation(options) === "kvm") result.isolation = "kvm";
  else if (options.swayScope === "session") {
    result.swayScope = "session";
    result.autoStart = false;
  }
  return result;
}

function validSize(size) {
  return !!size && ["sway", "kvm"].includes(isolation(size)) &&
    (size.swayScope === undefined || (isolation(size) === "sway" && ["session", "shared"].includes(size.swayScope))) &&
    (size.network === undefined || typeof size.network === "boolean" && (size.network === false || size.isolation === "kvm")) &&
    SIZES.some(([w, h]) => w === size.width && h === size.height);
}

// Only this process knows the display address. Settings store the user's choice,
// including while the display is down, so a crash cannot redirect input to the host.
function createController({ bridge, findTool, save, checkIdentity, ready, volume }) {
  let phase = "stopped";
  let revision = 0;
  let selected = false;
  let size = { width: 1280, height: 800, autoStart: false };
  let error = "";
  let network = false;
  let runtime = null;
  let connection = null;
  let ownerSession = "";
  const task = new AsyncLocalStorage();
  const unrelated = "This virtual desktop belongs to another Code session.";
  let viewer = null;
  let currentPane = null;
  const observers = new Set();
  let closing = false;
  let flushingDisk = null;
  const calls = new Set();
  const apps = new Set();

  function getState() {
    return { phase, revision, selected, ...size, isolation: isolation(size), network, error,
      sessionBound: !!ownerSession, persistent: !!connection?.persistent, canTransfer: !!connection?.canTransfer };
  }

  function change(next, message = "") {
    phase = next;
    error = message;
    revision++;
    if (viewer) viewer.update();
    for (const observe of observers) {
      try { observe(); } catch { /* An unavailable panel must not affect routing. */ }
    }
  }

  async function restore(config) {
    if (revision || !config || config.kind !== "managed" || !config.enabled) return;
    selected = true;
    if (!validSize(config) || config.network !== undefined) return change("failed", "Invalid virtual desktop configuration.");
    size = preferences(config);
    change("stopped");
    if (size.autoStart && size.isolation === "kvm" && volume && (await volume.status()).scope === "session") {
      size.autoStart = false;
      return;
    }
    if (size.autoStart) await start(size, true);
  }

  // A model call is identified by the desktop's own dispatch context.
  // Navigation only identifies the human viewer, never an incoming tool.
  function belongsTo(sessionId) {
    return !ownerSession || sessionId === ownerSession;
  }
  function authorized() {
    const call = task.getStore();
    if (!call) return !ownerSession;
    return call.active && call.revision === revision && call.owner === ownerSession && call.runtime === runtime;
  }
  function sessionGate(session) {
    if (!ownerSession && !task.getStore()) return null;
    if (!ownerSession || session?.sessionType !== "ccd" || session.sessionId !== ownerSession) {
      return { error: unrelated };
    }
    if (task.getStore()) return authorized() ? null : { error: unrelated };
    const call = { owner: ownerSession, runtime, revision, active: true };
    return { run: fn => task.run(call, async () => {
      try { return await fn(); }
      finally { call.active = false; }
    }) };
  }

  function refusal() {
    if (!authorized()) return unrelated;
    if (!selected) return null;
    if (phase === "manual") return "The user is controlling the virtual desktop. Wait for them to return control.";
    if (phase === "paused") return "Computer Use is paused. Wait for the user to resume it in the virtual desktop window.";
    if (phase !== "running" || !runtime?.alive()) return "Virtual desktop unavailable. Start it in Settings > Extra > Computer Use.";
    return null;
  }

  function target() {
    if (!connection || !runtime?.alive()) {
      return { managed: true, revision, display: "", invalid: "the virtual desktop is stopped" };
    }
    if (connection.kvm) return { managed: true, kvm: true, kind: "wlroots", display: "KVM", revision };
    return { managed: true, kind: "wlroots", display: connection.display, env: connection.env, revision };
  }

  // The executor and its caller can both hold a lease. Seal the gate before
  // waiting for either of them, including operations begun on a previous display.
  function lease() {
    let done;
    const pending = new Promise(resolve => { done = resolve; });
    calls.add(pending);
    return { release() { calls.delete(pending); done(); } };
  }

  function enter() {
    const message = refusal();
    return message ? { error: message } : lease();
  }

  async function drain() {
    let timeout;
    try {
      await Promise.race([
        Promise.all(calls),
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new Error("An action is still running. Try again shortly.")), 8000);
        })
      ]);
    } finally {
      clearTimeout(timeout);
    }
  }

  function track(child) {
    if (!child?.pid) return;
    apps.add(child);
    child.once("exit", () => apps.delete(child));
    child.once("error", () => apps.delete(child));
  }

  function stopApps() {
    for (const child of apps) {
      // The executor starts only these children in their own process groups.
      if (child.exitCode === null && child.signalCode === null) {
        try { process.kill(-child.pid, "SIGTERM"); } catch {}
      }
    }
    apps.clear();
  }

  // Model actions use the same queue as manual input. Check the lease again
  // at dispatch so a command waiting behind a screenshot cannot cross a handoff.
  async function guestCall(args, expected) {
    if (!connection?.kvm || expected !== revision || refusal()) {
      throw new Error("The virtual desktop changed.");
    }
    const token = lease();
    const instance = runtime;
    try {
      return await instance.call(args, () => runtime === instance && expected === revision && !refusal());
    } finally { token.release(); }
  }

  async function guestFile(args, expected) {
    const instance = runtime;
    const valid = () => !!connection?.canTransfer && runtime === instance && revision === expected &&
      (phase === "paused" || phase === "manual");
    if (!valid()) throw new Error("changed");
    const token = lease();
    try {
      const value = await instance.file(args, valid);
      if (!valid()) throw new Error("changed");
      return value;
    } finally { token.release(); }
  }

  function guestApps() {
    return connection?.kvm && runtime?.alive() && authorized() ? require("./guest_apps.json") : [];
  }

  function execute(args, expected = revision) {
    if (!connection || !runtime?.alive()) throw new Error("The virtual desktop has stopped.");
    if (connection.kvm) return runtime.call(args, () => expected === revision);
    const options = { env: cleanEnv(connection.env), timeout: 4000, killSignal: "SIGKILL",
      maxBuffer: args[0] === "screenshot" ? 9 * 1024 * 1024 : 65536 };
    return new Promise((resolve, reject) => {
      execFile(bridge, args, options, (failure, stdout) => {
        // Never return execFile's error or command line: it can contain typed text.
        if (failure) return reject(new Error("Virtual desktop bridge failed."));
        try { resolve(JSON.parse(stdout)); }
        catch { reject(new Error("Invalid virtual desktop bridge reply.")); }
      });
    });
  }

  async function runBridge(args, expected) {
    const capture = args[0] === "screenshot";
    if (revision !== expected || !LIVE.has(phase) || (!capture && (phase !== "manual" || !INPUT.has(args[0])))) {
      throw new Error("The virtual desktop changed.");
    }
    const token = lease();
    try { return await execute(args, expected); } finally { token.release(); }
  }

  async function relinquish() {
    await drain();
    if (connection && globalThis.__cuMouseHeld) {
      await execute(["left-mouse-up"]);
      globalThis.__cuMouseHeld = false;
    }
  }

  function lost(instance) {
    if (runtime !== instance || phase === "stopping") return;
    runtime = null;
    connection = null;
    ownerSession = "";
    network = false;
    stopApps();
    globalThis.__cuMouseHeld = false;
    change("failed", "The virtual desktop closed unexpectedly. Start it again.");
  }

  async function stop() {
    change("stopping");
    const instance = runtime;
    try { await relinquish(); } catch { /* Closing the display also releases its input devices. */ }
    stopApps();
    connection = null;
    ownerSession = "";
    network = false;
    runtime = null;
    globalThis.__cuMouseHeld = false;
    try { viewer?.close(); } catch { /* The renderer may already be gone. */ }
    try {
      const closingGuest = instance?.stop();
      if (instance?.holdingDisk?.()) flushingDisk = closingGuest;
      await closingGuest;
    } finally {
      flushingDisk = null;
      change("stopped");
    }
  }

  function holdingDisk() {
    return !!(flushingDisk || runtime?.holdingDisk?.());
  }

  function shutdown() {
    closing = true;
    if (!runtime) return flushingDisk;
    change("stopping");
    stopApps();
    return runtime.stop().catch(() => {});
  }

  async function start(options, restoring = false) {
    if (!validSize(options)) throw new Error("Unsupported virtual desktop resolution.");
    if (closing || !["stopped", "failed"].includes(phase)) throw new Error("The virtual desktop is busy.");
    if (!selected && globalThis.__cuMouseHeld) throw new Error("Finish the current drag before switching displays.");
    const prior = selected;
    const requested = preferences(options);
    const kvm = requested.isolation === "kvm";
    const scoped = requested.swayScope === "session";
    const sessionId = !restoring && (kvm || scoped) && options.sessionId || "";
    if (scoped && (typeof sessionId !== "string" || !/^local_[\w-]{1,160}$/.test(sessionId))) {
      throw new Error("Open settings from a local Code session.");
    }
    const disk = kvm && sessionId ? volume.forSession(sessionId) : volume;
    if (sessionId) requested.autoStart = false;
    selected = true;
    change("starting");
    let saved = false;
    try {
      await drain();
      if (closing) throw new Error("Claude is closing.");
      if (!restoring) await save(requested);
      saved = true;
      size = requested;
      if (closing) throw new Error("Claude is closing.");
      // KWin's executor can only drive the login session. Applying this
      // setting takes a restart, so avoid creating a throwaway display now.
      if (globalThis.__cuKwinMode) {
        change("stopped");
        return getState();
      }
      const factory = kvm ? require("./kvm").createKvmRuntime : createRuntime;
      const instance = factory({ findTool, bridge, volume: disk, onExit: () => lost(instance) });
      ownerSession = sessionId;
      runtime = instance;
      network = kvm && !restoring && options.network === true;
      const session = await instance.start(kvm ? { ...size, network, locale: options.locale,
        volumeGeneration: options.volumeGeneration } : size);
      if (kvm !== (session.kvm === true) || (kvm && sessionId && !session.persistent)) {
        throw new Error("Invalid virtual desktop backend.");
      }
      if (!kvm) await checkIdentity(session);
      if (closing || runtime !== instance || !instance.alive()) throw new Error("The virtual desktop has stopped.");
      connection = session;
      change("running");
    } catch (err) {
      selected = prior || saved;
      network = false;
      const instance = runtime;
      runtime = null;
      connection = null;
      ownerSession = "";
      await instance?.stop().catch(() => {});
      // The settings page may come from claude.ai. Supervisor errors must not
      // send a local command line, socket path or process output to that page.
      const reason = !saved ? "Could not switch to the virtual desktop. Check the background display settings."
        : kvm && err.message === "changed" ? "The virtual desktop changed."
        : kvm && err.message === "Update the KVM guest package." ? "Update the KVM guest package."
        : kvm ? "Could not start the isolated desktop. Check KVM, QEMU and the guest package."
        : "Could not start the virtual desktop. Check Sway and D-Bus.";
      change("failed", reason);
      throw new Error(reason, { cause: err });
    }
    return getState();
  }

  async function disable() {
    if (!["stopped", "failed"].includes(phase)) throw new Error("Stop the virtual desktop first.");
    change("switching");
    try {
      await drain();
      await save(null);
      selected = false;
      size.autoStart = false;
      viewer?.close();
    } finally { change("stopped"); }
    return getState();
  }

  async function command(action, options = {}) {
    if (closing || !LIVE.has(phase)) throw new Error("The virtual desktop is busy.");
    if (action === "stop") {
      await stop();
      return getState();
    }
    const next = { pause: "paused", takeover: "manual", resume: "running", resize: phase }[action];
    if (!LIVE.has(next) || (action === "resize" && !validSize(options))) throw new Error("Invalid viewer action.");
    const instance = runtime;
    const owner = viewer;
    const wasManual = phase === "manual";
    change(action === "resize" ? "resizing" : "switching");
    try {
      await relinquish();
      if (action === "resize") {
        const requested = { ...size, width: options.width, height: options.height };
        await instance.resize(requested);
        try { await save(requested); }
        catch (err) { await instance.resize(size); throw err; }
        size = requested;
      }
      if (closing || runtime !== instance || !instance.alive()) throw new Error("The virtual desktop has stopped.");
      const lostOwner = !viewer || viewer !== owner;
      change(lostOwner && (next === "manual" || wasManual) ? "paused" : next);
    } catch (err) {
      if (runtime === instance && !closing) change("paused");
      throw err;
    }
    return getState();
  }

  async function open(locale, pane = null, fullscreen = false) {
    if (closing || !LIVE.has(phase) || (pane && !pane.valid())) throw new Error("Virtual desktop unavailable.");
    if (viewer && currentPane !== pane) viewer.close();
    if (!viewer) {
      const { createViewer } = require("./viewer");
      const owner = createViewer({ getState, command, runBridge, guestFile, locale, pane,
        popout: full => open(locale, null, full),
        onClose() {
          if (viewer !== owner) return;
          viewer = null;
          currentPane = null;
          pane?.detached();
          // An explicit transfer is needed even if a second viewer opens.
          if (phase === "manual") change("paused");
        }
      });
      viewer = owner;
      currentPane = pane;
    }
    await viewer.open(fullscreen);
    return getState();
  }

  function dismissPane(pane) {
    if (pane && pane === currentPane) viewer?.close();
  }

  function subscribe(observer) {
    observers.add(observer);
    return () => observers.delete(observer);
  }

  return Object.freeze({ getState, ready, restore, start, open, disable, shutdown, holdingDisk, sessionGate, belongsTo, stop: () => command("stop"),
    dismissPane, subscribe, guestCall, guestApps,
    enter, refusal, track, target, environment: cleanEnv, bridge: () => bridge,
    selected: () => selected, revision: () => revision });
}

module.exports = { createController, validSize, isolation };
