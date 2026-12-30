#!/bin/bash
# Set up a signed Claude Desktop Next repository for apt.
# Usage: sudo env CLAUDE_DESKTOP_NEXT_SIGNING_FINGERPRINT=<trusted-fingerprint> bash install.sh
# The signing fingerprint must come from the operator independently of the download.
set -euo pipefail

REPO_URL="${CLAUDE_DESKTOP_NEXT_REPO_URL:-https://hakanocturne.github.io/claude-desktop-next}"
KEYRING_PATH="/etc/apt/keyrings/claude-desktop-next.gpg"
SOURCES_PATH="/etc/apt/sources.list.d/claude-desktop-next.sources"

# Check root
if [ "$(id -u)" -ne 0 ]; then
  echo "Error: This script must be run as root (use sudo)."
  exit 1
fi

echo "Setting up Claude Desktop Next APT repository..."

# Detect architecture for APT
case "$(dpkg --print-architecture)" in
  arm64)  APT_ARCH="arm64" ;;
  amd64)  APT_ARCH="amd64" ;;
  *)      echo "Error: Unsupported architecture: $(dpkg --print-architecture) (supported: amd64, arm64)"; exit 1 ;;
esac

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
curl -fsSL "$REPO_URL/deb/InRelease" -o "$work/InRelease"
gpgv --keyring "$work/key.gpg" "$work/InRelease"
install -Dm644 "$work/key.gpg" "$KEYRING_PATH"

# Add repository source (DEB822 format)
cat > "$SOURCES_PATH" <<EOF
Types: deb
URIs: $REPO_URL/deb/
Suites: ./
Signed-By: $KEYRING_PATH
Architectures: $APT_ARCH
EOF
echo "  Repository added to $SOURCES_PATH"

# Update only our repo's package list
APT_TMPDIR="$work/sources"
mkdir "$APT_TMPDIR"
ln -s "$SOURCES_PATH" "$APT_TMPDIR/"
apt-get update \
  -o Dir::Etc::sourcelist="/dev/null" \
  -o Dir::Etc::sourceparts="$APT_TMPDIR" \
  -o APT::Get::List-Cleanup="0" -qq

echo ""
echo "Done! Install Claude Desktop Next with:"
echo ""
echo "  sudo apt install claude-desktop-next"
echo ""
echo "Future updates via: sudo apt update && sudo apt upgrade"
