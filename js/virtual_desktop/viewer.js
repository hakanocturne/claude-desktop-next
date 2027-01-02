"use strict";

const { BrowserWindow, WebContentsView, dialog, session } = require("electron");
const { EventEmitter } = require("node:events");
const { createHash } = require("node:crypto");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const PAGE = path.join(__dirname, "viewer.html");
const PAGE_URL = pathToFileURL(PAGE).href;
const RESOURCES = new Set([PAGE_URL, ...["viewer.css", "viewer_page.js"].map(file =>
  pathToFileURL(path.join(__dirname, file)).href)]);
const LIVE = new Set(["running", "manual", "paused"]);
const SIZES = [[1280, 800], [1600, 900], [1920, 1080]];
const STOP = {
  en: ["Stop virtual desktop?", "Apps will close and temporary files on this desktop will be deleted. Save files you want to keep in a folder outside the virtual desktop first.", "Cancel", "Stop desktop"],
  "zh-Hans": ["停止虚拟桌面？", "应用将关闭，虚拟桌面中的临时文件将被删除。请先将需要保留的文件另存到虚拟桌面外的文件夹。", "取消", "停止桌面"],
  "zh-Hant": ["停止虛擬桌面？", "應用程式將關閉，虛擬桌面中的暫存檔將被刪除。請先將需要保留的檔案另存到虛擬桌面外的資料夾。", "取消", "停止桌面"]
};

const KEEP = {
  en: "Saved files in the guest home stay on its data disk. Save open documents before stopping.",
  "zh-Hans": "来宾主目录内已保存的文件会保留在数据盘上。请先保存正在编辑的文档。",
  "zh-Hant": "客體家目錄內已儲存的檔案會保留在資料磁碟。請先儲存正在編輯的文件。"
};
const DISCARD = {
  en: "The VM will shut down. All files in it will be discarded.",
  "zh-Hans": "虚拟机将关闭，其中的所有文件都会被清除。",
  "zh-Hant": "虛擬機器將關閉，其中所有檔案都會被清除。"
};

// The default session has Claude's cookies and a main-frame allowlist of its own.
let partition;
function viewerSession() {
  if (partition) return partition;
  partition = session.fromPartition("next-virtual-desktop", { cache: false });
  partition.setPermissionCheckHandler(() => false);
  partition.setPermissionRequestHandler((_wc, _permission, answer) => answer(false));
  partition.on("will-download", event => event.preventDefault());
  partition.webRequest.onBeforeRequest((request, next) => {
    const jpeg = request.resourceType === "image" && request.url.startsWith("data:image/jpeg;base64,");
    next({ cancel: !jpeg && !RESOURCES.has(request.url) });
  });
  return partition;
}

