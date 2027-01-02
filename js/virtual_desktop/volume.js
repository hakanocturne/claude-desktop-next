"use strict";

const { execFile } = require("node:child_process");
const { readFile, lstat } = require("node:fs/promises");
const { join, isAbsolute, basename, dirname } = require("node:path");
const { homedir } = require("node:os");
const { createHash } = require("node:crypto");

function profileRoot(userData) {
  const base = isAbsolute(process.env.XDG_DATA_HOME || "") ? process.env.XDG_DATA_HOME : join(homedir(), ".local/share");
  const config = isAbsolute(process.env.XDG_CONFIG_HOME || "") ? process.env.XDG_CONFIG_HOME : join(homedir(), ".config");
  const name = basename(userData);
  const profile = dirname(userData) === config && /^Claude(?:-[a-zA-Z0-9_-]+)?$/.test(name) ? name
    : "profile-" + createHash("sha256").update(userData).digest("hex").slice(0, 16);
  return join(base, "claude-desktop-next", profile);
}

const SLOT = /^[a-f0-9]{64}$/;

function sessionSlot(id) {
  if (typeof id !== "string" || !/^local_[A-Za-z0-9_-]{1,160}$/.test(id)) throw new Error("invalid");
  return createHash("sha256").update("next-kvm-session\0" + id).digest("hex");
}

function createVolume({ getRoot, findTool }, slot = "") {
  if (typeof slot !== "string" || slot && !SLOT.test(slot)) throw new Error("invalid");
  const source = () => readFile(join(__dirname, "volume.py"), "utf8");
  async function run(op, payload) {
    const python = await findTool("python3");
    if (!python || !isAbsolute(python)) throw new Error("python");
    const args = ["-ISu", "-c", await source(), getRoot(), op, slot];
    return new Promise((resolve, reject) => {
      const child = execFile(python, args, {
        cwd: "/", env: { LANG: "C.UTF-8", PATH: "/usr/bin:/bin" },
        maxBuffer: 1024 * 1024, timeout: op === "status" ? 7000 : 0
      }, (error, stdout) => {
        let result;
        try { result = JSON.parse(stdout); } catch { return reject(new Error("io")); }
        if (error || result.error) return reject(new Error(result.error || "io"));
        resolve(result);
      });
      child.stdin.on("error", () => {});
      child.stdin.end(JSON.stringify(payload || {}));
    });
  }

  async function exists(file) {
    try { await lstat(file); return true; }
    catch (error) { if (error.code !== "ENOENT") throw new Error("io"); return false; }
  }
  async function status() {
    const root = getRoot();
    if (!slot && !await exists(join(root, "volume.json")) && !await exists(join(root, "per-session.json"))) {
      return { enabled: false, scope: "temporary", generation: "", disk: null, snapshots: [] };
    }
    return run("status");
  }

  async function launch(expected) {
    const state = await status();
    if (expected !== undefined && state.generation !== expected) throw new Error("changed");
    if ((state.scope === "session") !== !!slot || (slot && !state.disk)) throw new Error("changed");
    if (state.enabled && state.unavailable) throw new Error("offline");
    // A profile that has never opted into storage leaves no disk directory.
    if (!state.generation) return null;
    return { root: getRoot(), slot, generation: state.generation, enabled: state.enabled, source: await source() };
  }

  function forSlot(key) {
    if (typeof key !== "string" || !SLOT.test(key)) throw new Error("invalid");
    return createVolume({ getRoot, findTool }, key);
  }
  async function slots() {
    if (!await exists(getRoot())) return [];
    return (await run("list")).slots;
  }
  return { status, launch, change: action => run("change", action), slots, forSlot,
    forSession: id => forSlot(sessionSlot(id)), root: () => slot ? join(getRoot(), "session-" + slot) : getRoot() };
}

module.exports = { createVolume, profileRoot, sessionSlot };
