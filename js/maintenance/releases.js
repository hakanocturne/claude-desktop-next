"use strict";

const REPO = "hakanocturne/claude-desktop-next";
const API = "https://api.github.com/repos/" + REPO + "/releases";
const RELEASES = "https://github.com/" + REPO + "/releases";
const APT = "https://downloads.claude.ai/claude-desktop/apt/stable/dists/stable/main/";
const HISTORY = 20;
const MAX_BYTES = 4 * 1024 * 1024;
const CHECK_AGAIN_MS = 180000;
const RETRY_MS = 20000;
const CHECK_FIRST = "Check for updates before choosing a release.";
const NO_PACKAGE = "No package for this installation.";
const NO_CHECKSUM = "This release has no valid SHA-256 checksum.";

async function fetchText(net, url, accept) {
  const response = await net.fetch(url, {
    headers: { Accept: accept }, signal: AbortSignal.timeout(12000),
    credentials: "omit", redirect: "error", cache: "no-store"
  });
  if (response.status !== 200 || response.redirected || !response.body) throw new Error("Metadata unavailable");
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > MAX_BYTES) throw new Error("Metadata too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, bytes).toString("utf8");
}

function debArch(arch) {
  if (arch === "x86_64") return "amd64";
  if (arch === "aarch64") return "arm64";
  return null;
}

// The APT index is a version hint only. Only Next's release assets can be downloaded.
async function officialVersion(net, arch, updater) {
  if (!arch) return null;
  const text = await fetchText(net, APT + "binary-" + arch + "/Packages", "*/*");
  let highest = null;
  for (const stanza of text.replace(/\r\n/g, "\n").split(/\n\n+/)) {
    if (!/^Package:[ \t]+claude-desktop[ \t]*$/m.test(stanza)) continue;
    if (/^Architecture:[ \t]+(\S+)/m.exec(stanza)?.[1] !== arch) continue;
    const version = /^Version:[ \t]+(\d+\.\d+\.\d+)(?:-[\w.+~]+)?[ \t]*$/m.exec(stanza)?.[1];
    const parts = updater.parse(version);
    if (parts && (!highest || updater.compareParts(parts, highest) > 0)) highest = parts;
  }
  return highest && highest.slice(0, 3).join(".");
}

function packageName(format, arch, parts) {
  if (!debArch(arch)) return null;
  const version = parts.slice(0, 3).join(".") + "-" + parts[3];
  switch (format) {
    case "pacman": return "claude-desktop-next-" + version + "-" + arch + ".pkg.tar.zst";
    case "deb": return "claude-desktop-next_" + version + "_" + debArch(arch) + ".deb";
    case "rpm": return "claude-desktop-next-" + version + "." + arch + ".rpm";
    case "appimage": return "Claude_Desktop_Next-" + version + "-" + arch + ".AppImage";
    default: return null;
  }
}

function uploaded(assets, name) {
  const matching = assets.filter(item => item?.name === name);
  if (matching.length !== 1) return null;
  const asset = matching[0];
  return asset.state === "uploaded" && Number.isSafeInteger(asset.size) && asset.size > 0 &&
    asset.size <= 2 ** 31 ? asset : null;
}

// Build links from the pinned repository, never from browser_download_url or release notes.
function downloadFor(release, local, parts) {
  const { format, arch } = local;
  const tag = release.tag_name;
  const name = packageName(format, arch, parts);
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const file = name && uploaded(assets, name);
  if (!file) return { error: NO_PACKAGE };
  const digest = typeof file.digest === "string" && /^sha256:([\da-f]{64})$/.exec(file.digest);
  if (!digest || !uploaded(assets, "SHA256SUMS")) return { error: NO_CHECKSUM };
  const base = RELEASES + "/download/" + tag + "/";
  return { tag, format, arch, name, size: file.size, url: base + name, digest: digest[1], checksumURL: base + "SHA256SUMS" };
}

function createReleases({ electron, getUpdater }) {
  let pending = null;
  let cached = null;
  let nextCheck = 0;
  let known = new Map();

  function installed() {
    const version = electron.app.getVersion();
    const info = getUpdater()?.installed?.(version) || globalThis.__cdbAboutExtra?.readBuildInfo?.();
    const native = info?.arch || process.arch;
    const arch = native === "x64" ? "x86_64" : native === "arm64" ? "aarch64" : native;
    return { tag: info?.tag || "v" + version, format: info?.format || null, arch, version };
  }

  async function refresh(updater, local) {
    const read = url => fetchText(electron.net, url, "application/vnd.github+json").then(JSON.parse);
    const arch = debArch(local.arch);
    const [current, history, official] = await Promise.allSettled([
      read(API + "/latest"), read(API + "?per_page=" + HISTORY), officialVersion(electron.net, arch, updater)
    ]);
    const latest = current.value;
    const result = { latest: null, upstream: official.value || null, releases: [] };
    const files = new Map();
    const here = updater.parse(local.tag);
    function add(release) {
      const tag = release?.tag_name;
      if (typeof tag !== "string" || !tag.startsWith("v") || release.draft !== false ||
          release.prerelease !== false || files.has(tag)) return;
      const parts = updater.parse(tag);
      if (!parts) return;
      const remote = updater.compareParts(parts, here);
      const relation = remote > 0 ? "newer" : remote < 0 ? "older" : "current";
      const info = downloadFor(release, local, parts);
      files.set(tag, { ...info, relation });
      const date = typeof release.published_at === "string" ? release.published_at.slice(0, 10) : "";
      result.releases.push({
        tag, date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
        notes: typeof release.body === "string" ? release.body.slice(0, 6000) : "",
        relation,
        packageError: info.error || null,
        asset: info.error ? null : { name: info.name, size: info.size }
      });
    }
    // GitHub's explicit Latest can be outside the most recent page of releases.
    add(latest);
    if (files.size) result.latest = latest.tag_name;
    else result.githubError = "GitHub release check failed.";
    if (Array.isArray(history.value)) history.value.slice(0, HISTORY).forEach(add);
    else if (result.latest) result.githubError = "GitHub release history unavailable.";
    if (!result.upstream) result.upstreamError = arch ? "Official Linux version check failed." : "Unsupported architecture.";
    known = files;
    return result;
  }

  function check() {
    if (pending) return pending;
    if (cached && Date.now() < nextCheck) return Promise.resolve(cached);
    // A fresh check invalidates the previous package bindings immediately,
    // including while waiting for GitHub or when it returns an error.
    known.clear();
    cached = null;
    const updater = getUpdater();
    const local = installed();
    if (!updater?.parse?.(local.tag)) {
      return Promise.resolve({ latest: null, upstream: null, releases: [], githubError: "Update information unavailable." });
    }
    pending = refresh(updater, local).then(result => {
      result.checkedAt = Date.now();
      cached = result;
      nextCheck = result.checkedAt + (result.githubError || result.upstreamError ? RETRY_MS : CHECK_AGAIN_MS);
      return result;
    }).finally(() => { pending = null; });
    return pending;
  }

  function resolve(tag) {
    const file = known.get(tag);
    if (!file) throw new Error(CHECK_FIRST);
    if (file.error) throw new Error(file.error);
    return { ...file };
  }

  async function open(tag = "") {
    if (tag !== "" && !known.has(tag)) throw new Error(CHECK_FIRST);
    await electron.shell.openExternal(tag ? RELEASES + "/tag/" + tag : RELEASES + "/latest");
  }

  return { installed, check, resolve, open };
}

module.exports = { createReleases };
