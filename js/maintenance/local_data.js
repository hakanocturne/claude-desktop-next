"use strict";

// The only automatic targets are regenerable private font-cache files and
// rotated Next logs. Store the policy separately from user-edited JSONC.
const fs = require("node:fs/promises");
const { constants: C } = require("node:fs");
const { randomUUID, createHash } = require("node:crypto");
const { join, dirname, isAbsolute, resolve } = require("node:path");
const { homedir } = require("node:os");

const MAX_JSON = 2 * 1024 * 1024;
const DAY = 86400000;
const VERSION = /^\d{1,8}\.\d{1,8}\.\d{1,8}$/;
const FONT = /^[a-f0-9]{32}(?:-[a-f0-9]{32})?-(?:le|be)(?:32|64)\.cache-\d+$/;
const own = st => st.uid === process.getuid() && !(st.mode & 0o022);
const object = o => o && typeof o === "object" && !Array.isArray(o);
const idOf = st => [st.dev, st.ino, st.size, st.mtimeMs, st.ctimeMs].join(":");
const digest = value => createHash("sha256").update(value).digest("hex");
function check(ok, code = "unsafe") { if (!ok) throw new Error(code); }

async function stat(p) {
  try { return await fs.lstat(p); }
  catch (e) { if (e.code === "ENOENT") return null; throw e; }
}
async function directory(dir, create = false) {
  if (create) await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const st = await stat(dir);
  if (!st) return false;
  check(st.isDirectory() && own(st) && await fs.realpath(dir) === resolve(dir));
  return true;
}
async function regular(file) {
  const st = await stat(file);
  if (!st) return null;
  check(own(st) && st.isFile() && st.nlink === 1);
  return st;
}
async function read(file, optional = false, external = false) {
  const entry = external ? await stat(file) : await regular(file);
  if (!entry && optional) return null;
  check(entry?.isFile() && entry.size <= MAX_JSON, "invalid");
  const fd = await fs.open(file, C.O_RDONLY | C.O_NONBLOCK | C.O_NOFOLLOW);
  try {
    const opened = await fd.stat();
    check(opened.isFile() && idOf(opened) === idOf(entry), "changed");
    const body = await fd.readFile({ encoding: "utf8" });
    check(idOf(await fd.stat()) === idOf(entry), "changed");
    return body;
  } finally { await fd.close(); }
}
async function atomic(file, data, expected, external = false) {
  check(isAbsolute(file));
  if (!external) await directory(dirname(file), true);
  const tmp = join(dirname(file), ".next-" + randomUUID() + ".tmp");
  const body = JSON.stringify(data, null, 2) + "\n";
  check(Buffer.byteLength(body) <= MAX_JSON, "invalid");
  const fd = await fs.open(tmp, "wx", 0o600);
  try {
    await fd.writeFile(body);
    await fd.sync();
    if (external) {
      // Do not replace existing files even after a save dialog.
      try { await fs.link(tmp, file); }
      catch (error) {
        if (!["EOPNOTSUPP", "ENOTSUP", "EPERM"].includes(error.code)) throw error;
        await fs.copyFile(tmp, file, C.COPYFILE_EXCL);
      }
    } else {
      check(await read(file, true) === expected, "changed");
      await fs.rename(tmp, file);
    }
  } finally {
    await fd.close();
    await fs.unlink(tmp).catch(() => {});
  }
}

function paths(userData, home = homedir(), env = process.env) {
  const cacheBase = isAbsolute(env.XDG_CACHE_HOME || "") ? env.XDG_CACHE_HOME : join(home, ".cache");
  const dataBase = isAbsolute(env.XDG_DATA_HOME || "") ? env.XDG_DATA_HOME : join(home, ".local/share");
  return {
    userData, proc: "/proc", cache: join(cacheBase, "claude-desktop"),
    logs: join(userData, "logs"),
    policy: join(userData, "next-cleanup.json"),
    settings: join(userData, "claude-desktop-extra.json"),
    undo: join(userData, "next-preferences-undo.json"),
    cli: {
      desktop: join(userData, "claude-code"),
      cowork: join(userData, "claude-code-vm"),
      terminal: join(dataBase, "claude/versions")
    },
    active: [join(home, ".local/bin/claude"), env.CLAUDE_CODE_LOCAL_BINARY,
      ...(env.PATH || "").split(":").filter(isAbsolute).map(folder => join(folder, "claude"))]
      .filter(p => p && isAbsolute(p))
  };
}

