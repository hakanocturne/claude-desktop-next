#!/usr/bin/env node
// "Update available" must follow Next releases, and its
// click must open the latest Next release.
//
// WHY THIS EXISTS
// ---------------
// Upstream's Linux updater polls Anthropic's apt repo and shows "Update
// available" whenever that repo has a newer claude-desktop than
// app.getVersion(). Our users update from our own packages, which trail
// Anthropic's apt, so the button showed while nothing was installable; our
// patch releases (v3.1623.1-2) never showed, since app.getVersion() only knows
// 3.1623.1; and the click (the claude.ai SPA does window.open of
// https://code.claude.com/docs/<locale>/desktop-linux#update) led to
// Anthropic's apt instructions.
//
// patches/linux/fix_update_check_own_releases rewires the poll to
// js/update_check_own_releases.js: A the apt Packages fetcher returns our
// latest GitHub release tag, B the compare runs on (X.Y.Z, N) against the
// build-time stamp resources/cdb-release.json, C the updater init wraps
// shell.openExternal so the docs URL becomes the latest Next release.
//
// This harness runs the compiled patch against the v3.1623.3 shapes it targets
// (Dti, Sti, the fetcher pair and the cap helper, verbatim) and drives the
// PATCHED poll with a stubbed electron (net.fetch, app.getVersion,
// shell.openExternal), a stamp file and a recording NY.emulateState:
//
//   [1] apply on pristine, idempotent 2nd run, node --check
//   [2] remote v3.1623.1, installed v3.1623.1   -> idle (no apt fetch at all)
//   [3] remote v3.1623.1-2, installed v3.1623.1 -> available "3.1623.1-2"
//   [4] remote v3.1623.3, installed v3.1623.1-2 -> available; cap on X.Y.Z
//   [5] older / malformed / HTTP 403 / fetch throw / timeout -> no change
//   [6] no stamp -> installed from app.getVersion(), link to Next releases
//   [7] the docs URL opens the latest Next release; other URLs unchanged;
//       composes with fix_profile_url_routing's wrapper
//   [8] a fetcher that already targets our repo is refused (absorbed)
//   [9] the same on the v20.10192.0 spellings (bare arrows, real newlines)
//   [10] release history, package naming, source outages and local version discovery
//   [11] verified downloads, cancellation and no-clobber publication
//
// Exit codes follow the repo convention: 0 = PASS, 3 = SKIP, other = FAIL.

import { readFileSync, writeFileSync, mkdirSync, rmSync, accessSync, readdirSync, statSync, constants } from "node:fs";
import { spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..");
const SKIP_EXIT = 3;
const PATCH_BIN = join(repo, "patches", "linux", "fix_update_check_own_releases");
const PROFILE_PATCH_BIN = join(repo, "patches", "core", "fix_profile_url_routing");
const nodeRequire = createRequire(import.meta.url);

let pass = 0;
const failures = [];
function check(label, actual, expected) {
  if (actual === expected) {
    console.log(`  PASS ${label} -> ${actual}`);
    pass++;
  } else {
    console.log(`  FAIL ${label} -> got ${actual}, expected ${expected}`);
    failures.push(label);
  }
}

// Upstream shapes, copied verbatim from the v3.1623.3 bundle
// (index.chunk-DzV1Jbrw.js; identical shapes, other names, in v3.1623.0).
const DTI =
  "async function Dti(){xti(),oti(),await pti(),P.info(\"[updater] Linux: in-app updater off (updates via apt)\"),Q(\"desktop_update_disabled\",{reason:\"managed_by_package_manager\"}),Sti()}";
const STI =
  "function Sti(){let e=a.app.getVersion();Gd([\"focus\",\"unlock\",\"resume\"],(()=>{K().autoUpdate.disabled||Eti()}));let t=async()=>{if(setTimeout((()=>void t()),Gei),K().autoUpdate.disabled){NY.state.state!==\"idle\"&&NY.emulateState({state:\"idle\"});return}let n=await yti(FY());if(n!==null&&Ll.default.valid(n)&&Ll.default.gt(n,e)&&(e=n,Q(\"desktop_update_available\",{current_version:a.app.getVersion(),update_channel:kY(),target_version:n})),await Eti())return;let r=await wti(),{state:i}=NY;if(r===null||i.state===\"replaced\")return;let o=K().autoUpdate.dangerousMaxVersion,s=Ll.default.gt(r,a.app.getVersion())&&!(o&&a5t(r,o))?r:null;s!==(i.state===\"available\"?i.version:null)&&NY.emulateState(s===null?{state:\"idle\"}:{state:\"available\",version:s})};setTimeout((()=>void t()),Kei)}";
const FETCHER =
  "var Cti=`https://${jo}/claude-desktop/apt/stable`;function wti(){return bh(Tti().catch((()=>null)),5e3,null)}async function Tti(){let e=process.arch===\"arm64\"?\"arm64\":\"amd64\",t=await a.net.fetch(`${Cti}/dists/stable/main/binary-${e}/Packages`);if(!t.ok)return null;let n=null;for(let e of(await t.text()).split(`\\n\\n`)){if(!/^Package: claude-desktop$/m.test(e))continue;let t=Ll.default.valid(/^Version: (\\S+)$/m.exec(e)?.[1]);t!==null&&(n===null||Ll.default.gt(t,n))&&(n=t)}return n}";
const A5T =
  "function a5t(e,t){return Ll.default.valid(t)!==null&&!(Ll.default.valid(e)&&Ll.default.lte(e,t))}";
// The head of upstream's external-link opener (Uy), which the main view's
// window-open handler reaches for an https docs URL via J9: it looks
// a.shell.openExternal up at call time. Only its error branch is trimmed.
const UY = "var nzt=e=>e;function Uy(e,t){let n=nzt(e);a.shell.openExternal(n).catch((e=>{}))}";

// Stubs for what the pieces call. Nothing upstream-specific is invented: the
// telemetry/focus/startup helpers are no-ops, bh is upstream's timeout race
// (scaled 1/100 so the 5 s timeout costs 50 ms), Eti is the "binary replaced"
// probe reduced to the state check, NY records every emulateState.
const STUBS = [
  "var a=globalThis.__electron,Ll={default:globalThis.__semver},jo=\"downloads.claude.ai\",Kei=3e4,Gei=36e5;",
  "var __cfg={autoUpdate:{disabled:!1,dangerousMaxVersion:void 0}};function K(){return __cfg}",
  "var P={info(){}};function Gd(){}function Q(){}function kY(){return\"stable\"}function FY(){return null}async function yti(){return null}",
  "function xti(){}function oti(){}async function pti(){}",
  "async function Eti(){return NY.state.state===\"replaced\"}",
  "var NY={state:{state:\"idle\"},calls:[],emulateState(e){this.state=e,this.calls.push(e)}};",
  "function bh(e,t,n){return Promise.race([e,new Promise((r=>{let i=__realSetTimeout((()=>r(n)),t/100);i&&i.unref&&i.unref()}))])}",
].join("\n");
const FIXTURE = ['"use strict";', STUBS, A5T, STI, FETCHER, DTI, UY, ""].join("\n");

const API = "https://api.github.com/repos/hakanocturne/claude-desktop-next/releases/latest";
const RELEASES = "https://github.com/hakanocturne/claude-desktop-next/releases/latest";
const DOCS_DE = "https://code.claude.com/docs/de/desktop-linux#update";

// Minimal semver for the pieces' Ll.default.{valid,gt,lte} (prerelease-aware,
// as upstream's semver: 3.1623.1-2 < 3.1623.1).
const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const semver = {
  valid(v) {
    if (typeof v !== "string") return null;
    const m = SEMVER_RE.exec(v.trim());
    return m ? `${m[1]}.${m[2]}.${m[3]}${m[4] ? "-" + m[4] : ""}` : null;
  },
  cmp(x, y) {
    const a = SEMVER_RE.exec(x), b = SEMVER_RE.exec(y);
    for (let i = 1; i <= 3; i++) if (+a[i] !== +b[i]) return +a[i] > +b[i] ? 1 : -1;
    if (!a[4] && !b[4]) return 0;
    if (!a[4]) return 1;
    if (!b[4]) return -1;
    const pa = a[4].split("."), pb = b[4].split(".");
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      if (pa[i] === undefined) return -1;
      if (pb[i] === undefined) return 1;
      const na = /^\d+$/.test(pa[i]), nb = /^\d+$/.test(pb[i]);
      if (na && nb && +pa[i] !== +pb[i]) return +pa[i] > +pb[i] ? 1 : -1;
      if (na !== nb) return na ? -1 : 1;
      if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
    }
    return 0;
  },
  gt(x, y) {
    return semver.cmp(x, y) > 0;
  },
  lte(x, y) {
    return semver.cmp(x, y) <= 0;
  },
};

