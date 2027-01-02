"use strict";

const viewer = window.desktopViewer;
const labels = {
  en: {
    offline: "offline", online: "network on",
    title: "Virtual desktop", popout: "Open in window", dismiss: "Close panel view",
    running: "Claude is in control", manual: "You’re in control", paused: "Claude is paused",
    starting: "Starting desktop…", stopping: "Stopping desktop…", stopped: "Desktop stopped", switching: "Switching control…",
    resizing: "Resizing desktop…", failed: "Desktop unavailable", connecting: "Waiting for a frame…",
    pause: "Pause", resume: "Resume", takeover: "Take over", handBack: "Return to Claude", stop: "Stop",
    fullscreen: "Full screen", exitFullscreen: "Exit full screen", resolution: "Desktop resolution",
    keyboard: "Type on the virtual desktop",
    manualHint: "Click the desktop to type. F6 returns to the controls. Closing this view keeps Claude paused.",
    reconnect: "Waiting for the desktop to respond…", controlError: "Couldn’t change the desktop. Try again.",
    inputError: "Couldn’t confirm input. Check the desktop before trying again."
  },
  "zh-Hans": {
    offline: "离线", online: "已联网",
    title: "虚拟桌面", popout: "在窗口中打开", dismiss: "关闭面板视图",
    running: "Claude 正在操控", manual: "你正在操控", paused: "Claude 已暂停",
    starting: "正在启动桌面…", stopping: "正在停止桌面…", stopped: "桌面已停止", switching: "切换中",
    resizing: "正在调整分辨率…", failed: "桌面不可用", connecting: "正在等待画面…",
    pause: "暂停", resume: "继续", takeover: "接管", handBack: "交还给 Claude", stop: "停止",
    fullscreen: "全屏", exitFullscreen: "退出全屏", resolution: "桌面分辨率", keyboard: "在虚拟桌面上输入",
    manualHint: "点击桌面即可输入，按 F6 返回工具栏。关闭视图后，Claude 将保持暂停。",
    reconnect: "正在等待桌面响应…", controlError: "未能更改桌面状态，请重试。",
    inputError: "未能确认输入结果，请先查看桌面再重试。"
  },
  "zh-Hant": {
    offline: "離線", online: "已連線",
    title: "虛擬桌面", popout: "在視窗中開啟", dismiss: "關閉面板檢視",
    running: "Claude 正在操控", manual: "你正在操控", paused: "Claude 已暫停",
    starting: "正在啟動桌面…", stopping: "正在停止桌面…", stopped: "桌面已停止", switching: "切換中",
    resizing: "正在調整解析度…", failed: "桌面無法使用", connecting: "正在等候畫面…",
    pause: "暫停", resume: "繼續", takeover: "接管", handBack: "交還給 Claude", stop: "停止",
    fullscreen: "全螢幕", exitFullscreen: "退出全螢幕", resolution: "桌面解析度", keyboard: "在虛擬桌面上輸入",
    manualHint: "點按桌面即可輸入，按 F6 返回工具列。關閉檢視後，Claude 將保持暫停。",
    reconnect: "正在等候桌面回應…", controlError: "無法變更桌面狀態，請再試一次。",
    inputError: "無法確認輸入結果，請先查看桌面再試一次。"
  }
};

