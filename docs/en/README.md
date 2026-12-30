<div align="center">

# Claude Desktop Next

![License: MIT](https://img.shields.io/badge/license-MIT-7aa2f7?style=flat-square&labelColor=2b2d42)
[![Release](https://img.shields.io/github/v/release/hakanocturne/claude-desktop-next?style=flat-square&labelColor=2b2d42&color=e0af68)](https://github.com/hakanocturne/claude-desktop-next/releases)
![X11 and Wayland](https://img.shields.io/badge/Linux-X11%20%2F%20Wayland-9ece6a?style=flat-square&labelColor=2b2d42&logo=linux&logoColor=white)

[双语](../../README.md) | [简体中文](../zh-CN/README.md) | [English](README.md)

</div>

## About

I couldn't find an official Claude Desktop package for CachyOS, the Arch-based distro I use. That's how I came across [Claude Desktop Extra](https://github.com/patrickjaja/claude-desktop-extra). I liked it and eventually decided to maintain my own version so I could add a few personal touches.

> [!NOTE]
> I originally made Next for my own use, so I can't guarantee the stability or compatibility of the extra features.

Next repackages [Anthropic's official Linux `.deb`](https://code.claude.com/docs/en/desktop-linux), keeping the original interface and tools while improving support for a range of Linux distributions and desktop environments.

<a id="quick-install"></a>

## Installation

> [!WARNING]
> The package is called `claude-desktop-next`. If you have [Extra from the AUR](https://aur.archlinux.org/packages/claude-desktop-extra) installed, pacman will ask to remove the old package. Next uses your existing settings.

Download the package for your distribution and architecture from [Releases](https://github.com/hakanocturne/claude-desktop-next/releases/latest). On an x86_64 Arch-based system, run the following command from the download directory.

```sh
sudo pacman -U ./claude-desktop-next-20.10192.1-1-x86_64.pkg.tar.zst
```

<a id="from-source"></a>

You can also build Next from source. The JavaScript syntax check requires Node.js 24 or later. The example below uses an Arch-based distribution.

```sh
sudo pacman -S --needed base-devel git curl gnupg python nodejs asar nim
nimble install regex

git clone https://github.com/hakanocturne/claude-desktop-next.git
cd claude-desktop-next
./scripts/build-local.sh --install
```

The script downloads the version listed in `.upstream-version` from Anthropic's apt repository, verifies the signature and SHA-256 checksum, then uses `makepkg` to build the package in `build/` and prompts you to install it. Add `--latest` to try the latest official build.

```sh
claude-desktop
```

If you already have the official `.deb`, pass its path with `--deb`. To update Next, pull the latest source, rebuild the package and reinstall it.

Use [build-ubuntu-local.sh](../../scripts/build-ubuntu-local.sh) on Debian and Ubuntu, or [build-fedora-local.sh](../../scripts/build-fedora-local.sh) on Fedora and RHEL.

<a id="multiple-profiles"></a>

## Multiple accounts

Each [profile](profiles.md) stores its own sign-in state, settings and logs. You can keep several windows open at once, using your claude.ai subscription in one and a different gateway in another.

For a work account, create a `work` profile and use it to launch Claude.

```sh
claude-desktop --create-profile=work
claude-desktop --profile=work
```

After that, select **Claude (work)** from the applications menu to open it.

<a id="the-extra-settings"></a>

## Extra settings

**Settings - Extra** supports Simplified Chinese, Traditional Chinese and English. It follows Claude's interface language by default. With third-party inference, you can set it separately under **Deployment - Extra language**.

<a id="custom-models"></a>
<a id="third-party--enterprise-inference"></a>

### Models and Deployment

- To use your own API key just for local Code sessions, add a provider and model under **Models**, turn on **Custom models**, then reload the Code tab. The new model appears after the Claude models included in your subscription. [Custom models](custom-models.md)
- To use the same inference provider for Chat, Cowork and Code, select `3P` under **Deployment**, enter the connection details and restart Claude. [Third-party inference](third-party-inference.md)

<a id="computer-use"></a>

### Computer Use

Computer Use on Niri, Sway and Hyprland requires [wlroots-bridge](https://github.com/patrickjaja/wlroots-bridge). If you leave it out of the package, Computer Use won't work on these desktops.

Before building, set `WLROOTS_BRIDGE_BIN` to the compiled binary or put the source in `../computer-use/wlroots-bridge/` so the build script can compile it with Cargo. For other desktops, see the [list of bridges](computer-use-dependencies.md).

<a id="quick-entry"></a>

### Quick Entry

Bind `claude-desktop --toggle` to a shortcut to open the input box on the screen under your pointer. For your work account, use `claude-desktop --profile=work --toggle` instead. [Shortcut setup by desktop](quick-entry.md)

### File locations

| Path | Contents |
| --- | --- |
| `~/.config/Claude/` | Default profile |
| `~/.config/Claude-work/` | The `work` profile |
| `~/.config/Claude-3p/` | Third-party inference data for the default profile |
| `~/.config/Claude/claude-desktop-extra.jsonc` | Manual settings that take precedence over values saved in the app |
| `~/.config/Claude/themes.d/` | Custom themes |

<a id="troubleshooting"></a>
<a id="debugging"></a>
<a id="known-limitations"></a>

## Troubleshooting

If a shortcut does nothing or Claude can't see your screen, run `--diagnose`. Use the first command for the default profile or the second for `work`.

```sh
claude-desktop --diagnose
claude-desktop --profile=work --diagnose
```

The report lists your session type, available desktop portals and bridges, and any missing libraries. [Log locations and common issues](troubleshooting.md)

<a id="development"></a>
<a id="patches"></a>

## Patches

If a patch no longer matches after an upstream update, the build stops and prints its name. Look it up in the [patch list](patches.md) to find the source.

| Directory | Contents |
| --- | --- |
| `patches/linux/` | 41 Linux fixes |
| `patches/community/` | 27 optional features |
| `patches/core/` | 12 shared patches, including profiles and Extra settings |
| `js/` | JavaScript and stylesheets embedded by the Nim patches |
| `packaging/` | Distribution packaging files |

### Before submitting a PR

After editing a patch in `patches/community/`, rebuild and run the community tests from the repository root.

```sh
make -C patches -j"$(nproc)"
bash scripts/run-feature-tests.sh community
```

For features with a switch, test with it both on and off. See [AGENTS.md](../../AGENTS.md) for the remaining checks.

<a id="custom-themes"></a>
<a id="quick-write"></a>
<a id="cowork-setup-needs-devkvm"></a>
<a id="feature-flag-overrides-advanced"></a>
<a id="command-line-flags"></a>
<a id="install-as-app-artifacts"></a>

## Documentation

[Full documentation index](../README.md)

| Guide | Contents |
| --- | --- |
| [Themes](themes.md) | Choose a theme, write your own or use wallpaper colors |
| [Computer Use](computer-use.md) | Choose a display and check which windows Claude can see |
| [Cowork](cowork.md) | Set up a local VM or link this computer to cloud tasks |
| [Quick write](quick-write.md) | Check desktop support for dictation and set a hotkey |
| [Feature flags](feature-flags.md) | Override the flags Claude reads at startup |
| [Command line](command-line.md) | Launch options and [environment variables](environment-variables.md) |

<details>
<summary>Upstream Extra installation commands · <code>claude-desktop-extra</code></summary>

These commands install packages published by [claude-desktop-extra](https://github.com/patrickjaja/claude-desktop-extra) and its community. To install Next, follow the [installation steps above](#quick-install).

| Distribution | Command |
| --- | --- |
| Arch / Manjaro (AUR) | `yay -S claude-desktop-extra` |
| Debian / Ubuntu | `curl -fsSL https://patrickjaja.github.io/claude-desktop-extra/install.sh \| sudo bash && sudo apt install claude-desktop-extra` |
| Fedora / RHEL | `curl -fsSL https://patrickjaja.github.io/claude-desktop-extra/install-rpm.sh \| sudo bash && sudo dnf install claude-desktop-extra` |
| NixOS / Nix | `nix run github:patrickjaja/claude-desktop-extra` |

<a name="arch-linux--manjaro-pacman-repository"></a>
<a id="install-pacman"></a>

**Arch Linux (pacman)**

```bash
curl -fsSL https://patrickjaja.github.io/claude-desktop-extra/install-pacman.sh | sudo bash   # repo + signing key, once
sudo pacman -Syu claude-desktop-extra
```

<a name="debian--ubuntu-apt-repository"></a>
<a id="install-deb"></a>

**Debian / Ubuntu (.deb)**

```sh
wget https://github.com/patrickjaja/claude-desktop-extra/releases/download/v20.3155.2-3/claude-desktop-extra_20.3155.2-3_amd64.deb
sudo apt install ./claude-desktop-extra_20.3155.2-3_amd64.deb
```

<a name="fedora--rhel-dnf-repository"></a>
<a id="install-rpm"></a>

**Fedora / RHEL (.rpm)**

```sh
wget https://github.com/patrickjaja/claude-desktop-extra/releases/download/v20.3155.2-3/claude-desktop-extra-20.3155.2-3.x86_64.rpm
sudo dnf install ./claude-desktop-extra-20.3155.2-3.x86_64.rpm
```

<a name="nixos--nix"></a>
<a id="install-nix"></a>

**NixOS / Nix**

```sh
nix profile install github:patrickjaja/claude-desktop-extra
```

<a name="gentoo-community-overlay"></a>
<a id="install-gentoo"></a>
<details>
<summary>Gentoo (hossie overlay)</summary>

```bash
emerge --ask --noreplace app-eselect/eselect-repository dev-vcs/git
eselect repository enable hossie
emaint sync -r hossie

# testing keyword and Anthropic's license
mkdir -p /etc/portage/package.accept_keywords /etc/portage/package.license
echo "app-misc/claude-desktop-extra ~amd64" >> /etc/portage/package.accept_keywords/claude-desktop-extra
echo "app-misc/claude-desktop-extra Anthropic-TOS" >> /etc/portage/package.license/claude-desktop-extra

emerge --ask app-misc/claude-desktop-extra
```

</details>

<a name="appimage-any-distro"></a>
<a id="install-appimage"></a>

**AppImage**

```bash
wget https://github.com/patrickjaja/claude-desktop-extra/releases/download/v20.3155.2-3/Claude_Desktop-20.3155.2-3-x86_64.AppImage
chmod +x Claude_Desktop-20.3155.2-3-x86_64.AppImage
./Claude_Desktop-20.3155.2-3-x86_64.AppImage
```

</details>

## Acknowledgements

Many thanks to Patrick Jaja and everyone who contributed to [claude-desktop-extra](https://github.com/patrickjaja/claude-desktop-extra). That's where Next's patches and packaging scripts came from.

## License

The patches and build scripts are licensed under the [MIT License](../../LICENSE). Claude Desktop is proprietary software owned by Anthropic. This is an unofficial project with no affiliation with Anthropic.
