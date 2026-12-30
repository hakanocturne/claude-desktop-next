#!/usr/bin/env bash
# Verify a local build or downloaded Next release in a disposable container.
# Usage: verify-install-channel.sh <apt|dnf|pacman|nix> X.Y.Z N <package|--installed> [prefix]
# For Nix, pass the store path or the x86_64 release tarball as the package.
set -euo pipefail

die() { echo "verify-install-channel: $*" >&2; exit 1; }
[[ $# == 4 || $# == 5 ]] || die 'expected a channel, version, release number and package or --installed'
channel=$1
version=$2
release=$3
input=$4
prefix=${5:-/usr}
package=claude-desktop-next
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && $release =~ ^[1-9][0-9]*$ ]] || die 'expected X.Y.Z and a positive release number'
expected="$version-$release"
tag="v$version"
if [[ $release != 1 ]]; then tag+="-$release"; fi

# Preflight the package identity before installing it. Never run a command
# scraped from documentation or fall through to a similarly named AUR package.
if [[ $input != --installed && $channel != nix ]]; then
  [[ -f $input ]] || die "package file missing: $input"
  input=$(realpath -- "$input")
  case $channel in
    apt) metadata="$(dpkg-deb -f "$input" Package) $(dpkg-deb -f "$input" Version)" ;;
    dnf) metadata=$(rpm -qp --qf '%{NAME} %{VERSION}-%{RELEASE}' "$input") ;;
    pacman) metadata=$(pacman -Qp "$input") ;;
    *) die "unsupported Next channel: $channel" ;;
  esac
  [[ $metadata == "$package $expected" ]] || die "expected $package $expected, got $metadata"
  case $channel in
    apt) apt-get install -y "$input" ;;
    dnf) dnf install -y "$input" ;;
    pacman) pacman -U --noconfirm "$input" ;;
  esac
fi

case $channel in
  apt)
    format=deb
    got=$(dpkg-query -W -f='${Version}' "$package")
    ;;
  dnf)
    format=rpm
    got=$(rpm -q --qf '%{VERSION}-%{RELEASE}' "$package")
    ;;
  pacman)
    format=pacman
    got=$(pacman -Q "$package" | cut -d' ' -f2)
    ;;
  nix)
    format=nix
    if [[ -d $input ]]; then
      prefix=$input
    elif [[ $input != --installed ]]; then
      prefix=$(bash "$(dirname "$0")/nix-build-local.sh" "$input")
    fi
    # Nix's derivation name omits pkgrel. The release stamp includes it.
    [[ ${prefix##*/} == *-"$package"-* ]] || die "unexpected Nix store name: $prefix"
    got=${prefix##*"-$package-"}
    expected=$version
    ;;
  *) die "unsupported Next channel: $channel" ;;
esac
[[ $got == "$expected" ]] || die "$channel installed $got, expected $expected"
[[ -x $prefix/bin/claude-desktop ]] || die "missing launcher in $prefix/bin"
stamp="$prefix/lib/claude-desktop/resources/cdb-release.json"
[[ -f $stamp ]] || die "missing $stamp"
printf -v expected_stamp '{"tag":"%s","format":"%s"}' "$tag" "$format"
[[ $(<"$stamp") == "$expected_stamp" ]] || die "expected $expected_stamp in $stamp"
echo "OK: $channel installed $package $tag"
