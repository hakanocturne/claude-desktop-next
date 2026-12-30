#!/usr/bin/env node
// The optional language pack is applied to an extracted ion-dist directory.
// Exercise the CLI on a small fixture, without a profile, electron or network.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { openIonDist } from "../lib/ion-dist.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const installer = join(root, "scripts/install-3p-locales.py");
const read = file => readFileSync(file, "utf8");
const roster = read(join(root, "scripts/desktop-locales.txt")).trim().split(/\s+/);
const stock = "en-US de-DE fr-FR ko-KR ja-JP es-419 es-ES it-IT hi-IN pt-BR id-ID".split(" ");
const added = roster.filter(code => !stock.includes(code));
const all = stock.concat(added);
assert.equal(new Set(roster).size, 36);
assert.equal(added.length, 25);

const scratch = mkdtempSync(join(tmpdir(), "cdb-locales-"));
const tree = join(scratch, "ion-dist");
const pack = join(scratch, "catalogs");
const assets = join(tree, "assets/v1");
const resolver = join(assets, "shared-hash.js");
const index = join(tree, "index.html");
const frame = join(tree, "frame-shell.html");
const groups = ["", "dynamic", "frame-shell"];
const pathFor = (base, group, code) => join(base, group, code + ".json");
const installed = (group, code) => pathFor(join(tree, "i18n"), group, code);

function run(failure, codes, strict = false) {
  const args = ["-I", installer, tree, "--catalogs", pack];
  if (codes) {
    const path = join(scratch, "roster.txt");
    writeFileSync(path, codes.join("\n") + "\n");
    args.push("--roster", path);
  }
  const result = spawnSync("python3", args, {
    encoding: "utf8", env: { ...process.env, CLAUDE_DESKTOP_STRICT_LOCALES: strict ? "1" : "0" }
  });
  assert.equal(result.status, failure ? 1 : 0, result.error?.message || result.stderr || result.stdout);
  if (failure) assert.match(result.stderr, failure);
}

function metadata(codes) {
  const hash = (group, code, width) => createHash("sha256").update(read(installed(group, code))).digest("hex").slice(0, width);
  const web = codes.slice(1).map(code => code + ":" + hash("", code, 12) + "." + hash("dynamic", code, 12));
  const frames = codes.slice(1).map(code => code + ":" + hash("frame-shell", code, 8));
  return {
    index: '<meta name="i18n-catalogs" data-i18n-catalogs="' + web.join(",") + '">',
    frame: '<meta name="frame-shell-i18n" data-shipped="' + codes.join(",") + '" data-catalogs="' + frames.join(",") + '">'
  };
}

function fixture() {
  mkdirSync(assets, { recursive: true });
  for (const group of groups) {
    mkdirSync(join(tree, "i18n", group), { recursive: true });
    mkdirSync(join(pack, group), { recursive: true });
    for (const code of all) {
      if (code === "en-US" && group !== "dynamic") continue;
      const file = stock.includes(code) ? installed(group, code) : pathFor(pack, group, code);
      // Omit one key in the new catalogs. The app can display its default English copy.
      const size = stock.includes(code) ? 20 : 19;
      const messages = Array.from({ length: size }, (_, i) => [group + i, code + " · " + i]);
      writeFileSync(file, JSON.stringify(Object.fromEntries(messages)));
    }
  }
  const original = metadata(stock);
  writeFileSync(index, original.index);
  writeFileSync(frame, original.frame);
  const labels = roster.concat("ig").map(code => JSON.stringify(code) + ':{name:"English label",localName:"Native label"}');
  writeFileSync(join(assets, "names.js"), "var names={" + labels.join(",") + "};");
  writeFileSync(join(assets, "preload.js"), "var decoy=" + JSON.stringify(stock) + ";");
  writeFileSync(resolver, "var A$=" + JSON.stringify(stock) + ";function $ok($e){return A$.includes($e)}");
}

