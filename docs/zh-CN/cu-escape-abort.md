# 按 Escape 停止电脑操控

[文档目录](../README.md) · [English](../en/cu-escape-abort.md)

此功能默认关闭。前往「设置 → 扩展 → 社区功能」的*电脑操控*分组，开启**按 Esc 停止电脑操控**，也可以在「扩展 → 电脑操控」页面的「选项」中开启同一个开关。在 `claude-desktop-extra.jsonc` 中设置 `computerUseEscapeAbort` 会锁定该开关。在下列支持的桌面环境中，Claude 工作时，你可以在任何位置按 Escape 停止电脑操控。对应补丁为 [`add_feature_cu_escape_abort.nim`](../../patches/community/add_feature_cu_escape_abort.nim)，监听逻辑见 [`js/cu_esc_watch.js`](../../js/cu_esc_watch.js)。

## 关闭时（默认）

沿用 Anthropic 的原生处理方式。在 X11 上，Claude 工作时会在各类会话中全局独占 Escape 键，包括 Code 会话、本地和云端 Cowork 以及 Dispatch。Claude 持有电脑操控锁期间，按 Escape 会停止电脑操控，按键不会传给应用。在 Code 会话和本地 Cowork 中，持锁时间从本轮首次电脑操控动作开始，持续到本轮结束。Claude 自己发送的 Escape 仍会传给应用，发送时会暂时解除独占，随后立即重新注册。如果连续两次注册失败，`claude-patches.log` 会记录 `esc-grab:`，在下一轮电脑操控开始前，Escape 无法停止操控，应用内的「停止」和「停止共享」仍然有效。按 Escape 与点击「停止」一样，会中止当前轮次。在 Code 会话中，发送下一条消息时会重启 Claude Code 进程。在 Wayland 上，只有在 Claude 自己的窗口中按 Escape 才能停止操控，没有全局停止键。关闭状态下无需启动监听进程或执行清理。

## 开启后各桌面环境的行为

更改开关无需重启，从下一个电脑操控任务起生效。各桌面环境使用对应内置桥接程序的 `abort-watch` 子命令，详见[桥接程序接口约定](computer-use-bridge-contract.md#可选功能停止操作监听器abort-watch)。

| 桌面环境 | 实现方式 | Claude 工作时按 Escape 的效果 |
|---|---|---|
| X11 | `x11-bridge abort-watch`，通过 XInput2 被动监听 | 停止电脑操控，当前获得焦点的应用仍会收到按键。若监听程序无法运行，则采用 Anthropic 原生的按键独占机制。 |
| Hyprland | `wlroots-bridge abort-watch`，绑定按键但不拦截 | 停止电脑操控，应用仍会收到按键（已在 Hyprland 0.56.2 上验证）。 |
| sway | `wlroots-bridge abort-watch` | 停止电脑操控，应用仍会收到按键（在 sway 1.12 上实测）。如果 sway 配置中设有 `seat * keyboard_grouping none`，Claude 工作期间应用将收不到 Escape。如果 sway 默认模式下已有 Escape 绑定，停止键将不会启用。 |
| KDE Plasma（Wayland） | `kwin-portal-bridge abort-watch`，通过 kglobalaccel 实现 | Escape 只会停止电脑操控。它不会关闭概览、菜单或启动器，不会取消窗口移动，也不会传给应用。Alt+Tab 和锁屏照常工作。如果正在运行的程序已将 Escape 用作全局快捷键，停止键将不会启用。如果有程序在 Claude 工作期间占用 Escape，按键会传给该程序，直到程序释放按键后，Escape 才能再次停止电脑操控。在此期间**停止**和**停止共享**仍然有效，日志会分别记录占用和释放的时间点（`[claude-cu] esc-watch: watcher says:`）。停止键启用期间，KDE 会在 `kglobalshortcutsrc` 中记录组件名称，不记录按键。 |
| GNOME、niri 及其他合成器 | 不可用 | 可以点击屏幕共享指示器上的**停止共享**（GNOME、KDE）或应用内的**停止**，也可自行指定快捷键，详见[停止电脑操控](custom-shortcuts.md#停止电脑操控)。 |

监听程序只在 Claude 执行任务期间运行。Code 会话和本地 Cowork 在每轮首次执行电脑操控动作时获取锁，在该轮结束时释放锁，包括用户点击「停止」或发生错误的情况。因此监听从首次动作持续到本轮结束。在云端 Cowork 和 Dispatch 中，监听按轮次启停。Claude 空闲时不会占用 Escape。

KDE 的停止键需要能正常运行的 `kwin-portal-bridge`（glibc 2.39 或更高版本）。Debian 12、Ubuntu 22.04 和 RHEL 9 无法运行随包提供的动态链接桥接程序，因此无法使用此停止键。如果 Hyprland 使用 Lua 配置，程序会通过 Hyprland 的 `eval` 设置按键绑定。这会清空 Hyprland 显示的配置错误列表，直至下次重新加载配置。

## 清理与故障处理


- 开关开启时，应用会在启动时执行一次清理，移除上次运行遗留的停止键绑定。监听程序异常退出后也会执行一次清理。强制终止应用时，应用来不及自行解除绑定。
- 在 X11 上，如果桥接程序缺失或运行失败，导致监听程序无法启动，将改用 Anthropic 原生的 Escape 独占机制。
- 若监听程序因明确原因无法启用，例如 KDE 上已有运行中的程序将 Escape 用作全局快捷键、sway 默认模式下已有 Escape 绑定，或缺少 kglobalaccel，应用会记录一次原因，下次 Claude 开始工作时重试，功能会保持开启。若同一次应用运行期间监听程序出现三次原因不明的故障，此功能将停用，直至重启应用或重新切换开关。电脑操控本身仍然可用，按键由 Anthropic 的原生机制处理。
- 手动清理：如果在停止键生效期间强制终止了应用，又在下次启动前关闭了开关，合成器中可能残留按键绑定。请在安装目录的 `resources/` 文件夹（例如 `/usr/lib/claude-desktop/resources/`）中运行 `<bridge> abort-watch </dev/null` 清理。根据桌面环境将桥接程序替换为 `x11-bridge`（X11）、`wlroots-bridge`（sway、Hyprland）或 `kwin-portal-bridge`（KDE Plasma）。
- 如果监听程序未能启用，不会留下任何绑定。

日志位于 `~/.config/Claude/logs/claude-patches.log`，相关行以 `[claude-cu] esc-watch: ...` 开头。`claude-desktop --diagnose` 还为此提供了专门的诊断区段，详见下文。

## 停止共享

此功能始终开启，与上述开关无关。在 GNOME 或 KDE 的屏幕共享指示器上点击**停止共享**，会立即中止当前的电脑操控轮次，对 Code 会话、本地和云端 Cowork 均有效（日志前缀为 `[claude-cu] stop-sharing:`）。桌面环境主动结束共享时也会触发，例如门户服务重启时，锁屏也可能触发。若未设置 `XDG_RUNTIME_DIR`，应用只会监听归你所有、组和其他用户均无写入权限的真实标记目录。

## 检查状态

`claude-desktop --diagnose` 中有「按 Escape 停止电脑操控」区段，显示当前配置是否开启了此功能、当前桌面会话会使用哪个桥接程序监听 Escape、能否正常监听，以及 Claude 工作期间应用能否收到 Escape。它还会列出上次运行遗留的按键绑定及其清理命令。如果开关已开启但当前会话无法使用停止键，诊断结果会在「发现的问题」中增加一项。
