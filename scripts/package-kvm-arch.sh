#!/usr/bin/env bash
# Package an already prepared native guest. Never install it or its dependencies.
set -euo pipefail
project=$(cd "$(dirname "$0")/.." && pwd)
if (( $# < 1 || $# > 2 )); then
    echo "Usage: $0 GUEST_DIR [OUTPUT_DIR]" >&2
    exit 2
fi
guest=$(realpath -e "$1")
mkdir -p "${2:-$project/build}"
dest=$(realpath -e "${2:-$project/build}")
stage=$(mktemp -d "$dest/.guest-package.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
install -m644 "$guest"/{guest.json,vmlinuz,initrd.gz,root.squashfs} "$stage/"
install -m644 "$project/LICENSE" "$project/packaging/kvm/GUEST-NOTICE" "$stage/"
cd "$stage"

python3 -I - "$project/packaging/arch/PKGBUILD.kvm.template" <<'PY'
import hashlib
import json
from pathlib import Path
import platform
import re
import sys

meta = json.loads(Path("guest.json").read_text())
arch = platform.machine()
if arch not in ("x86_64", "aarch64") or meta["arch"] != arch or meta["abi"] != 2:
    raise SystemExit("Unsupported guest ABI or architecture")
if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", meta["alpine"]):
    raise SystemExit("Invalid guest version")
digests = []
for name in ("vmlinuz", "initrd.gz", "root.squashfs", "guest.json", "LICENSE", "GUEST-NOTICE"):
    h = hashlib.sha256()
    with Path(name).open("rb") as stream:
        while data := stream.read(1048576):
            h.update(data)
    if name in ("vmlinuz", "initrd.gz", "root.squashfs") and meta["files"].get(name) != h.hexdigest():
        raise SystemExit("Guest checksum mismatch for " + name)
    digests.append("'" + h.hexdigest() + "'")
template = Path(sys.argv[1]).read_text()
Path("PKGBUILD").write_text(template.replace("{{VERSION}}", meta["alpine"]).replace("{{ARCH}}", arch)
                            .replace("{{DIGESTS}}", "\n            ".join(digests)))
PY
# Desktop may still be running an older version. pacman checks the actual
# dependencies at installation. None are needed to package plain data.
pkgargs=(--nodeps --noconfirm)
if [[ -n "${NEXT_MAKEPKG_CONFIG:-}" ]]; then pkgargs+=(--config "$NEXT_MAKEPKG_CONFIG"); fi
SRCDEST="$stage" PKGDEST="$dest" BUILDDIR="$stage" PKGEXT=.pkg.tar.zst makepkg "${pkgargs[@]}"
