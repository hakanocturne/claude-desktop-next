"use strict";

(() => {
  const api = window.nextStorage;
  const nav = document.querySelector("nav");
  const panel = document.getElementById("panel");
  const status = document.getElementById("status");
  const refresh = document.getElementById("refresh");
  const tabs = ["volume", "cache", "cli", "backup"];
  let words, locale, current, chosenDisk, busy = false;

  function element(tag, text, style) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (style) node.className = style;
    return node;
  }
  function button(key, action, style = "", disabled = false) {
    const btn = element("button", words[key], style);
    btn.type = "button";
    btn.disabled = disabled;
    btn.dataset.action = key;
    btn.addEventListener("click", action);
    return btn;
  }
  function choice(key, values, selected, label) {
    const picker = element("select");
    picker.setAttribute("aria-label", words[key]);
    for (const value of values) {
      const opt = element("option", label(value));
      opt.value = value;
      opt.selected = value === selected;
      picker.append(opt);
    }
    return picker;
  }
  function bytes(n) {
    const i = n < 1024 ? 0 : n < 1048576 ? 1 : n < 1073741824 ? 2 : 3;
    return (n / 1024 ** i).toLocaleString(locale, { maximumFractionDigits: 2 }) + " " + ["B", "KiB", "MiB", "GiB"][i];
  }
  function group(title, note) {
    panel.append(element("h2", title));
    if (note) panel.append(element("p", note));
  }
  function row(title, note, ...items) {
    const wrap = element("div", "", "row");
    const copy = element("div", title, "label");
    if (note) copy.append(element("p", note));
    const controls = element("div", "", "controls");
    controls.append(...items);
    wrap.append(copy, controls);
    panel.append(wrap);
  }

  function volume(v) {
    const locked = !v.stopped;
    const capacity = [1, 2, 4, 8, 16, 32, 64];
    const sizeName = n => n + " GiB";
    const act = (op, args) => request(op, { ...args, slot: v.slot, generation: v.generation });
    const split = v.scope === "session";
    const mode = split ? words.bySession : v.scope === "shared" ? words.shared : v.scope ? words.untilExit :
      v.enabled ? words.saved : words.temp;
    group(words.disk + " · " + mode, split ? words.bySessionNote : v.disk || v.unavailable || v.slot ? "" : words.newNote);
    if (v.slots?.length) {
      const picker = choice("pickDisk", ["", ...v.slots], v.slot, id => !id ? words.sharedDisk :
        (id === v.current ? words.currentDisk : words.sessionDisk) + " · " + id.slice(0, 10));
      picker.addEventListener("change", () => { chosenDisk = picker.value; request(); });
      row(words.pickDisk, words.pickDiskNote, picker);
    }
    if (locked) panel.append(element("p", words.stopFirst, "danger"));
    if (v.unavailable) {
      row(words.detached, v.path + "\n" + words.reconnect, ...(v.enabled && !v.slot && !split
        ? [button("useTemp", () => act("mode", { enabled: false }), "", locked)] : []));
      return;
    }
    if (!v.disk && split) {
      panel.append(element("p", words.noShared));
      return;
    }
    if (!v.disk) {
      const size = choice("maximum", capacity, 4, sizeName);
      const folder = choice("path", ["defaultDir", "choose"], "defaultDir", key => words[key]);
      size.disabled = folder.disabled = locked;
      row(words.maximum, words.createNote, size);
      row(words.path, v.root, folder);
      folder.addEventListener("change", () => {
        folder.closest(".row").querySelector("p").textContent = folder.value === "defaultDir" ? v.root : words.choose;
      });
      row(words.home, words.homeNote, button("create", () => act("create", {
        size: Number(size.value), custom: folder.value === "choose"
      }), "primary", locked));
      return;
    }
    if (!v.slot && !split) row(words.home, v.enabled ? words.homeNote : words.temporaryNote,
      button(v.enabled ? "useTemp" : "useSaved", () => act("mode", { enabled: !v.enabled }), "", locked));
    row(words.path, v.path, button("open", () => request("reveal", { slot: v.slot })),
      button("moveShort", () => act("move"), "", locked));
    const larger = capacity.filter(n => n > v.disk.size);
    const size = choice("maximum", larger, larger[0], sizeName);
    size.disabled = locked;
    row(words.capacity + " · " + sizeName(v.disk.size), words.allocated + " · " + bytes(v.disk.bytes) + "\n" + words.capacityNote,
      ...(larger.length ? [size, button("grow", () => act("grow", { size: Number(size.value) }), "", locked)] : []));
    const total = v.snapshots.reduce((sum, s) => sum + s.bytes, 0);
    row(words.snapshots + " · " + bytes(total), words.snapNote,
      button("snapshot", () => act("snapshot"), "", locked));
    if (!v.snapshots.length) panel.append(element("p", words.empty));
    for (const snap of v.snapshots) {
      const [reason, time] = snap.id.split("-");
      const kind = { manual: "manual", restore: "beforeRestore", reset: "beforeReset", grow: "beforeGrow" }[reason];
      const which = { id: snap.id, stamp: snap.stamp };
      row(new Date(Number(time)).toLocaleString(locale), [words[kind], sizeName(snap.size), bytes(snap.bytes)].join(" · "),
        button("restore", () => act("restore", which), "", locked),
        button("deleteShort", () => act("drop", which), "danger", locked));
    }
    group(words.remove);
    row(words.reset, words.resetNote, button("reset", () => act("reset"), "", locked));
    row(words.delete, words.deleteNote, button("deleteShort", () => act("delete"), "danger", locked));
  }

  function cache(v) {
    group(words.nextFiles);
    for (const key of ["logs", "rotated", "fonts"]) {
      const size = v.totals[key];
      row(words[key] + " · " + bytes(size), key === "fonts" ? words.fontsNote : key === "logs" ? words.logNote : "",
        button("clean", () => request("clean", { group: key }), "", !size));
    }
    panel.append(element("p", words.official));
    group(words.auto, words.autoNote);
    const days = choice("age", [0, 7, 14, 30, 60, 90, 180], v.options.days, n => n ? n + " " + words.days : words.off);
    const limit = choice("limit", [0, 8, 16, 32, 64, 128, 256, 512], v.options.limit, n => n ? n + " MiB" : words.off);
    const clean = button("clean", () => request("clean", { group: "eligible" }), "", !v.eligible);
    const save = button("save", () => request("policy", { days: Number(days.value), limit: Number(limit.value) }), "primary", true);
    for (const box of [days, limit]) box.addEventListener("change", () => {
      save.disabled = Number(days.value) === v.options.days && Number(limit.value) === v.options.limit;
      clean.disabled = !save.disabled || !v.eligible;
    });
    row(words.age, "", days);
    row(words.limit, "", limit);
    row(words.eligible + " · " + bytes(v.eligible), "", clean, save);
  }

  function cli(list) {
    panel.append(element("p", words.cliNote));
    if (!list.length) panel.append(element("p", words.none));
    let source;
    for (const item of list) {
      if (source !== item.source) group(words[source = item.source]);
      row(item.version, bytes(item.bytes), item.reason
        ? element("span", words[item.reason], "muted")
        : button("trash", () => request("trash", item)));
    }
  }
  function backup(v) {
    group(words.portable, words.portableNote);
    row(words.supported + " · " + v.count + " " + words.settings, "", button("export", () => request("export"), "", !v.count));
    row(words.backupFrom, words.review, button("import", () => request("import")));
    if (v.undo) row(words.beforeImport, "", button("undo", () => request("undo")));
  }

  function message(key, failed = false) {
    status.className = failed ? "danger" : "";
    status.textContent = key ? words[key] || words.io : "";
  }
  async function request(op, args) {
    if (busy) return;
    busy = panel.inert = nav.inert = refresh.disabled = true;
    panel.setAttribute("aria-busy", "true");
    message("loading");
    try {
      let notice;
      if (op) {
        const response = await api.request(op, args);
        if (!response.ok) {
          message(response.error, response.error !== "cancelled");
          return;
        }
        notice = response.value.notice;
      }
      if (op === "delete") chosenDisk = undefined;
      const response = await api.request(current, current === "volume" ? { slot: chosenDisk } : undefined);
      panel.replaceChildren();
      if (!response.ok) {
        message(response.error, true);
        panel.append(button("retry", () => request()));
        return;
      }
      ({ volume, cache, cli, backup })[current](response.value);
      message(notice, notice === "duplicate" || notice === "skipped");
    } catch {
      message("io", true);
    } finally {
      busy = panel.inert = nav.inert = refresh.disabled = false;
      panel.removeAttribute("aria-busy");
    }
  }
  async function select(tab) {
    if (busy || !tabs.includes(tab)) return;
    current = tab;
    chosenDisk = undefined;
    for (const btn of nav.children) {
      const active = btn.dataset.action === tab;
      btn.tabIndex = active ? 0 : -1;
      btn.setAttribute("aria-selected", String(active));
      if (active) panel.setAttribute("aria-labelledby", btn.id);
    }
    panel.replaceChildren();
    window.scrollTo(0, 0);
    await request();
  }
  async function init() {
    const r = await api.request("init");
    if (!r.ok) return;
    ({ locale, words } = r.value);
    document.documentElement.lang = locale;
    document.querySelector("h1").textContent = document.title = words.title;
    refresh.title = words.refresh;
    refresh.setAttribute("aria-label", words.refresh);
    refresh.addEventListener("click", () => request());
    nav.setAttribute("aria-label", words.title);
    for (const tab of tabs) {
      const btn = button(tab, () => { if (current !== tab) select(tab); });
      btn.id = "tab-" + tab;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-controls", "panel");
      nav.append(btn);
    }
    nav.addEventListener("keydown", async event => {
      if (busy) return;
      const at = tabs.indexOf(current);
      const index = { ArrowRight: (at + 1) % tabs.length, ArrowLeft: (at + tabs.length - 1) % tabs.length,
        Home: 0, End: tabs.length - 1 }[event.key];
      if (index === undefined) return;
      event.preventDefault();
      await select(tabs[index]);
      nav.children[index].focus();
    });
    api.onTab(select);
    await select(r.value.tab);
  }
  init().catch(() => { status.textContent = words?.offline || "Storage unavailable."; });
})();