const transferCopy = {
  en: {
    label: "Files", open: "Pause and transfer files", title: "File transfer", keep: "Saved", temp: "Temporary",
    cap: "Showing up to 200 files. Move some files to another guest folder and refresh.",
    help: "Use the Transfer folder in the guest home. Files up to 128 MiB, one at a time. Claude stays paused until you return control.",
    send: "Import file…", receive: "Save as…", refresh: "Refresh", close: "Close", empty: "No files in Transfer.",
    busy: "Finish the current action first.", io: "Could not transfer the file. Check space and permissions.",
    changed: "The file changed. Refresh and try again.", name: "Choose a regular file with a visible name.",
    exists: "A file with that name already exists. Choose another name.", size: "Choose a file no larger than 128 MiB.",
    done: "Transfer complete", cancelled: "Cancelled"
  },
  "zh-Hans": {
    label: "文件", open: "暂停并传输文件", title: "文件传输", keep: "持久化", temp: "临时",
    cap: "最多显示 200 个文件。可在来宾内将部分文件移出 Transfer 后刷新。",
    help: "文件放在来宾主目录的 Transfer 文件夹。每次传输一个文件，最大 128 MiB。关闭后需手动恢复 Claude 的操控。",
    send: "导入文件…", receive: "另存到本机…", refresh: "刷新", close: "关闭", empty: "Transfer 文件夹中还没有文件。",
    busy: "请先结束当前操作。", io: "传输失败，请检查磁盘空间和权限。",
    changed: "文件已变化，请刷新后再试。", name: "请选择非隐藏的普通文件。",
    exists: "已有同名文件，请换一个名称。", size: "文件大小不能超过 128 MiB。", done: "传输完成", cancelled: "已取消"
  },
  "zh-Hant": {
    label: "檔案", open: "暫停並傳送檔案", title: "檔案傳輸", keep: "保留", temp: "暫存",
    cap: "最多顯示 200 個檔案。可在客體內將部分檔案移出 Transfer 後重新整理。",
    help: "檔案存放在客體家目錄的 Transfer 資料夾。每次傳送一個檔案，上限 128 MiB。關閉後請手動恢復 Claude 的操控。",
    send: "匯入檔案…", receive: "另存到本機…", refresh: "重新整理", close: "關閉", empty: "Transfer 資料夾中還沒有檔案。",
    busy: "請先結束目前的操作。", io: "傳輸失敗，請檢查磁碟空間與權限。",
    changed: "檔案已變更，請重新整理後再試。", name: "請選擇非隱藏的一般檔案。",
    exists: "已存在同名檔案，請換一個名稱。", size: "檔案大小不得超過 128 MiB。", done: "傳輸完成", cancelled: "已取消"
  }
};

const element = id => document.getElementById(id);
const screenView = element("screen");
const context = screenView.getContext("2d", { alpha: false });
const keyboard = element("keyboard");
const message = element("message");
const resolution = element("resolution");
const pause = element("pause");
const control = element("control");
const stopButton = element("stop");
const fullscreen = element("fullscreen");
const transfers = element("transfers");
const files = element("files");
const live = new Set(["running", "paused", "manual"]);
let state;
let copy = labels.en;
let changing = false;
let refreshTimer;
let capturing = false;
let displayed = 0;
let repeats = 0;
let paintEpoch = 0;
let recentInput = 0;
let errorTimer;
let focusOnFrame = false;

function alertUser(text) {
  const box = element("error");
  box.textContent = text;
  box.hidden = false;
  clearTimeout(errorTimer);
  errorTimer = setTimeout(() => { box.hidden = true; }, 4000);
}

function canCapture() {
  return state && live.has(state.phase) && state.visible && !document.hidden && !transfers.open;
}

function canInput() {
  return canCapture() && state.phase === "manual" && state.focused && !screenView.hidden && !changing;
}

function blank(text) {
  clearInput();
  displayed = repeats = 0;
  paintEpoch++;
  // Drop the texture while hidden or after a handoff.
  if (screenView.width) screenView.width = 0;
  screenView.hidden = true;
  keyboard.disabled = true;
  message.textContent = text;
  message.hidden = false;
}

function schedule(delay) {
  clearTimeout(refreshTimer);
  if (!capturing && canCapture()) refreshTimer = setTimeout(capture, delay);
}

