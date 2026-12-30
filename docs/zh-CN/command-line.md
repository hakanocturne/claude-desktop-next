# 命令行参数

[文档目录](../README.md) · [English](../en/command-line.md)

本文列出此项目在官方版本基础上新增的参数。运行 `claude-desktop --help` 可查看完整列表。所有参数均可选，直接运行 `claude-desktop` 会启动默认配置。

| 参数 | 说明 |
|------|-------------|
| `--profile=NAME` | 启动指定名称的[配置](profiles.md)，或让子命令作用于该配置。也可通过 `claude-desktop-NAME` 快捷方式或 `CLAUDE_PROFILE=NAME` 指定 |
| `--create-profile=NAME` | 创建一份[配置](profiles.md)，包含用户目录下的可执行文件、启动器和菜单项，以及独立的登录状态、日志和配置文件 |
| `--delete-profile=NAME` | 移除配置的启动入口，保留用户数据 |
| `--list-profiles` | 列出已安装的配置 |
| `--toggle` | 显示或隐藏[快捷输入](quick-entry.md)浮窗，可绑定全局快捷键 |
| `--reload-theme` | 让正在运行的实例重新读取[主题](themes.md)文件并重新应用当前主题，输出 `{ok, changed, name, windows}`。应用未运行时退出码为 1。仅在设置了 `"themeWatch": false` 时需要执行此命令，其他情况下由文件监视器自动处理 |
| `--trigger-shortcut ACTION` | 通过快捷输入的 Unix 套接字触发已配置的[自定义快捷键](custom-shortcuts.md)操作（`voice-mode`、`new-voice-chat`、`read-aloud`、`send-now`、`cancel-quick-write` 或 `stop-computer-use`），耗时约 5–25 毫秒。必要时回退到 Electron 的 `second-instance` 事件。应用未运行时退出码为 1。可在缺少 `GlobalShortcuts` 门户支持的 Wayland 合成器（`sway`、`niri`、`river`、`Hyprland`）中绑定此命令 |
| `--install-gnome-hotkey [ACCEL]` | 在 GNOME 中直接绑定门户未能注册的快捷输入热键，默认为 `Ctrl+Alt+Space`。使用 `--uninstall-gnome-hotkey` 可移除绑定 |
| `--1p` / `--3p` | 持久保存上游的 `deploymentMode` 设置，在个人 claude.ai（1P）和[第三方推理](third-party-inference.md)（3P）模式之间切换。这两个参数替代了上游已移除的 `--boot-1p-once`。也可以在应用的设置 → **扩展** → **部署**中切换。参见[切回 1P](third-party-inference.md#常见问题) |
| `--native-titlebar` | 使用原生窗口边框和标题栏，替代集成标题栏。本次启动时覆盖设置 → **扩展** → **社区功能**中的**原生标题栏**开关 |
| `--no-window-controls` | 隐藏最小化、最大化和关闭按钮。仍可拖动窗口边缘调整大小，通过窗口管理器关闭或最小化窗口。本次启动时覆盖设置 → **扩展** → **社区功能**中的**隐藏窗口控件**开关 |
| `--no-systemd-scope` | 本次启动跳过 `systemd --user --scope` 包装器，等同于 `CLAUDE_DISABLE_SYSTEMD_SCOPE=1` |
| `--diagnose` | 输出用于报告问题的诊断信息，包括会话类型、门户状态、热键状态、应用渲染所用的 fontconfig 状态，以及缺少的主机工具和受影响的功能。“Cloud Cowork device key”部分列出设备密钥能否使用 TPM（`device key (TPM)`、`TPM access rule`、`last remote-device connect = keyed\|keyless`），由此决定云端 Cowork 和 Dispatch 能否使用电脑工具。报告还包含每个内置电脑操控桥接程序的 `doctor` 检查结果，其中 `screenshot filter` 行说明截图的过滤方式及其局限。服务于当前会话的桥接程序还会列出显示器。“Local Cowork VM”部分检查 QEMU、固件、virtiofsd、`/dev/kvm` 和 `/dev/vhost-vsock`。参见[报告问题](troubleshooting.md#报告问题) |
| `--reset-screen-sharing` | 让所有会保存屏幕共享会话的内置桥接程序（GNOME 和 KDE Wayland）忘记你曾与[电脑操控](computer-use.md)共享的显示器。下次电脑操控任务会再次弹出屏幕共享对话框。Claude 提示某台显示器未共享时可使用此参数。共享选择按系统用户保存，重置会影响该用户的所有配置。正在运行的 Claude Desktop 会继续运行 |
| `--integrate` / `--unintegrate` | 注册或移除 `claude://` 协议处理程序和菜单项，仅适用于 AppImage。启动时会自动注册 |

调整启动行为的环境变量见 [environment-variables.md](environment-variables.md)。

## 每次启动都生效的参数

在命令行输入的参数仅对本次启动生效。若要让 Chromium/Electron 开关对所有启动方式（应用菜单、自动启动、`claude://` 链接）生效，请将它们写入 `~/.config/claude-desktop-flags.conf`，每行可写一个或多个参数。

```
# ~/.config/claude-desktop-flags.conf
--password-store=basic
--enable-features=VaapiVideoDecoder
```

参数优先级、合并规则和限制见[持久化 Electron 参数](environment-variables.md#持久化-electron-参数)。
