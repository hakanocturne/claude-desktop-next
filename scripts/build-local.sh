#!/bin/bash
#
# Local build script for claude-desktop-next (cross-distro).
#
# Ingests the OFFICIAL Claude Desktop Linux .deb (which already bundles Electron,
# node-pty, chrome-sandbox, tray icons, ion-dist.asar, ...), applies the Linux JS
# patches, builds a pre-patched tarball, then produces an Arch package with
# makepkg and optionally installs it.
#
# Usage: ./scripts/build-local.sh [--deb PATH | --version X | --latest] [--install] [--smoke-test] [--pkgrel N] [--strict-bridges]
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
BUILD_DIR="$PROJECT_DIR/build"
# shellcheck source=scripts/local-deb-source.sh
source "$SCRIPT_DIR/local-deb-source.sh"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log_info() { echo -e "${GREEN}[INFO]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# Parse arguments
INSTALL_AFTER_BUILD=false
SKIP_SMOKE_TEST="${SKIP_SMOKE_TEST:-1}"
REPRODUCIBLE=false
PKGREL=1
DEB_OPTIONS=()
while [[ $# -gt 0 ]]; do
    case $1 in
        --install|-i)
            INSTALL_AFTER_BUILD=true
            shift
            ;;
        --smoke-test)
            SKIP_SMOKE_TEST=0
            shift
            ;;
        --strict-bridges)
            export CDB_STRICT_BRIDGES=1
            shift
            ;;
        --reproducible)
            REPRODUCIBLE=true
            shift
            ;;
        --pkgrel|-r)
            PKGREL="$2"
            shift 2
            ;;
        --deb|--version)
            DEB_OPTIONS+=("$1" "${2:-}")
            shift 2 || { log_error "Missing value for $1"; exit 1; }
            ;;
        --latest) DEB_OPTIONS+=("$1"); shift ;;
        --help|-h)
            echo "Usage: $0 [OPTIONS]"
            echo ""
            echo "Options:"
            echo "  --deb <PATH>          Use a local official .deb instead of downloading"
            echo "  --version <X>         Download a specific version from the apt repo"
            echo "  --latest              Fetch the newest version instead of the repository pin (.upstream-version)"
            echo "  --install, -i         Install the package after building"
            echo "  --smoke-test          Run Electron smoke test (skipped by default)"
            echo "  --reproducible        Compress with gzip -n -9 (byte-reproducible, slower) instead of pigz"
            echo "  --strict-bridges      Fail instead of warn when a bundled bridge cannot be guaranteed within its glibc floor"
            echo "                        (env: CDB_STRICT_BRIDGES=1; over-floor bridges are rebuilt in ubuntu:24.04 via docker when usable)"
            echo "  --pkgrel, -r <REL>    Override package release number (default: 1)"
            echo "  --help, -h            Show this help message"
            echo ""
            echo "This script:"
            echo "  1. Resolves the official Claude Desktop Linux .deb (local, pinned, or latest)"
            echo "  2. Applies Linux patches using build-patched-tarball.sh"
            echo "  3. Creates a .pkg.tar.zst package"
            echo "  4. Optionally installs it"
            exit 0
            ;;
        *)
            echo "Unknown option: $1"
            echo "Usage: $0 [--deb PATH | --version X | --latest] [--install] [--pkgrel <REL>] [--smoke-test] [--reproducible] [--strict-bridges]"
            exit 1
            ;;
    esac
done

resolve_local_deb "$PROJECT_DIR" "${DEB_OPTIONS[@]}"

# Check dependencies. ar (binutils) cracks the .deb; no 7z/dpkg-deb needed.
log_info "Checking build dependencies..."
MISSING_DEPS=()
for dep in curl ar tar asar python3 makepkg; do
    if ! command -v "$dep" &> /dev/null; then
        MISSING_DEPS+=("$dep")
    fi