// Wait for both the bridge and the JPEG decoder. A slow frame never builds
// a backlog. Changing ownership invalidates the displayed frame immediately.
// Idle displays back off independently of the official preview timer.
// Focus changes and successful input reset the delay.
function refreshDelay() {
  if (state.phase === "paused") return Math.min(8000, 1400 + repeats * 1100);
  if (!state.focused) return Math.min(5000, 1000 + repeats * 800);
  if (state.phase === "manual") {
    if (performance.now() - recentInput < 1200) return 145;
    return Math.min(720, 145 + repeats * 125);
  }
  return Math.min(2500, 400 + repeats * 350);
}

async function capture() {
  if (capturing || !canCapture()) return;
  capturing = true;
  const revision = state.revision;
  const epoch = paintEpoch;
  let delay = 1000;
  try {
    const frame = await viewer.capture(revision, displayed);
    if (revision !== state.revision || epoch !== paintEpoch || !canCapture() || !frame) { delay = 120; return; }
    if (frame.failed) throw new Error("Frame unavailable");
    if (frame.unchanged && displayed && frame.id === displayed) {
      repeats = Math.min(8, repeats + 1);
      delay = refreshDelay();
      return;
    }
    const image = new Image();
    image.src = "data:image/jpeg;base64," + frame.jpeg;
    await image.decode();
    if (revision !== state.revision || epoch !== paintEpoch || !canCapture()) { delay = 0; return; }
    if (screenView.width !== image.naturalWidth) screenView.width = image.naturalWidth;
    if (screenView.height !== image.naturalHeight) screenView.height = image.naturalHeight;
    context.drawImage(image, 0, 0);
    displayed = frame.id;
    repeats = 0;
    message.hidden = true;
    screenView.hidden = false;
    keyboard.disabled = state.phase !== "manual";
    if (focusOnFrame && canInput()) {
      keyboard.focus({ preventScroll: true });
      focusOnFrame = false;
    }
    delay = refreshDelay();
  } catch {
    if (revision === state.revision) blank(copy.reconnect);
  } finally {
    capturing = false;
    schedule(delay);
  }
}

function showState(next) {
  if (!next) return;
  const previous = state;
  state = next;
  copy = labels[state.locale] || labels.en;
  const manual = state.phase === "manual";
  const available = live.has(state.phase);
  document.documentElement.lang = state.locale;
  const words = transferCopy[state.locale] || transferCopy.en;
  files.hidden = !state.canTransfer;
  files.disabled = !available || changing;
  files.textContent = words.label;
  files.title = state.phase === "running" ? words.open : words.title;
  if (transfers.open && (state.revision !== previous?.revision || !available)) transfers.close();
  const disk = state.sessionBound ? ({ "zh-Hans": "当前会话", "zh-Hant": "目前工作階段" })[state.locale] || "This session"
    : state.persistent ? words.keep : words.temp;
  const title = state.isolation === "kvm" ? "KVM · " + disk + " · " + (state.network ? copy.online : copy.offline) : copy.title;
  document.title = title + " · Claude Desktop Next";
  document.body.dataset.phase = state.phase;
  element("pane").hidden = !state.embedded;
  element("title").textContent = title;
  element("popoutLabel").textContent = copy.popout;
  element("popout").setAttribute("aria-label", copy.popout);
  element("popout").title = copy.popout;
  element("dismiss").setAttribute("aria-label", copy.dismiss);
  element("dismiss").title = copy.dismiss;
  for (const id of ["popout", "dismiss"]) element(id).disabled = !state.embedded || changing;
  element("status").textContent = (state.isolation === "kvm" && !state.embedded ? title + " · " : "") +
    (copy[state.phase] || copy.failed);
  element("hint").hidden = !manual;
  element("hint").textContent = copy.manualHint;
  keyboard.setAttribute("aria-label", copy.keyboard);
  resolution.setAttribute("aria-label", copy.resolution);
  resolution.value = state.width + "x" + state.height;
  fullscreen.textContent = state.fullscreen ? copy.exitFullscreen : copy.fullscreen;
  fullscreen.disabled = changing;
  pause.textContent = state.phase === "paused" ? copy.resume : copy.pause;
  control.textContent = manual ? copy.handBack : copy.takeover;
  stopButton.textContent = copy.stop;
  for (const node of [resolution, pause, control, stopButton]) node.disabled = !available || changing;
  if (!previous || state.revision !== previous.revision || state.phase !== previous.phase ||
      state.visible !== previous.visible || state.locale !== previous.locale) {
    focusOnFrame = manual;
    blank(available ? copy.connecting : copy[state.phase] || copy.failed);
  } else if (manual && state.focused && !previous.focused) {
    blank(copy.connecting);
  } else if (!state.focused || !state.visible) {
    clearInput();
  }
  schedule(0);
}

