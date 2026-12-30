#!/usr/bin/env bash
# Inside an Ubuntu Noble container. /source is a read-only checkout at the
# SHA in .github/bridges.json, and /output is the host's artifact directory.
set -euo pipefail

case "$BRIDGE" in
    x11-bridge|wlroots-bridge) abi=musl ;;
    kwin-portal-bridge|gnome-portal-bridge) abi=gnu ;;
    *) echo "Unknown bridge: $BRIDGE" >&2; exit 1 ;;
esac

packages=(curl ca-certificates git gcc libc6-dev)
if [[ $abi == gnu ]]; then
    # Split apt URLs by architecture: only ports carries arm64 packages.
    dpkg --add-architecture arm64
    cat >/etc/apt/sources.list.d/ubuntu.sources <<'SOURCES'
Types: deb
URIs: http://archive.ubuntu.com/ubuntu
Suites: noble noble-updates noble-backports
Components: main restricted universe multiverse
Architectures: amd64
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg

Types: deb
URIs: http://security.ubuntu.com/ubuntu
Suites: noble-security
Components: main restricted universe multiverse
Architectures: amd64
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg

Types: deb
URIs: http://ports.ubuntu.com/ubuntu-ports
Suites: noble noble-updates noble-security
Components: main restricted universe multiverse
Architectures: arm64
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
SOURCES
    packages+=(build-essential pkg-config clang cmake gcc-aarch64-linux-gnu g++-aarch64-linux-gnu)
    read -r -a native <<< "$BRIDGE_APT"
    for dep in "${native[@]}"; do
        packages+=("$dep" "$dep:arm64")
    done
fi
apt-get update
apt-get install -y --no-install-recommends "${packages[@]}"

curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | \
    sh -s -- -y --profile minimal --default-toolchain stable
export PATH=/root/.cargo/bin:$PATH
rustup target add "x86_64-unknown-linux-$abi" "aarch64-unknown-linux-$abi"
cp -R /source /tmp/source
cd /tmp/source
cargo build --release --locked --target "x86_64-unknown-linux-$abi"
install -Dm755 "target/x86_64-unknown-linux-$abi/release/$BRIDGE" "/output/amd64/$BRIDGE"

if [[ $abi == gnu ]]; then
    export CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_LINKER=aarch64-linux-gnu-gcc
    export CC_aarch64_unknown_linux_gnu=aarch64-linux-gnu-gcc
    export CXX_aarch64_unknown_linux_gnu=aarch64-linux-gnu-g++
    export AR_aarch64_unknown_linux_gnu=aarch64-linux-gnu-ar
    export PKG_CONFIG_ALLOW_CROSS=1
    export PKG_CONFIG_PATH=/usr/lib/aarch64-linux-gnu/pkgconfig
    export PKG_CONFIG_SYSROOT_DIR=/
    export BINDGEN_EXTRA_CLANG_ARGS_aarch64_unknown_linux_gnu="--target=aarch64-linux-gnu -I/usr/include/aarch64-linux-gnu -I/usr/include -I/usr/include/pipewire-0.3 -I/usr/include/spa-0.2"
fi
cargo build --release --locked --target "aarch64-unknown-linux-$abi"
install -Dm755 "target/aarch64-unknown-linux-$abi/release/$BRIDGE" "/output/arm64/$BRIDGE"
