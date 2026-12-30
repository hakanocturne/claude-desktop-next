<div align="center">

# Claude Desktop Next

![License: MIT](https://img.shields.io/badge/license-MIT-7aa2f7?style=flat-square&labelColor=2b2d42)
[![Release](https://img.shields.io/github/v/release/hakanocturne/claude-desktop-next?style=flat-square&labelColor=2b2d42&color=e0af68)](https://github.com/hakanocturne/claude-desktop-next/releases)
![X11 and Wayland](https://img.shields.io/badge/Linux-X11%20%2F%20Wayland-9ece6a?style=flat-square&labelColor=2b2d42&logo=linux&logoColor=white)

[双语](../../README.md) | [简体中文](README.md) | [English](../en/README.md)

</div>

## 简介

我本人在使用 Arch 系发行版 CachyOS 时由于没找到官方 Claude Desktop 包，偶然间发现了 [Claude Desktop Extra](https://github.com/patrickjaja/claude-desktop-extra) 这个项目，感觉很好用，后来便打算自己维护，融合一些其它的小巧思

> [!NOTE]
> Next 项目初衷是仅供我自用，因此不保证其余附加功能稳定性与兼容性

Next 使用 [Anthropic 官方的 `.deb` 包](https://code.claude.com/docs/en/desktop-linux)重新打包，保留原来界面与工具，并更好地支持了众多 Linux 发行版与不同桌面环境

<a id="quick-install"></a>

## 安装

> [!WARNING]
> Next 的包名是 `claude-desktop-next`，已经安装了 [AUR 里的 Extra](https://aur.archlinux.org/packages/claude-desktop-extra) 的话，pacman 会提示移除旧包，原来的配置可以继续用

在 [Releases](https://github.com/hakanocturne/claude-desktop-next/releases/latest) 下载对应发行版和架构的安装包，以 Arch 系发行版 x86_64 为例，在下载目录运行

```sh
sudo pacman -U ./claude-desktop-next-20.10192.1-1-x86_64.pkg.tar.zst
```

<a id="from-source"></a>

也可以直接从源码构建，JavaScript 语法检查需要 Node.js 24 或更高版本，以 Arch 系发行版为例

```sh
sudo pacman -S --needed base-devel git curl gnupg python nodejs asar nim
nimble install regex

git clone https://github.com/hakanocturne/claude-desktop-next.git
cd claude-desktop-next
./scripts/build-local.sh --install
```

脚本从 Anthropic 的 apt 仓库下载 `.upstream-version` 里指定的版本，校验签名和 SHA-256，再用 `makepkg` 打包到 `build/` 并提示安装，想试试官方最新版本可以加 `--latest`

```sh
claude-desktop
```

手头有官方 `.deb` 包，可以用 `--deb` 指定路径，更新 Next 时，拉取最新源码再打包安装

Debian 和 Ubuntu 用 [build-ubuntu-local.sh](../../scripts/build-ubuntu-local.sh)，Fedora 和 RHEL 用 [build-fedora-local.sh](../../scripts/build-fedora-local.sh)

<a id="multiple-profiles"></a>

## 多账号

每份[配置](profiles.md)单独保存登录状态，设置和日志，可以同时开多个窗口，一个登录 claude.ai 订阅，另一个连别的网关

以工作账号为例，先创建 `work` 配置，再用它启动 Claude

```sh
claude-desktop --create-profile=work
claude-desktop --profile=work
```

以后从应用菜单里选 **Claude (work)** 就能打开它

<a id="the-extra-settings"></a>

## 扩展设置

**设置 - 扩展** 支持简中，繁中和英文，默认跟随 Claude 的界面语言，用第三方推理时，还可以在 **部署 - 扩展语言** 里单独选择

<a id="custom-models"></a>
<a id="third-party--enterprise-inference"></a>

### 模型和部署

- 只想在本地 Code 会话里用自己的 API 密钥，到 **模型** 里添加服务商和模型，打开 **自定义模型**，再重新加载 Code 标签页，新模型会列在 Claude 的订阅模型之后 [自定义模型](custom-models.md)
- 要让聊天，Cowork 和 Code 都用同一个推理服务，到 **部署** 里选 `3P`，填好连接信息，重启 Claude [第三方推理](third-party-inference.md)

<a id="computer-use"></a>

### 电脑操控

Niri，Sway 和 Hyprland 上的 Computer Use 都需要 [wlroots-bridge](https://github.com/patrickjaja/wlroots-bridge)，因此打包时如果跳过了它，则无法使用 Computer Use

打包前，用 `WLROOTS_BRIDGE_BIN` 指定编译好的程序，或把源码放到 `../computer-use/wlroots-bridge/`，让构建脚本调用 Cargo 编译，其他桌面见[桥接程序列表](computer-use-dependencies.md)

<a id="quick-entry"></a>

### 快捷输入

把 `claude-desktop --toggle` 绑到快捷键上，按下后就能在鼠标所在的屏幕上唤出输入框，要用工作账号，把命令换成 `claude-desktop --profile=work --toggle`即可 [各桌面的快捷键配置](quick-entry.md)

### 文件位置

| 路径 | 用途 |
| --- | --- |
| `~/.config/Claude/` | 默认配置 |
| `~/.config/Claude-work/` | 上面创建的 `work` 配置 |
| `~/.config/Claude-3p/` | 默认配置下的第三方推理数据 |
| `~/.config/Claude/claude-desktop-extra.jsonc` | 手动填写的设置，优先于应用里保存的值 |
| `~/.config/Claude/themes.d/` | 自定义主题 |

<a id="troubleshooting"></a>
<a id="debugging"></a>
<a id="known-limitations"></a>

## 排查问题

快捷键没反应，或 Claude 看不到屏幕时，先跑一次 `--diagnose`。默认配置用第一条命令，`work` 用第二条

```sh
claude-desktop --diagnose
claude-desktop --profile=work --diagnose
```

报告会列出会话类型，可用的桌面门户和桥接程序，以及缺少的库 [日志位置和常见问题](troubleshooting.md)

<a id="development"></a>
<a id="patches"></a>

## 补丁

上游更新后，如果某个补丁匹配不上，构建会停下来并打印补丁名，按名字查[补丁列表](patches.md)，就能找到对应的源码

| 目录 | 内容 |
| --- | --- |
| `patches/linux/` | 41 个 Linux 兼容性补丁 |
| `patches/community/` | 27 个可选功能补丁 |
| `patches/core/` | 12 个基础补丁，包括多账号和扩展设置 |
| `js/` | Nim 补丁用到的 JavaScript 和样式表 |
| `packaging/` | 各发行版的打包文件 |

### 提交 PR 前

改了 `patches/community/` 下的补丁，就在仓库根目录重新编译，跑一遍社区功能测试

```sh
make -C patches -j"$(nproc)"
bash scripts/run-feature-tests.sh community
```

有开关的功能，打开和关闭后各试一次，其余检查见 [AGENTS.md](../../AGENTS.md)

<a id="custom-themes"></a>
<a id="quick-write"></a>
<a id="cowork-setup-needs-devkvm"></a>
<a id="feature-flag-overrides-advanced"></a>
<a id="command-line-flags"></a>
<a id="install-as-app-artifacts"></a>

## 文档

[完整文档目录](../README.md)

| 文档 | 内容 |
| --- | --- |
| [主题](themes.md) | 切换主题、自定义配色、从壁纸取色 |
| [电脑操控](computer-use.md) | 选择屏幕，查看 Claude 能看到哪些窗口 |
| [Cowork](cowork.md) | 配置本地虚拟机，或把这台电脑关联到云端任务 |
| [快速写作](quick-write.md) | 查看哪些桌面支持听写，设置快捷键 |
| [功能开关](feature-flags.md) | 修改 Claude 启动时读取的功能开关 |
| [命令行](command-line.md) | 启动参数和[环境变量](environment-variables.md) |

<details>
<summary>上游 Extra 安装命令 · <code>claude-desktop-extra</code></summary>

这里的命令安装 [claude-desktop-extra](https://github.com/patrickjaja/claude-desktop-extra) 及其社区发布的包，要安装 Next 请看[本页开头的安装步骤](#quick-install)

| 发行版 | 命令 |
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

## 致谢

十分感谢 Patrick Jaja 和 [claude-desktop-extra](https://github.com/patrickjaja/claude-desktop-extra) 的各位贡献者，Next 的各种补丁与打包脚本都源自这里

## 许可证

补丁和构建脚本采用 [MIT 许可证](../../LICENSE)，Claude Desktop 是 Anthropic 的专有软件，这是非官方项目，与 Anthropic 无关
