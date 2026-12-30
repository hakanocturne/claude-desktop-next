#!/bin/bash
# Set up a signed Claude Desktop Next repository for pacman.
# Usage: sudo env CLAUDE_DESKTOP_NEXT_SIGNING_FINGERPRINT=<trusted-fingerprint> bash install-pacman.sh
# The signing fingerprint must come from the operator independently of the download.
set -euo pipefail

REPO_URL="${CLAUDE_DESKTOP_NEXT_REPO_URL:-https://hakanocturne.github.io/claude-desktop-next}"
SERVER_URL="${CLAUDE_DESKTOP_NEXT_PACMAN_URL:-https://github.com/hakanocturne/claude-desktop-next/releases/latest/download}"
PACMAN_CONF="/etc/pacman.conf"
BACKUP_PATH="/etc/pacman.conf.claude-desktop-next.bak"
MARKER="# Added by install-pacman.sh - Claude Desktop Next repository"

# Check root
if [ "$(id -u)" -ne 0 ]; then
  echo "Error: This script must be run as root (use sudo)."
  exit 1
fi

# Require pacman itself before touching anything
for cmd in pacman pacman-key; do
  if ! command -v "$cmd" &>/dev/null; then
    echo "Error: $cmd not found - this script only works on Arch-based systems."
    echo "       On Debian/Ubuntu use install.sh, on Fedora/RHEL use install-rpm.sh."
    exit 1
  fi
done
if ! command -v gpg &>/dev/null; then
  echo "Error: gpg not found - install the gnupg package first (pacman -S gnupg)."
  exit 1
fi

# Detect and validate architecture, and map it to the repository name
ARCH="$(uname -m)"
case "$ARCH" in
  x86_64)  REPO_NAME="claude-desktop-next" ;;
  aarch64) REPO_NAME="claude-desktop-next-aarch64" ;;
  *) echo "Error: Unsupported architecture: $ARCH (supported: x86_64, aarch64)"; exit 1 ;;
esac
echo "  Detected architecture: $ARCH (repository: $REPO_NAME)"

echo "Setting up Claude Desktop Next pacman repository..."

# Validate a single primary key and this repository's signed metadata in a
# temporary keyring before changing the machine's trust or package sources.
EXPECTED="${CLAUDE_DESKTOP_NEXT_SIGNING_FINGERPRINT:-}"
EXPECTED="${EXPECTED^^}"
if [[ ! $EXPECTED =~ ^([A-F0-9]{40}|[A-F0-9]{64})$ ]]; then
  echo 'Supply the trusted Next signing fingerprint in CLAUDE_DESKTOP_NEXT_SIGNING_FINGERPRINT.' >&2
  exit 1
fi
REPO_URL=${REPO_URL%/}
SERVER_URL=${SERVER_URL%/}
for url in "$REPO_URL" "$SERVER_URL"; do
  if [[ ! $url =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._~-]+)*$ ]]; then
    echo 'Expected an HTTPS repository URL.' >&2
    exit 1
  fi
done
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
curl -fsSL "$SERVER_URL/$REPO_NAME.db" -o "$work/repo.db"
curl -fsSL "$SERVER_URL/$REPO_NAME.db.sig" -o "$work/repo.db.sig"
gpgv --keyring "$work/key.gpg" "$work/repo.db.sig" "$work/repo.db"
CONF_TMP="$work/pacman.conf"

# --lsign-key needs the keyring's own local signing key ("Pacman Keyring Master
# Key"). A normal Arch install already has one, but containers, chroots and
# wiped keyrings do not, and there the failure is a cryptic "There is no secret
# key available to sign with". --init is idempotent (it only creates what is
# missing and never drops existing keys), so run it unconditionally first.
pacman-key --init

# Both steps are required: --add imports the key into the pacman keyring,
# --lsign-key signs it with the machine's local key so pacman actually trusts it.
# Without the local signature every package from this repo is rejected.
pacman-key --add "$work/key.asc"
pacman-key --lsign-key "$EXPECTED"
echo "  GPG key $EXPECTED imported and locally signed"

# Add the repository to /etc/pacman.conf. pacman has no conf.d drop-in
# directory, so the file has to be edited in place. Back it up once, then strip
# any stanza we previously wrote (either arch) and append a fresh one - a
# duplicated section makes pacman warn and can shadow the newer definition.
# Appending is also the only safe position: repo sections must come after
# [options], and the end of the file is always past it.
if [ ! -f "$BACKUP_PATH" ]; then
  cp -a "$PACMAN_CONF" "$BACKUP_PATH"
  echo "  Backed up $PACMAN_CONF to $BACKUP_PATH"
fi

# Replace only Next sections, preserving other configured repositories.
awk -v marker="$MARKER" '
    $0 == marker { next }
    /^[[:space:]]*\[/ {
        ours = ($0 ~ /^[[:space:]]*\[claude-desktop-next(-aarch64)?\][[:space:]]*$/)
    }
    ours { next }
    { lines[++n] = $0; if ($0 ~ /[^[:space:]]/) last = n }
    END { for (i = 1; i <= last; i++) print lines[i] }
' "$PACMAN_CONF" > "$CONF_TMP"

{
  echo ""
  echo "$MARKER"
  echo "[$REPO_NAME]"
  echo "SigLevel = Required DatabaseRequired"
  echo "Server = $SERVER_URL"
} >> "$CONF_TMP"

# Write the content back into the existing file to keep its inode, owner and mode.
cat "$CONF_TMP" > "$PACMAN_CONF"
echo "  Repository [$REPO_NAME] added to $PACMAN_CONF"

# Refresh package databases so our new repo has one. pacman has no per-repo
# refresh flag, so this refreshes every configured repo's database - metadata
# only, nothing is installed or upgraded. We deliberately never run -Syu, which
# would upgrade the user's whole system unprompted. Installing on top of a bare
# -Sy would be a partial upgrade, which Arch does not support - hence the
# closing instruction below tells the user to install with -Syu.
pacman -Sy

echo ""
echo "Done! Install Claude Desktop Next with:"
echo ""
echo "  sudo pacman -Syu claude-desktop-next"
echo ""
echo "The -Syu is intentional: Arch does not support partial upgrades, so a"
echo "package must always be installed together with a full system upgrade."
echo ""
echo "Future updates via: sudo pacman -Syu"
