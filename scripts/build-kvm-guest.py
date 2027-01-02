#!/usr/bin/env python3
"""Build the optional, read-only Next desktop guest without mounts or root."""

import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import tempfile

PROJECT = Path(__file__).resolve().parents[1]
GUEST = PROJECT / "packaging/kvm"
ALPINE = "3.25.1"
BRANCH = "v" + ALPINE.rsplit(".", 1)[0]
MIRROR = "https://dl-cdn.alpinelinux.org/alpine/" + BRANCH
KEY = "0482D84022F52DF1C4E7CD43293ACD0907D9495A"
DIGEST = {
    "x86_64": "b1382140c8e6c1b83d2aa7a1e2f1ea96d049110e9e75f79ea64af63ec0fa5a53",
    "aarch64": "ec3045bc27d4fdb0a6f4405f7f8a71058477832225c03f853f062e949d442964",
}
ARCH = platform.machine()
PACKAGES = """
linux-virt e2fsprogs e2fsprogs-extra busybox busybox-binsh alpine-baselayout-data alpine-baselayout musl-utils
python3 dbus sway swaybg swaybar foot wl-clipboard wmenu mousepad thunar
font-dejavu font-wqy-zenhei fontconfig gtk+3.0 hicolor-icon-theme adwaita-icon-theme
firefox-esr ca-certificates-bundle musl-locales musl-locales-lang glib
gsettings-desktop-schemas gtk-update-icon-cache shared-mime-info
gtk+3.0-lang mousepad-lang thunar-lang libxfce4ui-lang libxfce4util-lang glib-lang
""".split()


def run(argv, **kwargs):
    return subprocess.run(argv, check=True, **kwargs)


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        while part := stream.read(1024 * 1024):
            h.update(part)
    return h.hexdigest()


def fetch(url, target, offline, refresh=False):
    if target.is_file() and (offline or not refresh):
        return
    if offline:
        raise ValueError(f"Missing cached input: {target.name}")
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as stream:
        temp = Path(stream.name)
    try:
        run(["curl", "-q", "-fsSL", "--proto", "=https", "--retry", "2", "--connect-timeout", "12",
             "--max-time", "300", "--limit-rate", "2500k", "--output", temp, url])
        temp.replace(target)
    finally:
        temp.unlink(missing_ok=True)


def prepare(work, cache, offline):
    # Pin both the release signer and the minirootfs before running apk.
    archive = f"alpine-minirootfs-{ALPINE}-{ARCH}.tar.gz"
    for name in (archive, archive + ".asc"):
        fetch(f"{MIRROR}/releases/{ARCH}/{name}", cache / name, offline)
    if digest(cache / archive) != DIGEST[ARCH]:
        raise ValueError("Unexpected Alpine minirootfs digest")
    fetch("https://alpinelinux.org/keys/ncopa.asc", cache / "ncopa.asc", offline)
    home = work / "gpg"
    home.mkdir(mode=0o700)
    keyring = home / "release.gpg"
    run(["gpg", "--homedir", home, "--batch", "--no-options", "--dearmor",
         "--output", keyring, cache / "ncopa.asc"])
    signature = run(["gpgv", "--homedir", home, "--status-fd=1", "--keyring", keyring,
                     cache / (archive + ".asc"), cache / archive], capture_output=True, text=True)
    if not any(line.startswith("[GNUPG:] VALIDSIG " + KEY + " ") for line in signature.stdout.splitlines()):
        raise ValueError("Unexpected Alpine release signer")
    boot = work / "boot"
    boot.mkdir()
    run(["tar", "--no-same-owner", "-xzf", cache / archive, "-C", boot])
    repo = cache / "repo"
    for name in ("main", "community"):
        index = f"{name}/{ARCH}/APKINDEX.tar.gz"
        fetch(f"{MIRROR}/{index}", repo / index, offline, refresh=True)

    def apk(root, *args):
        root.mkdir(exist_ok=True)
        return run([boot / f"lib/ld-musl-{ARCH}.so.1", "--library-path", f"{boot}/usr/lib:{boot}/lib",
                    boot / "sbin/apk", "--root", root, "--keys-dir", boot / "etc/apk/keys",
                    "--repositories-file", "/dev/null", "-X", repo / "main", "-X", repo / "community",
                    "--no-network", "--no-progress", *args], stdout=subprocess.PIPE, text=True).stdout

    # Local repositories keep the resolver, downloads and second signature
    # check on the same index. No package install script runs on the host.
    files = apk(work / "resolve", "fetch", "--recursive", "--simulate", "--url",
                *PACKAGES, "squashfs-tools").splitlines()
    if not files:
        raise ValueError("No signed package list")
    for name in files:
        pkg = Path(name)
        suffix = pkg.relative_to(repo).as_posix()
        if not re.fullmatch(r"(main|community)/" + ARCH + r"/[A-Za-z0-9._+~-]+\.apk", suffix):
            raise ValueError("Unexpected package URL")
        fetch(f"{MIRROR}/{suffix}", pkg, offline)
    for name, packages in [("root", PACKAGES), ("tools", ["squashfs-tools"])]:
        print(apk(work / name, "--initdb", "add", "--no-scripts", "--no-chown", *packages).splitlines()[-1],
              flush=True)


