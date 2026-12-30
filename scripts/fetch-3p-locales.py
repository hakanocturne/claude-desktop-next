#!/usr/bin/env python3
"""Fetch public Claude locale catalogs, or verify a previously prepared directory.

Use a verified .deb for the build host or an extracted Electron tree. A cache hit
requires neither Electron nor network access and never writes inside the cache.
"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile


HERE = Path(__file__).resolve().parent
UPSTREAM = "en-US de-DE fr-FR ko-KR ja-JP es-419 es-ES it-IT hi-IN pt-BR id-ID".split()
REFERENCES = "de-DE ja-JP ko-KR fr-FR pt-BR es-ES".split()
REQUIRED = (HERE / "desktop-locales.txt").read_text(encoding="utf-8").split()


def verify(folder):
    index = folder / "manifest.json"
    if not index.is_file() or index.is_symlink():
        raise ValueError(f"expected a language pack manifest in {folder}")
    manifest = json.loads(index.read_bytes())
    if not isinstance(manifest, dict) or manifest.get("schema") != 1:
        raise ValueError("unsupported language pack manifest")
    released = manifest.get("released")
    if not isinstance(released, list) or not all(
        isinstance(code, str) and re.fullmatch(r"[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*", code) for code in released
    ):
        raise ValueError("invalid language codes in manifest")
    if len(released) != len(set(released)) or set(released) & set(UPSTREAM):
        raise ValueError("duplicate or overlapping language codes")
    languages = REQUIRED + [code for code in released if code not in REQUIRED]
    if set(languages) != set(UPSTREAM + released):
        raise ValueError("snapshot does not cover the required desktop languages")
    revisions = manifest.get("revisions")
    if not isinstance(revisions, dict) or set(revisions) != set(released + REFERENCES) or not all(
        isinstance(value, str) and re.fullmatch(r"[0-9a-f]{12}\.[0-9a-f]{12}", value) for value in revisions.values()
    ):
        raise ValueError("invalid language revisions in manifest")
    expected = {"languages.txt": ""}
    for lang, revision in revisions.items():
        main, dynamic = revision.split(".")
        expected[f"short/{lang}.json"] = main
        if lang in released:
            expected[f"dynamic/{lang}.json"] = dynamic
            expected[f"frame/{lang}.json"] = ""
    files = manifest.get("files")
    if not isinstance(files, dict) or files.keys() != expected.keys():
        raise ValueError("incomplete or unexpected files in manifest")
    for name, revision in expected.items():
        path = folder / name
        if not path.is_file() or path.is_symlink() or path.parent.is_symlink():
            raise ValueError(f"missing or non-regular file: {name}")
        data = path.read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        if digest != files[name] or not digest.startswith(revision):
            raise ValueError(f"catalog SHA-256 mismatch: {name}")
        if name == "languages.txt":
            if data.decode("utf-8").split() != languages:
                raise ValueError("language list does not match manifest")
        else:
            messages = json.loads(data.decode("utf-8"))
            if not isinstance(messages, dict) or not messages or not all(isinstance(v, str) for v in messages.values()):
                raise ValueError(f"invalid message map: {name}")
    return len(languages)


def unpack(deb, work):
    members = subprocess.check_output(["ar", "t", deb], text=True).splitlines()
    archives = [name for name in members if re.fullmatch(r"data\.tar\.(?:xz|gz|zst|bz2)", name)]
    if len(archives) != 1:
        raise ValueError("expected exactly one data.tar archive in the verified .deb")
    subprocess.run(["ar", "x", deb, archives[0]], cwd=work, check=True)
    subprocess.run(["tar", "-xf", archives[0], "--no-same-owner", "--exclude=resources", "--exclude=share"],
                   cwd=work, check=True)
    return work / "usr/lib/claude-desktop"


def fetch(electron_dir, destination, work):
    binary = next((electron_dir / name for name in ("claude-desktop", "claude")
                   if (electron_dir / name).is_file()), None)
    if binary is None:
        raise ValueError(f"no Claude Electron binary under {electron_dir}")
    runner = work / "runner"
    (runner / "resources").mkdir(parents=True)
    # Electron loads only the adjacent app.asar. Use a copy of the executable
    # with the fetch helper as its only app, and share its runtime libraries.
    exe = runner / binary.name
    shutil.copyfile(binary, exe)
    exe.chmod(0o755)
    for sibling in electron_dir.iterdir():
        if sibling != binary and sibling.name != "resources":
            (runner / sibling.name).symlink_to(sibling)
    app = work / "app"
    app.mkdir()
    shutil.copyfile(HERE / "fetch-3p-locales.js", app / "index.js")
    (app / "package.json").write_text('{"name":"desktop-catalogs","version":"1.0.0","main":"index.js"}')
    inputs = {"output": str(destination), "required": REQUIRED, "upstream": UPSTREAM, "references": REFERENCES}
    (app / "inputs.json").write_text(json.dumps(inputs), encoding="utf-8")
    env = {"PATH": os.environ["PATH"], "LANG": "C.UTF-8", "GSETTINGS_BACKEND": "memory",
           "DBUS_SESSION_BUS_ADDRESS": "unix:path=/nonexistent"}
    for key in ("HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME", "XDG_RUNTIME_DIR", "TMPDIR"):
        directory = work / key.lower()
        directory.mkdir(mode=0o700)
        env[key] = str(directory)
    subprocess.run(["asar", "pack", app, runner / "resources/app.asar"], env=env, check=True)
    for group in ("short", "frame", "dynamic"):
        (destination / group).mkdir(parents=True)
    try:
        subprocess.run([
            exe, "--ozone-platform=headless", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
            "--disable-background-networking", "--password-store=basic", "--log-level=3",
            f"--user-data-dir={work / 'profile'}",
        ], cwd=work, env=env, timeout=600, check=True)
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
        raise ValueError(
            "could not download the public catalogs. For an offline build set "
            "CLAUDE_DESKTOP_LOCALE_SOURCE to an existing snapshot directory, or use "
            "CLAUDE_DESKTOP_LOCALES=bundled for the original Desktop language list."
        ) from error


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--deb", type=Path, help="verified official .deb for the host architecture")
    source.add_argument("--electron-dir", type=Path, help="extracted usr/lib/claude-desktop directory")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    output = args.output.absolute()
    if output.exists():
        count = verify(output)
        print(f"[OK] Verified cached catalogs for {count} languages in {output}")
        return
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".fetch-", dir=output.parent) as temp:
        work = Path(temp)
        source_dir = args.electron_dir.resolve() if args.electron_dir else unpack(args.deb.resolve(), work)
        destination = work / "result"
        fetch(source_dir, destination, work)
        count = verify(destination)
        try:
            destination.rename(output)
        except OSError:
            if not output.exists():
                raise
            count = verify(output)  # A concurrent fetch may have completed first.
    print(f"[OK] Verified public catalogs for {count} languages in {output}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        sys.exit(f"[FAIL] 3P locale fetch: {error}")
