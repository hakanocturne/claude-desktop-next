# 电脑操控依赖项

[文档目录](../README.md) · [English](../en/computer-use-dependencies.md)

[电脑操控](../../README.md#computer-use)会在运行时自动检测桌面会话，选择**随包提供的第一方桥接程序**。选用前，应用会先试运行一次（`--version`，超时 3 秒），收到响应后才会使用。如果桥接程序已安装但无法在当前系统中运行，应用会尝试下一级后端，并在 `claude-patches.log` 中记录原因，例如 PipeWire 或 glibc 版本过低、缺少 ELF 加载器或 CPU 架构不符。

| 桌面会话（`echo $XDG_SESSION_TYPE` / `$XDG_CURRENT_DESKTOP`） | 内置后端 | 需要安装的软件包 |
|--------------------------------------------------------------|-----------------|---------------------|
| X11 / XWayland（任意桌面环境） | [`x11-bridge`](https://github.com/patrickjaja/x11-bridge) | *无* |
| Wayland：Sway / Hyprland / Niri / Umbriel | [`wlroots-bridge`](https://github.com/patrickjaja/wlroots-bridge) | *无* |
| Wayland：其他支持 wlroots 协议的合成器（已在 labwc、Owlbox 上实测），且已开启[相应开关](computer-use.md#在其他-wayland-合成器上使用-wlroots-bridge) | [`wlroots-bridge`](https://github.com/patrickjaja/wlroots-bridge) | *无* |
| Wayland：GNOME（PipeWire >= 1.0.5，Ubuntu 24.04+、Fedora 40+、Debian 13+） | [`gnome-portal-bridge`](https://github.com/patrickjaja/gnome-bridge) | *无* |
| Wayland：KDE Plasma 6.6+ | [`kwin-portal-bridge`](https://github.com/patrickjaja/kwin-portal-bridge) | *无* |
| Wayland：KDE Plasma 6.6 之前的版本，或 `kwin-portal-bridge` 无法运行 | 无（使用备用方案） | `spectacle`（搭配 `imagemagick`），输入通过 `ydotool` v1.0+ 或 XWayland 上的 x11-bridge 实现 |
| Wayland：其他合成器 | 无（使用备用方案） | `ydotool` v1.0+（需运行 `ydotoold`） |

**各桥接程序的工作方式**

- **`x11-bridge`**（X11 / XWayland）：通过 XTest 发送输入，使用 GetImage 截图，通过 EWMH 激活窗口。完全静态链接的 Rust 二进制文件，不限制 glibc 最低版本，可在包括 NixOS 在内的各发行版上运行。取代了原先在 X11 上依次尝试 `xdotool` / `scrot` / `imagemagick` / `wmctrl` 的方案。
- **`wlroots-bridge`**（Sway / Hyprland / Niri / Umbriel，其他合成器可通过[开关](computer-use.md#在其他-wayland-合成器上使用-wlroots-bridge)启用）：使用原生 Wayland 协议，通过 virtual-pointer 和 virtual-keyboard 发送输入，通过 wlr-screencopy 截图，通过 foreign-toplevel 列出和激活窗口。完全静态链接，无需守护进程，也不会弹出权限对话框。取代了 `ydotool` + `grim` + `hyprctl`/`swaymsg`+`jq`/`niri`。
- **`gnome-portal-bridge`**（GNOME Wayland）：通过 XDG RemoteDesktop 和 ScreenCast 门户配合 PipeWire 采集画面。首次使用时显示**一次系统授权对话框**，请在「远程桌面」中保持勾选「记住此选择」并开启「允许远程交互」。在 **GNOME 46+** 上，通过恢复令牌（`~/.local/state/gnome-portal-bridge/`）保存授权，之后无需再次确认。`gnome-portal-bridge doctor` 会报告 `restore_token_present`。`screens` 应列出接口名称（如 `eDP-1`），若显示 `stream-<n>` 形式的 ID，说明显示器枚举已回退到门户。此桥接程序取代了 `ydotool` 和依次尝试 `gnome-screenshot` / `gdbus` / python-GStreamer 的门户方案。**运行环境最低要求为 PipeWire >= 1.0.5 和 glibc 2.39**（Ubuntu 24.04+、Fedora 40+、Debian 13+）。链接的 PipeWire 客户端库调用了旧版发行版缺少的 API，因此在 Ubuntu 22.04、Debian 12 和 RHEL 9 的 GNOME Wayland 上，内置桥接程序无法加载。可在这些系统上使用 X11/XWayland，或将 `GNOME_PORTAL_BRIDGE_BIN` 指向本地构建的二进制文件。为使点击准确，请将鼠标加速设为平坦模式：`gsettings set org.gnome.desktop.peripherals.mouse accel-profile flat`。
- **`kwin-portal-bridge`**（KDE Plasma 6.6+）：通过 XDG 门户和 KWin 脚本实现输入、截图、剪贴板和窗口控制。每次会话请求一次授权。6.6 之前的 KDE 使用备用方案，即 `spectacle`（配合 `imagemagick` 裁剪）和 `ydotool` 或 XWayland 上的 x11-bridge。

> <a id="custom-screenshot-command"></a>
> **自定义截图命令**：设置 `COWORK_SCREENSHOT_CMD` 可覆盖自动检测结果。可用占位符为 `{FILE}`、`{X}`、`{Y}`、`{W}`、`{H}`。示例：`COWORK_SCREENSHOT_CMD='spectacle -b -n -r -o {FILE}'`

<a id="arch-niri"></a>
## Arch / CachyOS 上的 niri（x86_64）

安装主包时，pacman 会处理必需依赖。操控当前 niri 桌面用的是内置 `wlroots-bridge`，无需另装 `ydotool` 或 `grim`。下面按用途列出可选组件。

| 用途 | 软件包 | 使用条件 |
|---|---|---|
| [独立显示器](#background-display) | `sway` `dbus` `python` `wl-clipboard` | Sway 在后台运行，剪贴板使用 `wl-clipboard` |
| [KVM 隔离桌面](kvm-desktop.md) | `claude-desktop-next-kvm` `qemu-system-x86` `seabios` `python` `e2fsprogs` | 用 `pacman -U` 安装配套的 Next 来宾包，需读写 `/dev/kvm` |
| [本地 Cowork](cowork.md) | `qemu-system-x86` `edk2-ovmf` `virtiofsd` | 需读写 `/dev/kvm` 和 `/dev/vhost-vsock` |
| 云端 Cowork 和 Dispatch 的电脑操控 | `polkit` 和桌面授权代理 | 面板内授权用，设备密钥需访问 `/dev/tpmrm0` |
| Code 的 Bash 沙箱和 SSH 会话 | `bubblewrap` `socat` · `openssh` | 前两项用于沙箱，最后一项提供系统 SSH 客户端 |
| [快速写作](quick-write.md) | `pipewire-pulse` 或 `pulseaudio` | niri 26.12 及以上，按面板提示引入快捷键文件 |
| 文件选择、屏幕共享和凭据保存 | `xdg-desktop-portal-gtk` `xdg-desktop-portal-gnome` `gnome-keyring` | 已有可用的门户或密钥环时可沿用 |
| 外部 MCP 服务 | `nodejs` `npm` 或 `uv` | 按启动命令选择。`npx` 随 `npm` 安装，`uvx` 随 `uv` 安装 |
| Hardware Buddy | `bluez` | 仅蓝牙设备需要，参见[环境变量](environment-variables.md) |

Desktop 会下载匹配的 Claude Code CLI。一般无需再装系统版 `claude-code`。账号权限和设备授权可在「设置 → 扩展 → Cowork（Linux）」中核对。

<a id="background-display"></a>
## 后台显示器的可选工具

[独立显示器](computer-use.md#由-next-创建虚拟桌面)需要宿主安装 `sway`、`swaymsg`、`dbus-daemon` 和 Python 3，剪贴板另需 `wl-clipboard`。Arch 和 CachyOS 的 `sway` 包包含 `swaymsg`。

[隔离虚拟机](kvm-desktop.md)需要 `claude-desktop-next-kvm`、QEMU、Python 3 和可读写的 `/dev/kvm`。该模式从只读系统盘启动，Sway、剪贴板工具和桥接程序均在来宾内。

[手动启动显示器](computer-use.md#启动显示器-2)时，第二块显示器由内置的 `x11-bridge` 或 `wlroots-bridge` 提供支持。你可按需自行安装以下工具：用于运行第二块显示器的 X 服务器（`Xvfb` 或 `Xephyr`）或无头 wlroots 合成器（`sway`、`labwc`），用于第二块 X 显示器的窗口管理器（`openbox`、`xfwm4`），让 Claude 在后台显示器上使用剪贴板的 `xclip` 或 `xsel`（X 显示器）或 `wl-clipboard`（Wayland 显示器），以及用于查看后台画面的 `x11vnc` 或 `wayvnc`。没有剪贴板工具时，此模式会拒绝读写剪贴板。`COWORK_SCREENSHOT_CMD` 在此模式下使用第二块显示器的环境运行。

<a id="bridge-not-working"></a>
## 内置桥接程序无法与桌面会话通信时

在已有桥接程序支持的桌面会话中，该程序是唯一的后端。应用不会再依次尝试
第三方工具，也不会回退到 X11。在无根窗口的 XWayland 服务器下，
X 根窗口没有内容，因此用 X11 截图只会返回
`BadMatch`。如果桥接程序停止响应，电脑操控会报错，
避免悄无声息地返回黑屏或裁剪错误的画面。

应用会**快速报错**。门户会话失败后，应用会将此次失败记住 60 秒，
在此期间，输入和截图请求会立即返回错误，避免再次等待桥接程序响应。
截图过程始终不会阻塞应用。

要查明原因，请运行诊断命令：

```bash
claude-desktop --diagnose        # the "Computer Use" section self-tests the bridge
grep -a 'claude-cu' ~/.config/Claude/logs/claude-patches.log
```

在 GNOME Wayland 上，`--diagnose` 会限时执行无需门户的 `gnome-portal-bridge
screens` 命令。如果结果是 `FAILED`（或 `exit 124`，表示超时），
说明桥接程序无法连接 Mutter。只有此命令成功后才能截图。
在此期间，可以使用 `COWORK_SCREENSHOT_CMD` 覆盖默认截图方式。

<a id="ydotool-setup"></a>
## ydotool（仅适用于少数 Wayland 合成器）

只有在内置桥接程序均不支持的 Wayland 会话中（如 COSMIC、Enlightenment），才需要 `ydotool`。labwc 等支持 wlroots 协议的合成器可通过[开关](computer-use.md#在其他-wayland-合成器上使用-wlroots-bridge)改用 `wlroots-bridge`。使用备用方案的会话需要 `ydotool` v1.0+ 和运行中的 `ydotoold` 守护进程：

```bash
sudo pacman -S ydotool && sudo systemctl enable --now ydotool   # Arch
sudo dnf install ydotool && sudo systemctl enable --now ydotool  # Fedora
```

Ubuntu/Debian 提供的 v0.1.8 不兼容，请使用安装脚本构建 v1.0.4：
```bash
curl -fsSL https://raw.githubusercontent.com/hakanocturne/claude-desktop-next/master/scripts/setup-ydotool.sh | sudo bash
```

## TPM 访问权限（可选，用于云端 Cowork 和 Dispatch）

只有桌面应用能访问 TPM 2.0 资源管理器（`/dev/tpmrm0`）来使用设备密钥时，云端 Cowork 和 Dispatch 才能在此电脑上使用电脑操控。Code 会话无需此权限。对于 `.deb`、`.rpm` 和 pacman 安装，前往「设置 → 扩展 → Cowork（Linux）」点击**启用 TPM 访问权限**，应用会通过 polkit 完成授权（需要 `pkexec` 和当前桌面会话中的 polkit 代理，通常由桌面环境提供）。如果没有 polkit 代理，或使用的是 AppImage，面板会显示一条需要用 `sudo` 执行的命令。在 NixOS 上，请设置 `programs.claude-desktop-extra.tpmAccess.enable = true;`（模块 `nixosModules.default`）。各发行版也可运行 `sudo usermod -aG tss $USER` 后重新登录。详见[云端 Cowork 和 Dispatch 中的电脑操控](computer-use.md#云端-cowork-和-dispatch-中的电脑操控)。

<a id="nixos"></a>
## NixOS

flake 软件包可运行全部四个内置桥接程序。因此上表同样适用于 NixOS，无需额外安装软件包或覆盖设置。KDE Plasma 6.6+ 上的 `kwin-portal-bridge` 和 GNOME Wayland 上的 `gnome-portal-bridge` 在构建时就会使用 Nix 存储中的加载器和库，`x11-bridge` 和 `wlroots-bridge` 则采用静态链接。6.6 之前的 KDE 会回退到 `spectacle`，它已包含在 flake 的依赖闭包中。如需使用自行构建的 GNOME 桥接程序，请传入 `claude-desktop.override { gnome-portal-bridge = …; }`（会设置 `GNOME_PORTAL_BRIDGE_BIN`）。

对于少数其他 Wayland 合成器，flake 已将 `ydotool` 纳入依赖闭包。可通过以下设置启用守护进程：

```nix
programs.ydotool.enable = true;  # exotic Wayland compositors only - the bundled bridges cover X11/Sway/Hyprland/Niri/Umbriel/GNOME/KDE
```
