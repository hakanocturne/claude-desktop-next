# 快捷输入

[文档目录](../README.md) · [English](../en/quick-entry.md)

本文介绍各桌面环境下的热键设置。简要说明见 [README 中的快捷输入](../../README.md#quick-entry)。

按下全局热键（默认为 `Ctrl+Alt+Space`）即可在鼠标指针所在的显示器上打开小巧的 Claude 输入浮窗。

## 应用如何接收热键

在 Wayland 下，应用通过 `xdg-desktop-portal` 的 **GlobalShortcuts** 接口注册热键。热键能否生效取决于桌面环境使用的门户后端。

| 桌面环境 | 门户是否支持 GlobalShortcuts | 设置方法 |
|---------|------------------------|------------|
| KDE Plasma | 支持 | 默认热键即可使用，无需设置 |
| Hyprland | 支持，但 Hyprland 仅通过 `global` 绑定触发 | 按下文说明添加绑定 |
| GNOME 48 及以上 | 在门户提示中批准一次后即可使用 | 批准请求，或使用下文的 `--install-gnome-hotkey` |
| GNOME 47 及更早版本 | 不支持 | 按下文说明运行一次 `--install-gnome-hotkey` |
| niri | 取决于门户后端 | 如果系统弹出快捷键授权窗口，确认组合键并点击「添加」。没有可用门户时再手动绑定 |
| Sway、river 及其他使用 `xdg-desktop-portal-wlr` 的桌面 | 该后端未提供 GlobalShortcuts | 在合成器配置中绑定 `claude-desktop --toggle`，详见下文 |

在任何桌面环境下，都可以直接在桌面配置中将按键绑定到以下命令，确保热键可靠工作。

```bash
claude-desktop --toggle
```

此命令通过 Unix 域套接字显示或隐藏快捷输入，约需 5–25 毫秒。如果应用尚未运行，则会启动应用，待启动完成后再显示浮窗。使用[命名配置](profiles.md)时，请绑定 `claude-desktop --profile=NAME --toggle`。

## 各桌面环境的设置方法

**Sway**（`~/.config/sway/config`）

```text
bindsym Ctrl+Mod1+space exec claude-desktop --toggle
```

**river**（`~/.config/river/init`）

```bash
riverctl map normal Control+Alt Space spawn 'claude-desktop --toggle'
```

**niri**（`~/.config/niri/config.kdl`）

如果已经通过系统授权绑定了 `Ctrl+Alt+Space`，跳过下面的按键配置，避免重复绑定。

```kdl
binds {
    Ctrl+Alt+Space { spawn "claude-desktop" "--toggle"; }
}
```

<a id="niri-quick-entry-window"></a>
**输入框下方有一整块模糊背景**

快捷输入会为多行文字预留透明区域。niri 给浮窗添加模糊或边框时，这片区域也会显示出来。在 niri 26.12 上，将下面的规则放在全局模糊和窗口装饰规则之后，包括引入这些规则的 `include` 行。它只匹配快捷输入浮窗，Claude 主窗口和多行输入保持原样。

```kdl
window-rule {
    match app-id="^claude-quick-entry$"
    background-effect {
        blur false
        xray false
    }
    border { off; }
    focus-ring { off; }
    shadow { off; }
}
```

保存后运行 `niri validate`，关闭并重新打开快捷输入。使用 DMS 时，把规则写在自己的 `config.kdl` 中，避免自动生成的配置覆盖它。

**Hyprland**（`~/.config/hypr/hyprland.conf`）可以直接绑定命令行的切换命令。

```text
bind = CTRL ALT, space, exec, claude-desktop --toggle
```

也可以将按键转发给应用通过门户注册的快捷键。在应用运行时，`hyprctl globalshortcuts` 会以 `<app id>:<shortcut id>` 的格式列出该快捷键。将这两个 ID 写入 `global` 绑定即可。

```text
bind = CTRL ALT, space, global, <app id>:<shortcut id>
```

**GNOME** 可通过 `gsettings` 直接绑定按键，绕过门户。GNOME 47 及更早版本必须这样设置。若在 48 及以上版本中错过了门户提示，也可以采用这种可靠的方法。

```bash
claude-desktop --install-gnome-hotkey                 # default Ctrl+Alt+Space
claude-desktop --install-gnome-hotkey '<Super>space'  # or any accelerator
claude-desktop --uninstall-gnome-hotkey               # remove it again
```

GNOME 的门户授权提示很容易被错过。无论注册是否成功，Electron 的 `globalShortcut.register()` 都会返回 `true`，导致热键实际只在 Claude 窗口获得焦点时可用，也没有错误提示（[#38](https://github.com/patrickjaja/claude-desktop-extra/issues/38)）。使用 gsettings 绑定可以完全绕过门户。

按键组合遵循 GNOME 设置 → 键盘中的语法（`<Primary>` 表示 Ctrl，另有 `<Shift>`、`<Alt>`、`<Super>`，其他键按原名填写）。换用新的组合再次运行命令即可替换绑定，其他自定义快捷键会保留。可按以下方式验证绑定是否已安装。

```bash
gsettings get org.gnome.settings-daemon.plugins.media-keys custom-keybindings
# should include '/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/claude-desktop-quick-entry/'
```

如果用不到快捷输入，请在设置 → 桌面应用中清除对应快捷键。之后应用会停止向 GNOME 请求热键，启动时的提示也会消失。

`--install-gnome-hotkey` 适用于默认配置。使用命名配置时，请在 GNOME 设置 → 键盘中为 `claude-desktop --profile=NAME --toggle` 添加自定义快捷键。

**KDE Plasma** 无需手动设置。热键会显示在系统设置 → 快捷键中，你可在这里修改它。

## 排查问题

运行 `claude-desktop --diagnose`。报告中的 GlobalShortcuts 部分会按应用实际使用的方式检测门户，显示 Wayland 热键是否可用。末尾的 **Problems found** 列表会列出缺失项。

- **登录后，热键在整个会话中都没有反应。** 应用仅在启动时检测一次门户，超时时间很短。如果此时 `xdg-desktop-portal` 仍在启动（登录时自动启动应用常会遇到），Wayland 热键在应用重启前都处于关闭状态。请退出并重新启动应用，或直接在合成器中绑定 `claude-desktop --toggle`，这种方式不依赖门户。
- **应用使用 `busctl` 检测门户**。此工具是 systemd 的一部分，通常位于 `/usr/bin/busctl`。如果该位置没有这个文件（例如 NixOS），应用会从系统目录以及启动时 `PATH` 中归 root 所有的只读目录中查找。未找到 `busctl` 时，应用会视为门户不可用。`--diagnose` 会在 **Host capabilities** 部分列出此项。无论检测结果如何，合成器中绑定的 `claude-desktop --toggle` 都能工作。
- **快捷输入在 GNOME Wayland 上一闪即逝。** Mutter 不会自动将焦点交给后台弹出的窗口，但 Electron 仍会发出 `blur` 事件。内置补丁会忽略窗口从未获得焦点就收到的失焦事件，让浮窗保持打开。在 GNOME Wayland 下，请按 <kbd>Escape</kbd> 或提交内容来关闭浮窗。此环境下特意禁用了点击外部关闭的行为，X11、KDE 和 Hyprland 上则仍可照常点击外部关闭。
- **KDE 上的热键在应用崩溃后无法注册。** 残留的 `kglobalaccel` 条目会阻止注册。参见 [KDE Plasma 上全局快捷键失效](troubleshooting.md#kde-plasma-上全局快捷键失效)。
- **KDE Plasma 6.7.4 及以上版本中，热键首次可用，重启后失效，但系统设置中仍有记录。** Plasma 现在要求应用重新绑定后才会激活已保存的快捷键，而随应用提供的 Electron 只会绑定尚未保存的快捷键。内置补丁在每次启动时额外打开一个门户会话，静默重新绑定已保存的快捷键。`claude-patches.log` 中会显示 `[quick-entry] kde-rebind: armed 1 stored shortcut(s)`，随后列出 Plasma 记录的按键。如果之前关闭了绑定对话框，则会显示 `(no key assigned ...)`，需要在系统设置 → 快捷键 → Claude 中分配按键。设置 `CDB_KDE_GS_REBIND=0` 可关闭此功能。参见 [Plasma 6.7.4 及以上版本中快捷输入热键在重启后失效](troubleshooting.md#plasma-674-及以上版本重启后快捷输入热键失效)。
- **输入栏打开后，文本框看起来是空的，或按键没有反应。** 每次显示时都会在 `claude-patches.log` 中写入一行 `[quick-entry] shown ...`，记录窗口检测到的文本区大小、焦点、字体和颜色。参见[快捷输入打开后不显示文本框或无法输入](troubleshooting.md#快捷输入打开后不显示文本框或无法输入)。
