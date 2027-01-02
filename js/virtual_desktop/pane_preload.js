// Runs in the isolated mainView preload. No method on the web page can
// request a frame, simulate a trusted click, or acquire control from here.
;(function () {
  "use strict";
  if (typeof process === "undefined" || process.platform !== "linux" ||
      !process.contextIsolated || process.isMainFrame === false ||
      typeof document === "undefined" || window.top !== window) return;
  const { ipcRenderer } = require("electron");
  const labels = {
    en: ["Virtual desktop", "View virtual desktop", "Close virtual desktop view"],
    "zh-Hans": ["虚拟桌面", "查看虚拟桌面", "关闭虚拟桌面视图"],
    "zh-Hant": ["虛擬桌面", "查看虛擬桌面", "關閉虛擬桌面檢視"]
  };

  function language() {
    let tag = document.documentElement.lang || navigator.language;
    try {
      if (location.protocol === "app:") tag = localStorage.getItem("cdbx-extra-locale") || tag;
    } catch {}
    if (!/^zh(?:[-_]|$)/i.test(tag)) return "en";
    return /^zh[-_](?:Hant|TW|HK|MO)/i.test(tag) ? "zh-Hant" : "zh-Hans";
  }

  let generation = 0, available = false, mounted = false, opening = false;
  let target, button, observer, resize, timer, heartbeat;
  let last = "";
  const hidden = "[inert], [hidden], [aria-hidden=true], [data-minimized=true], [data-tile-host-pen]";
  const computer = '[data-tile-host="computer"]';

  function visible(element) {
    return !!element && element.isConnected && !element.closest(hidden) &&
      element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  }

  function rectangle(body) {
    if (document.hidden || !visible(body)) return null;
    const { x, y, width, height } = body.getBoundingClientRect();
    if (width < 254 || height < 188 || y < 22 || x < 0 || width > innerWidth * 0.8 ||
        x + width > innerWidth + 1 || y + height > innerHeight + 1) return null;
    // A small menu might not reach any of the sample points below.
    for (const popup of document.querySelectorAll('[role="menu"], [role="listbox"], [aria-modal="true"], :popover-open')) {
      if (!visible(popup) || popup.contains(body)) continue;
      const r = popup.getBoundingClientRect();
      if (r.width && r.height && r.left < x + width && r.right > x && r.top < y + height && r.bottom > y) return null;
    }
    // A dialog, menu, or another tile above this pane must stay usable.
    for (const [a, b] of [[.5, .5], [.1, .1], [.9, .1], [.1, .9], [.9, .9]]) {
      const top = document.elementFromPoint(x + width * a, y + height * b);
      if (!top || !body.contains(top)) return null;
    }
    return { x, y, width, height, vw: innerWidth, vh: innerHeight };
  }

  function locate() {
    if (document.hidden || !document.querySelector('[data-tile-host="chat"]:not([inert])')) return;
    // A tile host can be display:contents. Measure the pane's own body,
    // never the host, chat column, tab strip or enclosing workspace.
    for (const selector of [computer, "[data-pane-placeholder]", '[data-rail-card="environment"]']) {
      for (const marker of document.querySelectorAll(selector)) {
        if (marker.closest(hidden)) continue;
        const body = marker.closest("[data-pane-body]") || marker.querySelector("[data-pane-body]");
        const root = body?.closest("[data-pane-root]");
        const tile = marker.closest("[data-tile-host]");
        if (!root || !tile || tile.dataset.tileHost === "chat" || body.querySelector('[data-tile-host="chat"]')) continue;
        if (selector !== computer && (root.closest(computer) || root.querySelector(computer))) continue;
        const actions = [...root.querySelectorAll("[data-pane-actions]")].find(node =>
          node.closest("[data-pane-root]") === root && !body.contains(node) && !node.closest(hidden));
        if (!actions) continue;
        const rect = rectangle(body);
        if (rect) return { body, actions, rect };
      }
    }
  }

  function report(action, rect) {
    ipcRenderer.send("next-pane:layout", generation, action, rect, language());
  }

  function detach() {
    resize?.disconnect();
    button?.remove();
    target = button = null;
    last = "";
    if (mounted || opening) {
      mounted = opening = false;
      clearInterval(heartbeat);
      report("close");
    }
  }

  function label() {
    if (!button) return;
    const words = labels[language()];
    if (button.textContent !== words[0]) button.textContent = words[0];
    button.title = words[mounted ? 2 : 1];
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(mounted));
  }

  function toggle(event) {
    if (!event.isTrusted || !available || opening || !button || event.currentTarget !== button ||
        !visible(button) || !document.hasFocus() || !target.actions.contains(button)) return;
    const next = locate();
    if (!next || next.body !== target.body || next.actions !== target.actions) return;
    event.preventDefault();
    event.stopPropagation();
    if (mounted) return report("close");
    opening = true;
    report("open", next.rect);
  }

  function refresh(force) {
    if (!available) return;
    const next = locate();
    if (target && (!next || target.body !== next.body || target.actions !== next.actions ||
        !button.isConnected || !target.actions.contains(button))) detach();
    if (!next) return;
    if (!target) {
      target = next;
      button = document.createElement("button");
      button.type = "button";
      button.dataset.nextVirtualDesktop = "";
      button.className = "draggable-none inline-flex h-7 shrink-0 items-center justify-center rounded-md px-2 text-xs font-medium text-text-200 hover:bg-bg-300 active:bg-bg-400";
      button.addEventListener("click", toggle);
      label();
      target.actions.prepend(button);
      resize.observe(target.body);
    }
    if (!mounted) return;
    const current = JSON.stringify(next.rect);
    if (force || last !== current) report("fit", next.rect);
    last = current;
  }

  function schedule() {
    if (!available || document.hidden || timer) return;
    timer = setTimeout(() => { timer = 0; refresh(false); }, mounted ? 45 : 230);
  }
  function watch() {
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true,
      attributeFilter: ["inert", "aria-hidden", "hidden", "data-minimized", "data-tile-host", "open"] });
  }
  function visibility() {
    if (document.hidden) {
      observer.disconnect();
      clearTimeout(timer);
      timer = 0;
      detach();
    } else {
      watch();
      schedule();
    }
  }
  function stop() {
    available = mounted = opening = false;
    clearInterval(heartbeat);
    clearTimeout(timer);
    timer = 0;
    observer?.disconnect();
    window.removeEventListener("resize", schedule);
    window.removeEventListener("scroll", schedule, true);
    document.removeEventListener("visibilitychange", visibility);
    document.removeEventListener("toggle", schedule, true);
    detach();
  }
  function start() {
    available = true;
    resize = new ResizeObserver(schedule);
    observer = new MutationObserver(records => {
      if (timer) return;
      for (const record of records) {
        if (record.type === "attributes" || [...record.addedNodes, ...record.removedNodes].some(n => n.nodeType === 1)) {
          schedule();
          return;
        }
      }
    });
    if (!document.hidden) watch();
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("toggle", schedule, true);
    refresh(false);
  }
  ipcRenderer.on("next-pane:state", (_event, state) => {
    if (generation !== state.generation || !state.available) stop();
    generation = state.generation;
    if (!state.available) return;
    if (!available) start();
    opening = false;
    mounted = state.mounted;
    clearInterval(heartbeat);
    if (mounted && !target) { detach(); return; }
    if (mounted) heartbeat = setInterval(() => refresh(true), 1250);
    label();
  });
  window.addEventListener("pagehide", () => { detach(); stop(); });
  window.addEventListener("DOMContentLoaded", () => ipcRenderer.send("next-pane:ready"), { once: true });
})();
