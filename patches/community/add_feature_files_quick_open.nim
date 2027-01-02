# @patch-target: app.asar.contents/.vite/build/index.js
# @patch-type: nim
#
# Files quick open - main-process half. Two sub-patches:
#   A) injects js/files_quick_open_main.js with the page module
#      (js/files_quick_open_page.js) embedded, at the head of the bundle;
#   B) supplies a per-worker argument list at the shared utilityProcess.fork
#      site. The original env options, including an explicit opts.env(), stay
#      intact. The defaults for a new worker are still [] and Electron's own
#      environment. Never copy the live main-process env into this host, which
#      also starts unrelated utilities.
#
# add_feature_transcript_limits.nim runs after this file and requires B.
# Each consumer checks its own buildName/fileName pair in the main bundle.
#
# Break risk: VERY LOW for A (stable head-of-bundle anchor, no regex on minified
# code); LOW for B (minified identifiers are wildcards, string quotes are a
# ["`] class; the anchor is the serviceName+stdio option shape and must match
# exactly once - see
# baseline/FILES_QUICK_OPEN_ANCHORS.md for the grep recipe). The page half keys
# off remote claude.ai DOM and fiber props and degrades to a no-op on a redeploy.

import std/[os, strutils]
import regex

const MAIN_JS = staticRead("../../js/files_quick_open_main.js")
const PAGE_JS = staticRead("../../js/files_quick_open_page.js")
const MARKER = "__CDB_FILES_QUICK_OPEN__"
const PLACEHOLDER = "\"__CDB_QOPEN_PAGE_SRC__\""
const EXPECTED_PATCHES = 2 # A: page/main injection, B: per-worker arguments

# Sub-patch B, exactly one occurrence in the staged stub+chunks bundle
# (1.46388.2 shape; 1.40609.0 emitted the same call with backtick strings):
#   utilityProcess.fork(r,[],{serviceName:t,stdio:"pipe"})
# 3.6556.2 appends per-worker opt-ins after stdio (only the frame-local worker
# sets `env`, to a minimal PATH/TMPDIR set):
#   utilityProcess.fork(r,[],{serviceName:t,stdio:"pipe",...this.opts.env&&{env:this.opts.env()},...})
# Only the empty argument array changes. Leave all options after it intact.
# The string quote style flips between minifier releases, so it is matched with
# the quote-agnostic ["`] class and re-emitted as captured.
# Groups: 0 = the worker bundle path, 1 = the service name, 2 = the quote char.
let forkWrapperRe =
  re2"""function ([\w$]+)\(([\w$]+),([\w$]+),([\w$]+),\{exitsOnSigterm:[\w$]+=!1\}=\{\}\)\{return [\w$]+\.utilityProcess\.fork\(([\w$]+),([\w$]+),([\w$]+)\)\}"""
let forkRe =
  re2"""((?:[\w$]+\.)?utilityProcess\.fork|[\w$]+)\(([\w$]+),\[\],\{serviceName:([\w$]+),stdio:(["`])pipe["`](?=[,}])"""
# Our injected end-state, asserted positively (Rule 6) rather than inferred from
# the absence of the pre-patch shape. Quote-agnostic for the same reason.
let forkEndStateRe =
  re2"""\(([\w$]+),globalThis\.__cdbWorkerArgs\?\.\(([\w$]+)\)\?\?\[\],\{serviceName:[\w$]+,stdio:["`]pipe["`][,}]"""
let indexEntryRe =
  re2"""buildName:["`]file-index-worker["`],fileName:["`]fileIndexWorker\.js["`]"""
let oldWorkerEnvRe =
  re2"""stdio:["`]pipe["`],env:Object\.assign\(\{\},process\.env\)[,}]"""

proc endStateCount(s: string): int =
  for m in s.findAll(forkEndStateRe):
    if s[m.group(0)] == s[m.group(1)]:
      inc result

proc escapeJs(s: string): string =
  result = s
  result = result.replace("\\", "\\\\")
  result = result.replace("\"", "\\\"")
  result = result.replace("\n", "\\n")
  result = result.replace("\r", "")

proc buildInjection(): string =
  if PLACEHOLDER notin MAIN_JS:
    raise
      newException(ValueError, "files_quick_open_main.js lost its page-src placeholder")
  let pageSrc =
    PAGE_JS & "\n;\nif(window.__cdbQuickOpenPage)window.__cdbQuickOpenPage.start();\n"
  MAIN_JS.replace(PLACEHOLDER, "\"" & escapeJs(pageSrc) & "\"")

