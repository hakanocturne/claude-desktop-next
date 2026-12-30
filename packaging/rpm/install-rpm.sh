#!/bin/bash
# Set up a signed Claude Desktop Next repository for rpm.
# Usage: sudo env CLAUDE_DESKTOP_NEXT_SIGNING_FINGERPRINT=<trusted-fingerprint> bash install-rpm.sh
# The signing fingerprint must come from the operator independently of the download.
set -euo pipefail

REPO_URL="${CLAUDE_DESKTOP_NEXT_REPO_URL:-https://hakanocturne.github.io/claude-desktop-next}"
REPO_FILE="/etc/yum.repos.d/claude-desktop-next.repo"

# Check root
if [ "$(id -u)" -ne 0 ]; then
  echo "Error: This script must be run as root (use sudo)."
  exit 1
fi

# Detect and validate architecture
ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|aarch64) ;;
  *) echo "Error: Unsupported architecture: $ARCH (supported: x86_64, aarch64)"; exit 1 ;;
esac
echo "  Detected architecture: $ARCH"

echo "Setting up Claude Desktop Next RPM repository..."

# Validate a single primary key and this repository's signed metadata in a
# temporary keyring before changing the machine's trust or package sources.
EXPECTED="${CLAUDE_DESKTOP_NEXT_SIGNING_FINGERPRINT:-}"
EXPECTED="${EXPECTED^^}"
if [[ ! $EXPECTED =~ ^([A-F0-9]{40}|[A-F0-9]{64})$ ]]; then
  echo 'Supply the trusted Next signing fingerprint in CLAUDE_DESKTOP_NEXT_SIGNING_FINGERPRINT.' >&2
  exit 1
fi
REPO_URL=${REPO_URL%/}
if [[ ! $REPO_URL =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._~-]+)*$ ]]; then
  echo 'Expected an HTTPS repository URL.' >&2
  exit 1
fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
curl -fsSL "$REPO_URL/gpg-key.asc" -o "$work/key.asc"
actual=$(gpg --no-options --homedir "$work" --batch --with-colons --show-keys "$work/key.asc" |
  awk -F: '$1 == "pub" { primary = 1; count++ }
           $1 == "fpr" && primary { print $10; primary = 0 }
           END { if (count != 1) exit 1 }')
if [[ $actual != "$EXPECTED" ]]; then
  echo 'Repository key does not match the trusted Next signing fingerprint.' >&2
  exit 1
fi
gpg --no-options --homedir "$work" --batch --dearmor -o "$work/key.gpg" "$work/key.asc"
curl -fsSL "$REPO_URL/rpm/repodata/repomd.xml" -o "$work/repomd.xml"
curl -fsSL "$REPO_URL/rpm/repodata/repomd.xml.asc" -o "$work/repomd.xml.asc"
gpgv --keyring "$work/key.gpg" "$work/repomd.xml.asc" "$work/repomd.xml"
KEYFILE=/etc/pki/rpm-gpg/RPM-GPG-KEY-claude-desktop-next
install -Dm644 "$work/key.asc" "$KEYFILE"
rpm --import "$KEYFILE"

# Add repository
cat > "$REPO_FILE" <<EOF
[claude-desktop-next]
name=Claude Desktop Next for Linux
baseurl=$REPO_URL/rpm/
enabled=1
gpgcheck=1
gpgkey=file://$KEYFILE
repo_gpgcheck=1
metadata_expire=300
EOF
echo "  Repository added to $REPO_FILE"

# Update package cache
if command -v dnf &>/dev/null; then
  dnf makecache --repo=claude-desktop-next -q
elif command -v yum &>/dev/null; then
  yum makecache --disablerepo='*' --enablerepo=claude-desktop-next -q
fi

echo ""
echo "Done! Install Claude Desktop Next with:"
echo ""
echo "  sudo dnf install claude-desktop-next"
echo ""
echo "Future updates via: sudo dnf upgrade claude-desktop-next"