// An input describes a point in the original display's pixel grid. No bridge
// command, socket, display name or environment comes from the page.
function inputArgs(event, frame) {
  if (!event || typeof event !== "object") return null;
  if (event.kind === "text") {
    if (typeof event.text !== "string" || !event.text.length || event.text.length > 256 || /[\x00-\x1f\x7f]/.test(event.text)) return null;
    return ["type", "--text=" + event.text, "--delay-ms", "4"];
  }
  if (event.kind === "key") {
    const key = event.key;
    if (typeof key !== "string" || !/^(?:[a-z0-9.,;'\/=\[\]\\\x60-]|enter|tab|escape|backspace|delete|space|home|end|pageup|pagedown|left|right|up|down|Insert|F(?:[1-9]|1\d|2[0-4]))$/.test(key)) return null;
    const keys = ["ctrl", "alt", "shift", "super"].filter(name => event[name] === true);
    keys.push(key);
    return ["key-sequence", "--keys=" + keys.join("+")];
  }
  function valid(x, y) {
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < frame.width && y >= 0 && y < frame.height;
  }
  if (!valid(event.x, event.y)) return null;
  const x = String(frame.originX + event.x);
  const y = String(frame.originY + event.y);
  switch (event.kind) {
    case "move":
      return ["pointer-move", "--x", x, "--y", y];
    case "click":
      if (!["left", "right", "middle"].includes(event.button) || ![1, 2].includes(event.count)) return null;
      return ["pointer-click", "--x", x, "--y", y, "--button", event.button, "--count", String(event.count)];
    case "drag":
      if (!valid(event.endX, event.endY)) return null;
      return ["pointer-drag", "--from-x", x, "--from-y", y,
        "--to-x", String(frame.originX + event.endX), "--to-y", String(frame.originY + event.endY)];
    case "scroll":
      if (![event.dx, event.dy].every(n => Number.isInteger(n) && Math.abs(n) <= 8)) return null;
      return ["pointer-scroll", "--x", x, "--y", y, "--dx", String(event.dx), "--dy", String(event.dy)];
    default:
      return null;
  }
}

// Adapt the child view to the same local viewer as the standalone window.
// Only the viewer WebContents may have keyboard focus for manual control.
function panelSurface(pane, webPreferences) {
  const parent = pane.owner;
  const view = new WebContentsView({ webPreferences });
  const wc = view.webContents;
  const surface = new EventEmitter();
  let attached = false;
  let disposed = false;
  const listeners = [];
  function listen(target, name, action) {
    target.on(name, action);
    listeners.push(() => target.removeListener(name, action));
  }
  function destroy() {
    if (disposed) return;
    disposed = true;
    pane.fit = null;
    for (const remove of listeners) remove();
    try {
      if (attached && !parent.isDestroyed()) parent.contentView.removeChildView(view);
    } finally {
      attached = false;
      surface.emit("closed");
      if (!wc.isDestroyed()) wc.close();
    }
  }
  function visible() {
    return attached && !disposed && !wc.isDestroyed() && pane.valid() &&
      parent.contentView.children.includes(view);
  }
  function fit() {
    if (disposed || !pane.valid()) { destroy(); return; }
    view.setBounds(pane.bounds);
  }
  Object.assign(surface, {
    webContents: wc, destroy, loadFile: file => wc.loadFile(file),
    isDestroyed: () => disposed,
    isMinimized: () => parent.isDestroyed() || parent.isMinimized(),
    isVisible: visible,
    isFocused: () => visible() && parent.isFocused() && wc.isFocused(),
    isFullScreen: () => false,
    show() {
      if (attached || disposed) return;
      if (!pane.valid()) { destroy(); return; }
      fit();
      if (disposed) return;
      parent.contentView.addChildView(view);
      attached = true;
      surface.emit("show");
    },
    focus() { if (visible()) wc.focus(); }
  });
  pane.fit = fit;
  listen(wc, "destroyed", destroy);
  for (const event of ["hide", "minimize", "closed"]) listen(parent, event, destroy);
  for (const event of ["focus", "blur"]) {
    listen(parent, event, () => surface.emit(event));
    listen(wc, event, () => surface.emit(event));
  }
  return surface;
}

exports.createViewer = function createViewer({ getState, command, runBridge, guestFile, onClose, locale, pane, popout }) {
  let window = null;
  let loading = null;
  const language = Object.hasOwn(STOP, locale) ? locale : "en";

  function state(win) {
    const { phase, revision, width, height, error, isolation, network, persistent, sessionBound, canTransfer } = getState();
    return { phase, revision, width, height, error, isolation, network, persistent, sessionBound, canTransfer, locale: language, embedded: !!pane,
      visible: win.isVisible() && !win.isMinimized(), focused: win.isFocused(), fullscreen: win.isFullScreen() };
  }

  function update() {
    if (!window || window.isDestroyed()) return;
    const wc = window.webContents;
    if (!wc.isDestroyed() && wc.getURL() === PAGE_URL) wc.send("next-viewer:state", state(window));
  }

  function bind(win) {
    const wc = win.webContents;
    let capturing = false;
    let lastCapture = 0;
    let focusEpoch = 0;
    let sequence = 0;
    let last = null;
    let frame = null;
    let entering = false;
    let changing = false;
    let transferJob = null;

    const active = () => win === window && !win.isDestroyed() && !wc.isDestroyed();
    function local(event) {
      return active() && event.sender === wc && event.senderFrame && event.senderFrame === wc.mainFrame &&
        event.senderFrame.url === PAGE_URL && wc.getURL() === PAGE_URL;
    }

    // Scoped handlers die with their WebContents. A claude.ai renderer cannot
    // use the viewer preload or invoke these channels on its own WebContents.
    wc.ipc.handle("next-viewer:state", event => local(event) ? state(win) : null);
    wc.ipc.handle("next-viewer:capture", async (event, revision, displayed) => {
      if (!local(event)) return null;
      const current = state(win);
      if (!current.visible || current.revision !== revision || !LIVE.has(current.phase)) return null;
      if (capturing || Date.now() - lastCapture < 100) return null;
      capturing = true;
      const focus = focusEpoch;
      lastCapture = Date.now();
      try {
        const shot = await runBridge(["screenshot"], revision);
        if (!local(event) || !state(win).visible || getState().revision !== revision) return null;
        if (!shot || !shot.base64 || typeof shot.base64 !== "string" || shot.base64.length > 8 * 1024 * 1024 ||
            shot.displayWidth !== current.width || shot.displayHeight !== current.height ||
            !Number.isInteger(shot.originX) || !Number.isInteger(shot.originY)) {
          throw new Error("Invalid display frame");
        }
        frame = focus === focusEpoch && current.focused && win.isFocused() ? {
          revision, width: current.width, height: current.height,
          originX: shot.originX, originY: shot.originY, received: Date.now()
        } : null;
        // Only the viewer acknowledges painted frames. Never keep JPEG
        // content here or reuse this result for a model capture.
        const hash = createHash("sha256").update(shot.base64, "ascii").digest("hex");
        if (last && last.hash === hash && last.revision === revision && last.id === displayed) {
          return { revision, id: displayed, unchanged: true };
        }
        last = { revision, id: ++sequence, hash };
        return { revision, id: sequence, jpeg: shot.base64 };
      } catch {
        frame = last = null;
        return { failed: true };
      } finally {
        capturing = false;
      }
    });

    wc.ipc.handle("next-viewer:input", async (event, revision, input) => {
      if (!local(event) || changing || entering || transferJob || !frame || frame.revision !== revision) return false;
      const current = state(win);
      if (!current.visible || !current.focused || current.phase !== "manual" || current.revision !== revision ||
          Date.now() - frame.received > 3000) return false;
      const args = inputArgs(input, frame);
      if (!args) return false;
      entering = true;
      try {
        await runBridge(args, revision);
        return true;
      } catch {
        // execFile errors and the bridge's type response may contain typed text.
        return false;
      } finally {
        entering = false;
      }
    });

    wc.ipc.handle("next-viewer:files", async (event, revision, action, name, size) => {
      if (!local(event)) return { error: "invalid" };
      if (action === "cancel") {
        if (transferJob) transferJob.cancelled = true;
        return { ok: true };
      }
      const job = { cancelled: false };
      const valid = () => {
        if (!local(event) || job.cancelled || !win.isVisible()) return false;
        const current = getState();
        return current.canTransfer && current.revision === revision && ["paused", "manual"].includes(current.phase);
      };
      if (!valid() || transferJob || changing || entering || !win.isFocused()) return { error: "busy" };
      transferJob = job;
      try {
        const { transfer } = require("./files");
        const result = await transfer({
          action, name, size, dialog, parent: pane ? pane.owner : win, language, valid,
          request: args => guestFile(args, revision),
          progress(done, total) { if (valid()) wc.send("next-viewer:progress", done, total); }
        });
        return { ok: true, result };
      } catch (error) {
        const code = error.code === "EEXIST" ? "exists" : error.message;
        return { error: ["cancelled", "size", "exists", "changed", "name"].includes(code) ? code : "io" };
      } finally {
        transferJob = null;
        frame = null;
        update();
      }
    });

    wc.ipc.handle("next-viewer:command", async (event, revision, action, width, height) => {
      if (!local(event) || changing || transferJob || !win.isFocused() || !win.isVisible()) return false;
      const current = state(win);
      if (current.revision !== revision) return false;
      if (pane && ["dismiss", "popout", "fullscreen"].includes(action)) {
        changing = true;
        frame = null;
        // Closing the old surface invalidates its handlers synchronously.
        if (action === "dismiss") close();
        else await popout(action === "fullscreen");
        return true;
      }
      if (action === "fullscreen") {
        win.setFullScreen(!win.isFullScreen());
        return true;
      }
      if (!LIVE.has(current.phase) || !["pause", "takeover", "resume", "resize", "stop"].includes(action)) return false;
      if (action === "resize" && !SIZES.some(([w, h]) => width === w && height === h)) return false;
      changing = true;
      try {
        if (action === "stop") {
          const [message, detail, cancel, stop] = STOP[language];
          const result = await dialog.showMessageBox(pane ? pane.owner : win, {
            type: "warning", message, detail: current.persistent ? KEEP[language] : current.isolation === "kvm" ? DISCARD[language] : detail,
            buttons: [cancel, stop], defaultId: 0, cancelId: 0, noLink: true
          });
          if (result.response !== 1) return true;
          if (!local(event) || !win.isVisible() || getState().revision !== revision) return false;
        }
        frame = null;
        await command(action, action === "resize" ? { width, height } : {});
        return true;
      } catch {
        return false;
      } finally {
        changing = false;
        update();
      }
    });

    for (const name of ["will-navigate", "will-frame-navigate", "will-redirect", "will-attach-webview"]) {
      wc.on(name, event => event.preventDefault());
    }
    wc.setWindowOpenHandler(() => ({ action: "deny" }));
    wc.setIgnoreMenuShortcuts(true);
    // A newly focused viewer must show a fresh frame before accepting input.
    win.on("blur", () => { focusEpoch++; frame = null; });
    wc.on("render-process-gone", () => { if (!win.isDestroyed()) win.destroy(); });
    for (const event of ["show", "hide", "minimize", "restore", "focus", "blur", "enter-full-screen", "leave-full-screen"]) {
      win.on(event, update);
    }
    win.once("closed", () => release(win));
  }

  function release(win) {
    if (window !== win) return;
    window = null;
    loading = null;
    onClose();
  }

  async function open(fullscreen) {
    if (window && !window.isDestroyed()) {
      if (loading) return loading;
      if (!pane && window.isMinimized()) window.restore();
      window.show();
      window.focus();
      return;
    }
    const webPreferences = {
      session: viewerSession(), preload: path.join(__dirname, "viewer_preload.js"),
      sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false,
      devTools: false, spellcheck: false, navigateOnDragDrop: false
    };
    let win;
    try {
      win = pane ? panelSurface(pane, webPreferences) : new BrowserWindow({
        width: 1080, height: 748, minWidth: 600, minHeight: 400, show: false,
        backgroundColor: "#181817", autoHideMenuBar: true, webPreferences
      });
      window = win;
      if (!pane) win.setMenu(null);
      bind(win);
      loading = win.loadFile(PAGE);
      await loading;
      if (window === win && !win.isDestroyed()) {
        if (!pane && fullscreen) win.setFullScreen(true);
        win.show();
        if (pane) win.focus();
      }
    } catch (err) {
      if (!win) onClose();
      else if (window === win) close();
      throw err;
    } finally {
      if (window === win) loading = null;
    }
  }

  function close() {
    const win = window;
    if (!win) return;
    release(win);
    if (!win.isDestroyed()) win.destroy();
  }

  return { open, close, update };
};
