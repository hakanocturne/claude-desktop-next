FROM archlinux:base-devel
RUN pacman -Syu --noconfirm --needed python curl nodejs npm git imagemagick shellcheck \
        nim binutils tar zstd xz gnupg asar desktop-file-utils \
    && python3 -I -c 'import lzma' \
    && nimble install -y regex \
    && printf 'import regex\ndiscard re2"a"\n' > /tmp/probe.nim \
    && nim c --hints:off -o:/tmp/probe /tmp/probe.nim
