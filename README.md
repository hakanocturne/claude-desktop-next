<div align="center">

# Claude Desktop Next

![License: MIT](https://img.shields.io/badge/license-MIT-7aa2f7?style=flat-square&labelColor=2b2d42)
[![Release](https://img.shields.io/github/v/release/hakanocturne/claude-desktop-next?style=flat-square&labelColor=2b2d42&color=e0af68)](https://github.com/hakanocturne/claude-desktop-next/releases)
![X11 and Wayland](https://img.shields.io/badge/Linux-X11%20%2F%20Wayland-9ece6a?style=flat-square&labelColor=2b2d42&logo=linux&logoColor=white)

[双语](README.md) | [简体中文](docs/zh-CN/README.md) | [English](docs/en/README.md)

</div>

## 简介 <sub>About</sub>

我本人在使用 Arch 系发行版 CachyOS 时由于没找到官方 Claude Desktop 包，偶然间发现了 [Claude Desktop Extra](https://github.com/patrickjaja/claude-desktop-extra) 这个项目，感觉很好用，后来便打算自己维护，融合一些其它的小巧思<br>
<sub>I couldn't find an official Claude Desktop package for CachyOS, the Arch-based distro I use. That's how I came across [Claude Desktop Extra](https://github.com/patrickjaja/claude-desktop-extra). I liked it and eventually decided to maintain my own version so I could add a few personal touches.</sub>

> [!NOTE]
> Next 项目初衷是仅供我自用，因此不保证其余附加功能稳定性与兼容性<br>
> <sub>I originally made Next for my own use, so I can't guarantee the stability or compatibility of the extra features.</sub>

Next 使用 [Anthropic 官方的 `.deb` 包](https://code.claude.com/docs/en/desktop-linux)重新打包，保留原来界面与工具，并更好地支持了众多 Linux 发行版与不同桌面环境<br>
<sub>Next repackages [Anthropic's official Linux `.deb`](https://code.claude.com/docs/en/desktop-linux), keeping the original interface and tools while improving support for a range of Linux distributions and desktop environments.</sub>

<a id="quick-install"></a>

## 安装 <sub>Installation</sub>

> [!WARNING]
> Next 的包名是 `claude-desktop-next`，已经安装了 [AUR 里的 Extra](https://aur.archlinux.org/packages/claude-desktop-extra) 的话，pacman 会提示移除旧包，原来的配置可以继续用<br>
> <sub>The package is called `claude-desktop-next`. If you have [Extra from the AUR](https://aur.archlinux.org/packages/claude-desktop-extra) installed, pacman will ask to remove the old package. Next uses your existing settings.</sub>

在 [Releases](https://github.com/hakanocturne/claude-desktop-next/releases/latest) 下载对应发行版和架构的安装包，以 Arch 系发行版 x86_64 为例，在下载目录运行<br>
<sub>Download the package for your distribution and architecture from [Releases](https://github.com/hakanocturne/claude-desktop-next/releases/latest). On an x86_64 Arch-based system, run the following command from the download directory.</sub>

```sh
sudo pacman -U ./claude-desktop-next-20.10192.1-1-x86_64.pkg.tar.zst
```

<a id="from-source"></a>

也可以直接从源码构建，JavaScript 语法检查需要 Node.js 24 或更高版本，以 Arch 系发行版为例<br>
<sub>You can also build Next from source. The JavaScript syntax check requires Node.js 24 or later. The example below uses an Arch-based distribution.</sub>

```sh
sudo pacman -S --needed base-devel git curl gnupg python nodejs asar nim
nimble install regex

git clone https://github.com/hakanocturne/claude-desktop-next.git
cd claude-desktop-next
./scripts/build-local.sh --install
```

脚本从 Anthropic 的 apt 仓库下载 `.upstream-version` 里指定的版本，校验签名和 SHA-256，再用 `makepkg` 打包到 `build/` 并提示安装，想试试官方最新版本可以加 `--latest`<br>
<sub>The script downloads the version listed in `.upstream-version` from Anthropic's apt repository, verifies the signature and SHA-256 checksum, then uses `makepkg` to build the package in `build/` and prompts you to install it. Add `--latest` to try the latest official build.</sub>

```sh
claude-desktop
```

手头有官方 `.deb` 包，可以用 `--deb` 指定路径，更新 Next 时，拉取最新源码再打包安装<br>
<sub>If you already have the official `.deb`, pass its path with `--deb`. To update Next, pull the latest source, rebuild the package and reinstall it.</sub>

Debian 和 Ubuntu 用 [build-ubuntu-local.sh](scripts/build-ubuntu-local.sh)，Fedora 和 RHEL 用 [build-fedora-local.sh](scripts/build-fedora-local.sh)<br>
<sub>Use [build-ubuntu-local.sh](scripts/build-ubuntu-local.sh) on Debian and Ubuntu, or [build-fedora-local.sh](scripts/build-fedora-local.sh) on Fedora and RHEL.</sub>

<a id="multiple-profiles"></a>

## 多账号 <sub>Multiple accounts</sub>

每份[配置](docs/zh-CN/profiles.md)单独保存登录状态，设置和日志，可以同时开多个窗口，一个登录 claude.ai 订阅，另一个连别的网关<br>
<sub>Each [profile](docs/en/profiles.md) stores its own sign-in state, settings and logs. You can keep several windows open at once, using your claude.ai subscription in one and a different gateway in another.</sub>

以工作账号为例，先创建 `work` 配置，再用它启动 Claude<br>
<sub>For a work account, create a `work` profile and use it to launch Claude.</sub>

```sh
claude-desktop --create-profile=work
claude-desktop --profile=work
```

以后从应用菜单里选 **Claude (work)** 就能打开它<br>
<sub>After that, select **Claude (work)** from the applications menu to open it.</sub>

<a id="the-extra-settings"></a>

## 扩展设置 <sub>Extra settings</sub>

**设置 - 扩展** 支持简中，繁中和英文，默认跟随 Claude 的界面语言，用第三方推理时，还可以在 **部署 - 扩展语言** 里单独选择<br>
<sub>**Settings - Extra** supports Simplified Chinese, Traditional Chinese and English. It follows Claude's interface language by default. With third-party inference, you can set it separately under **Deployment - Extra language**.</sub>

<a id="custom-models"></a>
<a id="third-party--enterprise-inference"></a>

### 模型和部署 <sub>Models and Deployment</sub>

- 只想在本地 Code 会话里用自己的 API 密钥，到 **模型** 里添加服务商和模型，打开 **自定义模型**，再重新加载 Code 标签页，新模型会列在 Claude 的订阅模型之后 [自定义模型](docs/zh-CN/custom-models.md)<br>
  <sub>To use your own API key just for local Code sessions, add a provider and model under **Models**, turn on **Custom models**, then reload the Code tab. The new model appears after the Claude models included in your subscription. [Custom models](docs/en/custom-models.md)</sub>
- 要让聊天，Cowork 和 Code 都用同一个推理服务，到 **部署** 里选 `3P`，填好连接信息，重启 Claude [第三方推理](docs/zh-CN/third-party-inference.md)<br>
  <sub>To use the same inference provider for Chat, Cowork and Code, select `3P` under **Deployment**, enter the connection details and restart Claude. [Third-party inference](docs/en/third-party-inference.md)</sub>

<a id="computer-use"></a>

### 电脑操控 <sub>Computer Use</sub>

Niri，Sway 和 Hyprland 上的 Computer Use 都需要 [wlroots-bridge](https://github.com/patrickjaja/wlroots-bridge)，因此打包时如果跳过了它，则无法使用 Computer Use<br>
<sub>Computer Use on Niri, Sway and Hyprland requires [wlroots-bridge](https://github.com/patrickjaja/wlroots-bridge). If you leave it out of the package, Computer Use won't work on these desktops.</sub>

打包前，用 `WLROOTS_BRIDGE_BIN` 指定编译好的程序，或把源码放到 `../computer-use/wlroots-bridge/`，让构建脚本调用 Cargo 编译，其他桌面见[桥接程序列表](docs/zh-CN/computer-use-dependencies.md)<br>
<sub>Before building, set `WLROOTS_BRIDGE_BIN` to the compiled binary or put the source in `../computer-use/wlroots-bridge/` so the build script can compile it with Cargo. For other desktops, see the [list of bridges](docs/en/computer-use-dependencies.md).</sub>

<a id="quick-entry"></a>

### 快捷输入 <sub>Quick Entry</sub>

把 `claude-desktop --toggle` 绑到快捷键上，按下后就能在鼠标所在的屏幕上唤出输入框，要用工作账号，把命令换成 `claude-desktop --profile=work --toggle`即可 [各桌面的快捷键配置](docs/zh-CN/quick-entry.md)<br>
<sub>Bind `claude-desktop --toggle` to a shortcut to open the input box on the screen under your pointer. For your work account, use `claude-desktop --profile=work --toggle` instead. [Shortcut setup by desktop](docs/en/quick-entry.md)</sub>

### 文件位置 <sub>File locations</sub>

| 路径<br><sub>Path</sub> | 用途<br><sub>Contents</sub> |
| --- | --- |
| `~/.config/Claude/` | 默认配置<br><sub>Default profile</sub> |
| `~/.config/Claude-work/` | 上面创建的 `work` 配置<br><sub>The `work` profile</sub> |
| `~/.config/Claude-3p/` | 默认配置下的第三方推理数据<br><sub>Third-party inference data for the default profile</sub> |
| `~/.config/Claude/claude-desktop-extra.jsonc` | 手动填写的设置，优先于应用里保存的值<br><sub>Manual settings that take precedence over values saved in the app</sub> |
| `~/.config/Claude/themes.d/` | 自定义主题<br><sub>Custom themes</sub> |

<a id="troubleshooting"></a>
<a id="debugging"></a>
<a id="known-limitations"></a>

## 排查问题 <sub>Troubleshooting</sub>

快捷键没反应，或 Claude 看不到屏幕时，先跑一次 `--diagnose`。默认配置用第一条命令，`work` 用第二条<br>
<sub>If a shortcut does nothing or Claude can't see your screen, run `--diagnose`. Use the first command for the default profile or the second for `work`.</sub>

```sh
claude-desktop --diagnose
claude-desktop --profile=work --diagnose
```

报告会列出会话类型，可用的桌面门户和桥接程序，以及缺少的库 [日志位置和常见问题](docs/zh-CN/troubleshooting.md)<br>
<sub>The report lists your session type, available desktop portals and bridges, and any missing libraries. [Log locations and common issues](docs/en/troubleshooting.md)</sub>

<a id="development"></a>
<a id="patches"></a>

## 补丁 <sub>Patches</sub>

上游更新后，如果某个补丁匹配不上，构建会停下来并打印补丁名，按名字查[补丁列表](docs/zh-CN/patches.md)，就能找到对应的源码<br>
<sub>If a patch no longer matches after an upstream update, the build stops and prints its name. Look it up in the [patch list](docs/en/patches.md) to find the source.</sub>

| 目录<br><sub>Directory</sub> | 内容<br><sub>Contents</sub> |
| --- | --- |
| `patches/linux/` | 41 个 Linux 兼容性补丁<br><sub>41 Linux fixes</sub> |
| `patches/community/` | 27 个可选功能补丁<br><sub>27 optional features</sub> |
| `patches/core/` | 12 个基础补丁，包括多账号和扩展设置<br><sub>12 shared patches, including profiles and Extra settings</sub> |
| `js/` | Nim 补丁用到的 JavaScript 和样式表<br><sub>JavaScript and stylesheets embedded by the Nim patches</sub> |
| `packaging/` | 各发行版的打包文件<br><sub>Distribution packaging files</sub> |

### 提交 PR 前 <sub>Before submitting a PR</sub>

改了 `patches/community/` 下的补丁，就在仓库根目录重新编译，跑一遍社区功能测试<br>
<sub>After editing a patch in `patches/community/`, rebuild and run the community tests from the repository root.</sub>

```sh
make -C patches -j"$(nproc)"
bash scripts/run-feature-tests.sh community
```

有开关的功能，打开和关闭后各试一次，其余检查见 [AGENTS.md](AGENTS.md)<br>
<sub>For features with a switch, test with it both on and off. See [AGENTS.md](AGENTS.md) for the remaining checks.</sub>

<a id="custom-themes"></a>
<a id="quick-write"></a>
<a id="cowork-setup-needs-devkvm"></a>
<a id="feature-flag-overrides-advanced"></a>
<a id="command-line-flags"></a>
<a id="install-as-app-artifacts"></a>

## 文档 <sub>Documentation</sub>

[完整文档目录](docs/README.md)<br>
<sub>[Full documentation index](docs/README.md)</sub>

| 文档<br><sub>Guide</sub> | 内容<br><sub>Contents</sub> |
| --- | --- |
| [主题](docs/zh-CN/themes.md)<br><sub>[Themes](docs/en/themes.md)</sub> | 切换主题、自定义配色、从壁纸取色<br><sub>Choose a theme, write your own or use wallpaper colors</sub> |
| [电脑操控](docs/zh-CN/computer-use.md)<br><sub>[Computer Use](docs/en/computer-use.md)</sub> | 选择屏幕，查看 Claude 能看到哪些窗口<br><sub>Choose a display and check which windows Claude can see</sub> |
| [Cowork](docs/zh-CN/cowork.md)<br><sub>[Cowork](docs/en/cowork.md)</sub> | 配置本地虚拟机，或把这台电脑关联到云端任务<br><sub>Set up a local VM or link this computer to cloud tasks</sub> |
| [快速写作](docs/zh-CN/quick-write.md)<br><sub>[Quick write](docs/en/quick-write.md)</sub> | 查看哪些桌面支持听写，设置快捷键<br><sub>Check desktop support for dictation and set a hotkey</sub> |
| [功能开关](docs/zh-CN/feature-flags.md)<br><sub>[Feature flags](docs/en/feature-flags.md)</sub> | 修改 Claude 启动时读取的功能开关<br><sub>Override the flags Claude reads at startup</sub> |
| [命令行](docs/zh-CN/command-line.md)<br><sub>[Command line](docs/en/command-line.md)</sub> | 启动参数和[环境变量](docs/zh-CN/environment-variables.md)<br><sub>Launch options and [environment variables](docs/en/environment-variables.md)</sub> |

<details>
<summary>上游 Extra 安装命令 <sub>Upstream Extra installation commands</sub> · <code>claude-desktop-extra</code></summary>

这里的命令安装 [claude-desktop-extra](https://github.com/patrickjaja/claude-desktop-extra) 及其社区发布的包，要安装 Next 请看[本页开头的安装步骤](#quick-install)<br>
<sub>These commands install packages published by [claude-desktop-extra](https://github.com/patrickjaja/claude-desktop-extra) and its community. To install Next, follow the [installation steps above](#quick-install).</sub>

| 发行版<br><sub>Distribution</sub> | 命令<br><sub>Command</sub> |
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

## 致谢 <sub>Acknowledgements</sub>

十分感谢 Patrick Jaja 和 [claude-desktop-extra](https://github.com/patrickjaja/claude-desktop-extra) 的各位贡献者，Next 的各种补丁与打包脚本都源自这里<br>
<sub>Many thanks to Patrick Jaja and everyone who contributed to [claude-desktop-extra](https://github.com/patrickjaja/claude-desktop-extra). That's where Next's patches and packaging scripts came from.</sub>

## 许可证 <sub>License</sub>

补丁和构建脚本采用 [MIT 许可证](LICENSE)，Claude Desktop 是 Anthropic 的专有软件，这是非官方项目，与 Anthropic 无关<br>
<sub>The patches and build scripts are licensed under the [MIT License](LICENSE). Claude Desktop is proprietary software owned by Anthropic. This is an unofficial project with no affiliation with Anthropic.</sub>
