# Linux 上的 Cowork：云端和本地虚拟机

[文档目录](../README.md) · [English](../en/cowork.md)

使用 Cowork 和 Dispatch 时，主机需要满足哪些条件，取决于任务运行的位置和所用的发行版。需要简要步骤时看 [README 的 Cowork 配置](../../README.md#cowork-setup-needs-devkvm)。第一次使用 Cowork，可以先看 Anthropic 的[官方入门指南](https://support.claude.com/en/articles/13345190-get-started-with-claude-cowork)。

## 两种后端

| | 云端 Cowork | 本地 Cowork 虚拟机 |
|---|---|---|
| 运行位置 | Anthropic 云端 | 这台电脑上的 QEMU 虚拟机，使用随包提供的 cowork-linux-helper、virtiofsd 和 smol-bin |
| 适用账号 | 仅限 claude.ai 账号 | claude.ai 账号可在主机支持时选用。使用第三方推理时，Cowork 只能在本地运行 |
| Linux 上的条件 | 登录账号。要使用电脑操控等桌面工具，本机还需能访问 TPM 2.0 资源管理器 `/dev/tpmrm0`，注册**设备密钥**。文件和命令的条件见下文 | 可访问 `/dev/kvm` 和 `/dev/vhost-vsock`，安装 QEMU、OVMF 固件和 virtiofsd |
| 授权入口 | 设置 → 扩展 → Cowork（Linux） → 设备密钥（TPM） → 管理 → **启用 TPM 访问权限** | 设置 → 扩展 → Cowork（Linux） → 硬件虚拟化（KVM） → 管理 → **启用 KVM 访问权限** |
| 是否需要 KVM | 否 | 是 |

应用会为每个任务显示「This task will run in the cloud」（在云端运行）或「on your computer」（在本机运行）。用户无法访问 KVM 时，本地选项会隐藏，claude.ai 账号仍可使用云端 Cowork。「设置 → 扩展 → **Cowork（Linux）**」显示两种后端的状态。「设置 → 扩展 → **电脑操控**」有单独的[电脑操控](computer-use.md)页面。运行 `claude-desktop --diagnose`，也可以在「Cloud Cowork device key」和「Local Cowork VM」两节看到这些检查结果。

每个 claude.ai 聊天和 Cowork 会话（`/chat/...`、`/cowork/...`）的页眉都有设备图标。点击图标可进入对应的设置区域。

- 官方的笔记本图标表示当前聊天已关联本机，或运行在本地虚拟机里。点击弹窗中的「Linux details」可打开 Cowork（Linux）。
- 带叉的笔记本表示本机没有设备密钥。云端任务无法操控本机屏幕和输入设备，文件与命令仍可用。
- 琥珀色圆点表示本机已有密钥，当前聊天尚未关联本机。
- 还没查到设备密钥状态时，显示普通笔记本图标。

弹窗还会说明当前聊天运行在云端还是本地，并显示虚拟机的状态。关联了本机的云端聊天在本机的 Cowork 虚拟机中处理文件和命令。

## Cowork 如何选择云端或本地

以下说明以 4.23118.0 为准。「设置 → 扩展 → Cowork（Linux）」的「Cowork 如何选择任务运行位置」折叠区也能查看。

- **运行位置**。云端任务在 Anthropic 的云端虚拟机中运行，通过设备关联访问本机文件和执行命令，这部分工作在本地 Cowork 虚拟机中完成。电脑操控（屏幕和输入）还需要设备密钥，见[配置云端 Cowork](#配置云端-cowork)。本地任务直接使用这台电脑上的虚拟机，需要 [KVM](#配置本地-cowork-虚拟机)。3P 模式只提供本地后端。
- **查看当前任务**。页眉的笔记本图标标有「Connected」时，表示云端任务已关联本机。带斜线的云朵和「Only on this computer」表示本地任务。
- **切换位置**。组织允许选择时，新任务的输入框上方会出现云端与本地切换开关（Beta）。否则由应用决定。关联本地文件夹或 Space 的任务、Dispatch，以及云端无法支持的 Auto 或 Skip-approvals 模式会在本地运行。普通聊天和任务在云端运行。运行中的任务可以通过「Continue in cloud...」移到云端，也可以移回本机。
- **组织管理员**可在 claude.ai 管理设置的 [Cowork](https://claude.ai/admin-settings/cowork) 中配置「Cowork in the cloud」。启用「Chat and Cowork unified」后，聊天和 Cowork 合并到同一界面，单独的切换开关会隐藏。[Capabilities](https://claude.ai/admin-settings/capabilities) → Remote sessions 下还有「Computer access」和「Require trusted devices」，受信任设备指拥有设备密钥的设备。

## 配置本地 Cowork 虚拟机

如果你想让 Claude 在一张可以旁观和接管的独立桌面上操作，请看[隔离虚拟机](kvm-desktop.md)。它与本地 Cowork 共用主机的 KVM 和 QEMU，分别启动、分别停止，不共用磁盘、授权或任务。下面的配置仅用于官方 Cowork。

软件包内置 Anthropic 官方 Linux 版的**原生 Cowork 虚拟机后端**，无需另装守护进程。会话运行在轻量虚拟机里，主目录 `$HOME` 会共享给虚拟机。宿主机上需要能访问 **`/dev/kvm`** 和 **`/dev/vhost-vsock`**。Host loop 会话也在这台虚拟机里执行 shell 命令。

**1. 安装 QEMU、UEFI 固件和 virtiofsd。** `.deb` 和 `.rpm` 会通过推荐依赖（`Recommends`）和弱依赖自动安装它们，做法与 Anthropic 官方 `.deb` 一致。Nix flake 会将它们放进应用的依赖闭包。**Arch** 的 pacman 会跳过 `optdepends`。使用 Arch、**AppImage 或源码构建**时，请从发行版仓库安装下列软件包，选用对应发行版的命令。

```bash
# Arch:          sudo pacman -S --needed qemu-system-x86 edk2-ovmf virtiofsd   # aarch64: qemu-system-aarch64 edk2-aarch64
# Fedora:        sudo dnf install qemu-system-x86 edk2-ovmf virtiofsd          # aarch64: qemu-system-aarch64 edk2-aarch64
# RHEL 9 / Rocky / Alma: sudo dnf install qemu-kvm edk2-ovmf virtiofsd
# Debian/Ubuntu: sudo apt install qemu-system-x86 ovmf virtiofsd               # arm64: qemu-system-arm qemu-efi-aarch64 · Ubuntu 22.04: no virtiofsd pkg needed (bundled copy is used)
# Gentoo:        sudo emerge --ask app-emulation/qemu app-emulation/virtiofsd  # x86_64 only; with the hossie overlay the cowork USE flag does the same
```

**2. 让当前用户能访问 `/dev/kvm` 和 `/dev/vhost-vsock`。** 任选一种方式。

- **设置 → 扩展 → Cowork（Linux） → 硬件虚拟化（KVM） → 管理 → 启用 KVM 访问权限**（`.deb`、`.rpm`、pacman）。确认后，polkit 会要求输入管理员密码。应用会安装一条 udev 规则，允许当前登录桌面的用户访问两个设备，并在 `modules-load.d` 中添加开机加载 `vhost_vsock` 的配置。无需重新登录，**重启应用**即可重新检测。在同一页面选择「**禁用 KVM 访问权限**」会移除两项配置。规则对所有在本机屏幕上登录的账号生效。使用 AppImage 或没有 polkit 代理时，页面会列出需要用 `sudo` 执行的命令。
- **NixOS**。导入 `imports = [ claude-desktop-extra.nixosModules.default ];`，设置 `programs.claude-desktop-extra.kvmAccess.enable = true;`，然后重新构建。
- **加入 kvm 用户组**。所有发行版均可使用，执行一次后注销并重新登录。若缺少 `/dev/vhost-vsock`，再加载对应模块。

```bash
sudo usermod -aG kvm "$USER"        # /dev/kvm access
sudo modprobe vhost_vsock           # if /dev/vhost-vsock is missing
```

Cowork 和 Dispatch 调用的 Claude Code CLI 由应用管理。要固定使用自己的可执行文件，可设置 `CLAUDE_CODE_LOCAL_BINARY=/path/to/claude`。

> **除 Ubuntu 22.x 外，系统都需要安装 virtiofsd。** 应用只在 jammy 上回退到内置的 `virtiofsd`，具体通过 `/etc/os-release` 判断。缺少它时，即使已有 QEMU 和固件，Cowork 也会提示「Cowork requires QEMU …」（#177）。如果发行版将其安装在 `/usr/libexec`、`/usr/lib`、`/usr/lib/qemu`、`/usr/bin` 之外，可用 `CLAUDE_VIRTIOFSD_PATH=/path/to/virtiofsd` 指定路径。自定义固件路径用 `CLAUDE_OVMF_CODE_PATH=/path/to/OVMF_CODE.fd`，对应的 `*_VARS.fd` 必须在同一目录。应用依次查找 `CLAUDE_QEMU_PATH`（绝对路径）、`/usr/bin/qemu-system-<arch>`、应用 `PATH` 上的 `qemu-system-<arch>`，因此也能找到 `/usr/local/bin` 或其他 `PATH` 目录中的 QEMU。Nix flake 会自动配置这些路径，详见 Nix 安装说明。

> **Arch Linux ARM、EndeavourOS ARM、Manjaro ARM**（原生 aarch64 主机，如 Raspberry Pi 5）。archlinux.org 上的 `edk2-aarch64` 标为 `arch=any`，但 Arch Linux ARM 仓库未收录，执行 `-Syu` 后再运行 `pacman -S edk2-aarch64` 也会报 `target not found`，见 [ALARM 论坛 #16140](https://archlinuxarm.org/forum/viewtopic.php?t=16140)。这个包与架构无关，可以从 Arch 的 x86_64 镜像下载并在本地安装，运行 `curl -L https://archlinux.org/packages/extra/any/edk2-aarch64/download -o edk2-aarch64.pkg.tar.zst && sudo pacman -U ./edk2-aarch64.pkg.tar.zst`。

## 发行版和硬件差异

- **Debian 12（bookworm）无法使用本地 Cowork 虚拟机。** bookworm 和 bookworm-backports 都没有 Cowork 辅助程序需要的 Rust 版 `virtiofsd`。`qemu-system-common` 提供的 `/usr/lib/qemu/virtiofsd` 是旧的 C 版本，无法识别传入的 `--shared-dir` 等选项，工作区虚拟机因而无法共享文件。Debian 13 提供所需的 `virtiofsd`。应用的其他功能仍可在 Debian 12 使用。
- **不可变 Fedora 系统**（Bazzite、Silverblue、Kinoite、Aurora、Bluefin）的镜像已包含固件，需要额外叠加安装 QEMU 和 virtiofsd。执行 `rpm-ostree install qemu-system-x86 virtiofsd`（aarch64 使用 `qemu-system-aarch64`）并重启系统。然后用 `claude-desktop --diagnose` 检查 `qemuPath` 和 `virtiofsdPath` 是否已找到。
- **Ubuntu 22.04 和 Jetson**（基于 Ubuntu 22.04 的 JetPack 6）无需单独安装 `virtiofsd` 软件包。Ubuntu 22.x 上会直接使用内置的 `virtiofsd`。
- **RHEL 9、Rocky、Alma** 使用 `sudo dnf install qemu-kvm edk2-ovmf virtiofsd`。RHEL 只提供 `/usr/libexec/qemu-kvm`。应用按 `CLAUDE_QEMU_PATH`、`/usr/bin`、系统目录和启动时 `PATH` 中由 root 拥有的只读目录查找 `qemu-system-<arch>`。为此，`.rpm` 在 `/usr/lib/claude-desktop/qemu-shim` 中安装一个名为 `qemu-system-<arch>` 的转接程序，指向 RHEL 的二进制文件。只有找不到 `qemu-system-<arch>` 且存在 `/usr/libexec/qemu-kvm` 时，启动器才将这个目录加入 `PATH`。`.rpm` 推荐安装 `qemu-system-<arch>` 或 `qemu-kvm`，因此 `dnf` 在 RHEL 上也会安装 QEMU。用户需要对 `/dev/kvm` 和 `/dev/vhost-vsock` 有读写权限。工作区虚拟机已在 RHEL 9 x86_64 上验证能启动，aarch64 转接程序已随包提供，尚未验证。
- **Raspberry Pi 5** 的工作区虚拟机默认分配 4 GB 内存。要同时运行桌面、应用和本地 Cowork 虚拟机，需选用至少 8 GB 内存的型号。
- **NVIDIA Jetson 和 DGX Spark** 是否提供 `/dev/kvm` 取决于内核构建配置。使用本地 Cowork 前，先运行 `ls -l /dev/kvm` 和 `claude-desktop --diagnose` 检查。

## 配置云端 Cowork

云端任务无需额外安装软件或启用 KVM。登录 claude.ai 账号，打开一个在云端运行的 Cowork 任务。要让任务操控本机屏幕和输入设备，客户端必须用 TPM 支持的设备密钥完成注册。文件和命令不要求该密钥。进入「设置 → 扩展 → Cowork（Linux） → 设备密钥（TPM） → 管理 → **启用 TPM 访问权限**」，重启 Claude 后新建任务。详细步骤、安全说明和 NixOS 选项见[云端 Cowork 和 Dispatch 中的电脑操控](computer-use.md#云端-cowork-和-dispatch-中的电脑操控)。没有 TPM 2.0 的电脑也可使用云端 Cowork，但无法通过云端任务操控本机。

## 故障排查

先运行 **`claude-desktop --diagnose`**。「Local Cowork VM」会逐项检查 KVM、vhost_vsock、QEMU、固件和 virtiofsd 并指出缺失项。「Cloud Cowork device key」检查 TPM。可以根据弹窗中的原文查找原因。

- **「Download failed」或点击 Download 没有反应**。最常见的原因是缺少 KVM 访问权限。在「设置 → 扩展 → Cowork（Linux）→ 硬件虚拟化（KVM）→ 管理」中启用 KVM 访问权限并重启应用，或运行 `sudo usermod -aG kvm "$USER"` 后重新登录。使用 AppImage 或 Nix 时也要检查固件和系统 virtiofsd。
- **「Virtualization isn't fully set up」或「Cowork requires QEMU. Install it with …」**。缺少 QEMU、OVMF 固件或 virtiofsd。在 Debian/Ubuntu、Fedora、RHEL 系、Arch、openSUSE 和 Gentoo（x86_64）上，弹窗会给出发行版对应的命令。在 NixOS 上会列出需要添加的软件包。其他发行版、基于镜像的 Fedora 衍生版和 Gentoo aarch64 会显示官方的 `apt` 命令，这时请参照[上面的第 1 步](#配置本地-cowork-虚拟机)。
- **「Cowork requires the vhost_vsock kernel module」**。使用 systemd 的发行版通常会在启动时预建静态设备节点 `/dev/vhost-vsock`，QEMU 打开它时内核自动加载模块。看到这条提示时，请检查是否使用其他 init 系统（Artix、Void）、运行在容器中，或内核没有编译该模块。可尝试用 `sudo modprobe vhost_vsock` 加载，并用 `echo vhost_vsock | sudo tee /etc/modules-load.d/vhost_vsock.conf` 或相应 init 系统的配置让它在开机时加载。
- **Cowork 里没有「run on your computer」**。应用判断本地虚拟机不可用，因而只提供云端 Cowork。检查 `/dev/kvm` 和 `/dev/vhost-vsock` 的访问权限，以及 QEMU、固件、virtiofsd 是否齐全。根据「设置 → 扩展 → Cowork（Linux）」的「本地 Cowork 虚拟机」一栏或 `--diagnose` 指出的项目修复，再重启应用。检测只在启动时进行一次。
- **Dispatch 没有响应或行为异常**。Dispatch 对话在重启后仍会保留状态，包括之前的错误。打开 Dispatch 标题旁的 **⋮** 菜单，点击「**Delete conversation**」，在新对话里重新发送请求。

  ![重置 Dispatch，打开 ⋮ 菜单并选择 Delete conversation](../images/dispatch/reset-dispatch-conversation.png)

检测程序会搜索各发行版的固件和 virtiofsd 默认位置，包括 Arch 的 `/usr/share/edk2/x64/OVMF_CODE.4m.fd`、Gentoo 的 `/usr/share/edk2/OvmfX64/OVMF_CODE.fd` 和 `/usr/lib/virtiofsd` 等，一般无需创建符号链接或手动指定路径。自定义位置可用上文的 `CLAUDE_OVMF_CODE_PATH` 和 `CLAUDE_VIRTIOFSD_PATH` 设置。

**CoworkSpaces** 按账号保存在本机的 `~/.config/Claude/local-agent-mode-sessions/` 下，见[已知限制](../../README.md#known-limitations)。

> **虚拟机中的 Cowork**。本地后端会下载或构建 rootfs，再通过 QEMU/KVM 启动自己的轻量虚拟机，需要稳定访问 `/dev/kvm`。在 VirtualBox、VMware 等虚拟机内运行 Claude Desktop 时，还要在虚拟机里再启动一台虚拟机，即嵌套虚拟化。多数桌面虚拟机软件对此支持有限，尤其是 VirtualBox，启动嵌套虚拟机时可能导致整个客户机崩溃。Claude Desktop 本身可以安装并运行在虚拟机里。本地 Cowork 虚拟机则需要物理主机，或正确启用了嵌套虚拟化的云实例。
