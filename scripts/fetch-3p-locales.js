"use strict";

// Main process of a disposable, headless Electron app. Never load the desktop
// application or navigate a renderer. Only public translation endpoints are used.
const { app, net } = require("electron");
const { createHash } = require("node:crypto");
const { writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { output, required, upstream, references } = require("./inputs.json");

const code = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const revision = /^[0-9a-f]{12}\.[0-9a-f]{12}$/;
const origin = "https://claude.ai";
const sha256 = data => createHash("sha256").update(data).digest("hex");

async function download(path, type, expected) {
  for (let attempt = 1; ; attempt++) {
    let response;
    try {
      response = await net.fetch(origin + path, {
        credentials: "omit", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(40000)
      });
      if (!response.ok) throw Error("HTTP " + response.status);
      if (response.headers.get("content-type")?.split(";")[0] !== type) throw Error("unexpected content type");
      const data = Buffer.from(await response.arrayBuffer());
      // A CDN edge can still serve the previous revision just after a release.
      if (expected && !sha256(data).startsWith(expected)) throw Error("catalog revision mismatch");
      return data;
    } catch (error) {
      const status = response?.status;
      const permanent = status >= 400 && status < 500 && status !== 408 && status !== 429;
      if (attempt === 3 || permanent) throw Error(path + ": " + error.message);
      await delay(1000 * attempt);
    }
  }
}

async function discover() {
  const html = (await download("/login", "text/html")).toString("utf8");
  const tags = html.match(/<meta\s+name="i18n-catalogs"[^>]*>/g) || [];
  if (tags.length !== 1) throw Error("expected one public i18n-catalogs index");
  function field(name) {
    const match = tags[0].match(new RegExp(' data-i18n-' + name + '="([^"]+)"'));
    if (!match) throw Error("missing public i18n field: " + name);
    return match[1];
  }
  if (field("cut") !== "s/") throw Error("public catalog path changed");
  const revisions = {};
  for (const entry of field("catalogs").split(",")) {
    const [lang, version, ...rest] = entry.split(":");
    if (!code.test(lang) || !revision.test(version) || rest.length || Object.hasOwn(revisions, lang)) {
      throw Error("invalid public catalog revision");
    }
    revisions[lang] = version;
  }
  const released = field("released").split(",");
  if (new Set(released).size !== released.length || released.some(lang => !code.test(lang) || upstream.includes(lang))) {
    throw Error("invalid public language list");
  }
  const removed = required.filter(lang => !upstream.includes(lang) && !released.includes(lang));
  if (removed.length) throw Error("required languages no longer offered: " + removed.join(", "));
  const wanted = {};
  for (const lang of [...released, ...references]) {
    if (!Object.hasOwn(revisions, lang)) throw Error("missing public catalog revision for " + lang);
    wanted[lang] = revisions[lang];
  }
  return { released, revisions: wanted };
}

async function collect() {
  const { released, revisions } = await discover();
  const languages = required.concat(released.filter(lang => !required.includes(lang)));
  const files = {};
  function save(name, data) {
    writeFileSync(join(output, name), data, { flag: "wx" });
    files[name] = sha256(data);
  }
  save("languages.txt", languages.join("\n") + "\n");
  const queue = [];
  for (const [lang, value] of Object.entries(revisions)) {
    const [main, dynamic] = value.split(".");
    const name = lang + ".json";
    queue.push(["short/" + name, "/i18n/s/" + name + "?v=" + main, main]);
    if (released.includes(lang)) {
      queue.push(["dynamic/" + name, "/i18n/dynamic/" + name + "?v=" + dynamic, dynamic]);
      // The public login document has no revision for the standalone frame.
      queue.push(["frame/" + name, "/i18n/frame-shell/" + name]);
    }
  }
  console.log("[3p-locales] Fetching " + queue.length + " catalogs for " + released.length + " additional languages");
  async function worker() {
    while (queue.length) {
      const [file, url, version] = queue.shift();
      const data = await download(url, "application/json", version);
      let messages;
      try { messages = JSON.parse(data); } catch { throw Error("invalid JSON in " + file); }
      if (!messages || Array.isArray(messages) || typeof messages !== "object" || !Object.keys(messages).length ||
          !Object.values(messages).every(value => typeof value === "string")) {
        throw Error("invalid message map in " + file);
      }
      save(file, data);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  const ordered = Object.fromEntries(Object.keys(files).sort().map(name => [name, files[name]]));
  writeFileSync(join(output, "manifest.json"), JSON.stringify({ schema: 1, released, revisions, files: ordered }, null, 2) + "\n");
}

app.disableHardwareAcceleration();
app.whenReady().then(collect).then(() => app.quit(), error => {
  console.error("[3p-locales] " + error.message);
  app.exit(1);
});
