"use strict";

// Only the local storage window can use these operations. The Code preload
// can ask to open the window, but receives no paths, lists or mutation handles.
const path = require("node:path");
const os = require("node:os");
const { pathToFileURL } = require("node:url");
const data = require("./local_data");
const labels = require("./storage_labels.json");

const PAGE = path.join(__dirname, "storage.html");
const URL = pathToFileURL(PAGE).href;
const ALLOWED = new Set(["storage.html", "storage_page.js", "storage.css"].map(file =>
  pathToFileURL(path.join(__dirname, file)).href));
const TABS = new Set(["volume", "cache", "cli", "backup"]);
const DISK_OPS = new Set(["create", "mode", "snapshot", "drop", "restore", "grow", "move", "reset", "delete"]);
const ERRORS = new Set(["busy", "changed", "unsafe", "invalid", "locked", "nothing", "extra", "destination",
  "space", "size", "exists", "mkfs", "python", "cancelled", "offline", "io"]);

function errorName(e) {
  if (e?.code === "EEXIST") return "exists";
  if (e?.code === "ENOSPC") return "space";
  if (e instanceof SyntaxError) return "invalid";
  return ERRORS.has(e?.message) ? e.message : "io";
}

function dictionary(locale) {
  const index = locale === "zh-Hant" ? 2 : locale === "zh-Hans" ? 1 : 0;
  return Object.fromEntries(Object.entries(labels).map(([k, values]) => [k, values[index]]));
}