function runPatch(bin, file) {
  const r = spawnSync(bin, [file], { encoding: "utf8" });
  return { status: r.status, out: String(r.stdout || "") + String(r.stderr || "") };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const scratch = join(tmpdir(), `cdb-update-own-releases-${process.pid}`);
let ctxN = 0;

// Load the (patched) fixture with a stubbed electron. `remote` decides what
// net.fetch answers: a tag string, {status}, "throw", "hang", or a function.
function load(src, { appVersion = "3.1623.1", stamp, remote, cap, arch = "x64" } = {}) {
  const res = join(scratch, `res-${ctxN++}`);
  mkdirSync(res, { recursive: true });
  if (stamp !== undefined) {
    writeFileSync(join(res, "cdb-release.json"), typeof stamp === "string" ? stamp : JSON.stringify(stamp));
  }
  const diag = [];
  const fetches = [];
  const opened = [];
  const timers = [];
  const electron = {
    app: { getVersion: () => appVersion },
    net: {
      fetch: async (url, opts) => {
        fetches.push({ url, opts });
        const r = typeof ctl.remote === "function" ? ctl.remote(url) : ctl.remote;
        if (r === "throw") throw new Error("net::ERR_INTERNET_DISCONNECTED");
        if (r === "hang") return new Promise(() => {});
        if (r && typeof r === "object") {
          return { ok: false, status: r.status, json: async () => ({}), text: async () => "" };
        }
        return { ok: true, status: 200, json: async () => ({ tag_name: r }), text: async () => "" };
      },
    },
    shell: {
      openExternal: async (u) => {
        opened.push(u);
      },
    },
  };
  const ctl = { remote, diag, fetches, opened, electron };
  const sandbox = {
    __electron: electron,
    __semver: semver,
    __realSetTimeout: setTimeout,
    setTimeout: (fn, ms) => {
      timers.push({ fn, ms });
      return timers.length;
    },
    clearTimeout() {},
    Promise,
    JSON,
    Date,
    Math,
    console,
    require: (m) => (m === "electron" ? electron : nodeRequire(m)),
    process: {
      platform: "linux",
      arch,
      resourcesPath: res,
      env: { XDG_RUNTIME_DIR: res },
      getuid: () => 1000,
    },
    __cdbDiag: (s) => diag.push(s),
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  if (cap !== undefined) vm.runInContext(`__cfg.autoUpdate.dangerousMaxVersion=${JSON.stringify(cap)}`, sandbox);
  ctl.sandbox = sandbox;
  ctl.start = async () => {
    await vm.runInContext("Dti()", sandbox);
  };
  // Run the next scheduled poll and let it settle (bh's scaled timeout is 50 ms).
  ctl.poll = async () => {
    const t = timers.shift();
    if (!t) throw new Error("no poll scheduled");
    t.fn();
    await sleep(120);
  };
  ctl.calls = () => vm.runInContext("NY.calls", sandbox);
  ctl.state = () => vm.runInContext("NY.state", sandbox);
  ctl.click = async (url) => {
    vm.runInContext(`Uy(${JSON.stringify(url)})`, sandbox);
    await sleep(5);
  };
  ctl.updateLines = () => diag.filter((l) => l.startsWith("[cdb-update] "));
  return ctl;
}

try {
  mkdirSync(scratch, { recursive: true });
  try {
    accessSync(PATCH_BIN, constants.X_OK);
  } catch {
    console.log(
      "  SKIP patches/linux/fix_update_check_own_releases is not compiled " +
        "(run: make -C patches linux/fix_update_check_own_releases)"
    );
    console.log(`${pass} checks passed; everything SKIPPED`);
    process.exit(SKIP_EXIT);
  }

  console.log("\n[1] the compiled patch applies to the v3.1623.3 shapes, idempotently");
  const file = join(scratch, "index.js");
  writeFileSync(file, FIXTURE);
  const r1 = runPatch(PATCH_BIN, file);
  check("first run exits 0", r1.status, 0);
  check("no [FAIL] line", /\[FAIL\]/.test(r1.out), false);
  check("no 'already' on a pristine run", /\balready\b/i.test(r1.out), false);
  check("A applied", r1.out.includes("[OK] A: Tti now returns our latest release tag (electron=a, timeout wrapper wti)"), true);
  check("B applied", r1.out.includes("[OK] B: poll compare now asks __cdbUpdateOwn.isNewer (cap a5t on X.Y.Z)"), true);
  check("C applied", r1.out.includes("[OK] C: updater init now hooks the update link before starting the poll Sti"), true);
  const patched = readFileSync(file, "utf8");
  check("apt Packages fetch gone", patched.includes("/dists/stable/main/binary-"), false);
  check("fetcher body replaced", patched.includes("async function Tti(){return globalThis.__cdbUpdateOwn.latestTag(a)}"), true);
  check("5 s timeout wrapper kept", patched.includes("function wti(){return bh(Tti().catch((()=>null)),5e3,null)}"), true);
  check(
    "compare rewritten",
    patched.includes(
      "s=globalThis.__cdbUpdateOwn.isNewer(r,a.app.getVersion())&&!(o&&a5t(globalThis.__cdbUpdateOwn.xyz(r),o))?r:null;"
    ),
    true
  );
  check("upstream compare gone", patched.includes("Ll.default.gt(r,a.app.getVersion())"), false);
  check("hook call in Dti", patched.includes("globalThis.__cdbUpdateOwn.hookLinks(a),Sti()}"), true);
  check("helper defined once", patched.split("globalThis.__cdbUpdateOwn||=(").length - 1, 1);
  check("marker injected once", patched.split("__cdb_update_own_releases_v3__").length - 1, 1);
  let syntaxOk = true;
  try {
    execFileSync("node", ["--check", file], { stdio: "pipe" });
  } catch {
    syntaxOk = false;
  }
  check("patched fixture passes node --check", syntaxOk, true);
  const r2 = runPatch(PATCH_BIN, file);
  check("second run exits 0", r2.status, 0);
  check("second run: A already applied", r2.out.includes("[OK] A: fetcher already returns __cdbUpdateOwn.latestTag"), true);
  check("second run: B already applied", r2.out.includes("[OK] B: poll compare already asks __cdbUpdateOwn.isNewer"), true);
  check("second run: C already applied", r2.out.includes("[OK] C: updater init already hooks the update link"), true);
  check("second run leaves the file byte-identical", readFileSync(file, "utf8") === patched, true);

  console.log("\n[2] remote v3.1623.1, installed v3.1623.1 -> idle (Anthropic's apt is never asked)");
  {
    const c = load(patched, { stamp: { tag: "v3.1623.1", format: "pacman" }, remote: "v3.1623.1" });
    await c.start();
    await c.poll();
    check("one fetch", c.fetches.length, 1);
    check("...of our releases/latest", c.fetches[0].url, API);
    check("no state change", c.calls().length, 0);
    check("state idle", c.state().state, "idle");
    check("one [cdb-update] decision line", c.updateLines().length, 1);
    check("...saying up to date", (c.updateLines()[0] || "").includes("installed v3.1623.1 (cdb-release.json, format pacman), latest release v3.1623.1 -> up to date"), true);
    await c.poll();
    check("second identical poll: still one line", c.updateLines().length, 1);
  }

  console.log("\n[3] remote v3.1623.1-2, installed v3.1623.1 -> available 3.1623.1-2");
  {
    const c = load(patched, { stamp: { tag: "v3.1623.1", format: "deb" }, remote: "v3.1623.1-2" });
    await c.start();
    await c.poll();
    check("state available", c.state().state, "available");
    check("version without v", c.state().version, "3.1623.1-2");
    check("one emulateState", c.calls().length, 1);
    await c.poll();
    check("unchanged on the next poll", c.calls().length, 1);
    check("decision logged once", c.updateLines().filter((l) => l.includes("update available")).length, 1);
    c.remote = "v3.1623.1-1";
    await c.poll();
    check("remote -1 == installed: back to idle", c.state().state, "idle");
  }
  {
    const c = load(patched, { stamp: { tag: "v3.1623.1-1", format: "rpm" }, remote: "v3.1623.1" });
    await c.start();
    await c.poll();
    check("installed -1 vs remote without suffix: idle (N defaults to 1)", c.calls().length, 0);
  }

  console.log("\n[4] remote v3.1623.3, installed v3.1623.1-2 -> available; the cap compares X.Y.Z");
  {
    const c = load(patched, { stamp: { tag: "v3.1623.1-2", format: "nix" }, remote: "v3.1623.3" });
    await c.start();
    await c.poll();
    check("state available", c.state().state, "available");
    check("version", c.state().version, "3.1623.3");
  }
  {
    const c = load(patched, { stamp: { tag: "v3.1623.1", format: "pacman" }, remote: "v3.1623.1-2", cap: "3.1623.1" });
    await c.start();
    await c.poll();
    check("cap 3.1623.1, remote 3.1623.1-2: available (X.Y.Z within the cap)", c.state().state, "available");
  }
  {
    const c = load(patched, { stamp: { tag: "v3.1623.1", format: "pacman" }, remote: "v3.1623.3", cap: "3.1623.1" });
    await c.start();
    await c.poll();
    check("cap 3.1623.1, remote 3.1623.3: capped, stays idle", c.calls().length, 0);
  }
  {
    const c = load(patched, { stamp: { tag: "v3.1623.1", format: "pacman" }, remote: "v3.1623.3" });
    await c.start();
    vm.runInContext("__cfg.autoUpdate.disabled=!0", c.sandbox);
    await c.poll();
    check("autoUpdate.disabled: no fetch", c.fetches.length, 0);
    check("...and no available state", c.state().state, "idle");
  }
  {
    const c = load(patched, { remote: "v3.1623.3" });
    c.sandbox.process.env.CLAUDE_NEXT_DISABLE_UPDATE_CHECK = "1";
    await c.start();
    await c.poll();
    check("Next background checks disabled: no GitHub fetch", c.fetches.length, 0);
    check("no invented update", c.state().state, "idle");
  }

  console.log("\n[5] older / malformed / HTTP 403 / fetch throw / timeout -> no change, no throw");
  for (const [label, remote] of [
    ["older v3.1623.0", "v3.1623.0"],
    ["malformed 3.1623.3 (no v)", "3.1623.3"],
    ["malformed v3.1623.3-beta", "v3.1623.3-beta"],
    ["tag_name missing", undefined],
    ["HTTP 403", { status: 403 }],
    ["fetch throws", "throw"],
    ["timeout", "hang"],
  ]) {
    const c = load(patched, { stamp: { tag: "v3.1623.1", format: "pacman" }, remote });
    await c.start();
    let threw = false;
    try {
      await c.poll();
    } catch {
      threw = true;
    }
    check(`${label}: no throw`, threw, false);
    check(`${label}: no state change`, c.calls().length, 0);
  }
  {
    const c = load(patched, { stamp: { tag: "v3.1623.1", format: "pacman" }, remote: "v3.1623.3" });
    await c.start();
    await c.poll();
    check("available before the failures", c.state().state, "available");
    c.remote = { status: 403 };
    await c.poll();
    await c.poll();
    check("HTTP 403 keeps the available state", c.state().state, "available");
    check("...one failure line for two failing polls", c.updateLines().filter((l) => l.includes("check failed: HTTP 403")).length, 1);
  }

  console.log("\n[6] no stamp -> installed from app.getVersion(), link to Next releases");
  {
    const c = load(patched, { appVersion: "3.1623.1", remote: "v3.1623.1" });
    await c.start();
    await c.poll();
    check("same version: idle", c.calls().length, 0);
    check("logged as from app.getVersion()", (c.updateLines()[0] || "").includes("installed v3.1623.1 (app.getVersion(), format unknown)"), true);
    c.remote = "v3.1623.1-2";
    await c.poll();
    check("patch release: available", c.state().version, "3.1623.1-2");
    await c.click(DOCS_DE);
    check("click opens Next releases", c.opened[0], RELEASES);
  }
  for (const [label, stamp] of [
    ["malformed JSON stamp", "{not json"],
    ["stamp with a bad tag", { tag: "3.1623.1", format: "pacman" }],
  ]) {
    const c = load(patched, { appVersion: "3.1623.1", stamp, remote: "v3.1623.1-2" });
    await c.start();
    await c.poll();
    check(`${label}: falls back to app.getVersion() -> available`, c.state().version, "3.1623.1-2");
    await c.click(DOCS_DE);
    check(`${label}: link to Next releases`, c.opened[0], RELEASES);
  }
  {
    const c = load(patched, { stamp: { tag: "v3.1623.1", format: "flatpak" }, remote: "v3.1623.1-2" });
    await c.start();
    await c.poll();
    await c.click(DOCS_DE);
    check("unknown format keeps the tag but links to Next releases", c.opened[0], RELEASES);
    check("...and still compares against the stamp tag", c.state().version, "3.1623.1-2");
  }

  console.log("\n[7] the docs URL opens the latest Next release; other URLs pass through");
  const formats = JSON.parse(/var FORMATS = (\[[^\]]*\]);/.exec(readFileSync(join(repo, "js", "update_check_own_releases.js"), "utf8"))[1]);
  check("formats", formats.join(","), "pacman,deb,rpm,appimage,nix,gentoo");
  for (const format of formats) {
    const c = load(patched, { stamp: { tag: "v3.1623.1", format }, remote: "v3.1623.1-2" });
    await c.start();
    // Before any poll: the hook is installed by the updater init (sub-patch C).
    await c.click(DOCS_DE);
    check(`${format}: opens Next releases`, c.opened[0], RELEASES);
  }
  {
    const c = load(patched, { stamp: { tag: "v3.1623.1", format: "pacman" }, remote: "v3.1623.1-2" });
    await c.start();
    for (const u of [
      "https://code.claude.com/docs/en/desktop-linux#update",
      "https://code.claude.com/docs/zh-CN/desktop-linux#update",
      "https://code.claude.com/docs/desktop-linux#update",
    ]) {
      c.opened.length = 0;
      await c.click(u);
      check(`rewritten: ${u}`, c.opened[0], RELEASES);
    }
    for (const u of [
      "https://code.claude.com/docs/de/desktop-linux",
      "https://code.claude.com/docs/de/desktop-linux#install",
      "https://code.claude.com/docs/de/desktop-linux#update?x=1",
      "https://evil.example/docs/de/desktop-linux#update",
      "https://code.claude.com/docs/de/desktop-linux#update/../x",
      "https://claude.ai/settings",
    ]) {
      c.opened.length = 0;
      await c.click(u);
      check(`unchanged: ${u}`, c.opened[0], u);
    }
    const rewrites = c.updateLines().filter((l) => l.includes("update link "));
    check("one [cdb-update] line per rewrite", rewrites.length, 3);
    // A wrapper installed AFTER ours (another patch, or upstream's hidden
    // launch) still sees the rewritten URL or passes the docs URL on to ours.
    const inner = c.electron.shell.openExternal;
    const seen = [];
    c.electron.shell.openExternal = function (u, o) {
      seen.push(u);
      return inner.call(this, u, o);
    };
    c.opened.length = 0;
    await c.click(DOCS_DE);
    check("outer wrapper sees the docs URL", seen[0], DOCS_DE);
    check("...and ours still rewrites it", c.opened[0], RELEASES);
    await c.poll();
    c.opened.length = 0;
    await c.click(DOCS_DE);
    check("poll does not wrap a second time (one rewrite line per click)", c.updateLines().filter((l) => l.includes("update link ")).length, 5);
  }
  let profileMissing = false;
  try {
    accessSync(PROFILE_PATCH_BIN, constants.X_OK);
  } catch {
    profileMissing = true;
    console.log("  SKIP patches/core/fix_profile_url_routing is not compiled");
  }
  if (!profileMissing) {
    const both = join(scratch, "index-both.js");
    writeFileSync(both, patched);
    const rp = runPatch(PROFILE_PATCH_BIN, both);
    check("fix_profile_url_routing applies on top", rp.status, 0);
    const src = readFileSync(both, "utf8");
    const c = load(src, { stamp: { tag: "v3.1623.1", format: "appimage" }, remote: "v3.1623.1-2" });
    check("profile wrapper installed at load", c.diag.some((l) => l.includes("[claude-profile-route] shell.openExternal hooked")), true);
    await c.start();
    await c.click(DOCS_DE);
    check("combined: docs URL -> Next releases", c.opened[0], RELEASES);
    const r3 = runPatch(PATCH_BIN, both);
    check("ours still idempotent on the combined output", r3.status, 0);
    check("combined output byte-identical after our re-run", readFileSync(both, "utf8") === src, true);
  }

  console.log("\n[8] a fetcher that already targets our repo is refused (absorbed)");
  {
    const absorbed = join(scratch, "index-absorbed.js");
    const abs = FIXTURE.replace(
      "var Cti=`https://${jo}/claude-desktop/apt/stable`;",
      "var Cti=`https://api.github.com/repos/hakanocturne/claude-desktop-next/releases/latest`;"
    ).replace("`${Cti}/dists/stable/main/binary-${e}/Packages`", "Cti");
    check("absorbed fixture differs", abs !== FIXTURE, true);
    writeFileSync(absorbed, abs);
    const r = runPatch(PATCH_BIN, absorbed);
    check("exit 1", r.status, 1);
    check("names the absorption", r.out.includes("this patch is absorbed: remove it (Rule 4)"), true);
    check("file left untouched", readFileSync(absorbed, "utf8") === abs, true);
  }
  {
    const gone = join(scratch, "index-gone.js");
    const g = FIXTURE.replace("Ll.default.gt(r,a.app.getVersion())", "Ll.default.gte(r,a.app.getVersion())");
    writeFileSync(gone, g);
    const r = runPatch(PATCH_BIN, gone);
    check("changed compare shape: exit 1", r.status, 1);
    check("...with a [FAIL] line", /\[FAIL\] B:/.test(r.out), true);
  }

  console.log("\n[9] the v20.10192.0 spellings: bare single arrows, the fetcher's record separator as two real newlines");
  {
    // v20.10192.0 (verbatim shapes, names of this fixture): `.catch(()=>null)`
    // without the extra parentheses, `.split(`<LF><LF>`)` instead of
    // `.split(`\n\n`)`, and the init's telemetry as `PROBE().then(e=>Q(...))`
    // followed by `TICK(),await WAIT(),POLL()` (the v4.16336.0 tail).
    const FETCHER_V20 = FETCHER.replace(".catch((()=>null))", ".catch(()=>null)").replace(".split(`\\n\\n`)", ".split(`\n\n`)");
    const DTI_V20 = DTI.replace(
      'Q("desktop_update_disabled",{reason:"managed_by_package_manager"}),Sti()}',
      'aps().then(e=>Q("desktop_update_disabled",{reason:"managed_by_package_manager",apt_source:e})),tick(),await wait(),Sti()}'
    );
    const V20 = ['"use strict";', STUBS, "async function aps(){return\"none\"}function tick(){}async function wait(){}", A5T, STI, FETCHER_V20, DTI_V20, UY, ""].join("\n");
    check("v20 fixture: fetcher rewritten to the new spellings", FETCHER_V20 !== FETCHER && FETCHER_V20.includes(".split(`\n\n`)") && FETCHER_V20.includes(".catch(()=>null),5e3"), true);
    check("v20 fixture: init rewritten", DTI_V20 !== DTI, true);
    const f20 = join(scratch, "index-v20.js");
    writeFileSync(f20, V20);
    const a = runPatch(PATCH_BIN, f20);
    check("v20: first run exits 0", a.status, 0);
    check("v20: A, B and C applied", ["[OK] A: Tti now returns", "[OK] B: poll compare now asks", "[OK] C: updater init now hooks the update link before starting the poll Sti"].every((x) => a.out.includes(x)), true);
    const p20 = readFileSync(f20, "utf8");
    check("v20: apt Packages fetch gone", p20.includes("/dists/stable/main/binary-"), false);
    check("v20: 5 s timeout wrapper kept", p20.includes("function wti(){return bh(Tti().catch(()=>null),5e3,null)}"), true);
    check("v20: hook call right before the poll", p20.includes("tick(),await wait(),globalThis.__cdbUpdateOwn.hookLinks(a),Sti()}"), true);
    let ok20 = true;
    try {
      execFileSync("node", ["--check", f20], { stdio: "pipe" });
    } catch {
      ok20 = false;
    }
    check("v20: patched fixture passes node --check", ok20, true);
    const b = runPatch(PATCH_BIN, f20);
    check("v20: second run exits 0, byte-identical", [b.status, readFileSync(f20, "utf8") === p20, /already/.test(b.out)].join(), "0,true,true");
    const c = load(p20, { stamp: { tag: "v3.1623.1", format: "deb" }, remote: "v3.1623.1-2" });
    await c.start();
    await c.poll();
    check("v20: asks our releases/latest", (c.fetches[0] || {}).url, API);
    check("v20: remote -2 over installed -1 -> available 3.1623.1-2", `${c.state().state} ${c.state().version}`, "available 3.1623.1-2");
  }

  console.log("\n[10] maintenance: explicit checks and package selection");
  {
    const { createReleases } = nodeRequire(join(repo, "js/maintenance/releases.js"));
    const historyUrl = API.replace("/latest", "?per_page=20");
    const base = RELEASES.replace("/latest", "");
    const apt = "https://downloads.claude.ai/claude-desktop/apt/stable/dists/stable/main/binary-";
    const digest = "ab".repeat(32);
    const tag = "v20.10192.1";
    const name = "claude-desktop-next-20.10192.1-1-x86_64.pkg.tar.zst";
    const manifest = { name: "SHA256SUMS", state: "uploaded", size: 1500 };
    function release(tag_name, filename = name) {
      return {
        tag_name, draft: false, prerelease: false, published_at: "2026-12-30T23:00:00Z", body: "Release notes",
        assets: [manifest, { name: filename, size: 1234, state: "uploaded", digest: "sha256:" + digest,
          browser_download_url: "https://example.invalid/ignored" }]
      };
    }
    const current = release(tag);
    const rollback = release("v20.3155.2-3", "claude-desktop-next-20.3155.2-3-x86_64.pkg.tar.zst");
    const old = release("v20.10192.0", "claude-desktop-next-20.10192.0-1-x86_64.pkg.tar.zst");
    old.assets[1].digest = null;
    const recent = [current, rollback, old, { ...release("v30.0.0"), draft: true },
      { ...release("v30.0.1"), prerelease: true }, release("v30.0.2/other"), release("v30.0.3-0"),
      release("v9007199254740992.0.0"), release("30.0.4"), release("v30.0.5\n")];
    const packages = [
      "Package: claude-desktop\nVersion: 20.999.1\nArchitecture: amd64",
      "Package: claude-desktop\nVersion: 20.10192.2-1\nArchitecture: amd64",
      "Package: other\nVersion: 90.0.0\nArchitecture: amd64",
      "Package: claude-desktop\nVersion: 21.1.2\nArchitecture: arm64"
    ].join("\n\n").replaceAll("\n", "\r\n");
    const denied = async operation => {
      try { await operation(); return false; } catch { return true; }
    };
    function setup({ format = "pacman", arch, remote = current, history = recent, aptText = packages } = {}) {
      const fixture = load(patched, { appVersion: "20.10192.1", stamp: { tag: tag + "-2", format }, arch });
      fixture.electron.net.fetch = async (url, opts) => {
        fixture.fetches.push({ url, opts });
        if (url === API) return new Response(JSON.stringify(remote));
        if (url === historyUrl) return history ? new Response(JSON.stringify(history)) : new Response(null, { status: 403 });
        if (url === apt + (arch === "arm64" ? "arm64" : "amd64") + "/Packages" && aptText) return new Response(aptText);
        throw new Error("unexpected request");
      };
      const manager = createReleases({ electron: fixture.electron, getUpdater: () => fixture.sandbox.__cdbUpdateOwn });
      return { manager, fixture };
    }
    const { manager, fixture } = setup();
    check("installed revision from the stamp", manager.installed().tag, tag + "-2");
    check("installed is offline", fixture.fetches.length, 0);
    check("no download before an explicit check", await denied(() => manager.resolve(tag)), true);
    const [result, same] = await Promise.all([manager.check(), manager.check()]);
    check("concurrent requests share results", same === result && await manager.check() === result, true);
    check("three metadata endpoints for the whole check", fixture.fetches.length, 3);
    check("no credentials or redirects", fixture.fetches.every(({ opts }) => opts.credentials === "omit" && opts.redirect === "error" && opts.signal), true);
    check("stable releases only, latest deduplicated", result.releases.map(r => r.tag).join(), [tag, rollback.tag_name, old.tag_name].join());
    check("official highest numeric version on this architecture", result.upstream, "20.10192.2");
    check("GitHub Latest is independent of APT", result.latest, tag);
    check("an installed -2 is newer than -1", result.releases[0].relation, "older");
    check("revision 1 in the filename", result.releases[0].asset.name, name);
    check("fixed repo URL ignores server link", manager.resolve(tag).url, base + "/download/" + tag + "/" + name);
    check("digest and checksum list use the selected tag", [manager.resolve(rollback.tag_name).digest, manager.resolve(rollback.tag_name).checksumURL].join(),
      [digest, base + "/download/" + rollback.tag_name + "/SHA256SUMS"].join());
    check("no unchecked download", !result.releases[2].asset && await denied(() => manager.resolve(old.tag_name)), true);
    check("no arbitrary URL or unlisted tag", await denied(() => manager.open("https://example.invalid/")) && await denied(() => manager.open("v9.9.9")), true);
    await manager.open(rollback.tag_name);
    check("open only the validated GitHub release", fixture.opened.join(), base + "/tag/" + rollback.tag_name);
    // All eight installable assets from v20.10192.1 share a release with
    // two archives, PKGBUILD, checksums, sidecars and packaging metadata.
    const packagesV20 = [
      ["pacman", "x64", name],
      ["pacman", "arm64", "claude-desktop-next-20.10192.1-1-aarch64.pkg.tar.zst"],
      ["deb", "x64", "claude-desktop-next_20.10192.1-1_amd64.deb"],
      ["deb", "arm64", "claude-desktop-next_20.10192.1-1_arm64.deb"],
      ["rpm", "x64", "claude-desktop-next-20.10192.1-1.x86_64.rpm"],
      ["rpm", "arm64", "claude-desktop-next-20.10192.1-1.aarch64.rpm"],
      ["appimage", "x64", "Claude_Desktop_Next-20.10192.1-1-x86_64.AppImage"],
      ["appimage", "arm64", "Claude_Desktop_Next-20.10192.1-1-aarch64.AppImage"]
    ];
    const remote = { ...current, assets: [manifest, ...packagesV20.map(([, , filename]) => release(tag, filename).assets[1])] };
    for (const [format, arch, filename] of packagesV20) {
      const one = setup({ format, arch, remote, history: [] }).manager;
      const found = await one.check();
      check(format + " selects the matching architecture", one.resolve(tag).name, filename);
      check(format + " uses the matching APT index", found.upstream, arch === "arm64" ? "21.1.2" : "20.10192.2");
    }
    for (const options of [{ arch: "arm64" }, { format: "nix" }, { format: "other" },
      { remote: { ...current, assets: [current.assets[1]] } },
      { remote: { ...current, assets: [...current.assets, current.assets[1]] } }]) {
      const one = setup({ ...options, history: [] }).manager;
      const found = await one.check();
      check("missing or ambiguous package/manifest refused", !found.releases[0].asset && await denied(() => one.resolve(tag)), true);
    }
    const noApt = await setup({ aptText: null }).manager.check();
    check("APT outage keeps GitHub results", !!noApt.upstreamError && noApt.latest, tag);
    const noGithub = await setup({ remote: null, history: null }).manager.check();
    check("GitHub outage keeps APT results", !!noGithub.githubError && noGithub.upstream, "20.10192.2");
    const delayed = createReleases({ electron: fixture.electron, getUpdater: () => null });
    check("offline version while awaiting the updater", delayed.installed().tag, tag);

    const savedNow = Date.now;
    try {
      let now = result.checkedAt;
      Date.now = () => now;
      const request = fixture.electron.net.fetch;
      fixture.electron.net.fetch = (url, opts) => url.includes("api.github.com")
        ? new Response(null, { status: 503 }) : request(url, opts);
      now += 179999;
      check("successful results retain the original timestamp for three minutes", await manager.check() === result, true);
      now++;
      const refreshing = manager.check();
      check("refresh invalidates the old download immediately", await denied(() => manager.resolve(tag)), true);
      const partial = await refreshing;
      check("partial check records its completion time", partial.checkedAt, now);
      check("failed GitHub check never leaves stale digests", !!partial.githubError && await denied(() => manager.resolve(tag)), true);
      fixture.electron.net.fetch = request;
      now += 19999;
      check("partial outage has a short cooldown", await manager.check() === partial, true);
      now++;
      check("a retry restores release bindings", (await manager.check()).latest === tag && manager.resolve(tag).digest === digest, true);
    } finally {
      Date.now = savedNow;
    }

    console.log("\n[11] verified downloads through Electron's request interface");
    const { createDownloads } = nodeRequire(join(repo, "js/maintenance/downloads.js"));
    const bytes = Buffer.from("package fixture");
    const sha = createHash("sha256").update(bytes).digest("hex");
    const newer = tag + "-3";
    const installed = tag + "-2";
    function deb(releaseTag, revision) {
      const row = release(releaseTag, "claude-desktop-next_20.10192.1-" + revision + "_amd64.deb");
      Object.assign(row.assets[1], { size: bytes.length, digest: "sha256:" + sha });
      return row;
    }
    const versions = setup({ format: "deb", remote: deb(newer, 3), history: [deb(installed, 2), deb(tag, 1)] }).manager;
    await versions.check();
    const files = [tag, installed, newer].map(versions.resolve);
    check("install commands use the relation calculated by the release resolver",
      files.map(file => file.relation).join(), "older,current,newer");

    let directory = 0;
    function downloadFixture(options = {}) {
      const folder = join(scratch, "downloads-" + directory++);
      mkdirSync(folder);
      const requests = [], revealed = [], followed = [];
      const app = new EventEmitter();
      const net = { request(opts) {
        requests.push(opts);
        const file = files.find(entry => entry.url === opts.url || entry.checksumURL === opts.url);
        if (!file) throw new Error("unexpected download request");
        const request = new EventEmitter();
        request.abort = () => request.emit("close");
        function deliver() {
          const body = new PassThrough();
          body.statusCode = 200;
          body.once("close", () => request.emit("close"));
          request.emit("response", body);
          if (opts.url === file.checksumURL) {
            const line = sha + "  " + file.name + "\n";
            body.end(options.manifest ? options.manifest(line) : line);
          } else {
            if (options.race) writeFileSync(join(folder, file.name), "another file");
            const data = options.payload || bytes;
            body.write(data.subarray(0, 4));
            if (!options.pause) body.end(data.subarray(4));
          }
        }
        request.followRedirect = () => { followed.push(opts.url); deliver(); };
        request.end = () => request.emit("redirect", 302, "GET", options.location || "https://release-assets.githubusercontent.com/test");
        return request;
      } };
      const downloads = createDownloads({
        electron: { app, net, shell: { showItemInFolder(file) { revealed.push(file); } } },
        resolve: versions.resolve,
        chooseFolder: async () => options.dismiss ? null : folder
      });
      async function waitFor(phase) {
        const end = Date.now() + 5000;
        while (Date.now() < end) {
          const status = downloads.status();
          if (status?.phase === phase && (phase !== "receiving" || status.received > 0)) return status;
          if (["error", "ready", "cancelled"].includes(status?.phase)) break;
          await sleep(5);
        }
        throw new Error("expected " + phase + ", got " + JSON.stringify(downloads.status()));
      }
      return { app, downloads, requests, followed, revealed, folder, waitFor };
    }

    const good = downloadFixture();
    for (const [i, flag] of ["--allow-downgrades ", "--reinstall ", ""].entries()) {
      const file = files[i];
      const started = await good.downloads.start(file.tag);
      const done = await good.waitFor("ready");
      check(file.relation + ": complete bytes and digest", done.id === started.id && done.received === bytes.length &&
        done.digest === sha && readFileSync(join(good.folder, file.name)).equals(bytes), true);
      check(file.relation + ": install in the selected folder", done.command, "sudo apt install " + flag + "./" + file.name);
      check("native destination stays in the main process", JSON.stringify(done).includes(good.folder), false);
    }
    check("checksums fetched before each package", good.requests.map(o => o.url).join(), files.flatMap(f => [f.checksumURL, f.url]).join());
    check("credential-free GET and explicit CDN redirects", good.requests.every(r => r.method === "GET" &&
      r.redirect === "manual" && r.credentials === "omit") && good.followed.length === 6, true);
    const ready = good.downloads.status();
    await good.downloads.reveal(ready.id);
    const local = join(good.folder, ready.name);
    check("reveal the verified package", good.revealed.join(), local);
    const inode = statSync(local).ino;
    await good.downloads.start(newer);
    const reused = await good.waitFor("ready");
    check("reuse an identical package after checking the manifest", good.requests.length === 7 && statSync(local).ino === inode, true);
    const foreign = Buffer.alloc(bytes.length, 9);
    writeFileSync(local, foreign);
    check("reveal notices a same-size replacement", await denied(() => good.downloads.reveal(reused.id)) &&
      good.revealed.length === 1 && good.downloads.status().command === null, true);
    await good.downloads.start(newer);
    const conflict = await good.waitFor("error");
    check("an existing file of the same size is preserved", /already exists/.test(conflict.error) && readFileSync(local).equals(foreign), true);
    const race = downloadFixture({ race: true });
    await race.downloads.start(tag);
    await race.waitFor("error");
    check("a file created during download wins the race", readFileSync(join(race.folder, files[0].name), "utf8"), "another file");
    check("link failure leaves no partial directory", readdirSync(race.folder).length, 1);

    for (const [label, options, count] of [
      ["wrong hash with correct size", { payload: foreign }, 2],
      ["truncated", { payload: bytes.subarray(0, 5) }, 2],
      ["oversized", { payload: Buffer.concat([bytes, bytes]) }, 2],
      ["wrong manifest hash", { manifest: line => line.replace(sha, digest) }, 1],
      ["duplicate manifest row", { manifest: line => line + line }, 1],
      ["wrong manifest filename", { manifest: line => line.replace("amd64", "arm64") }, 1]
    ]) {
      const bad = downloadFixture(options);
      await bad.downloads.start(tag);
      const status = await bad.waitFor("error");
      check(label + ": reject and clean up", /SHA-256/.test(status.error) && status.command === null && status.digest === null &&
        bad.requests.length === count && !readdirSync(bad.folder).length, true);
    }
    for (const location of ["http://objects.githubusercontent.com/a", "https://objects.githubusercontent.com.example.invalid/b",
      "https://user@release-assets.githubusercontent.com/c", "https://objects.githubusercontent.com:9443/d", "file:///tmp/e"]) {
      const bad = downloadFixture({ location });
      await bad.downloads.start(tag);
      await bad.waitFor("error");
      check("reject unsafe redirect " + location, bad.followed.length === 0 && !readdirSync(bad.folder).length, true);
    }
    const controls = { pause: true };
    const switching = downloadFixture(controls);
    await switching.downloads.start(tag);
    const first = await switching.waitFor("receiving");
    check("a second version cannot displace an active job", await denied(() => switching.downloads.start(newer)), true);
    switching.downloads.cancel(first.id);
    await switching.waitFor("cancelled");
    check("cancellation removes partial bytes", readdirSync(switching.folder).length, 0);
    controls.pause = false;
    const retry = await switching.downloads.start(newer);
    switching.downloads.cancel(first.id);
    const complete = await switching.waitFor("ready");
    check("late cancellation cannot cancel a different version", complete.id === retry.id && complete.tag === newer, true);
    check("a stale job cannot reveal another version", await denied(() => switching.downloads.reveal(first.id)), true);
    controls.dismiss = true;
    check("dismissing the folder picker retains the previous download", (await switching.downloads.start(tag)).id, retry.id);
    const closing = downloadFixture();
    const picking = closing.downloads.start(tag);
    closing.app.emit("will-quit");
    check("quit while choosing never starts a download", await picking === null && !closing.requests.length, true);
  }

  console.log("");
  if (failures.length) {
    console.log(`${failures.length} CHECK(S) FAILED: ${failures.join(", ")}`);
    process.exit(1);
  }
  console.log("ALL " + pass + " CHECKS PASSED");
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
