/*
 * transcript_limits_worker.js - worker half of "Load large sessions in full".
 *
 * The heavy-work utility process bundles its own copy of Anthropic's session
 * manager, with its own limits object literal. patches/community/
 * add_feature_transcript_limits_worker.nim prepends this helper and wraps that
 * literal in it:
 *
 *     {mainBytes:..,subagentBytes:..,cachedEntryBytes:..,cachedTotalBytes:..[,more]}
 *  -> __cdbTranscriptLimitsWorker({mainBytes:..,subagentBytes:..,...})
 *
 * The literal is the worker's complete defaults object, so any further keys
 * (the history-window limits since v4.4212.0) are copied through unchanged.
 *
 * Accept exactly one marker with the four byte counts derived by main.
 * Missing, conflicting or malformed input leaves the worker defaults intact.
 */
function __cdbTranscriptLimitsWorker(orig) {
  try {
    if (typeof process === "undefined" || !Array.isArray(process.argv)) return orig;
    var prefix = "cdb:transcript-limits=";
    var args = process.argv.filter(function (a) { return typeof a === "string" && a.startsWith(prefix); });
    if (args.length !== 1) return orig;
    var fields = args[0].slice(prefix.length).split(",");
    if (fields.length !== 4 || !fields.every(function (s) { return /^[1-9][0-9]*$/.test(s); })) return orig;
    var p = fields.map(Number);
    if (!p.every(Number.isSafeInteger)) return orig;
    // Keep the literal's other keys (historyWindowBytes, ... since v4.4212.0):
    // the worker uses this object as its full defaults.
    return Object.assign({}, orig, { mainBytes: p[0], subagentBytes: p[1], cachedEntryBytes: p[2], cachedTotalBytes: p[3] });
  } catch (e) {
    return orig;
  }
}