function createStorage({ electron, desktop, volume, withDisplayLock, stripComments }) {
  const { BrowserWindow, app, session, dialog, shell } = electron;
  const paths = () => data.paths(app.getPath("userData"));
  const cleanup = data.periodic(paths);
  let current, partition, closing = false, suggestedSlot = "";
  const stopped = () => desktop && ["stopped", "failed"].includes(desktop.getState().phase);

  function privateSession() {
    if (partition) return partition;
    partition = session.fromPartition("next-local-storage", { cache: false });
    partition.setPermissionCheckHandler(() => false);
    partition.setPermissionRequestHandler((_wc, _permission, answer) => answer(false));
    partition.on("will-download", event => event.preventDefault());
    partition.webRequest.onBeforeRequest((req, next) => next({ cancel: !ALLOWED.has(req.url) }));
    return partition;
  }

  function bind(win, tab, locale) {
    const wc = win.webContents;
    const words = dictionary(locale);
    const p = paths();
    let busy = false;
    const visible = () => !closing && win === current && !win.isDestroyed() && !wc.isDestroyed() &&
      wc.getURL() === URL && win.isVisible() && !win.isMinimized() && app.getPath("userData") === p.userData;
    function local(event) {
      return !closing && win === current && !win.isDestroyed() && !wc.isDestroyed() &&
        event.sender === wc && event.senderFrame === wc.mainFrame && event.senderFrame?.url === URL &&
        wc.getURL() === URL && app.getPath("userData") === p.userData;
    }
    function ensureVisible() {
      if (!visible()) throw new Error("cancelled");
    }
    async function confirm(title, detail, label) {
      ensureVisible();
      const choice = await dialog.showMessageBox(win, {
        type: "warning", title: words.title, message: title, detail,
        buttons: [words.cancel, label], defaultId: 0, cancelId: 0, noLink: true
      });
      ensureVisible();
      if (choice.response !== 1) throw new Error("cancelled");
    }
    async function chooseFolder() {
      const result = await dialog.showOpenDialog(win, {
        title: words.move, properties: ["openDirectory", "createDirectory", "dontAddToRecent"]
      });
      ensureVisible();
      if (result.canceled || result.filePaths.length !== 1) throw new Error("cancelled");
      return result.filePaths[0];
    }
    function managedDisk(slot) {
      if (!slot) return volume;
      if (typeof slot !== "string" || !/^[0-9a-f]{64}$/.test(slot)) throw new Error("invalid");
      return volume.forSlot(slot);
    }
    async function diskChange(op, value) {
      const outcome = await withDisplayLock(async () => {
        if (!stopped() || !volume) throw new Error("busy");
        if (value.slot && (op === "create" || op === "mode")) throw new Error("invalid");
        const disk = managedDisk(value.slot);
        const state = await disk.status();
        if ((value.slot && !state.disk) || (!value.slot && state.scope === "session" && ["mode", "create"].includes(op)))
          throw new Error("changed");
        if (value.generation !== state.generation) throw new Error("changed");
        const input = { action: op, generation: state.generation };
        let subject = state.path || disk.root();
        if (op === "grow" || op === "create") {
          if (![1, 2, 4, 8, 16, 32, 64].includes(value.size)) throw new Error("size");
          input.size = value.size;
          if (op === "create" && value.custom === true) subject = input.parent = await chooseFolder();
          subject = value.size + " GiB\n" + subject;
        }
        if (op === "mode") {
          if (typeof value.enabled !== "boolean") throw new Error("invalid");
          input.enabled = value.enabled;
        }
        if (op === "move") {
          input.parent = await chooseFolder();
          subject += "\n→ " + input.parent;
        }
        if (op === "restore" || op === "drop") {
          const snap = state.snapshots.find(s => s.id === value.id && s.stamp === value.stamp);
          if (!snap) throw new Error("changed");
          input.id = snap.id;
          input.stamp = snap.stamp;
          subject = new Date(Number(snap.id.split("-")[1])).toLocaleString(locale) +
            " · " + snap.size + " GiB\n" + subject;
        }
        const label = op === "mode" ? (input.enabled ? "useSaved" : "useTemp") : op;
        if (value.slot) subject = words.sessionDisk + " · " + value.slot.slice(0, 10) + "\n" + subject;
        await confirm(words[label], words[label + "Note"] + "\n\n" + subject, words[label]);
        if (!stopped()) throw new Error("busy");
        return { ok: true, value: await disk.change(input) };
      });
      if (!outcome.ok) throw new Error(outcome.error === "The virtual desktop is busy." ? "busy" : outcome.error);
      return { notice: outcome.value.duplicate ? "duplicate" : "finished" };
    }
    async function perform(op, value) {
      if (op === "init") return { tab, locale, words };
      if (op === "volume") {
        if (!volume) throw new Error("offline");
        const slots = volume.slots ? await volume.slots() : [];
        const profile = await volume.status();
        const preferred = profile.scope === "session" && slots.includes(suggestedSlot) ? suggestedSlot : "";
        const slot = slots.includes(value.slot) ? value.slot : value.slot === "" ? "" : preferred;
        const disk = managedDisk(slot);
        const state = slot ? await disk.status() : profile;
        return { ...state, scope: profile.scope, stopped: stopped(), root: disk.root(), slot, slots,
          current: slots.includes(suggestedSlot) ? suggestedSlot : "" };
      }
      if (op === "cache") return data.cacheSummary(p);
      if (op === "cli") return data.cliFiles(p);
      if (op === "backup") return data.backupStatus(p);
      if (!visible() || !win.isFocused()) throw new Error("cancelled");
      if (DISK_OPS.has(op)) return diskChange(op, value);
      if (op === "reveal") {
        const folder = (await managedDisk(value.slot).status()).path;
        if (!folder || await shell.openPath(folder)) throw new Error("io");
        return {};
      }
      if (op === "clean") {
        const group = value.group;
        if (!["fonts", "logs", "rotated", "eligible"].includes(group)) throw new Error("invalid");
        const list = await data.cacheFiles(p);
        const chosen = group === "eligible" ? data.candidates(list, await data.policy(p)) : list.filter(e => e.group === group);
        if (!chosen.length) throw new Error("nothing");
        await confirm(words.clean + " · " + words[group], words.cleanNote + "\n\n" +
          chosen.length + " · " + (chosen.reduce((n, item) => n + item.bytes, 0) / 1048576).toFixed(2) + " MiB", words.clean);
        const result = await data.clearFiles(chosen);
        return { notice: result.skipped ? "skipped" : "finished", ...result };
      }
      if (op === "policy") {
        const prefs = data.policyValues(value);
        if (prefs.limit || prefs.days) {
          await confirm(words.auto, words.autoNote + "\n\n" + words.limit + " · " +
            (prefs.limit ? prefs.limit + " MiB" : words.off) + "\n" + words.age + " · " +
            (prefs.days ? prefs.days + " " + words.days : words.off), words.save);
        }
        await data.setPolicy(p, prefs);
        await cleanup.schedule();
        return { notice: "finished" };
      }
      if (op === "trash") {
        const row = (await data.cliFiles(p)).find(x => x.source === value.source &&
          x.version === value.version && x.stamp === value.stamp && !x.reason);
        if (!row) throw new Error("changed");
        await confirm(words.trash, words[row.source] + " " + row.version + "\n\n" + words.trashNote, words.trash);
        await data.trashCli(p, row, shell);
        return { notice: "trashed" };
      }
      if (op === "export") {
        const picked = await dialog.showSaveDialog(win, {
          title: words.export, defaultPath: path.join(os.homedir(), "claude-next-settings-" +
            new Date().toISOString().slice(0, 10) + ".json"), properties: ["dontAddToRecent"],
          filters: [{ name: "JSON", extensions: ["json"] }]
        });
        ensureVisible();
        if (picked.canceled || !picked.filePath) throw new Error("cancelled");
        return { notice: "finished", count: await data.exportPrefs(p, picked.filePath) };
      }
      if (op === "import" || op === "undo") {
        let source;
        if (op === "import") {
          const picked = await dialog.showOpenDialog(win, {
            title: words.import, properties: ["openFile", "dontAddToRecent"],
            filters: [{ name: "JSON", extensions: ["json"] }]
          });
          if (picked.canceled || picked.filePaths.length !== 1) throw new Error("cancelled");
          source = picked.filePaths[0];
        }
        ensureVisible();
        const change = await data.prepareRestore(p, source, stripComments, op === "undo");
        if (!change.changes.length) throw new Error("nothing");
        await confirm(words[op], words.importNote + "\n\n" + change.changes.join(", "), words[op]);
        await change.apply();
        return { notice: "restart" };
      }
      throw new Error("invalid");
    }
    wc.ipc.handle("next-storage:action", async (event, op, value) => {
      if (!local(event) || typeof op !== "string") return { ok: false, error: "invalid" };
      if (busy) return { ok: false, error: "busy" };
      busy = true;
      try { return { ok: true, value: await perform(op, value || {}) }; }
      catch (err) { return { ok: false, error: errorName(err) }; }
      finally { busy = false; }
    });
    wc.setWindowOpenHandler(() => ({ action: "deny" }));
    for (const name of ["will-navigate", "will-frame-navigate", "will-redirect", "will-attach-webview"]) {
      wc.on(name, event => event.preventDefault());
    }
    win.on("close", event => { if (busy && !closing) event.preventDefault(); });
    wc.on("render-process-gone", () => { if (!win.isDestroyed()) win.destroy(); });
    win.once("closed", () => { if (current === win) current = null; });
  }

  async function open(tab, locale, slot = "") {
    if (closing || !TABS.has(tab)) return false;
    suggestedSlot = slot;
    if (current && !current.isDestroyed()) {
      if (current.isMinimized()) current.restore();
      current.show();
      current.focus();
      if (current.webContents.getURL() === URL) current.webContents.send("next-storage:tab", tab);
      return true;
    }
    const win = new BrowserWindow({
      show: false, width: 780, height: 650, minWidth: 520, minHeight: 420,
      title: dictionary(locale).title, autoHideMenuBar: true,
      backgroundColor: electron.nativeTheme?.shouldUseDarkColors ? "#262624" : "#faf9f6",
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false,
        devTools: false, spellcheck: false, navigateOnDragDrop: false, session: privateSession(),
        preload: path.join(__dirname, "storage_preload.js") }
    });
    current = win;
    try {
      win.setMenu(null);
      bind(win, tab, locale);
      await win.loadFile(PAGE);
      if (current === win && !win.isDestroyed()) win.show();
      return true;
    } catch {
      if (!win.isDestroyed()) win.destroy();
      return false;
    }
  }
  function close() {
    closing = true;
    cleanup.close();
    if (current && !current.isDestroyed()) current.destroy();
  }
  return { open, close, schedule: cleanup.schedule };
}

module.exports = { createStorage };