done
if [ ${#MISSING_DEPS[@]} -ne 0 ]; then
    log_error "Missing dependencies: ${MISSING_DEPS[*]}"
    echo "Install them with: sudo pacman -S curl binutils base-devel python"
    echo "For asar: install @electron/asar and put its asar command on PATH"
    exit 1
fi

# Keep other build artifacts, including local .deb inputs. Each package is
# selected by its exact version, package release and architecture below.
mkdir -p "$BUILD_DIR"

# Bridges to bundle. For every bridge whose checkout exists next to this repo we
# always pass an explicit *_BRIDGE_BIN to build-patched-tarball.sh, so its
# cargo-on-host fallback (which would bundle a host-glibc binary unchecked) is
# not reached. Static musl bridges: pre-built from target/<musl>/release.
# Dynamic bridges (floor glibc 2.39): the pre-built target/release binary only
# when it is within the floor, else a ubuntu:24.04 container build like CI
# (docker), else a loud warning (an error with --strict-bridges). See
# scripts/bridge-glibc.sh.
# shellcheck source=scripts/bridge-glibc.sh
source "$SCRIPT_DIR/bridge-glibc.sh"
CU_DIR="$PROJECT_DIR/../computer-use"
log_info "Resolving Computer Use bridges (glibc floor check)..."
cdb_resolve_bridge x11-bridge "$CU_DIR/x11-bridge" \
    "$CU_DIR/x11-bridge/target/x86_64-unknown-linux-musl/release/x11-bridge" X11_BRIDGE_BIN || exit 1
cdb_resolve_bridge wlroots-bridge "$CU_DIR/wlroots-bridge" \
    "$CU_DIR/wlroots-bridge/target/x86_64-unknown-linux-musl/release/wlroots-bridge" WLROOTS_BRIDGE_BIN || exit 1
cdb_resolve_bridge gnome-portal-bridge "$CU_DIR/gnome-portal-bridge" \
    "$CU_DIR/gnome-portal-bridge/target/release/gnome-portal-bridge" GNOME_PORTAL_BRIDGE_BIN || exit 1
cdb_resolve_bridge kwin-portal-bridge "$CU_DIR/kwin-portal-bridge" \
    "$CU_DIR/kwin-portal-bridge/target/release/kwin-portal-bridge" KWIN_PORTAL_BRIDGE_BIN || exit 1

# Compress with pigz when available (about 5x faster than gzip -9). CI calls
# build-patched-tarball.sh directly without this and keeps byte-reproducible
# gzip; --reproducible keeps gzip for local builds too.
if [ "$REPRODUCIBLE" = true ]; then
    unset CLAUDE_ALLOW_PIGZ
elif command -v pigz &> /dev/null; then
    export CLAUDE_ALLOW_PIGZ=1
else
    log_info "Install pigz for a faster local build (using gzip)"
fi

# Build the patched tarball (ingest the .deb)
log_info "Building patched tarball from official .deb..."
SKIP_SMOKE_TEST="$SKIP_SMOKE_TEST" "$SCRIPT_DIR/build-patched-tarball.sh" "$DEB_ARG" "$BUILD_DIR" "$PKGREL"

# Read build info
# shellcheck disable=SC1091
source "$BUILD_DIR/build-info.txt"
log_info "Built version: $VERSION (electron ${ELECTRON_VERSION:-unknown})"
log_info "Tarball: $TARBALL"
log_info "SHA256: $SHA256"

# The local package uses only the verified tarball for this build.
case "$ARCH" in
    amd64) PKG_ARCH=x86_64 ;;
    arm64) PKG_ARCH=aarch64 ;;
    *) log_error "Unsupported .deb architecture: $ARCH"; exit 1 ;;
esac
if [[ $PKG_ARCH != "$(uname -m)" ]]; then
    log_error "makepkg needs a $PKG_ARCH host for this .deb"
    exit 1
fi
log_info "Generating PKGBUILD..."
SHA256SUM_AARCH64="" DOWNLOAD_URL_AARCH64="" \
    "$SCRIPT_DIR/generate-pkgbuild.sh" "$VERSION" "$SHA256" "file://$TARBALL" "$PKGREL" > "$BUILD_DIR/PKGBUILD"
cp "$PROJECT_DIR/packaging/arch/claude-desktop-next.install" "$BUILD_DIR/"

# Override makepkg's user-configurable destinations to avoid picking an
# earlier package or a stale archive with the same version from SRCDEST.
log_info "Building Arch package..."
cd "$BUILD_DIR"
SRCDEST="$BUILD_DIR" PKGDEST="$BUILD_DIR" PKGEXT=.pkg.tar.zst makepkg -Csf --noconfirm
PKG_FILE="$BUILD_DIR/claude-desktop-next-$VERSION-$PKGREL-$PKG_ARCH.pkg.tar.zst"
if [[ ! -s $PKG_FILE ]]; then
    log_error "Build failed - missing package: $PKG_FILE"
    exit 1
fi
log_info "Package built successfully: $PKG_FILE"

# Install if requested
if [ "$INSTALL_AFTER_BUILD" = true ]; then
    log_info "Installing package..."
    sudo pacman -U "$PKG_FILE"
    log_info "Installation complete! Run 'claude-desktop' to start."
else
    echo ""
    log_info "To install the package, run:"
    printf '  sudo pacman -U %q\n' "$PKG_FILE"
fi

echo ""
log_info "Build complete!"