async function change(action, width, height) {
  if (!state || changing) return;
  changing = true;
  clearInput();
  showState(state);
  try {
    if (!await viewer.command(state.revision, action, width, height)) alertUser(copy.controlError);
  } catch {
    alertUser(copy.controlError);
  } finally {
    changing = false;
    showState(state);
  }
}

let transferring = false;
function fileWords() { return transferCopy[state.locale] || transferCopy.en; }
function fileRows(rows) {
  const list = element("fileList");
  list.replaceChildren();
  if (!rows.length) list.textContent = fileWords().empty;
  if (rows.length >= 200) {
    const note = document.createElement("p");
    note.textContent = fileWords().cap;
    list.append(note);
  }
  for (const row of rows) {
    const line = document.createElement("div");
    line.className = "file-row";
    const label = document.createElement("span");
    label.textContent = row.name + " · " + (row.size < 1048576
      ? Math.ceil(row.size / 1024) + " KiB" : (row.size / 1048576).toFixed(1) + " MiB");
    const save = document.createElement("button");
    save.textContent = fileWords().receive;
    save.disabled = row.size > 128 * 1024 * 1024;
    if (save.disabled) {
      save.dataset.tooLarge = "true";
      label.textContent += " · " + fileWords().size;
    }
    save.onclick = () => fileAction("export", row);
    line.append(label, save);
    list.append(line);
  }
}

async function fileAction(action, row) {
  if (transferring || !transfers.open) return;
  transferring = true;
  const revision = state.revision;
  const words = fileWords();
  const status = element("fileResult");
  status.textContent = "";
  for (const button of transfers.querySelectorAll("button:not(#fileClose)")) button.disabled = true;
  try {
    const reply = await viewer.files(revision, action, row?.name, row?.size);
    if (!transfers.open || state.revision !== revision) return;
    if (!reply?.ok) { status.textContent = words[reply?.error] || words.io; return; }
    if (action === "list") fileRows(reply.result);
    else {
      status.textContent = words.done + " · " + reply.result.name;
      if (action === "import") {
        const fresh = await viewer.files(revision, "list");
        if (transfers.open && fresh?.ok) fileRows(fresh.result);
      }
    }
  } catch { status.textContent = words.io; }
  finally {
    transferring = false;
    element("fileProgress").hidden = true;
    for (const button of transfers.querySelectorAll("button")) button.disabled = button.dataset.tooLarge === "true";
  }
}
files.onclick = async () => {
  if (transferring || changing || !state?.canTransfer) return;
  if (state.phase === "running") await change("pause");
  if (!["paused", "manual"].includes(state.phase)) return;
  clearInput();
  const words = fileWords();
  element("fileTitle").textContent = words.title;
  element("fileClose").setAttribute("aria-label", words.close);
  element("fileHint").textContent = words.help;
  element("fileImport").textContent = words.send;
  element("fileReload").textContent = words.refresh;
  element("fileList").replaceChildren();
  transfers.showModal();
  await fileAction("list");
};
element("fileImport").onclick = () => fileAction("import");
element("fileReload").onclick = () => fileAction("list");
element("fileClose").onclick = () => transfers.close();
transfers.onclose = () => {
  if (transferring) viewer.files(state.revision, "cancel").catch(() => {});
  element("fileList").replaceChildren();
  blank(copy.connecting);
  schedule(0);
};
viewer.onProgress?.((done, total) => {
  if (!transfers.open) return;
  const bar = element("fileProgress");
  bar.max = total;
  bar.value = done;
  bar.hidden = false;
});