async function cacheFiles(p) {
  const entries = [];
  const sources = [
    [p.logs, ["claude-patches.log", "custom-models.log"]],
    [p.cache, ["launcher.log", "stdout.log"]],
    [join(p.cache, "fontconfig/cache"), null],
  ];
  for (const [dir, names] of sources) {
    if (!await directory(dir)) continue;
    const list = names ? names.flatMap(file => [file, file + ".old"]) : (await fs.readdir(dir)).filter(n => FONT.test(n));
    for (const name of list) {
      const file = join(dir, name);
      const st = await regular(file).catch(() => null);
      if (!st || !st.size) continue;
      entries.push({ file, group: !names ? "fonts" : name.endsWith(".old") ? "rotated" : "logs",
        id: idOf(st), bytes: st.size, time: st.mtimeMs });
    }
  }
  return entries.sort((a, b) => a.time - b.time);
}

function policyValues(data) {
  check(object(data) && [0, 8, 16, 32, 64, 128, 256, 512].includes(data.limit) &&
    [0, 7, 14, 30, 60, 90, 180].includes(data.days), "invalid");
  return { limit: data.limit, days: data.days };
}
async function policy(p) {
  const raw = await read(p.policy, true);
  if (!raw) return { days: 0, limit: 0 };
  return policyValues(JSON.parse(raw));
}
async function setPolicy(p, data) {
  const value = policyValues(data);
  await atomic(p.policy, value, await read(p.policy, true));
  return value;
}
function candidates(entries, options, now = Date.now()) {
  const { limit, days } = policyValues(options);
  const allowed = entries.filter(e => e.group === "rotated" || e.group === "fonts");
  let total = allowed.reduce((sum, e) => sum + e.bytes, 0);
  return allowed.filter(item => {
    if ((days && item.time <= now - days * DAY) || (limit && total > limit * 1048576)) {
      total -= item.bytes;
      return true;
    }
    return false;
  });
}
async function clearFiles(entries) {
  let bytes = 0, skipped = 0;
  for (const item of entries) {
    try {
      const st = await regular(item.file);
      if (!st || idOf(st) !== item.id || !await directory(dirname(item.file))) { skipped++; continue; }
      if (item.group === "logs") {
        // Keep the inode open for the launcher's existing append descriptors.
        const fd = await fs.open(item.file, C.O_WRONLY | C.O_NOFOLLOW | C.O_NONBLOCK);
        try {
          check(idOf(await fd.stat()) === item.id, "changed");
          await fd.truncate(0);
        } finally { await fd.close(); }
      } else {
        await fs.unlink(item.file);
      }
      bytes += item.bytes;
    } catch { skipped++; }
  }
  return { bytes, skipped };
}
async function cacheSummary(p) {
  const options = await policy(p);
  const items = await cacheFiles(p);
  const totals = { logs: 0, rotated: 0, fonts: 0 };
  for (const item of items) totals[item.group] += item.bytes;
  return { options, totals, eligible: candidates(items, options).reduce((n, e) => n + e.bytes, 0) };
}

function periodic(getPaths) {
  let timer, closed = false, running = false, revision = 0;
  async function tick() {
    if (closed || running) return;
    running = true;
    try {
      const p = getPaths();
      const prefs = await policy(p);
      if (closed || !(prefs.days || prefs.limit)) return;
      const files = await cacheFiles(p);
      if (!closed && JSON.stringify(prefs) === JSON.stringify(await policy(p))) {
        await clearFiles(candidates(files, prefs));
      }
    } catch { /* An unreadable policy never authorizes deletion. */ }
    finally { running = false; }
  }
  async function schedule() {
    const scheduled = ++revision;
    clearTimeout(timer);
    if (closed) return;
    try {
      const prefs = await policy(getPaths());
      if (closed || scheduled !== revision || !(prefs.days || prefs.limit)) return;
      timer = setTimeout(async function repeat() {
        if (closed || scheduled !== revision) return;
        await tick();
        if (!closed && scheduled === revision) {
          timer = setTimeout(repeat, DAY);
          timer.unref();
        }
      }, 60000);
      timer.unref();
    } catch { /* Off. */ }
  }
  return { tick, schedule, close() { closed = true; clearTimeout(timer); } };
}

