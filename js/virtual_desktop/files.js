"use strict";

const { constants: C } = require("node:fs");
const fs = require("node:fs/promises");
const path = require("node:path");
const { homedir } = require("node:os");

const LIMIT = 128 * 1024 * 1024;
const CHUNK = 192 * 1024;
const NAMES = {
  en: ["Send a file to the virtual desktop", "Send to guest", "Save a copy on this computer"],
  "zh-Hans": ["选择要发送到虚拟桌面的文件", "发送到来宾", "在本机另存为"],
  "zh-Hant": ["選擇要傳送至虛擬桌面的檔案", "傳送至客體", "在本機另存新檔"]
};

function validName(name) {
  return typeof name === "string" && !!name.trim() && !name.startsWith(".") &&
    !/[/\\\p{C}]/u.test(name) && Buffer.byteLength(name) <= 220;
}

function checkSize(n) {
  if (!Number.isSafeInteger(n) || n < 0 || n > LIMIT) throw new Error("size");
}

// The two native dialogs are the only source of host paths. No command
// receives a path supplied by a guest, by Code or by a web renderer.
async function transfer({ action, name, size, dialog, parent, language, request, valid, progress }) {
  const words = NAMES[language] || NAMES.en;
  const check = () => { if (!valid()) throw new Error("cancelled"); };
  async function call(...args) {
    check();
    const data = await request(args);
    check();
    return data;
  }
  if (action === "list") {
    const rows = await call("file-list");
    if (!Array.isArray(rows) || rows.length > 200) throw new Error("io");
    return rows.filter(row => validName(row?.name) && Number.isSafeInteger(row.size) && row.size >= 0)
      .map(({ name, size }) => ({ name, size }));
  }
  let file, stage, target, local, pending = false;
  try {
    if (action === "import") {
      const picked = await dialog.showOpenDialog(parent, {
        title: words[0], buttonLabel: words[1], properties: ["openFile", "dontAddToRecent"]
      });
      if (picked.canceled || picked.filePaths.length !== 1) throw new Error("cancelled");
      check();
      const source = picked.filePaths[0];
      name = path.basename(source);
      if (!validName(name) || !path.isAbsolute(source)) throw new Error("name");
      const before = await fs.lstat(source);
      if (!before.isFile() || before.nlink !== 1) throw new Error("name");
      file = await fs.open(source, C.O_RDONLY | C.O_NOFOLLOW | C.O_NONBLOCK);
      local = await file.stat();
      if (!local.isFile() || local.nlink !== 1 || local.dev !== before.dev || local.ino !== before.ino) throw new Error("changed");
      size = local.size;
      checkSize(size);
      if ((await call("file-list")).some(row => row.name === name)) throw new Error("exists");
      pending = true;
      await call("file-send", name, String(size));
    } else if (action === "export") {
      if (!validName(name)) throw new Error("name");
      checkSize(size);
      const picked = await dialog.showSaveDialog(parent, {
        title: words[2], defaultPath: path.join(homedir(), name), properties: ["dontAddToRecent"]
      });
      if (picked.canceled || !picked.filePath) throw new Error("cancelled");
      check();
      target = picked.filePath;
      if (!path.isAbsolute(target) || !validName(path.basename(target))) throw new Error("name");
      try { await fs.lstat(target); throw new Error("exists"); }
      catch (error) { if (error.code !== "ENOENT") throw error; }
      stage = await fs.mkdtemp(path.join(path.dirname(target), ".next-transfer-"));
      file = await fs.open(path.join(stage, "data"), "wx", 0o600);
      pending = true;
      await call("file-receive", name, String(size));
    } else {
      throw new Error("invalid");
    }
    const buffer = Buffer.alloc(CHUNK);
    let pos = 0;
    while (pos < size) {
      check();
      if (action === "import") {
        const part = await file.read(buffer, 0, Math.min(size - pos, CHUNK), pos);
        if (!part.bytesRead) throw new Error("changed");
        pos += part.bytesRead;
        if (await call("file-write", buffer.toString("base64", 0, part.bytesRead)) !== pos) throw new Error("io");
      } else {
        const encoded = await call("file-read");
        if (typeof encoded !== "string" || encoded.length > CHUNK * 4 / 3 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
          throw new Error("io");
        }
        const data = Buffer.from(encoded, "base64");
        if (!data.length || data.length > size - pos) throw new Error("io");
        let offset = 0;
        while (offset < data.length) {
          const part = await file.write(data, offset, data.length - offset);
          if (!part.bytesWritten) throw new Error("io");
          offset += part.bytesWritten;
        }
        pos += data.length;
      }
      progress?.(pos, size);
    }
    if (local) {
      const after = await file.stat();
      if (local.size !== after.size || local.mtimeMs !== after.mtimeMs || local.ctimeMs !== after.ctimeMs) throw new Error("changed");
    } else await file.sync();
    await file.close();
    file = null;
    if (await call("file-finish") !== true) throw new Error("io");
    pending = false;
    if (target) {
      check();
      const temp = path.join(stage, "data");
      try { await fs.link(temp, target); }
      catch (error) {
        // Some removable filesystems cannot publish a hard link. An
        // exclusive copy still refuses an existing name.
        if (!["EOPNOTSUPP", "ENOTSUP", "EPERM"].includes(error.code)) throw error;
        check();
        await fs.copyFile(temp, target, C.COPYFILE_EXCL);
      }
    }
    return { name, size };
  } finally {
    if (pending) await request(["file-abort"]).catch(() => {});
    if (file) await file.close().catch(() => {});
    if (stage) {
      await fs.unlink(path.join(stage, "data")).catch(() => {});
      await fs.rmdir(stage).catch(() => {});
    }
  }
}

module.exports = { transfer, validName, LIMIT };