pause.onclick = () => change(state.phase === "paused" ? "resume" : "pause");
control.onclick = () => change(state.phase === "manual" ? "resume" : "takeover");
stopButton.onclick = () => change("stop");
fullscreen.onclick = () => change("fullscreen");
element("popout").onclick = () => change("popout");
element("dismiss").onclick = () => change("dismiss");
resolution.onchange = () => {
  const [width, height] = resolution.value.split("x").map(Number);
  change("resize", width, height);
};

// The renderer keeps a short queue. Only one input crosses IPC at a time.
// Moves and wheel ticks can be combined but never across a key or a click.
const queue = [];
let sending = false;
let press = null;
let singleClick = null;
let clickTimer;
let lastMove = 0;
let wheelX = 0;
let wheelY = 0;
let composing = false;

function clearInput() {
  queue.length = 0;
  press = null;
  singleClick = null;
  clearTimeout(clickTimer);
  wheelX = wheelY = 0;
  composing = false;
  keyboard.value = "";
}

async function drain() {
  if (sending) return;
  sending = true;
  try {
    while (queue.length && canInput()) {
      const revision = state.revision;
      const ok = await viewer.input(revision, queue.shift()).catch(() => false);
      if (ok && state.revision === revision) {
        repeats = 0;
        recentInput = performance.now();
        if (!queue.length) schedule(60);
      }
      if (!ok && state.revision === revision && canInput()) {
        clearInput();
        alertUser(copy.inputError);
      }
    }
  } finally {
    sending = false;
  }
}

function enqueue(input) {
  if (!canInput()) return;
  const last = queue.at(-1);
  if (input.kind === "move" && last?.kind === "move") queue.pop();
  if (input.kind === "text" && last?.kind === "text" && last.text.length + input.text.length <= 256) {
    last.text += input.text;
    return;
  }
  if (input.kind === "scroll" && last?.kind === "scroll") {
    input.dx = clamp(input.dx + last.dx, -8, 8);
    input.dy = clamp(input.dy + last.dy, -8, 8);
    queue.pop();
  }
  if (queue.length >= 32) {
    clearInput();
    alertUser(copy.inputError);
    return;
  }
  queue.push(input);
  drain();
}

function clamp(value, min, max) { return Math.max(min, Math.min(value, max)); }

// Match object-fit: contain. The JPEG may have fewer pixels than the output.
function point(event) {
  const box = screenView.getBoundingClientRect();
  const scale = Math.min(box.width / screenView.width, box.height / screenView.height);
  const width = screenView.width * scale;
  const height = screenView.height * scale;
  const x = (event.clientX - box.left - (box.width - width) / 2) / width;
  const y = (event.clientY - box.top - (box.height - height) / 2) / height;
  if (!(x >= 0 && x < 1 && y >= 0 && y < 1)) return null;
  return { x: Math.floor(x * state.width), y: Math.floor(y * state.height) };
}

function flushClick() {
  clearTimeout(clickTimer);
  if (singleClick) enqueue(singleClick);
  singleClick = null;
}

screenView.onpointerdown = event => {
  if (!canInput() || !event.isPrimary || press || event.button < 0 || event.button > 2) return;
  const start = point(event);
  if (!start) return;
  event.preventDefault();
  keyboard.style.left = event.offsetX + "px";
  keyboard.style.top = event.offsetY + "px";
  keyboard.focus({ preventScroll: true });
  screenView.setPointerCapture(event.pointerId);
  press = { id: event.pointerId, button: event.button, start };
};

screenView.onpointermove = event => {
  if (!canInput() || press || singleClick || event.buttons || event.timeStamp - lastMove < 75) return;
  const position = point(event);
  if (!position) return;
  lastMove = event.timeStamp;
  enqueue({ kind: "move", ...position });
};

