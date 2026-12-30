#!/bin/bash
# update-rpm-repo.sh — Sign RPM and build repository metadata
#
# Usage: update-rpm-repo.sh <rpm_file> <repo_dir> <gpg_key_id>
#
# IMPORTANT: This script must run inside a Fedora/RHEL container (or host)
# where rpm-sign and createrepo_c are native packages. Do NOT run on Ubuntu.
#
# 1. Checks the package name and architecture (x86_64 or aarch64)
# 2. Copies new .rpm into repo_dir/rpm/<arch>/
# 3. GPG-signs the RPM package (rpmsign --addsign)
# 4. Verifies the signature (rpm -K)
# 5. Prunes old versions per arch (keeps latest 1)
# 6. Runs createrepo_c to generate repodata/
# 7. GPG-signs repodata/repomd.xml (detached armored signature)

set -euo pipefail

RPM_FILE="$1"
REPO_DIR="$2"
GPG_KEY_ID="$3"

if [ ! -f "$RPM_FILE" ]; then
  echo "ERROR: .rpm file not found: $RPM_FILE"
  exit 1
fi

RPM_BASENAME=$(basename "$RPM_FILE")
RPM_ARCH=$(rpm -qp --qf '%{ARCH}' "$RPM_FILE")
if [[ $(rpm -qp --qf '%{NAME}' "$RPM_FILE") != claude-desktop-next ||
      ! $RPM_ARCH =~ ^(x86_64|aarch64)$ || $RPM_BASENAME != claude-desktop-next-*."$RPM_ARCH".rpm ]]; then
    echo "ERROR: expected a Next x86_64 or aarch64 package: $RPM_BASENAME" >&2
    exit 1
fi
REPO_DIR=$(realpath -m -- "$REPO_DIR")

echo "=== Updating RPM repository ==="
echo "  .rpm file:  $RPM_FILE"
echo "  Arch:       $RPM_ARCH"
echo "  Repo dir:   $REPO_DIR"
echo "  GPG key:    $GPG_KEY_ID"

# Create directory structure for this architecture
mkdir -p "$REPO_DIR/rpm/$RPM_ARCH"

# Copy new .rpm
cp "$RPM_FILE" "$REPO_DIR/rpm/$RPM_ARCH/"
echo "Copied $RPM_BASENAME to rpm/$RPM_ARCH/"

# Set signing macros for this command only.
rpmsign --define "_gpg_name $GPG_KEY_ID" \
  --define '__gpg_sign_cmd %{__gpg} --batch --verbose --no-armor --no-secmem-warning -u "%{_gpg_name}" -sbo %{__signature_filename} --digest-algo sha256 %{__plaintext_filename}' \
  --addsign "$REPO_DIR/rpm/$RPM_ARCH/$RPM_BASENAME"

# Verify signature with rpm -K (works natively on Fedora)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
gpg --armor --export "$GPG_KEY_ID" > "$work/rpm-verify-key.asc"
mkdir "$work/verify-db"
rpm --dbpath "$work/verify-db" --import "$work/rpm-verify-key.asc"
rpm --dbpath "$work/verify-db" -K "$REPO_DIR/rpm/$RPM_ARCH/$RPM_BASENAME" | grep -qi "signatures ok" || {
  echo "ERROR: RPM signature verification failed for $RPM_BASENAME"
  exit 1
}
echo "Signed and verified $RPM_BASENAME"

# Never sign a mixed repository or prune another package's files.
for package in "$REPO_DIR/rpm"/*/*.rpm; do
    [[ -f $package ]] || continue
    if [[ $(rpm -qp --qf '%{NAME}' "$package") != claude-desktop-next ]]; then
        echo "ERROR: unrelated package in Next repository: $package" >&2
        exit 1
    fi
done
for old in "$REPO_DIR/rpm/$RPM_ARCH/claude-desktop-next-"*.rpm; do
    if [[ -f $old && ${old##*/} != "$RPM_BASENAME" ]]; then
        rm -f -- "$old"
    fi
done

# Generate repository metadata (createrepo_c handles multi-arch natively)
cd "$REPO_DIR/rpm"
createrepo_c --update .
echo "Generated repodata/ (arches: $(ls -d */ 2>/dev/null | tr -d '/' | tr '\n' ' '))"

# GPG sign repomd.xml (detached armored signature)
rm -f repodata/repomd.xml.asc
gpg --batch --yes --default-key "$GPG_KEY_ID" --detach-sign --armor \
  -o repodata/repomd.xml.asc repodata/repomd.xml
echo "Signed repodata/repomd.xml"

echo "=== RPM repository updated ==="