def alpine_tool(root, program, *args, **kwargs):
    return run([root / f"lib/ld-musl-{ARCH}.so.1", "--library-path", f"{root}/usr/lib:{root}/lib",
                root / program, *args], **kwargs)


def configure(root):
    # Replace the guest-side install triggers skipped above. All output paths
    # belong to a fresh, private root under the build directory.
    applets = alpine_tool(root, "bin/busybox", "--list-full", capture_output=True, text=True)
    for name in applets.stdout.splitlines():
        path = root / name
        if not path.is_symlink() and not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.symlink_to("/bin/busybox")
    with (root / "etc/passwd").open("a") as stream:
        stream.write("desktop:x:1000:1000:Desktop:/home/desktop:/bin/sh\n")
    with (root / "etc/group").open("a") as stream:
        stream.write("desktop:x:1000:\n")
    (root / "etc/machine-id").symlink_to("/run/machine-id")
    (root / "etc/resolv.conf").write_text("nameserver 10.0.2.3\n")
    (root / "etc/hostname").write_text("next-guest\n")
    (root / "etc/hosts").write_text("127.0.0.1 localhost next-guest\n::1 localhost\n")
    run(["glib-compile-schemas", root / "usr/share/glib-2.0/schemas"])
    run(["update-mime-database", root / "usr/share/mime"], env={**os.environ, "XDG_DATA_DIRS": str(root / "usr/share")})
    loaders = root / "usr/lib/gdk-pixbuf-2.0/2.10.0/loaders"
    if loaders.is_dir():
        result = alpine_tool(root, "usr/bin/gdk-pixbuf-query-loaders", *sorted(loaders.glob("*.so")),
                             capture_output=True, text=True)
        (loaders.parent / "loaders.cache").write_text(result.stdout.replace(str(root), ""))
    prefs = root / "usr/lib/firefox-esr/distribution"
    prefs.mkdir(exist_ok=True)
    (prefs / "policies.json").write_text(json.dumps({"policies": {
        "DisableTelemetry": True, "DisableFirefoxStudies": True, "DisablePocket": True,
        "DontCheckDefaultBrowser": True, "OverrideFirstRunPage": "", "OverridePostUpdatePage": "",
        "Homepage": {"URL": "about:blank", "StartPage": "homepage"},
    }}))
    for path in (root / "var/log").glob("*"):
        if path.is_file() and not path.is_symlink():
            path.unlink()