// Fake only the Electron transport. The collector builds real snapshot files,
// which the Python CLI then reads without a working Electron or a .deb.
async function checkDownload() {
  const native = createRequire(import.meta.url);
  const helper = read(join(root, "scripts/fetch-3p-locales.js"));
  const output = join(scratch, "public");
  for (const sub of ["dynamic", "short", "frame"]) mkdirSync(join(output, sub), { recursive: true });
  const references = ["de-DE", "ja-JP", "ko-KR", "fr-FR", "pt-BR", "es-ES"];
  const published = added.concat("ig");
  const content = '{"test":"Überprüfung"}';
  const digest = createHash("sha256").update(content).digest("hex").slice(0, 12);
  const revisions = published.concat(references).map(lang => lang + ":" + digest + "." + digest).join(",");
  const metadata = '<meta name="i18n-catalogs" data-i18n-catalogs="' + revisions +
    '" data-i18n-cut="s/" data-i18n-released="' + published.join(",") + '">';
  async function simulate(html, expected) {
    let status;
    const calls = [];
    const app = {
      disableHardwareAcceleration() {}, whenReady: () => Promise.resolve(),
      quit() { status = 0; }, exit(code) { status = code; }
    };
    async function fetch(url, options) {
      assert.equal(options.credentials, "omit");
      assert.equal(options.redirect, "error");
      calls.push(url);
      if (url === "https://claude.ai/login") return new Response(html, { headers: { "content-type": "text/html" } });
      assert.match(url, /^https:\/\/claude\.ai\/i18n\/(?:s|frame-shell|dynamic)\/[a-zA-Z0-9-]+\.json(?:\?v=[0-9a-f]{12})?$/);
      if (calls.length === 2) return new Response("", { status: 503 });
      return new Response(content, { headers: { "content-type": "application/json" } });
    }
    let error;
    await runInNewContext(helper, {
      Buffer, AbortSignal, console: { log() {}, error(message) { error = message; } },
      require(name) {
        if (name === "./inputs.json") return { output, references, required: roster, upstream: stock };
        if (name === "electron") return { app, net: { fetch } };
        if (name === "node:timers/promises") return { setTimeout: async () => {} };
        return native(name);
      }
    });
    if (expected) {
      assert.equal(status, 1);
      assert.match(error, expected);
      assert.equal(calls.length, 1);
    } else {
      assert.equal(status, 0, error);
      assert.equal(calls.length, 2 + 3 * published.length + references.length, "one transient failure retried");
    }
  }
  await simulate(metadata.replace('cut="s/"', 'cut="../"'), /catalog path/);
  await simulate(metadata.replace("zh-Hant,", ""), /required languages/);
  await simulate(metadata);
  const args = ["-I", join(root, "scripts/fetch-3p-locales.py"), "--deb", "unused.deb", "--output", output];
  const verified = spawnSync("python3", args, { encoding: "utf8" });
  assert.equal(verified.status, 0, verified.stderr);
  assert.deepEqual(read(join(output, "languages.txt")).trim().split(/\s+/), roster.concat("ig"));
  writeFileSync(join(output, "short/ig.json"), "{}");
  const corrupt = spawnSync("python3", args, { encoding: "utf8" });
  assert.equal(corrupt.status, 1);
  assert.match(corrupt.stderr, /SHA-256 mismatch/);
  console.log("3P locales: public roster, isolated requests, retry and offline cache verification passed");
}

