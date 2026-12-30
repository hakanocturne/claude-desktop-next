#!/usr/bin/env bash
# Shared source selection for the Arch, Debian and RPM local entry points.
# The ingest script verifies and downloads exactly CLAUDE_DESKTOP_WANT_VERSION.
resolve_local_deb() {
    local repo="$1" mode="${2:-}" value="${3:-}"
    local apt_base="${CLAUDE_DESKTOP_APT_URL:-https://downloads.claude.ai/claude-desktop/apt/stable}"
    if (( $# > 3 )) || [[ $mode == --latest && $# != 2 ]]; then
        echo 'Choose only one of --deb PATH, --version X or --latest.' >&2
        return 1
    fi
    case "$mode" in
        --deb)
            if [[ ! -f $value ]]; then
                echo "Local .deb not found: $value" >&2
                return 1
            fi
            DEB_ARG=$(realpath -- "$value")
            unset CLAUDE_DESKTOP_WANT_VERSION
            return 0
            ;;
        --latest) unset CLAUDE_DESKTOP_WANT_VERSION ;;
        --version) export CLAUDE_DESKTOP_WANT_VERSION="$value" ;;
        '')
            if [[ -z ${CLAUDE_DESKTOP_WANT_VERSION:-} ]]; then
                CLAUDE_DESKTOP_WANT_VERSION=$(<"$repo/.upstream-version")
                export CLAUDE_DESKTOP_WANT_VERSION
            fi
            ;;
        *) return 1 ;;
    esac
    if [[ $mode != --latest && ! ${CLAUDE_DESKTOP_WANT_VERSION:-} =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
        echo 'Expected a Claude Desktop version in X.Y.Z form.' >&2
        return 1
    fi
    if [[ -z ${CLAUDE_DEB_ARCH:-} ]]; then
        case "$(uname -m)" in
            x86_64) CLAUDE_DEB_ARCH=amd64 ;;
            aarch64|arm64) CLAUDE_DEB_ARCH=arm64 ;;
            *) echo 'Supported build architectures: x86_64 and aarch64.' >&2; return 1 ;;
        esac
    fi
    export CLAUDE_DEB_ARCH
    DEB_ARG="${apt_base%/}/dists/stable/main/binary-${CLAUDE_DEB_ARCH}/Packages"
    echo "Using Claude Desktop ${CLAUDE_DESKTOP_WANT_VERSION:-latest} ($CLAUDE_DEB_ARCH) from apt."
}