proc apply*(input: string): string =
  result = input
  var patchesApplied = 0

  # --- A: inject the main-process half (with the page module embedded) ---------
  # Idempotency: positive end-state assertion (Rule 6).
  let injection = buildInjection()
  if result.findAll(indexEntryRe).len != 1 or result.findAll(oldWorkerEnvRe).len != 0:
    echo "  [FAIL] files quick open: missing/ambiguous index entry or stale worker environment patch"
    quit(1)
  if MARKER in result:
    if result.count(MARKER) != 1 or injection notin result:
      echo "  [FAIL] files quick open: stale or duplicate main module"
      quit(1)
    echo "  [OK] files quick open: injection already present (idempotent)"
    inc patchesApplied
  else:
    let strictPrefix = "\"use strict\";"
    if result.startsWith(strictPrefix):
      result = strictPrefix & injection & result[strictPrefix.len .. ^1]
      echo "  [OK] files quick open injected after \"use strict\""
    else:
      result = injection & result
      echo "  [OK] files quick open prepended"
    if result.count(MARKER) != 1 or injection notin result:
      echo "  [FAIL] files quick open: injection not present after patching"
    else:
      inc patchesApplied

  # --- B: supply the entry point to the argument selector -------------------
  # Also load-bearing for add_feature_transcript_limits.nim, which asserts this
  # end state as a precondition (see the header): keep B even if A ever goes.
  let already = endStateCount(result)
  if already == 1:
    echo "  [OK] files quick open: worker argument selector present (idempotent)"
    inc patchesApplied
  elif already > 1:
    echo "  [FAIL] files quick open: worker argument selector present " & $already &
      " times, expected 1 - re-audit"
  else:
    var wrappers: seq[string] = @[]
    for m in result.findAll(forkWrapperRe):
      if result[m.group(4)] == result[m.group(1)] and
          result[m.group(5)] == result[m.group(2)] and
          result[m.group(6)] == result[m.group(3)]:
        wrappers.add(result[m.group(0)])
    if wrappers.len > 1:
      echo "  [FAIL] files quick open: expected at most 1 utilityProcess.fork wrapper, found " &
        $wrappers.len & " - re-audit"
      quit(1)
    let wrapperName =
      if wrappers.len == 1:
        wrappers[0]
      else:
        ""
    var count = 0
    result = result.replace(
      forkRe,
      proc(m: RegexMatch2, s: string): string =
        let callee = s[m.group(0)]
        if not callee.endsWith("utilityProcess.fork") and
            (wrapperName.len == 0 or callee != wrapperName):
          return s[m.boundaries]
        inc count
        let q = s[m.group(3)]
        let entry = s[m.group(1)]
        callee & "(" & entry & ",globalThis.__cdbWorkerArgs?.(" & entry &
          ")??[],{serviceName:" & s[m.group(2)] & ",stdio:" & q & "pipe" & q,
    )
    if count != 1:
      echo "  [FAIL] files quick open: expected exactly 1 generic worker-host fork site, found " &
        $count &
        " - the setting would never reach the file-index worker; re-audit"
    elif endStateCount(result) != 1:
      echo "  [FAIL] files quick open: worker argument selector absent after patching"
    else:
      echo "  [OK] files quick open: worker argument selector installed"
      inc patchesApplied

  if patchesApplied < EXPECTED_PATCHES:
    echo "  [FAIL] Only " & $patchesApplied & "/" & $EXPECTED_PATCHES &
      " patches applied"
    quit(1)

when isMainModule:
  if paramCount() != 1:
    echo "Usage: add_feature_files_quick_open <path_to_index.js>"
    quit(1)
  let filePath = paramStr(1)
  echo "=== Patch: add_feature_files_quick_open ==="
  echo "  Target: " & filePath
  if not fileExists(filePath):
    echo "  [FAIL] File not found: " & filePath
    quit(1)
  let input = readFile(filePath)
  let output = apply(input)
  if output != input:
    writeFile(filePath, output)
    echo "  [PASS] files quick open applied"
  else:
    if MARKER notin output or endStateCount(output) != 1:
      echo "  [FAIL] No changes made and the end-state is absent"
      quit(1)
    echo "  [OK] Already applied (no changes needed)"
