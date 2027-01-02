"use strict";

// The Code preload reports geometry. Only a local viewer owns the image and
// the input channels. Keep the session identifier in this process.
const LIVE = new Set(["running", "paused", "manual"]);
const TRANSITION = new Set(["switching", "resizing"]);
const MAX_SILENCE = 5000;
const routes = new WeakMap();

function localSession(wc, allowed) {
  try {
    if (wc.isDestroyed() || !allowed(wc.getURL())) return "";
    const path = new URL(wc.getURL()).pathname;
    return /^\/(?:code|epitaxy)\/(?:sessions\/)?(local_[\w-]+)(?:\/|$)/.exec(path)?.[1] || "";
  } catch { return ""; }
}

// Settings may temporarily replace the local Code URL in the same
// document. Remember only an immediately preceding route on this origin.
function settingsSession(wc, allowed) {
  try {
    if (wc.isDestroyed() || !allowed(wc.getURL())) return "";
    const url = new URL(wc.getURL());
    const id = localSession(wc, allowed);
    if (id) return id;
    const last = routes.get(wc);
    return /^\/settings(?:\/|$)/.test(url.pathname) && last && last.frame === wc.mainFrame &&
      last.origin === url.protocol + "//" + url.host ? last.id : "";
  } catch { return ""; }
}

function remember(wc, allowed) {
  const id = settingsSession(wc, allowed);
  if (!id) { routes.delete(wc); return; }
  const url = new URL(wc.getURL());
  routes.set(wc, { frame: wc.mainFrame, id, origin: url.protocol + "//" + url.host });
}

// A WebContentsView can be nested below the shell's title bar. Its bounds
// are in parent-relative DIP, the pane body in CSS pixels. Intersect at each
// level so that neither a clipped pane nor a stale zoom can cover the shell.
function paneBounds(owner, wc, rect) {
  if (!rect || !["x", "y", "width", "height", "vw", "vh"].every(k =>
    Number.isFinite(rect[k]) && rect[k] >= 0 && rect[k] <= 65536)) return null;
  const { x, y, width, height, vw, vh } = rect;
  if (width < 254 || height < 188 || x + width > vw + 1 || y + height > vh + 1 ||
      width > vw * 0.8 || y < 22) return null;
  const zoom = wc.getZoomFactor();
  if (!(zoom > 0 && zoom <= 5)) return null;
  const [w, h] = owner.getContentSize();
  function locate(node, clip, left, top, depth) {
    if (!node || depth > 8 || node.getVisible?.() === false || node.isVisible?.() === false) return null;
    const b = node.getBounds();
    const x0 = left + b.x, y0 = top + b.y;
    const area = [Math.max(clip[0], x0), Math.max(clip[1], y0),
      Math.min(clip[2], x0 + b.width), Math.min(clip[3], y0 + b.height)];
    if (area[0] >= area[2] || area[1] >= area[3]) return null;
    if (node.webContents === wc) {
      if (Math.abs(vw * zoom - b.width) > 3 || Math.abs(vh * zoom - b.height) > 3) return null;
      const xx = Math.ceil(Math.max(area[0], x0 + x * zoom));
      const yy = Math.ceil(Math.max(area[1], y0 + y * zoom));
      const endX = Math.floor(Math.min(area[2], x0 + (x + width) * zoom));
      const endY = Math.floor(Math.min(area[3], y0 + (y + height) * zoom));
      if (endX - xx < 252 || endY - yy < 186) return null;
      return { x: xx, y: yy, width: endX - xx, height: endY - yy };
    }
    for (const child of node.children || []) {
      const match = locate(child, area, x0, y0, depth + 1);
      if (match) return match;
    }
    return null;
  }
  for (const node of owner.contentView.children) {
    const result = locate(node, [0, 0, w, h], 0, 0, 0);
    if (result) return result;
  }
  return null;
}

