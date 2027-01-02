"use strict";

const { readFile } = require("node:fs/promises");
const { join } = require("node:path");
const { pathToFileURL } = require("node:url");

// The bundled Electron cannot load ASAR entries through its default file
// handler in these partitions. Keep each page's three resources private.
function localPage(directory, name, partitionName, { allowFrames = false } = {}) {
  const resources = new Map();
  for (const [suffix, type] of [[".html", "text/html"], [".css", "text/css"], ["_page.js", "text/javascript"]]) {
    const file = join(directory, name + suffix);
    resources.set(pathToFileURL(file).href, { file, type });
  }
  const file = join(directory, name + ".html");
  let partition;

  async function serve(request) {
    // Only the exact, precomputed URL selects a file. Never resolve a request
    // path against the app directory or fall through to the host filesystem.
    const asset = resources.get(request.url);
    if (!asset || request.method !== "GET") return new Response(null, { status: 404 });
    try {
      return new Response(await readFile(asset.file), {
        headers: { "Content-Type": asset.type + "; charset=utf-8", "X-Content-Type-Options": "nosniff" }
      });
    } catch {
      return new Response(null, { status: 500 });
    }
  }

  function getSession(session) {
    if (partition) return partition;
    const isolated = session.fromPartition(partitionName, { cache: false });
    isolated.setPermissionCheckHandler(() => false);
    isolated.setPermissionRequestHandler((_wc, _permission, answer) => answer(false));
    isolated.on("will-download", event => event.preventDefault());
    isolated.webRequest.onBeforeRequest((request, next) => {
      const frame = allowFrames && request.resourceType === "image" && request.url.startsWith("data:image/jpeg;base64,");
      next({ cancel: !frame && !resources.has(request.url) });
    });
    isolated.protocol.handle("file", serve);
    partition = isolated;
    return partition;
  }

  return { file, url: pathToFileURL(file).href, getSession };
}

module.exports = { localPage };
