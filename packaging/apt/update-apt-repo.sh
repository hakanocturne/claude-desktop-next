#!/bin/bash
# update-apt-repo.sh — Build APT repository metadata from .deb files
#
# Usage: update-apt-repo.sh <deb_file> <repo_dir> <gpg_key_id>
#
# Multi-arch support: the architecture is read from the .deb control fields.
# The script places packages in deb/<arch>/ subdirectories and generates
# a combined Packages index covering all architectures.
#
# 1. Checks the package name and architecture (amd64 or arm64)
# 2. Copies new .deb into repo_dir/deb/<arch>/
# 3. Prunes old versions per arch (keeps latest 1)
# 4. Generates Packages, Packages.gz, Release (covering all arches)
# 5. GPG-signs Release (Release.gpg + InRelease)

set -euo pipefail

DEB_FILE="$1"
REPO_DIR="$2"
GPG_KEY_ID="$3"

if [ ! -f "$DEB_FILE" ]; then
  echo "ERROR: .deb file not found: $DEB_FILE"
  exit 1
fi

DEB_BASENAME=$(basename "$DEB_FILE")
DEB_ARCH=$(dpkg-deb -f "$DEB_FILE" Architecture)
if [[ $(dpkg-deb -f "$DEB_FILE" Package) != claude-desktop-next ||
      ! $DEB_ARCH =~ ^(amd64|arm64)$ || $DEB_BASENAME != claude-desktop-next_*_"$DEB_ARCH".deb ]]; then
    echo "ERROR: expected a Next amd64 or arm64 package: $DEB_BASENAME" >&2
    exit 1
fi
REPO_DIR=$(realpath -m -- "$REPO_DIR")

echo "=== Updating APT repository ==="
echo "  .deb file:  $DEB_FILE"
echo "  Arch:       $DEB_ARCH"
echo "  Repo dir:   $REPO_DIR"
echo "  GPG key:    $GPG_KEY_ID"

# Create directory structure for this architecture
mkdir -p "$REPO_DIR/deb/$DEB_ARCH"

# Copy new .deb
cp "$DEB_FILE" "$REPO_DIR/deb/$DEB_ARCH/"
echo "Copied $DEB_BASENAME to deb/$DEB_ARCH/"

# Only prune earlier versions of Next for this architecture.
for old in "$REPO_DIR/deb/$DEB_ARCH/claude-desktop-next_"*.deb; do
    if [[ -f $old && ${old##*/} != "$DEB_BASENAME" ]]; then
        rm -f -- "$old"
    fi
done

# Generate combined Packages index covering all architectures
cd "$REPO_DIR/deb"

# Build Packages from all arch subdirectories
> Packages
for arch_dir in */; do
    arch_dir="${arch_dir%/}"
    [ -d "$arch_dir" ] || continue
    # Only process directories that contain .deb files
    for package in "$arch_dir"/*.deb; do
        [[ -f $package ]] || continue
        if [[ $(dpkg-deb -f "$package" Package) != claude-desktop-next ]]; then
            echo "ERROR: unrelated package in Next repository: $package" >&2
            exit 1
        fi
    done
    dpkg-scanpackages --multiversion --arch "$arch_dir" "$arch_dir/" >> Packages
done

gzip -9c Packages > Packages.gz
echo "Generated Packages index ($(wc -l < Packages) lines, arches: $(ls -d */ 2>/dev/null | tr -d '/' | tr '\n' ' '))"

# Generate Release file
apt-ftparchive release . > Release
echo "Generated Release file"

# GPG sign
rm -f Release.gpg InRelease
gpg --batch --yes --default-key "$GPG_KEY_ID" --detach-sign --armor -o Release.gpg Release
gpg --batch --yes --default-key "$GPG_KEY_ID" --clearsign -o InRelease Release
echo "Signed Release (Release.gpg + InRelease)"

echo "=== APT repository updated ==="
