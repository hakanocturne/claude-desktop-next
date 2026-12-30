#!/usr/bin/env bash
# Offline test of local artifact selection and installed identity. No installs.
set -euo pipefail
root=$(cd "$(dirname "$0")/../../.." && pwd)
verify="$root/scripts/verify-install-channel.sh"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
prefix="$work/fixture-claude-desktop-next-20.3155.2"
mkdir -p "$prefix/bin" "$prefix/lib/claude-desktop/resources"
stamp="$prefix/lib/claude-desktop/resources/cdb-release.json"
printf '#!/bin/sh\nexit 99\n' > "$prefix/bin/claude-desktop"
chmod +x "$prefix/bin/claude-desktop"

# Bash exports the stand-ins only to the verifier, which reads a synthetic
# package manager database rather than the host's db.
pacman() {
  case $1 in
    -Qp) cat "$2" ;;
    -U) echo install >> "$calls" ;;
    -Q) echo "$2 20.3155.2-3" ;;
    *) return 1 ;;
  esac
}
dpkg-query() { echo '20.3155.2-3'; }
rpm() { echo '20.3155.2-3'; }
export -f pacman dpkg-query rpm
export calls="$work/calls"
reject() {
  if bash "$verify" "$@" > /dev/null 2>&1; then
    echo "unexpected success: $*" >&2
    exit 1
  fi
}
for channel in apt dnf pacman; do
  case $channel in
    apt) format=deb ;;
    dnf) format=rpm ;;
    pacman) format=pacman ;;
  esac
  printf '{"tag":"v20.3155.2-3","format":"%s"}\n' "$format" > "$stamp"
  bash "$verify" "$channel" 20.3155.2 3 --installed "$prefix"
  reject "$channel" 20.3155.2 2 --installed "$prefix"
done
file="$work/Next package.pkg.tar.zst"
echo 'claude-desktop-extra 20.3155.2-3' > "$file"
reject pacman 20.3155.2 3 "$file" "$prefix"
echo 'claude-desktop-next 20.3155.2-2' > "$file"
reject pacman 20.3155.2 3 "$file" "$prefix"
[[ ! -e $calls ]]
echo 'claude-desktop-next 20.3155.2-3' > "$file"
bash "$verify" pacman 20.3155.2 3 "$file" "$prefix"
[[ $(<"$calls") == install ]]
reject nix 20.3155.2 3 "$prefix"
echo '{"tag":"v20.3155.2","format":"nix"}' > "$stamp"
bash "$verify" nix 20.3155.2 1 "$prefix"
reject nix 20.3155.2 2 "$prefix"
reject aur 20.3155.2 1 --installed "$prefix"
reject gentoo 20.3155.2 1 --installed "$prefix"