def ramdisk(root, out, bridge):
    with tempfile.TemporaryDirectory(dir=out.parent) as name:
        tree = Path(name)
        for directory in ("lib", "bin", "dev", "sys", "proc", "drivers", "system", "next"):
            (tree / directory).mkdir()
        shutil.copy(root / "bin/busybox", tree / "bin/busybox")
        (tree / "bin/sh").symlink_to("busybox")
        loader = f"ld-musl-{ARCH}.so.1"
        shutil.copy(root / "lib" / loader, tree / "lib" / loader)
        (tree / "lib" / f"libc.musl-{ARCH}.so.1").symlink_to(loader)
        kernel, = (root / "lib/modules").glob("*-virt")
        config = next((root / "boot").glob("config-*-virt")).read_text().splitlines()
        for driver in ("VIRTIO", "VIRTIO_CONSOLE", "VIRTIO_PCI", "DEVTMPFS", "RD_GZIP", "SQUASHFS_ZSTD", "PAGE_REPORTING"):
            if f"CONFIG_{driver}=y" not in config:
                raise ValueError("Review kernel configuration for " + driver)
        deps = {}
        for line in (kernel / "modules.dep").read_text().splitlines():
            path, _, requires = line.partition(":")
            deps[path] = requires.split()
        ordered = []

        def add(path):
            if path in ordered:
                return
            for parent in deps[path]:
                add(parent)
            ordered.append(path)

        for module in ("virtio_blk", "squashfs", "virtio_net", "virtio_balloon", "ext4"):
            if f"CONFIG_{module.upper()}=y" not in config:
                path, = (key for key in deps if key.endswith("/" + module + ".ko.gz"))
                add(path)
        for i, name in enumerate(ordered):
            with gzip.open(kernel / name) as stream:
                (tree / f"drivers/{i:02}.ko").write_bytes(stream.read())
        shutil.copy(GUEST / "init", tree / "init")
        (tree / "init").chmod(0o755)
        for name in ("session", "guest.py", "transfer.py", "sway.conf"):
            shutil.copyfile(GUEST / name, tree / "next" / name)
        shutil.copyfile(PROJECT / "js/virtual_desktop/guest_apps.json", tree / "next/apps.json")
        if not bridge.is_file() or not os.access(bridge, os.X_OK):
            raise ValueError("Missing wlroots-bridge")
        expected = {"x86_64": "Advanced Micro Devices X86-64", "aarch64": "AArch64"}[ARCH]
        elf = run(["readelf", "-h", "-l", bridge], env={"LC_ALL": "C", "PATH": os.environ["PATH"]},
                  capture_output=True, text=True).stdout
        if expected not in elf or "Requesting program interpreter" in elf:
            raise ValueError("Expected a static wlroots-bridge for the guest architecture")
        shutil.copy(bridge, tree / "next/wlroots-bridge")
        (tree / "next/wlroots-bridge").chmod(0o755)
        paths = sorted(p.relative_to(tree).as_posix() for p in tree.rglob("*"))
        for path in paths:
            os.utime(tree / path, (0, 0), follow_symlinks=False)
        raw = run(["cpio", "--quiet", "-o", "--format=newc", "--reproducible", "--owner=0:0"],
                  cwd=tree, input=("\n".join(paths) + "\n").encode(), stdout=subprocess.PIPE)
        (out / "initrd.gz").write_bytes(gzip.compress(raw.stdout, compresslevel=5, mtime=0))
        shutil.copyfile(root / "boot/vmlinuz-virt", out / "vmlinuz")


def build(args):
    if ARCH not in DIGEST or os.getuid() == 0:
        raise ValueError("Run as an ordinary user on x86_64 or aarch64 Linux")
    os.umask(0o022)
    if args.output.exists():
        raise ValueError("Use a new output directory for the guest")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    destination = args.output
    with tempfile.TemporaryDirectory(prefix="guest-", dir=destination.parent) as name:
        args.output = Path(name) / "image"
        args.output.mkdir()
        work = Path(name)
        prepare(work, args.cache, args.offline)
        root = work / "root"
        configure(root)
        ramdisk(root, args.output, args.bridge)
        env = dict(os.environ, SOURCE_DATE_EPOCH="0")
        alpine_tool(work / "tools", "usr/bin/mksquashfs", root, args.output / "root.squashfs",
                    "-noappend", "-all-root", "-processors", "1", "-mem", "64M", "-no-progress",
                    "-no-xattrs", "-comp", "zstd", "-Xcompression-level", "6", "-e",
                    "boot", "lib/modules", "lib/firmware", "var/cache/apk", env=env)
        metadata = {
            "abi": 2, "arch": ARCH, "alpine": ALPINE, "bridge": digest(args.bridge),
            "files": {f: digest(args.output / f) for f in ("vmlinuz", "initrd.gz", "root.squashfs")},
        }
        (args.output / "guest.json").write_text(json.dumps(metadata, indent=2) + "\n")
        args.output.rename(destination)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--bridge", required=True, type=Path)
    parser.add_argument("--offline", action="store_true")
    options = parser.parse_args()
    for key in ("cache", "output", "bridge"):
        setattr(options, key, getattr(options, key).resolve())
    build(options)
