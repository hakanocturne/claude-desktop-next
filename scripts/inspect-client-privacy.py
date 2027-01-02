#!/usr/bin/env python3
"""Inventory published privacy-related markers in local, unmodified files.

See docs/en/privacy.md for the scope and interpretation. The output does
not identify the machine, read account data or report on network activity.
"""

import argparse
import hashlib
import json
import os
import re
from pathlib import Path
import stat
import sys


# A host in a CSP allowlist is weaker evidence than a configuration key.
# Generic words such as "sift", "finch" and "glistening" have unrelated uses.
MARKERS = {
    "sift_config": (b"siftcdnhost", b"siftbeaconkey", b"sift_browser_script"),
    "sift_host": (b"s-cdn.anthropic.com",),
    "glistening_summit": (b"glistening_summit", b"glisteningsummit", b"glistening-summit"),
    "browser_report_name": (b"sendbrowserreport",),
    "umber_finch": (b"umber-finch", b"umberfinch", b"umber_finch"),
    "event_logging": (b"/api/event_logging/",),
    "usage_controls": (b"disable_telemetry", b"claude_code_disable_nonessential_traffic"),
    "error_control": (b"disable_error_reporting",),
    "metrics_control": (b"disable_telemetry",),
    "nonessential_control": (b"claude_code_disable_nonessential_traffic",),
    "survey_control": (b"claude_code_disable_feedback_survey",),
    "feedback_control": (b"disable_feedback_command",),
    "error_reporting_host": (b"ingest.sentry.io", b"ingest.us.sentry.io"),
    "event_batch": (b"/event_logging/batch", b"/event_logging/v2/batch"),
    "desktop_crash_path": (b"/api/landfill/desktop/",),
    "desktop_rum": (b"datadog-rum", b"datadogrum"),
    "managed_essential": (b"disableessentialtelemetry",),
    "managed_nonessential": (b"disablenonessentialtelemetry",),
    "managed_services": (b"disablenonessentialservices",),
}
OVERLAP = max(len(s) for group in MARKERS.values() for s in group) - 1


def inspect_file(path: Path, label: str) -> dict:
    if not path.is_file():
        raise ValueError(f"{label}: expected a regular file")
    digest = hashlib.sha256()
    found = {key: False for key in MARKERS}
    length = 0
    tail = b""
    with path.open("rb") as stream:
        before = os.fstat(stream.fileno())
        if not stat.S_ISREG(before.st_mode) or before.st_size == 0:
            raise ValueError(f"{label}: expected a non-empty regular file")
        while chunk := stream.read(1024 * 1024):
            length += len(chunk)
            digest.update(chunk)
            data = tail + chunk.lower()
            for key, patterns in MARKERS.items():
                if not found[key]:
                    found[key] = any(pattern in data for pattern in patterns)
            tail = data[-OVERLAP:]
        after = os.fstat(stream.fileno())
    if length != before.st_size or before.st_mtime_ns != after.st_mtime_ns or length != after.st_size:
        raise ValueError(f"{label}: file changed during inspection")
    return {"file": label, "bytes": length, "sha256": digest.hexdigest(), "markers": found}


VERSION = re.compile(r"[0-9]{1,8}\.[0-9]{1,8}\.[0-9]{1,8}")
SCOPE = "Plaintext markers only. No evidence of execution, network activity or absence."


def compare(files: list[dict], baseline: dict) -> list[dict]:
    """Compare each file separately, including markers that disappeared."""
    changes = []
    for row in files:
        name = row["file"]
        ref = baseline.get(name)
        if not isinstance(ref, dict) or not VERSION.fullmatch(str(ref.get("version", ""))):
            raise ValueError(f"{name}: invalid reference version")
        expected = ref.get("markers")
        if not isinstance(expected, dict) or set(expected) != set(MARKERS) or not all(
            isinstance(v, bool) for v in expected.values()
        ):
            raise ValueError(f"{name}: reference markers are missing or outdated")
        delta = {"file": name, "reference": ref["version"], "added": [], "removed": []}
        for key, previous in expected.items():
            if previous != row["markers"][key]:
                delta["removed" if previous else "added"].append(key)
        changes.append(delta)
    return changes


def review(report: dict) -> str:
    lines = [
        "### Desktop " + report["version"] + " (" + report["architecture"] + ")",
        "",
        SCOPE,
        "",
        "| File | SHA-256 | Compared with | Marker changes |",
        "|---|---|---|---|",
    ]
    for file, diff in zip(report["files"], report["comparison"]):
        tokens = ["+" + key for key in diff["added"]] + ["-" + key for key in diff["removed"]]
        delta = ", ".join("`" + token + "`" for token in tokens) or "Unchanged"
        lines.append(f'| {file["file"]} | `{file["sha256"]}` | {diff["reference"]} | {delta} |')
    if report["markers_changed"]:
        lines.extend(["", "**Review the changed markers before publishing.**"])
    lines.extend(["", "This check excludes live web content and independently downloaded CLI versions.",
                  "See `docs/en/privacy.md` for the separate CLI review.", ""])
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="Read local Claude package files without launching them.")
    parser.add_argument("--resources", type=Path, help="Desktop resources directory containing both ASARs")
    parser.add_argument("--cli", type=Path, help="Claude Code executable or JS bundle")
    parser.add_argument("--baseline", type=Path, help="Compare with reviewed marker sets")
    parser.add_argument("--version", help="Desktop version from the verified package")
    parser.add_argument("--arch", choices=("amd64", "arm64"))
    parser.add_argument("--summary", type=Path, help="Append a Markdown table for a Desktop candidate")
    args = parser.parse_args()
    if args.version and not VERSION.fullmatch(args.version):
        parser.error("invalid version")
    if args.summary and not (args.resources and args.baseline and args.version and args.arch and not args.cli):
        parser.error("--summary needs --resources, --baseline, --version and --arch, without --cli")
    if not args.resources and not args.cli:
        parser.error("provide --resources, --cli, or both")
    files = []
    if args.resources:
        files.extend((args.resources / name, name) for name in ("app.asar", "ion-dist.asar"))
    if args.cli:
        files.append((args.cli, "Claude Code"))
    results = []
    for path, label in files:
        try:
            results.append(inspect_file(path, label))
        except OSError as exc:
            print(f"{label}: {exc.strerror}", file=sys.stderr)
            return 1
        except ValueError as exc:
            print(exc, file=sys.stderr)
            return 1
    report = {"scope": SCOPE, "files": results}
    if args.version:
        report["version"] = args.version
    if args.arch:
        report["architecture"] = args.arch
    if args.baseline:
        try:
            reference = json.loads(args.baseline.read_text(encoding="utf-8"))
            if not isinstance(reference, dict):
                raise ValueError("expected an object")
            changes = compare(results, reference)
            report["comparison"] = changes
            report["markers_changed"] = any(bool(row["added"] or row["removed"]) for row in changes)
            if args.summary:
                with args.summary.open("a", encoding="utf-8") as stream:
                    stream.write(review(report))
                if report["markers_changed"]:
                    print(f"::warning::Review changed Desktop privacy markers for {args.arch}.", file=sys.stderr)
        except (OSError, ValueError) as exc:
            print(f"privacy comparison failed: {exc}", file=sys.stderr)
            return 1
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