// Only versioned installations with the expected shape can be retired.
// Protect the newest release per store, pinned executables and currently
// running copies, including a CLI reached through a user-managed symlink.
async function activeFiles(p) {
  const paths = new Set();
  for (const file of p.active) {
    try { paths.add(await fs.realpath(file)); }
    catch (e) { if (!["ENOENT", "ENOTDIR", "ELOOP"].includes(e.code)) return null; }
  }
  try {
    for (const name of await fs.readdir(p.proc)) {
      if (!/^\d+$/.test(name)) continue;
      const proc = join(p.proc, name);
      try {
        if ((await fs.stat(proc)).uid !== process.getuid()) continue;
        paths.add(await fs.readlink(join(proc, "exe")));
      } catch (e) {
        if (!["ENOENT", "ESRCH"].includes(e.code)) return null;
      }
    }
  } catch { return null; }
  return paths;
}
async function cliFiles(p) {
  const live = await activeFiles(p);
  const rows = [];
  for (const [source, dir] of Object.entries(p.cli)) {
    if (!await directory(dir)) continue;
    const versions = (await fs.readdir(dir)).filter(name => VERSION.test(name))
      .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
    let latest;
    for (const version of versions) {
      const target = join(dir, version);
      const entries = [];
      let valid = true;
      if (source === "terminal") {
        const st = await regular(target).catch(() => null);
        if (!st || !st.size || !(st.mode & 0o111)) continue;
        entries.push({ file: target, st });
      } else {
        if (!await directory(target).catch(() => false)) continue;
        const names = await fs.readdir(target);
        const groups = names.every(x => /^[a-f0-9]{12}$/.test(x)) ? names.map(x => join(target, x)) : [target];
        for (const group of groups) {
          if (!await directory(group).catch(() => false)) { valid = false; break; }
          const files = await fs.readdir(group);
          if (!files.includes(".verified") || !files.includes("claude") ||
              files.some(name => ![".verified", ".payload", "claude"].includes(name))) { valid = false; break; }
          for (const name of files) {
            const file = join(group, name);
            const st = await regular(file).catch(() => null);
            if (!st || (name === "claude" && (!(st.mode & 0o111) || !st.size))) { valid = false; break; }
            entries.push({ file, st });
          }
        }
      }
      if (!valid || !entries.length) continue;
      latest ||= version;
      const reason = !live ? "unknown" : entries.some(e => live.has(e.file)) ? "active" : latest === version ? "latest" : "";
      const stamp = digest(JSON.stringify(entries.map(e => [e.file, idOf(e.st)]).sort()));
      rows.push({ source, version, reason, stamp, bytes: entries.reduce((total, entry) => total + entry.st.size, 0) });
    }
  }
  return rows;
}

async function trashCli(p, choice, shell) {
  check(object(choice) && Object.hasOwn(p.cli, choice.source) && VERSION.test(choice.version), "invalid");
  const current = (await cliFiles(p)).find(row => row.source === choice.source && row.version === choice.version);
  check(current && !current.reason && current.stamp === choice.stamp, "changed");
  await shell.trashItem(join(p.cli[current.source], current.version));
}

// A deliberately portable subset. No shell commands, credentials, custom
// provider definitions, grants, executable overrides, CSS or prompt text.
const BOOLEAN = new Set([
  "themePicker", "themeWatch", "nativeTitlebar", "noWindowControls", "windowTransparency",
  "filesQuickOpen", "trayIconAlwaysWhite", "sidebarSessions", "sidebarSessionsPinned",
  "systemInfo", "githubAlerts", "transcriptLimits", "computerUseGlow", "computerUseEscapeAbort"
]);
const THEMES = new Set(["activeTheme", "themeOverlay", "activeBackdrop"]);
const KEYS = [...BOOLEAN, ...THEMES, "windowTransparencyLevel", "autoArchiveMergeDelayMinutes",
  "transcriptLimitsMainMiB", "transcriptLimitsSubagentMiB", "systemInfoTempUnit", "customShortcuts", "quickWriteRoute"];

