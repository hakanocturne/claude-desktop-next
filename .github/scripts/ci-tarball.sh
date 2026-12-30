#!/usr/bin/env bash
# Use the same verified .deb, bridge inputs and locale snapshot on every CI leg.
set -euo pipefail
arch=$1
version=$2
pkgrel=$3
case "$arch" in
    amd64) suffix='' ;;
    arm64) suffix='-aarch64' ;;
    *) echo "Unsupported Debian architecture: $arch" >&2; exit 1 ;;
esac

mkdir -p build-input out
cp -R scripts patches js packaging baseline .upstream-version build-input/
cp "deb-input/claude-desktop_${version}_${arch}.deb" build-input/claude.deb
test -s locale-cache/manifest.json
python3 -I scripts/fetch-3p-locales.py --deb build-input/claude.deb --output locale-cache

# Downloaded Actions artifacts lose executable bits. A bridge that was not
# transferred must fail this job, even when the tarball builder allows a skip.
bridge_env=()
bridges=(x11-bridge wlroots-bridge kwin-portal-bridge gnome-portal-bridge)
for bin in "${bridges[@]}"; do
    install -m755 "bridges/$arch/$bin" "build-input/$bin"
    var=${bin^^}
    bridge_env+=(-e "${var//-/_}_BIN=/input/$bin")
done
if [[ $arch == amd64 ]]; then
    bash scripts/check-bridge-contract.sh build-input
fi

docker run --rm \
    -v "$PWD/build-input:/input:ro" \
    -v "$PWD/locale-cache:/locale-cache:ro" \
    -v "$PWD/out:/output" \
    -e SKIP_SMOKE_TEST=1 \
    -e CLAUDE_DESKTOP_STRICT_LOCALES=1 \
    -e CLAUDE_DESKTOP_LOCALES=auto -e CLAUDE_DESKTOP_LOCALE_SOURCE=/locale-cache \
    "${bridge_env[@]}" claude-next-builder:local \
    bash /input/scripts/build-patched-tarball.sh /input/claude.deb /output "$pkgrel"

archive="out/claude-desktop-${version}-${pkgrel}-linux${suffix}.tar.gz"
test -s "$archive"
mkdir -p unpacked
tar -xzf "$archive" -C unpacked --wildcards '*/resources/*-bridge' '*/claude-native-binding.node'
resources=unpacked/claude-desktop/resources
for bin in "${bridges[@]}"; do
    test -x "$resources/$bin"
    cmp "build-input/$bin" "$resources/$bin"
done
if [[ $arch == amd64 ]]; then
    bash scripts/check-bridge-contract.sh "$resources"
fi

# The bundled native binding must still work at the project's glibc 2.34 floor.
mapfile -t bindings < <(find unpacked -type f -name claude-native-binding.node)
(( ${#bindings[@]} > 0 )) || { echo 'No native binding in tarball' >&2; exit 1; }
for file in "${bindings[@]}"; do
    readelf -V "$file" > version-info.txt
    glibc=$(grep -oP 'Name: GLIBC_\K[0-9.]+(?=\s+Flags: none)' version-info.txt | sort -uV | tail -1)
    if dpkg --compare-versions "$glibc" gt 2.34; then
        echo "::error::$file has a strong GLIBC_$glibc requirement"
        exit 1
    fi
    echo "$file requires glibc $glibc"
done
cat out/build-info.txt
