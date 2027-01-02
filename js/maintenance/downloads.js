"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");

const CDN = new Set(["release-assets.githubusercontent.com", "objects.githubusercontent.com"]);
const ACTIVE = new Set(["choosing", "checking", "receiving", "saving"]);
const FAILED = "Download failed. Check your connection and try again.";
const INVALID = "The package did not match the published SHA-256 checksum.";
const CONFLICT = "A different file with this name already exists. Choose another folder.";

// The initial URLs come from releases.resolve, which also fixes the repository,
// tag and filename. Follow only GitHub's HTTPS release-asset redirects.
function response(net, url, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const request = net.request({ url, method: "GET", credentials: "omit", redirect: "manual" });
    let redirects = 0;
    let body;
    function fail() {
      if (body) body.destroy(new Error(FAILED));
      reject(new Error(FAILED));
    }
    function abort() {
      fail();
      request.abort();
    }
    signal.addEventListener("abort", abort, { once: true });
    request.once("close", () => {
      signal.removeEventListener("abort", abort);
      if (!body) reject(new Error(FAILED));
    });
    request.on("error", fail);
    request.on("redirect", (_status, method, location) => {
      if (++redirects > 3 || method !== "GET" || !URL.canParse(location)) return abort();
      const dest = new URL(location);
      if (dest.protocol !== "https:" || dest.username || dest.password || dest.port || !CDN.has(dest.hostname)) return abort();
      request.followRedirect();
    });
    request.once("response", stream => {
      if (stream.statusCode !== 200) return abort();
      body = stream;
      resolve(stream);
    });
    request.end();
  });
}

async function checkManifest(net, file, signal) {
  const stream = await response(net, file.checksumURL, signal);
  const chunks = [];
  let bytes = 0;
  for await (const chunk of stream) {
    bytes += chunk.length;
    if (bytes > 128 * 1024) throw new Error(INVALID);
    chunks.push(chunk);
  }
  const entries = Buffer.concat(chunks).toString("utf8").split(/\r?\n/)
    .map(line => /^([a-f0-9]{64}) [ *](.+)$/.exec(line))
    .filter(entry => entry && entry[2] === file.name);
  if (entries.length !== 1 || entries[0][1] !== file.digest) throw new Error(INVALID);
}

async function existingPackage(destination, file, signal) {
  const stat = await fs.promises.lstat(destination).catch(err => {
    if (err.code === "ENOENT") return null;
    throw err;
  });
  if (!stat) return false;
  if (!stat.isFile() || stat.size !== file.size) throw new Error(CONFLICT);
  const hash = createHash("sha256");
  const flags = fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW;
  for await (const chunk of fs.createReadStream(destination, { flags, signal })) hash.update(chunk);
  if (hash.digest("hex") !== file.digest) throw new Error(CONFLICT);
  return true;
}

async function savePackage(net, job) {
  const { file, destination, controller } = job;
  const { signal } = controller;
  const deadline = setTimeout(() => controller.abort(), 45000);
  let temp;
  try {
    await checkManifest(net, file, signal);
    if (await existingPackage(destination, file, signal)) {
      job.received = file.size;
      return;
    }
    const folder = await fs.promises.mkdtemp(path.join(path.dirname(destination), ".claude-next-"));
    temp = path.join(folder, "package.part");
    job.phase = "receiving";
    const stream = await response(net, file.url, signal);
    const hash = createHash("sha256");
    const progress = new Transform({
      transform(chunk, _encoding, next) {
        deadline.refresh();
        job.received += chunk.length;
        if (job.received > file.size) return next(new Error(INVALID));
        hash.update(chunk);
        next(null, chunk);
      }
    });
    await pipeline(stream, progress, fs.createWriteStream(temp, { flags: "wx", mode: 0o600 }), { signal });
    signal.throwIfAborted();
    if (job.received !== file.size || hash.digest("hex") !== file.digest) throw new Error(INVALID);
    // Publish the complete, verified file without replacing an existing download.
    job.phase = "saving";
    if (file.format === "appimage") await fs.promises.chmod(temp, 0o700);
    try {
      await fs.promises.link(temp, destination);
    } catch (err) {
      // A removable drive can support exclusive creation but lack hard links.
      if (!["ENOTSUP", "EOPNOTSUPP", "EPERM", "ENOSYS"].includes(err.code)) throw err;
      await fs.promises.copyFile(temp, destination, fs.constants.COPYFILE_EXCL);
    }
  } finally {
    clearTimeout(deadline);
    if (temp) {
      await fs.promises.unlink(temp).catch(() => {});
      await fs.promises.rmdir(path.dirname(temp)).catch(() => {});
    }
  }
}