function shortcuts(v) {
  if (typeof v === "boolean") return true;
  if (!object(v) || !Object.keys(v).every(k => ["bindings", "enabled", "holdKeys"].includes(k))) return false;
  if (Object.hasOwn(v, "enabled") && typeof v.enabled !== "boolean") return false;
  const chord = value => typeof value === "string" && /^[A-Za-z0-9_+ ,./;'\x60\\[\]=-]{1,96}$/.test(value);
  if (v.holdKeys !== undefined && (!object(v.holdKeys) || Object.entries(v.holdKeys).some(([key, value]) =>
    !["dictate", "talk", "card"].includes(key) || !chord(value)))) return false;
  if (v.bindings !== undefined && (!object(v.bindings) || Object.entries(v.bindings).some(([key, value]) =>
    !["voiceMode", "newVoiceChat", "readAloud", "sendNow", "cancelQuickWrite", "stopComputerUse"].includes(key) ||
    !(chord(value) || (object(value) && Object.keys(value).every(k => ["scope", "accelerator", "digitShifted"].includes(k)) &&
      (value.accelerator === undefined || value.accelerator === "" || chord(value.accelerator)) &&
      (value.digitShifted === undefined || typeof value.digitShifted === "boolean") &&
      ["app", "global"].includes(value.scope)))))) return false;
  return true;
}

function validSetting(key, value) {
  if (BOOLEAN.has(key)) return typeof value === "boolean";
  if (THEMES.has(key)) return value === null || (typeof value === "string" && /^[\p{L}\p{N} _.-]{0,120}$/u.test(value));
  if (key === "customShortcuts") return shortcuts(value);
  if (key === "systemInfoTempUnit") return value === "C" || value === "F";
  if (key === "quickWriteRoute") return object(value) && Object.entries(value).every(([k, v]) =>
    ["kde", "gnome"].includes(k) && ["anthropic", "extra"].includes(v));
  if (key === "windowTransparencyLevel") return Number.isFinite(value) && value >= 0 && value <= 0.9;
  if (key === "autoArchiveMergeDelayMinutes") return Number.isInteger(value) && value >= 0 && value <= 10080;
  return ["transcriptLimitsMainMiB", "transcriptLimitsSubagentMiB"].includes(key) &&
    Number.isInteger(value) && value >= 8 && value <= 1024;
}
function portable(config) {
  check(object(config), "invalid");
  return Object.fromEntries(KEYS.filter(k => Object.hasOwn(config, k) && validSetting(k, config[k])).map(k => [k, config[k]]));
}
function wrap(values) {
  return { format: "claude-desktop-next.preferences", schema: 1, values };
}
async function preferences(p) {
  await directory(p.userData);
  const raw = await read(p.settings, true);
  const config = raw === null ? {} : JSON.parse(raw);
  return { raw, config, values: portable(config) };
}
async function exportPrefs(p, target) {
  const { values } = await preferences(p);
  await atomic(target, wrap(values), null, true);
  return Object.keys(values).length;
}
async function prepareRestore(p, source, stripComments, undo = false) {
  const previous = await read(p.undo, true);
  if (undo && !previous) throw new Error("nothing");
  const data = JSON.parse(undo ? previous : await read(source, false, true));
  check(object(data) && data.format === "claude-desktop-next.preferences" && data.schema === 1 &&
    object(data.values) && Object.keys(data.values).every(k => validSetting(k, data.values[k])), "invalid");
  const { raw, config } = await preferences(p);
  const hand = await read(p.settings + "c", true);
  const locked = hand === null ? {} : JSON.parse(stripComments(hand));
  check(object(locked), "invalid");
  const original = {};
  const missing = [];
  const changes = [];
  const next = { ...config };
  const remove = undo ? data.remove : [];
  check(Array.isArray(remove) && remove.every(k => KEYS.includes(k)), "invalid");
  for (const key of new Set([...Object.keys(data.values), ...remove])) {
    if (Object.hasOwn(locked, key)) continue;
    if (Object.hasOwn(config, key) && !validSetting(key, config[key])) continue;
    if (remove.includes(key)) {
      if (!Object.hasOwn(config, key)) continue;
      delete next[key];
    } else {
      if (JSON.stringify(data.values[key]) === JSON.stringify(config[key])) continue;
      next[key] = data.values[key];
    }
    changes.push(key);
    if (Object.hasOwn(config, key)) original[key] = config[key];
    else missing.push(key);
  }
  return { changes, async apply() {
    if (!changes.length) return;
    check(await read(p.settings + "c", true) === hand && await read(p.settings, true) === raw, "changed");
    await atomic(p.undo, { ...wrap(original), remove: missing }, previous);
    check(await read(p.settings + "c", true) === hand, "changed");
    await atomic(p.settings, next, raw);
  } };
}
async function backupStatus(p) {
  const { values } = await preferences(p);
  return { count: Object.keys(values).length, undo: !!await regular(p.undo) };
}

module.exports = { paths, policy, setPolicy, cacheSummary, cacheFiles, candidates, clearFiles, periodic,
  cliFiles, trashCli, backupStatus, exportPrefs, prepareRestore, portable, policyValues };
