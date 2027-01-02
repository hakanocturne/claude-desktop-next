"use strict";

const { spawn, execFile } = require("node:child_process");
const { once } = require("node:events");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { createInterface } = require("node:readline");
const { setTimeout: sleep } = require("node:timers/promises");
const { promisify } = require("node:util");

const execute = promisify(execFile);
const sessionKeys = [
  "HOME", "TMPDIR", "XDG_RUNTIME_DIR", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME",
  "XDG_STATE_HOME", "XDG_SESSION_TYPE", "XDG_CURRENT_DESKTOP", "XDG_SESSION_DESKTOP",
  "WAYLAND_DISPLAY", "SWAYSOCK", "DBUS_SESSION_BUS_ADDRESS", "GDK_BACKEND", "QT_QPA_PLATFORM",
  "SDL_VIDEODRIVER", "ELECTRON_OZONE_PLATFORM_HINT", "MOZ_ENABLE_WAYLAND", "MOZ_NO_REMOTE",
  "CHROME_USER_DATA_DIR"
];

// The supervisor, viewer bridge and executor all start with the same small
// environment. The user's display sockets, D-Bus and credentials stay out.
function cleanEnv(overlay = {}) {
  const dirs = new Set(["/usr/bin", "/bin", "/usr/sbin", "/sbin", "/run/current-system/sw/bin", "/run/current-system/profile/bin"]);
  const resolver = globalThis.__cdbToolPath;
  if (resolver?.trusted && resolver.toolPath) {
    for (const dir of resolver.toolPath().split(":")) {
      const trusted = resolver.trusted(dir);
      if (trusted) dirs.add(trusted);
    }
  }
  const env = { PATH: [...dirs].join(":"), LANG: process.env.LANG || "C.UTF-8" };
  for (const key of ["LC_ALL", "LC_CTYPE", "LC_MESSAGES", "LANGUAGE", "TZ", "FONTCONFIG_FILE", "FONTCONFIG_PATH"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  for (const key of sessionKeys) {
    if (Object.hasOwn(overlay, key) && typeof overlay[key] === "string") env[key] = overlay[key];
  }
  return env;
}

function dimensions({ width, height }) {
  if (!Number.isInteger(width) || !Number.isInteger(height) ||
      width < 640 || width > 3840 || height < 360 || height > 2160) {
    throw new Error("Invalid virtual desktop size");
  }
  return { width, height };
}

async function command(session, file, args) {
  const { stdout } = await execute(file, args, {
    env: session.env, cwd: session.env.HOME, signal: session.abort.signal,
    timeout: 4500, killSignal: "SIGKILL", maxBuffer: 8 * 1024 * 1024
  });
  return JSON.parse(stdout);
}

// A socket starts listening before the first output has a frame. On resize
// wait for the new layout and the capture path to agree on logical pixels.
async function verifyOutput(session, { width, height }) {
  const signal = session.abort.signal;
  const deadline = Date.now() + 5500;
  for (;;) {
    signal.throwIfAborted();
    try {
      const screens = await command(session, session.bridge, ["screens"]);
      const screen = screens[0];
      if (screens.length !== 1 || screen.geometry.width !== width || screen.geometry.height !== height) {
        throw new Error("Virtual desktop did not apply the requested resolution");
      }
      const shot = await command(session, session.bridge, ["screenshot"]);
      if (shot.displayId !== screen.id || shot.displayWidth !== width || shot.displayHeight !== height ||
          !(shot.width > 0 && shot.height > 0 && shot.base64?.startsWith("/9j/"))) {
        throw new Error("Virtual desktop returned an invalid screenshot");
      }
      return;
    } catch (error) {
      signal.throwIfAborted();
      if (Date.now() >= deadline) throw error;
      await sleep(200, undefined, { signal });
    }
  }
}

async function setOutput(session, size) {
  const response = await command(session, session.swaymsg, [
    "-s", session.env.SWAYSOCK, "-r", "-t", "command",
    "output * mode --custom " + size.width + "x" + size.height
  ]);
  if (response.length !== 1 || !response[0].success) throw new Error("Sway refused the new resolution");
  await verifyOutput(session, size);
}

function createRuntime({ findTool, bridge, onExit }) {
  let current = null;

  async function tool(name) {
    const file = await findTool(name);
    if (!file || !path.isAbsolute(file)) throw new Error("Missing virtual desktop dependency: " + name);
    return file;
  }

  function alive() {
    return !!current?.ready && !current.abort.signal.aborted &&
      current.child.exitCode === null && current.child.signalCode === null;
  }

  async function launch(session) {
    const [script, python, sway, dbus, swaymsg] = await Promise.all([
      readFile(path.join(__dirname, "supervisor.py"), "utf8"),
      tool("python3"), tool("sway"), tool("dbus-daemon"), tool("swaymsg")
    ]);
    session.abort.signal.throwIfAborted();
    session.swaymsg = swaymsg;
    // Python cannot open a script inside app.asar. Only the bundled source is
    // code; each parameter is a separate argv entry. stdin is a lifetime pipe.
    const child = spawn(python, ["-ISu", "-c", script, sway, dbus, process.env.XDG_RUNTIME_DIR || "",
      String(session.size.width), String(session.size.height)], {
      env: cleanEnv(), cwd: "/", detached: true, stdio: ["pipe", "pipe", "pipe"]
    });
    session.child = child;
    let detail = "";
    child.once("error", error => session.abort.abort(error));
    session.closed = new Promise(resolve => {
      child.once("close", () => {
        resolve();
        const error = new Error(detail.trim() || "Virtual desktop supervisor exited");
        session.abort.abort(error);
        if (session.ready && current === session) {
          session.ready = false;
          current = null;
          onExit(error);
        }
      });
    });
    if (!child.pid) throw new Error("Could not launch the virtual desktop supervisor");
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", text => { detail = (detail + text).slice(-512); });
    child.stdin.on("error", () => {}); // EPIPE if the supervisor was already closing.
    const lines = createInterface({ input: child.stdout });
    const [line] = await once(lines, "line", { signal: session.abort.signal });
    lines.close();
    const overlay = JSON.parse(line);
    const dir = overlay.XDG_RUNTIME_DIR;
    if (!dir || !path.isAbsolute(dir) || !path.isAbsolute(overlay.WAYLAND_DISPLAY) ||
        path.dirname(overlay.WAYLAND_DISPLAY) !== dir || overlay.SWAYSOCK !== path.join(dir, "sway.sock") ||
        overlay.DBUS_SESSION_BUS_ADDRESS !== "unix:path=" + path.join(dir, "bus")) {
      throw new Error("Invalid virtual desktop session");
    }
    session.env = cleanEnv(overlay);
    await verifyOutput(session, session.size);
    return { display: overlay.WAYLAND_DISPLAY, env: Object.freeze(overlay), ...session.size };
  }

  async function close(session) {
    session.ready = false;
    session.abort.abort(new Error("Virtual desktop stopped"));
    const pipe = session.child?.stdin;
    if (pipe && !pipe.writableEnded) pipe.end();
    await session.closed;
    if (current === session) current = null;
  }

  async function start(request) {
    if (current) throw new Error("Virtual desktop already started");
    if (!bridge || !path.isAbsolute(bridge)) throw new Error("Missing virtual desktop dependency: wlroots-bridge");
    const session = { bridge, size: dimensions(request), abort: new AbortController(), ready: false };
    current = session;
    const { signal } = session.abort;
    const timeout = setTimeout(() => session.abort.abort(new Error("Virtual desktop startup timed out")), 15000);
    const interrupted = new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
    try {
      const target = await Promise.race([launch(session), interrupted]);
      signal.throwIfAborted();
      session.ready = true;
      return target;
    } catch (error) {
      await close(session);
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function resize(request) {
    const session = current;
    if (!alive() || session.resizing) throw new Error("Virtual desktop is not ready");
    const size = dimensions(request);
    if (size.width === session.size.width && size.height === session.size.height) return size;
    session.resizing = true;
    try {
      await setOutput(session, size);
      session.abort.signal.throwIfAborted();
      session.size = size;
      return { ...size };
    } catch (error) {
      if (current === session && alive()) {
        try {
          await setOutput(session, session.size);
        } catch (rollback) {
          if (session.ready) {
            await close(session);
            onExit(rollback);
          }
        }
      }
      throw error;
    } finally {
      session.resizing = false;
    }
  }

  async function stop() {
    if (current) await close(current);
  }

  return { start, resize, stop, alive };
}

module.exports = { cleanEnv, createRuntime };