function install({ ipc, desktop, senderWindow, originAllowed, okSender }) {
  const clients = new Map();
  let generation = 0;
  function valid(event) {
    try {
      return event.senderFrame && event.senderFrame === event.sender.mainFrame &&
        originAllowed(event.senderFrame.url) && okSender(event);
    } catch { return false; }
  }

  function close(client) {
    const pane = client.pane;
    if (!pane) return;
    client.pane = null;
    clearTimeout(pane.timer);
    desktop.dismissPane(pane);
  }

  function publish(client, force = false) {
    const { wc } = client;
    const state = desktop.getState();
    const id = localSession(wc, originAllowed);
    const key = state.selected && (!desktop.belongsTo || desktop.belongsTo(id)) &&
      (LIVE.has(state.phase) || (client.pane && TRANSITION.has(state.phase))) ? id : "";
    if (!force && client.key === key) return;
    if (client.key !== key) {
      client.key = key;
      client.generation = ++generation;
      close(client);
    }
    try {
      if (!wc.isDestroyed() && wc.mainFrame === client.frame && originAllowed(wc.getURL())) {
        wc.send("next-pane:state", { generation: client.generation, available: !!key, mounted: !!client.pane });
      }
    } catch { close(client); }
  }

  function ready(event) {
    if (!valid(event)) return;
    const wc = event.sender;
    clients.get(wc)?.dispose();
    const client = { wc, frame: event.senderFrame, key: null, generation: 0, pane: null, dispose };
    remember(wc, originAllowed);
    const navigate = () => { remember(wc, originAllowed); publish(client); };
    function dispose() {
      if (!clients.delete(wc)) return;
      routes.delete(wc);
      wc.removeListener("did-navigate-in-page", navigate);
      for (const name of ["did-navigate", "destroyed", "render-process-gone"]) wc.removeListener(name, dispose);
      close(client);
    }
    clients.set(wc, client);
    wc.on("did-navigate-in-page", navigate);
    for (const name of ["did-navigate", "destroyed", "render-process-gone"]) wc.on(name, dispose);
    publish(client);
  }

  // The heartbeat exists only while mounted. Never leave a native surface
  // covering a new conversation if the original page stops reporting layout.
  function touch(pane) {
    pane.expires = Date.now() + MAX_SILENCE;
    clearTimeout(pane.timer);
    pane.timer = setTimeout(pane.dismiss, MAX_SILENCE);
    pane.timer.unref?.();
  }

  async function layout(event, id, action, rect, locale) {
    const wc = event.sender;
    const client = clients.get(wc);
    if (!client || !valid(event) || client.frame !== event.senderFrame || client.generation !== id || !client.key) return;
    if (action === "close") { close(client); publish(client, true); return; }
    const open = action === "open";
    if (!open && (action !== "fit" || !client.pane)) return;
    if (open && client.pane) return;
    try {
      const owner = senderWindow(wc);
      const validHost = () => !owner.isDestroyed() && owner.isVisible() && !owner.isMinimized() &&
        client.generation === id && clients.get(wc) === client && wc.mainFrame === client.frame &&
        client.key === localSession(wc, originAllowed) && (!desktop.belongsTo || desktop.belongsTo(client.key)) &&
        senderWindow(wc) === owner;
      if (!owner || !validHost() || (open && (!owner.isFocused() || !wc.isFocused()))) throw new Error();
      const bounds = paneBounds(owner, wc, rect);
      if (!bounds) throw new Error();
      if (!open) {
        if (client.pane.owner !== owner || !client.pane.valid()) throw new Error();
        touch(client.pane);
        const old = client.pane.bounds;
        client.pane.bounds = bounds;
        if (Object.keys(bounds).some(k => old[k] !== bounds[k])) client.pane.fit?.();
        return;
      }
      if (!LIVE.has(desktop.getState().phase)) throw new Error();
      const pane = {
        owner, bounds,
        valid() {
          try {
            return client.pane === pane && Date.now() < pane.expires && validHost() && desktop.selected();
          } catch { return false; }
        },
        dismiss() {
          if (client.pane === pane) { close(client); publish(client, true); }
        },
        detached() {
          clearTimeout(pane.timer);
          if (client.pane === pane) { client.pane = null; publish(client, true); }
        }
      };
      client.pane = pane;
      touch(pane);
      publish(client, true);
      await desktop.open(locale === "zh-Hans" || locale === "zh-Hant" ? locale : "en", pane);
    } catch {
      if (clients.get(wc) === client && id === client.generation) {
        close(client);
        publish(client, true);
      }
    }
  }

  ipc.on("next-pane:ready", ready);
  ipc.on("next-pane:layout", layout);
  const unsubscribe = desktop.subscribe(() => {
    for (const client of clients.values()) publish(client);
  });
  return () => {
    ipc.removeListener("next-pane:ready", ready);
    ipc.removeListener("next-pane:layout", layout);
    unsubscribe();
    for (const client of clients.values()) client.dispose();
  };
}

module.exports = { install, paneBounds, settingsSession };
