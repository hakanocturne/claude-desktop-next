#!/usr/bin/env python3
"""Install a prepared language pack into the staged 3P ion-dist before ASAR packing.

Only the shipped locale array and the two local catalog manifests need editing.
The existing renderer handles selection, search, persistence and English fallback.
"""

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path


# Keep the upstream order for regional fallbacks (notably es -> es-419).
# The picker sorts by English display name independently of this order.
UPSTREAM = "en-US de-DE fr-FR ko-KR ja-JP es-419 es-ES it-IT hi-IN pt-BR id-ID".split()
ROSTER = Path(__file__).with_name("desktop-locales.txt")
# The preload and the offline cache also contain the array. Only the resolver
# follows it with a membership predicate referring to this exact binding.
RESOLVER = re.compile(
    rb'var (?P<items>[\w$]+)=(?P<codes>\["en-US"(?:,"[A-Za-z0-9-]+")+\]);'
    rb'function [\w$]+\((?P<code>[\w$]+)\)\{return (?P=items)\.includes\((?P=code)\)\}'
)
# Built-in and optional names live in two different chunks. A missing name
# makes the picker fall back to a raw locale code and sort it under that code.
LABEL = re.compile(rb'[{,]"?([a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)"?:\{name:"[^"]+",localName:"[^"]+"\}')


def read_roster(path):
    codes = path.read_text(encoding="utf-8").split()
    if len(set(codes)) != len(codes):
        raise ValueError(f"duplicate locale code in {path}")
    for code in codes:
        if not re.fullmatch(r"[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*", code):
            raise ValueError(f"invalid locale code {code!r} in {path}")
    return codes


def language_list(roster):
    required = read_roster(ROSTER)
    if len(required) != 36 or not set(UPSTREAM) <= set(required):
        raise ValueError(f"unexpected baseline locale roster in {ROSTER}")
    selected = read_roster(roster) if roster else required
    missing = set(required) - set(selected)
    if missing:
        raise ValueError(f"required locales removed: {', '.join(sorted(missing))}; review the roster")
    return UPSTREAM + [code for code in selected if code not in UPSTREAM]


def picker(tree, languages):
    matches = []
    names = set()
    for path in (tree / "assets/v1").glob("*.js"):
        source = path.read_bytes()
        if b'["en-US"' in source:
            matches.extend((path, match) for match in RESOLVER.finditer(source))
        if b'localName:"' in source:
            names.update(code.decode() for code in LABEL.findall(source))
    if len(matches) != 1:
        raise ValueError(f"expected one locale membership predicate, found {len(matches)}")
    missing = set(languages) - names
    if missing:
        raise ValueError(f"missing picker labels: {', '.join(sorted(missing))}")
    path, match = matches[0]
    if json.loads(match["codes"]) not in (UPSTREAM, languages):
        raise ValueError(f"unexpected language list in {path.name}")
    start, end = match.span("codes")
    codes = json.dumps(languages, separators=(",", ":")).encode()
    updated = match.string[:start] + codes + match.string[end:]
    if [m["codes"] for m in RESOLVER.finditer(updated)] != [codes]:
        raise ValueError(f"locale membership predicate verification failed in {path.name}")
    subprocess.run(["node", "--input-type=module", "--check"], input=updated, check=True)
    return path, updated


def attribute(html, name, before, after):
    hits = list(re.finditer(rb'\s' + name.encode() + rb'="([^"]*)"', html))
    if len(hits) != 1:
        raise ValueError(f"expected one {name} attribute, found {len(hits)}")
    start, end = hits[0].span(1)
    if html[start:end].decode().split(",") not in (before, after):
        raise ValueError(f"unexpected locale IDs or fingerprints in {name}")
    return html[:start] + ",".join(after).encode() + html[end:]


def message_ids(data, path):
    try:
        messages = json.loads(data.decode("utf-8"))
    except ValueError as exc:
        raise ValueError(f"invalid catalog {path}: {exc}") from exc
    if not isinstance(messages, dict) or not messages:
        raise ValueError(f"expected a nonempty message map in {path}")
    if not all(isinstance(text, str) and text.strip() for text in messages.values()):
        raise ValueError(f"blank or non-text translation in {path}")
    return set(messages)