// The web service shortens most IDs to six characters. Colliding prefixes or
// multiple identical translations must never pick a message arbitrarily.
function checkMapping() {
  const work = join(scratch, "mapping");
  const dir = join(work, "i18n");
  const build = join(work, ".vite/build");
  const mapped = join(work, "mapped");
  const local = JSON.parse(read(join(root, "scripts/locales/zh-Hans.json")));
  const fallback = Object.keys(local.supplements)[0];
  const references = ["de-DE", "ja-JP", "ko-KR", "fr-FR", "pt-BR", "es-ES"];
  function write(folder, name, data) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, name + ".json"), JSON.stringify(data));
  }
  for (const lang of references) {
    write(dir, lang, {
      abcdef0123: "first", xyzzyx1111: "X", xyzzyx2222: "Y", longId: "long",
      renamed: lang, ambiguous: "many", [fallback]: "fallback", fullFrame: "frame"
    });
    write(join(work, "short"), lang, {
      abcdef: "first", xyzzyx: "other", longId: "long", match: lang, a: "many", b: "many"
    });
  }
  write(join(dir, "dynamic"), "ja-JP", { dyn: "message" });
  write(join(dir, "frame-shell"), "ja-JP", { fullFrame: "frame", longId: "long" });
  write(work, "manifest", { released: ["zh-Hans"] });
  write(join(work, "short"), "zh-Hans", {
    abcdef: "第一", xyzzyx: "错配", longId: "完整", match: "唯一", a: "不确定", b: "不唯一"
  });
  write(join(work, "frame"), "zh-Hans", { fullFrame: "窗口", retired: "旧" });
  write(join(work, "dynamic"), "zh-Hans", { dyn: "动态", retired: "旧" });
  mkdirSync(build, { recursive: true });
  const chunk = join(build, "index.chunk-fixture.js");
  const ids = Object.fromEntries(Object.keys(local.features.default).map(id => [id, "text"]));
  const source = 'var labels=' + JSON.stringify(ids) +
    ',d$={"de-DE":()=>Promise.resolve().then(()=>require("./index.chunk-de.js"))};' +
    'exports.gatedMessagesFor=lang=>d$[lang]?.();';
  writeFileSync(chunk, source);
  function prepare() {
    return spawnSync("python3", ["-I", join(root, "scripts/prepare-3p-catalogs.py"),
      "--source", work, "--output", mapped, work, work], { encoding: "utf8" });
  }
  const result = prepare();
  assert.equal(result.status, 0, result.stderr);
  const output = group => JSON.parse(read(pathFor(mapped, group, "zh-Hans")));
  assert.deepEqual(output(""), {
    abcdef0123: "第一", longId: "完整", renamed: "唯一", fullFrame: "窗口",
    [fallback]: local.supplements[fallback]
  });
  assert.deepEqual(output("frame-shell"), { fullFrame: "窗口", longId: "完整" });
  assert.deepEqual(output("dynamic"), { dyn: "动态" });
  const translated = read(chunk);
  const lookup = runInNewContext(translated, { exports: {} }, { timeout: 1000 });
  assert.deepEqual(JSON.parse(JSON.stringify(lookup("zh-Hans"))), local.features);
  assert.equal(lookup("en-US"), undefined);
  assert.equal(prepare().status, 0);
  assert.equal(read(chunk), translated);

  // A web release can drop a string while the packaged app still uses it.
  // Follow the official translation again as soon as its ID reappears.
  const supplements = new Map(added.map(lang => [lang,
    JSON.parse(read(join(root, "scripts/locales", lang + ".json"))).supplements
  ]));
  const localIds = new Set(Array.from(supplements.values()).flatMap(Object.keys));
  const desktop = Object.fromEntries(Array.from(localIds, id => [id, "Desktop " + id]));
  const [restored] = Object.keys(supplements.get("zh-Hant"));
  const publicIds = { fullFrame: "frame", [restored]: "new translation" };
  for (const lang of references) {
    write(dir, lang, { ...desktop, fullFrame: "frame" });
    write(join(work, "short"), lang, publicIds);
  }
  write(work, "manifest", { released: added });
  for (const lang of added) {
    write(join(work, "short"), lang, { ...publicIds, [restored]: lang + " official" });
    write(join(work, "frame"), lang, { fullFrame: lang + " frame" });
    write(join(work, "dynamic"), lang, { dyn: lang + " dynamic" });
  }
  const update = prepare();
  assert.equal(update.status, 0, update.stderr);
  for (const [lang, entries] of supplements) {
    assert.ok(Object.values(entries).every(v => typeof v === "string" && v.trim()), lang);
    assert.deepEqual(JSON.parse(read(pathFor(mapped, "", lang))), {
      ...entries, fullFrame: lang + " frame", [restored]: lang + " official"
    }, lang + " uses only its own supplements and prefers the current public catalogs");
  }
  console.log("3P locales: per-language supplements yield to updated public translations");

  writeFileSync(chunk, source.replace('"de-DE"', '"fr-FR"'));
  assert.match(prepare().stderr, /unexpected 3P feature language registry/);
  console.log("3P locales: short IDs, unambiguous matching and the Simplified Chinese loader passed");
}

