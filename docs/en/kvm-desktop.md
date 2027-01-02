# Isolated KVM desktop

[简体中文](../zh-CN/kvm-desktop.md) · [Documentation](../README.md) · [Computer Use](computer-use.md) · [Data and storage](storage.md) · [Cowork](cowork.md)

On niri, KVM runs Sway and the desktop apps inside a separate Linux guest. You can keep your login session and leave Sway off the host.

## Choosing a desktop

| | Separate display (Sway) | Isolated VM (KVM) | Official local Cowork |
|---|---|---|---|
| Best for | Wayland apps already installed on this machine | An isolated desktop with a file manager, editor, terminal and Firefox | Tasks managed by Cowork |
| Files | Apps run as your user and can read files accessible to you | No host mounts. A read-only system disk and a temporary or persistent guest home | Managed by Desktop and the task’s directory grants |
| Network | The host connection | No network card by default. Optional access for one manual launch | Official configuration and organization policy |
| Control | Next side pane or separate window | The same viewing, pause, takeover and full-screen controls | Official session manager |
| Requirements | Host Sway, D-Bus, Python and optionally wl-clipboard | KVM, QEMU, Python and the Next guest package | KVM, vhost-vsock, QEMU, UEFI firmware and virtiofsd |

Isolation only applies to apps running in the guest. Claude Code terminals, MCP servers and project access follow their existing settings. Even with the guest offline, Claude on the host can send approved captures, input and tool results to a model.

## Installing on Arch or CachyOS

Install the Next package and `claude-desktop-next-kvm` together using `sudo pacman -U` with both file names. For regular displays only the main package is needed. The optional guest package contains boot assets. It installs no service, login startup entry or permission helper.

Data disks and transfers require Next 20.10192.1-3 and the matching KVM package 3.25.1-2 (ABI 2). Older ABI 1 guests can still run temporary desktops. With persistence selected, upgrade the guest or explicitly switch to temporary mode first.

On x86_64 the guest needs `qemu-system-x86`, `seabios`, `python`, `e2fsprogs` and read/write access to `/dev/kvm`. On aarch64 use `qemu-system-aarch64`. This backend works independently of vhost-vsock, virtiofsd and the Cowork entitlement. If KVM is unavailable the desktop stays blocked. It will not switch to emulation or your login display.

## Launch, take over and stop

1. In **Settings → Extra → Computer Use**, choose **Set up** beside the background display option.
2. Choose **Isolated VM (KVM)** and a resolution, then **Start and view**. Check the network setting in the native prompt. **Allow network access for this run** adds QEMU user networking. This may reach services on the host and the local network as well as the internet.
3. Use the guest’s bottom bar to open foot, Thunar, Mousepad or Firefox ESR. The guest starts without host browser credentials. Each app has its own language support.
4. Use the normal Computer Use tools and approvals in an eligible local Code session. Open **Virtual desktop** in the side pane when available. Click **Take over** in the pane or the separate viewer for manual input. F6 returns to the toolbar. F11 opens full screen. After control is returned, Claude needs a new screenshot before sending input.
5. Pausing blocks Claude’s actions while guest apps continue to run. Closing a manually controlled view leaves it paused. One VM runs per profile. In per-session mode, switching conversations does not transfer access.
6. Temporary mode discards files on shutdown. Use **Files** in the viewer to import or export one file at a time, up to 128 MiB. To keep the home folder, stop the VM and choose **Shared** or **Per session** under **Keep guest data**. See [Data and storage](storage.md).
7. Save your work before stopping. A saved disk keeps the guest home. Running processes and unsaved work are lost. Computer Use stays blocked until the desktop is restarted or you explicitly choose **Use my desktop**.

Automatic startup is off by default. When enabled, the guest starts offline. Per-session disks require a manual launch from a local Code conversation. Network approval never persists. **Extra → Maintenance** checks the prerequisites of the selected mode.

## Resource and security boundaries

The guest has one virtual CPU and 1.5 GiB of RAM. QEMU runs at reduced priority. Resident memory depends on which apps are running. A hidden viewer stops capturing and a static picture reduces its refresh rate. Stop the desktop to release the VM.

Next attaches a read-only system disk, a private control channel and an optional guest home disk. It does not share the host clipboard, display, shell environment or account folders. Keep KVM, QEMU and the guest apps updated. Review network access and grants before using sensitive material. See [QEMU security](https://www.qemu.org/docs/master/system/security.html).

## Reusing Cowork

The official Linux 20.10192.1 package and Next can use the same host KVM and QEMU installation. The bundled `smol-bin.x64.img` carries session services, sandbox and CLI helpers and configuration. Desktop has a separate list of kernels and root filesystems. The review found no supported way to attach an independent graphical session to a live Cowork task while preserving its directory grants, pause and cleanup behavior.

Next therefore launches its own guest. It does not attach to Cowork control sockets, task images or shared directories. See [the official Linux documentation](https://code.claude.com/docs/en/desktop-linux) and [review notes](../../baseline/KVM_DESKTOP.md).