def install(tree, catalogs, roster):
    languages = language_list(roster)
    require_complete = os.environ.get("CLAUDE_DESKTOP_STRICT_LOCALES") == "1"
    script, source = picker(tree, languages)
    index = tree / "index.html"
    frame = tree / "frame-shell.html"
    versions = {}
    with tempfile.TemporaryDirectory(dir=tree.parent, prefix=".3p-locales-") as tmp:
        # Prepare every file before modifying the tree. On retry, an existing
        # catalog has to match its input byte-for-byte, even if the list is set.
        staged = {}
        for sub in ("", "frame-shell", "dynamic"):
            dest = tree / "i18n" / sub
            reference = dest / "ja-JP.json"
            expected = message_ids(reference.read_bytes(), reference)
            for code in languages[1:]:
                target = dest / (code + ".json")
                if code in UPSTREAM:
                    data = target.read_bytes()
                else:
                    path = catalogs / sub / target.name
                    data = path.read_bytes()
                    ids = message_ids(data, path)
                    if not ids <= expected:
                        raise ValueError(f"unknown message IDs in {path} (wrong desktop build?)")
                    # A newer web catalog can retire IDs still in the signed .deb.
                    if require_complete and ids != expected:
                        missing = sorted(expected - ids)
                        raise ValueError(f"{path}: missing Desktop IDs ({len(missing)}): {', '.join(missing[:30])}")
                    if len(ids) < 0.95 * len(expected):
                        raise ValueError(f"insufficient coverage in {path}: {len(ids)}/{len(expected)}")
                    if target.exists():
                        if target.read_bytes() != data:
                            raise ValueError(f"conflicting catalog {target}")
                    else:
                        pending = Path(tmp) / sub / target.name
                        pending.parent.mkdir(exist_ok=True)
                        pending.write_bytes(data)
                        staged[target] = pending
                versions[sub, code] = hashlib.sha256(data).hexdigest()

        web = [f'{code}:{versions["", code][:12]}.{versions["dynamic", code][:12]}' for code in languages[1:]]
        shell = [f'{code}:{versions["frame-shell", code][:8]}' for code in languages[1:]]
        count = len(UPSTREAM) - 1  # English is embedded in the JS components.
        html = attribute(index.read_bytes(), "data-i18n-catalogs", web[:count], web)
        frame_html = attribute(frame.read_bytes(), "data-shipped", UPSTREAM, languages)
        frame_html = attribute(frame_html, "data-catalogs", shell[:count], shell)
        for path, data in ((index, html), (frame, frame_html), (script, source)):
            if path.read_bytes() != data:
                pending = Path(tmp) / path.name
                pending.write_bytes(data)
                staged[path] = pending

        # Publish resources before exposing the new language list. Restore the
        # three original files and remove only newly added files on I/O failure.
        completed = {}
        try:
            for path, pending in staged.items():
                original = path.read_bytes() if path.exists() else None
                pending.replace(path)
                completed[path] = original
            for (sub, code), digest in versions.items():
                path = tree / "i18n" / sub / (code + ".json")
                if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
                    raise ValueError(f"catalog verification failed: {path}")
            if index.read_bytes() != html or frame.read_bytes() != frame_html or script.read_bytes() != source:
                raise ValueError("language list or catalog manifest verification failed")
        except (OSError, ValueError):
            for path, original in reversed(completed.items()):
                if original is None:
                    path.unlink()
                else:
                    path.write_bytes(original)
            raise
    print(f"[OK] 3P picker and catalogs verified for {len(languages)} locales ({script.name})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ion_dist", type=Path, help="extracted ion-dist staging directory")
    parser.add_argument("--catalogs", type=Path, required=True, help="root of the prepared 3P language pack")
    parser.add_argument("--roster", type=Path, help="full language list, including every code in desktop-locales.txt")
    args = parser.parse_args()
    try:
        install(args.ion_dist, args.catalogs, args.roster)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"[FAIL] 3P language pack: {error}")