function describeFailure(err) {
  if (err.message === INVALID) return INVALID;
  if (err.code === "EEXIST" || err.message === CONFLICT) return CONFLICT;
  if (err.code === "ENOSPC") return "There is not enough space for this package.";
  if (["EACCES", "EPERM", "EROFS", "ENOTSUP"].includes(err.code)) return "Choose a writable download folder.";
  return FAILED;
}

// The user runs this in the folder selected in the native dialog. Only the
// canonical filename produced from a parsed release and architecture appears.
function installCommand({ format, name, relation }) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]+$/.test(name)) return null;
  if (format === "pacman") return "sudo pacman -U ./" + name;
  if (format === "appimage") return "chmod +x ./" + name + " && ./" + name;
  if (format === "deb") {
    const flag = relation === "older" ? "--allow-downgrades " : relation === "current" ? "--reinstall " : "";
    return "sudo apt install " + flag + "./" + name;
  }
  if (format === "rpm") {
    const action = relation === "older" ? "downgrade" : relation === "current" ? "reinstall" : "install";
    return "sudo dnf " + action + " ./" + name;
  }
  return null;
}

// A download belongs to the app. Navigating away from settings only stops the
// progress display. A late cancellation from an old page cannot cancel a retry.
function createDownloads({ electron, resolve, chooseFolder }) {
  let current;
  let sequence = 0;
  let quitting = false;

  function status() {
    if (!current) return null;
    const { id, file, phase, received, error } = current;
    return { id, tag: file.tag, name: file.name, size: file.size, phase, received, error,
      digest: phase === "ready" ? file.digest : null,
      command: phase === "ready" ? installCommand(file) : null };
  }

  async function start(tag, event) {
    if (quitting) return null;
    if (current && ACTIVE.has(current.phase)) throw new Error("Another download is in progress.");
    const file = resolve(tag);
    const previous = current;
    const job = { file, id: ++sequence, phase: "choosing", received: 0, error: null, controller: new AbortController() };
    current = job;
    let folder;
    try { folder = await chooseFolder(event, file); }
    finally { if (quitting || !folder) current = previous; }
    if (quitting || !folder) return status();
    job.destination = path.join(folder, file.name);
    job.phase = "checking";
    savePackage(electron.net, job).then(() => {
      job.phase = "ready";
    }, err => {
      job.phase = job.cancelled ? "cancelled" : "error";
      if (!job.cancelled) job.error = describeFailure(err);
    });
    return status();
  }

  function cancel(id) {
    if (current && current.id === id && ["checking", "receiving"].includes(current.phase)) {
      current.cancelled = true;
      current.controller.abort();
    }
    return status();
  }

  async function reveal(id) {
    const job = current;
    if (!job || job.id !== id || job.phase !== "ready") throw new Error("Download a package first.");
    if (job.revealing) return job.revealing;
    job.revealing = verifyAndReveal(job).finally(() => { job.revealing = null; });
    return job.revealing;
  }

  async function verifyAndReveal(job) {
    const valid = await existingPackage(job.destination, job.file, job.controller.signal).catch(() => false);
    if (current !== job || quitting) return;
    if (!valid) {
      job.phase = "error";
      job.error = "The downloaded package has moved or changed.";
      throw new Error(job.error);
    }
    electron.shell.showItemInFolder(job.destination);
  }

  electron.app.once("will-quit", () => {
    quitting = true;
    if (current) cancel(current.id);
  });
  return { start, status, cancel, reveal };
}

module.exports = { createDownloads };
