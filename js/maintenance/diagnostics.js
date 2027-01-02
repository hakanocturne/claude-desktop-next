"use strict";

const fs = require("node:fs/promises");
const { X_OK } = require("node:fs").constants;
const os = require("node:os");
const path = require("node:path");

const VERSION = /^\d{1,8}\.\d{1,8}\.\d{1,8}$/;
const DESKTOPS = new Map([
  ["gnome", "GNOME"], ["kde", "KDE Plasma"], ["plasma", "KDE Plasma"],
  ["niri", "niri"], ["sway", "sway"], ["hyprland", "Hyprland"], ["wayfire", "Wayfire"],
  ["umbriel", "Umbriel"], ["river", "river"], ["xfce", "Xfce"], ["i3", "i3"],
  ["cosmic", "COSMIC"], ["cinnamon", "Cinnamon"], ["mate", "MATE"], ["lxqt", "LXQt"]
]);

// A hung mount or unavailable bridge should affect only its own checks.
async function bounded(read, timeout = 2000) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(read),
      new Promise(resolve => { timer = setTimeout(() => resolve(null), timeout); })
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function check(id, level, detail) {
  return detail ? { id, level, detail } : { id, level };
}

function sessionInfo(shortcuts) {
  const env = process.env;
  let type = shortcuts?.sessionType;
  if (!["x11", "wayland", "xwayland"].includes(type)) {
    if (env.CLAUDE_USE_XWAYLAND === "1" && env.DISPLAY && env.WAYLAND_DISPLAY) type = "xwayland";
    else if (env.XDG_SESSION_TYPE === "wayland" || (!env.XDG_SESSION_TYPE && env.WAYLAND_DISPLAY)) type = "wayland";
    else type = env.DISPLAY ? "x11" : "unknown";
  }
  const names = (env.XDG_CURRENT_DESKTOP || "").toLowerCase().split(":");
  const desktop = DESKTOPS.get(shortcuts?.family) || DESKTOPS.get(names.find(name => DESKTOPS.has(name)));
  return { type, desktop: desktop || "unknown" };
}

function keyring(storage) {
  const backend = storage?.getSelectedStorageBackend?.();
  if (backend === "basic_text") return check("keyring", "warn", "basic_text");
  let name;
  if (backend === "gnome_libsecret") name = "libsecret";
  if (/^kwallet[56]?$/.test(backend)) name = ("KWallet " + backend.slice(7)).trim();
  if (!name) return check("keyring", "unknown");
  const available = storage.isEncryptionAvailable?.();
  return check("keyring", available === true ? "ok" : available === false ? "warn" : "unknown", name);
}

function shortcutCheck(summary) {
  if (summary?.sessionType === "xwayland") return check("shortcuts", "warn", "XWayland");
  if (summary?.globalSupported === true) {
    const version = summary.portalVersion;
    const detail = summary.portalAvailable && Number.isSafeInteger(version) && version > 0 ? "GlobalShortcuts v" + version : null;
    return check("shortcuts", "ok", detail);
  }
  return check("shortcuts", summary?.portalAvailable === false ? "warn" : "unknown");
}

// Stat only. Opening an audio stream could activate PulseAudio or record input.
async function audioSocket() {
  const env = process.env;
  if (env.PULSE_SERVER || env.PULSE_CLIENTCONFIG || env.PULSE_CONFIG_PATH) return check("audio", "unknown");
  const dir = env.PULSE_RUNTIME_PATH || (env.XDG_RUNTIME_DIR && path.join(env.XDG_RUNTIME_DIR, "pulse"));
  const paths = ["/run/pulse/native", "/var/run/pulse/native"];
  if (dir && path.isAbsolute(dir)) paths.unshift(path.join(dir, "native"));
  for (const socket of paths) {
    const info = await fs.stat(socket).catch(() => null);
    if (info?.isSocket()) return check("audio", "ok", "PulseAudio");
  }
  return check("audio", dir ? "warn" : "unknown");
}

function quickWrite(info) {
  if (!info || info.ok === false) return check("quickWrite", "unknown");
  if (info.enabled === false) return check("quickWrite", "off");
  if (info.setup?.length || info.problems?.length || info.attention || info.state === "unavailable") {
    return check("quickWrite", "warn");
  }
  if (info.state === "running") return check("quickWrite", "ok");
  // The adapter has no running signal for Anthropic's own route.
  const upstream = info.state === "x11" || info.state === "upstream";
  return check("quickWrite", "unknown", upstream ? "Anthropic" : null);
}

function virtualDesktop(info) {
  if (!info?.state) return check("virtual", "unknown");
  const kvm = info.state.isolation === "kvm";
  const tools = kvm ? ["/dev/kvm", "python3", "qemu-system-x86_64", "qemu-system-aarch64", "claude-desktop-next-kvm"]
    : ["sway", "swaymsg", "python3", "dbus-daemon", "wlroots-bridge"];
  const missing = tools.filter(name => Array.isArray(info.missing) && info.missing.includes(name));
  const { selected, phase } = info.state;
  if (missing.length) return check("virtual", selected ? "error" : "off", missing.join(", "));
  if (phase === "failed") return check("virtual", "error");
  if (!selected || phase === "stopped") return check("virtual", "off");
  return check("virtual", ["running", "paused", "manual"].includes(phase) ? "ok" : "unknown", kvm ? "KVM" : "Sway");
}