screenView.onpointerup = event => {
  if (!press || press.id !== event.pointerId) return;
  const { start, button } = press;
  press = null;
  const end = point(event);
  if (!end || !canInput()) return;
  if (button === 0 && Math.hypot(end.x - start.x, end.y - start.y) > 5) {
    flushClick();
    enqueue({ kind: "drag", ...start, endX: end.x, endY: end.y });
    return;
  }
  const click = { kind: "click", ...end, button: ["left", "middle", "right"][button], count: 1 };
  if (button === 0 && singleClick && Math.hypot(singleClick.x - end.x, singleClick.y - end.y) <= 5) {
    singleClick.count = 2;
    flushClick();
    return;
  }
  flushClick();
  if (button !== 0) return enqueue(click);
  singleClick = click;
  clickTimer = setTimeout(flushClick, 240);
};
screenView.onlostpointercapture = () => { press = null; };
screenView.onwheel = event => {
  event.preventDefault();
  if (!canInput()) return;
  const position = point(event);
  if (!position) return;
  // Smooth touchpad motion arrives in fractions of a wheel notch.
  const unit = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 100 : 1;
  wheelX += event.deltaX / unit;
  wheelY += event.deltaY / unit;
  const dx = Math.round(wheelX);
  const dy = Math.round(wheelY);
  if (!dx && !dy) return;
  wheelX -= dx;
  wheelY -= dy;
  flushClick();
  enqueue({ kind: "scroll", ...position, dx: clamp(dx, -8, 8), dy: clamp(dy, -8, 8) });
};

const keys = {
  ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", Enter: "enter",
  Tab: "tab", Escape: "escape", Backspace: "backspace", Delete: "delete", Insert: "Insert",
  PageUp: "pageup", PageDown: "pagedown", Home: "home", End: "end"
};
document.onkeydown = event => {
  if (transfers.open) return;
  if (event.isComposing || composing || event.keyCode === 229) return;
  if (event.key === "F11" || event.key === "F6") {
    event.preventDefault();
    if (event.key === "F6") control.focus();
    else if (!event.repeat) change("fullscreen");
    return;
  }
  if (event.target !== keyboard || !canInput()) return;
  let key = keys[event.key];
  if (/^F(?:[1-9]|1\d|2[0-4])$/.test(event.key)) key = event.key;
  if (!key && (event.ctrlKey || event.altKey || event.metaKey) && !event.getModifierState("AltGraph")) {
    key = event.key === " " ? "space" : event.key.toLowerCase();
    if (event.code === "Equal") key = "=";
    if (key !== "space" && key.length !== 1) return;
  }
  if (!key) return;
  event.preventDefault();
  flushClick();
  enqueue({ kind: "key", key, ctrl: event.ctrlKey, alt: event.altKey, shift: event.shiftKey, super: event.metaKey });
};

function commitText() {
  if (composing || !keyboard.value) return;
  const text = keyboard.value;
  keyboard.value = "";
  if (!canInput()) return;
  flushClick();
  enqueue({ kind: "text", text });
}
keyboard.oncompositionstart = () => { composing = true; };
keyboard.oncompositionend = () => { composing = false; setTimeout(commitText, 0); };
keyboard.oninput = event => { if (!event.isComposing) commitText(); };

// Clipboard shortcuts operate inside the virtual desktop. Never consume a
// native paste or drop from the host, including the X11 primary selection.
for (const name of ["paste", "drop", "dragover", "contextmenu"]) {
  document.addEventListener(name, event => event.preventDefault());
}
document.onvisibilitychange = () => {
  if (document.hidden) blank(copy.connecting);
  schedule(0);
};
window.onblur = clearInput;
window.onresize = clearInput;
viewer.onState(showState);
viewer.state().then(initial => { if (!state && initial) showState(initial); });