// With an extracted release present, use its own language matcher and names.
// The same test runs against either supported minification of the picker.
function checkUpstream() {
  const bundle = openIonDist(process.env.CDB_INSTALL_TREE || join(root, "tmp/extract/usr/lib/claude-desktop"));
  if (!bundle) return;
  const files = bundle.list("assets/v1");
  function chunk(prefix) {
    const hits = files.filter(name => name.startsWith(prefix + "-") && name.endsWith(".js"));
    assert.equal(hits.length, 1, "missing or ambiguous " + prefix);
    return bundle.read("assets/v1/" + hits[0]).toString("utf8");
  }
  writeFileSync(resolver, chunk("shared-160"));
  const names = chunk("cebcee31a") + chunk("c12f1cf7e");
  writeFileSync(join(assets, "names.js"), names);
  run();
  const match = read(resolver).match(/var ([\w$]+)=\["en-US",[^;]+\];function [\w$]+\([\w$]+\)\{return \1\.includes\([\w$]+\)\}[\s\S]*?function ([\w$]+)\([\w$]+,[\w$]+=\1\)\{let [\w$]+=new Map;[^]*?return"en-US"\}/);
  assert.ok(match, "locale fallback helper moved");
  const resolveLanguage = runInNewContext(match[0] + ";" + match[2], {}, { timeout: 2000 });
  for (const code of roster) assert.equal(resolveLanguage([code]), code, "restore " + code);
  assert.equal(resolveLanguage(["zh-TW"]), "zh-Hant");
  assert.equal(resolveLanguage(["zh-CN"]), "zh-Hans");
  assert.equal(resolveLanguage(["es"]), "es-419");
  assert.equal(resolveLanguage(["zz-ZZ"]), "en-US");
  const menu = chunk("c49da61a8");
  assert.match(menu, /new Intl\.Collator\("en-US"\).*?\.compare\([\w$]+\.name,[\w$]+\.name\)/);
  const english = new Map(Array.from(names.matchAll(/[,\{]"?([a-zA-Z0-9-]+)"?:\{name:"([^"]+)",localName:/g), m => [m[1], m[2]]));
  const collator = new Intl.Collator("en-US");
  assert.deepEqual(all.slice().sort((a, b) => collator.compare(english.get(a), english.get(b))), roster);
  console.log("3P locales: upstream display order, saved choices and regional fallbacks passed");
}

try {
  await checkDownload();
  checkMapping();
  fixture();
  const pristine = read(resolver);
  function rejects(path, text, message) {
    const original = read(path);
    writeFileSync(path, text);
    run(message);
    assert.equal(read(path), text, "refused input was overwritten");
    writeFileSync(path, original);
  }
  rejects(resolver, "var drifted=true;", /membership predicate/);
  rejects(resolver, pristine + pristine, /found 2/);
  rejects(resolver, pristine.replace('"es-419"', '"es-MX"'), /unexpected language list/);
  rejects(join(assets, "names.js"), "", /missing picker labels/);
  rejects(index, read(index).replace("de-DE:", "de-DE:bad"), /fingerprints/);
  rejects(frame, read(frame).replace("data-catalogs", "old-attribute"), /data-catalogs/);
  const last = pathFor(pack, "dynamic", added.at(-1));
  rejects(last, '{"dynamic0":"test"}', /insufficient coverage/);
  rejects(last, '{"unknown":"test"}', /unknown message IDs/);
  rejects(last, '{"dynamic0":42}', /non-text translation/);
  run(/missing Desktop IDs \(1\): 19/, undefined, true);
  assert.equal(read(resolver), pristine, "failed preflight left the language list untouched");
  assert.throws(() => read(installed("", added[0])), { code: "ENOENT" });

  run();
  run();
  assert.equal(read(resolver), pristine.replace(JSON.stringify(stock), JSON.stringify(all)));
  assert.equal(read(join(assets, "preload.js")), "var decoy=" + JSON.stringify(stock) + ";");
  for (const group of groups) {
    for (const code of added) assert.equal(read(installed(group, code)), read(pathFor(pack, group, code)));
  }
  const expected = metadata(all);
  assert.equal(read(index), expected.index);
  assert.equal(read(frame), expected.frame);
  rejects(installed("", "zh-Hans"), "{}", /conflicting catalog/);
  console.log("3P locales: strict anchors, coverage checks, idempotence and all 75 catalogs passed");
  checkUpstream();

  // A newer published list can add languages but must keep the baseline.
  rmSync(tree, { recursive: true });
  fixture();
  run(/required locales removed: zh-Hant/, roster.filter(code => code !== "zh-Hant"));
  run(/duplicate locale/, roster.concat("en-US"));
  run(/invalid locale/, roster.concat("../invalid"));
  run(/missing picker labels/, roster.concat("xx"));
  const future = roster.concat("ig");
  run(/ig\.json/, future);
  for (const group of groups) writeFileSync(pathFor(pack, group, "ig"), read(pathFor(pack, group, "am")));
  run(null, future);
  run(null, future);
  assert.equal(read(resolver), pristine.replace(JSON.stringify(stock), JSON.stringify(all.concat("ig"))));
  const extended = metadata(all.concat("ig"));
  assert.equal(read(index), extended.index);
  assert.equal(read(frame), extended.frame);
  console.log("3P locales: complete additional rosters accepted; removals, missing packs and invalid IDs rejected");
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