// Status rows can contain paths, device groups, commands and provider errors.
// Only the fixed state vocabulary is suitable for a shareable summary.
function desktopChecks(mode, status) {
  const ids = ["desktop", "kvm", "vsock", "vmTools", "vm"];
  if (mode === "1p") ids.splice(1, 0, "tpm", "cloud");
  const bridge = status?.screenshots?.backend;
  const names = ["x11-bridge", "wlroots-bridge", "gnome-portal-bridge", "kwin-portal-bridge"];
  return ids.map(id => {
    const state = status?.rows?.[id]?.status;
    let level = "unknown";
    if (state === "ok") level = "ok";
    if (state === "action") level = "warn";
    if (state === "na") level = id === "vm" ? "off" : "warn";
    return check(id, level, id === "desktop" && names.includes(bridge) ? bridge : null);
  });
}

async function executable(file) {
  if (!file || !path.isAbsolute(file)) return false;
  try {
    if (!(await fs.stat(file)).isFile()) return false;
    await fs.access(file, X_OK);
    return true;
  } catch {
    return false;
  }
}

function displayPath(file) {
  const home = os.homedir();
  const compact = file.startsWith(home + "/") ? "~" + file.slice(home.length) : file;
  if (/^(?:\/usr(?:\/local)?\/bin|\/bin|\/run\/current-system\/sw\/bin|~\/(?:\.local|\.npm-global|\.nix-profile)\/bin)\/claude$/.test(compact)) return compact;
  if (/^~\/\.config\/Claude(?:-3p)?\/claude-code\/\d+\.\d+\.\d+\/(?:[a-f0-9]{12}\/)?claude$/.test(compact)) return compact;
  // Custom profiles, workspaces and mount names may identify the user.
  return path.basename(file) === "claude" ? "…/claude" : null;
}

async function systemCli() {
  const dirs = globalThis.__cdbToolPath?.appPath?.() || process.env.PATH || "";
  for (const dir of new Set(dirs.split(":"))) {
    if (!path.isAbsolute(dir)) continue;
    const file = path.join(dir, "claude");
    if (await executable(file)) return displayPath(file);
  }
  return null;
}

async function directories(folder, pattern) {
  const files = await fs.readdir(folder, { withFileTypes: true }).catch(() => []);
  return files.filter(file => file.isDirectory() && pattern.test(file.name)).map(file => file.name);
}

// Report the newest published local copy, not the binary an existing session
// may have pinned. Desktop moved from <version>/claude to <version>/<build>/claude.
async function desktopCli(userData) {
  const override = process.env.CLAUDE_CODE_LOCAL_BINARY;
  if (await executable(override)) {
    return { source: "override", version: null, path: displayPath(override), available: true };
  }
  if (!userData) return null;
  const folder = path.join(userData, "claude-code");
  const versions = await directories(folder, VERSION);
  versions.sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  for (const version of versions) {
    const dir = path.join(folder, version);
    const builds = await directories(dir, /^[a-f0-9]{12}$/);
    const published = [];
    for (const build of [...builds, ""]) {
      const file = path.join(dir, build, "claude");
      const marker = await fs.lstat(path.join(dir, build, ".verified")).catch(() => null);
      if (marker?.isFile() && await executable(file)) published.push({ file, time: marker.mtimeMs });
    }
    if (published.length) {
      published.sort((a, b) => b.time - a.time);
      return { source: "desktop", version, path: displayPath(published[0].file), available: true };
    }
  }
  return { source: override ? "override" : "none", version: null, path: null, available: false };
}

exports.createDiagnostics = function createDiagnostics({ electron, readStatus, virtualStatus, quickWriteStatus }) {
  const cache = new Map();

  async function collect(mode, sender, userData) {
    const [status, virtual, quick, shortcuts, tray, encryption, audio, cli, systemPath] = await Promise.all([
      bounded(() => readStatus(mode, sender), 9000),
      bounded(virtualStatus),
      bounded(quickWriteStatus),
      bounded(() => globalThis.__cdbCustomShortcuts?.sessionSummary?.()),
      bounded(() => globalThis.__cdbTrayHost?.state?.()),
      bounded(() => keyring(electron.safeStorage)),
      bounded(audioSocket),
      bounded(() => desktopCli(userData)),
      bounded(systemCli)
    ]);
    const session = sessionInfo(shortcuts);
    const trayLevel = tray === "present" ? "ok" : tray === "absent" && session.type === "wayland" ? "warn" : "unknown";
    return {
      session,
      electron: process.versions.electron || "",
      cli: { ...(cli || { source: "none", version: null, path: null, available: false }), systemPath },
      checks: [
        encryption || check("keyring", "unknown"), check("tray", trayLevel), shortcutCheck(shortcuts),
        audio || check("audio", "unknown"), quickWrite(quick), virtualDesktop(virtual), ...desktopChecks(mode, status)
      ]
    };
  }

  function inspect(mode, sender) {
    const key = mode === "3p" ? "3p" : "1p";
    let userData;
    try { userData = electron.app.getPath("userData"); } catch { /* Other checks do not need the profile. */ }
    const last = cache.get(key);
    if (last && last.userData === userData && Date.now() < last.expires) return last.pending;
    const item = { userData, expires: Infinity };
    item.pending = collect(key, sender, userData).finally(() => { item.expires = Date.now() + 2500; });
    cache.set(key, item);
    return item.pending;
  }

  return { inspect };
};
