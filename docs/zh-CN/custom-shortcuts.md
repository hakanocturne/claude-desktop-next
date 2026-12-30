# 自定义快捷键

[文档目录](../README.md) · [English](../en/custom-shortcuts.md)

你可以为**语音模式**、**新建语音聊天**、**朗读**、**立即发送排队中的消息**、**取消快速写作**和**停止电脑操控**分配快捷键（相关问题 [#350](https://github.com/patrickjaja/claude-desktop-extra/issues/350)、[#352](https://github.com/patrickjaja/claude-desktop-extra/issues/352) 和 [#394](https://github.com/patrickjaja/claude-desktop-extra/issues/394)）。

这些功能在**设置 → 扩展 → 自定义快捷键**中有独立的**自定义快捷键**页面，位于**模型**与 **Anthropic** 之间。可在**设置 → 扩展 → 社区功能**中手动开启**自定义快捷键**总开关。上游的**设置 → 桌面应用**仍单独管理**快捷输入**和**听写**的快捷键。

[快速写作](quick-write.md)需要按住的按键也在此页设置，位于[单独的区域](#快速写作按键)，不受总开关控制。

其余操作默认均为**关闭且未绑定**。关闭功能或未绑定快捷键时，应用沿用上游的行为。

## 操作

| 界面名称 | 配置 ID | 命令行操作名（`--trigger-shortcut`） | 行为 |
|----------|-----------|---------------------------------|----------|
| **在当前聊天中使用语音模式** | `voiceMode` | `voice-mode` | 在当前获得焦点的聊天视图中启动语音模式（如设置已打开，会先关闭设置），或结束正在进行的语音会话、取消正在建立的连接。在 `/code` 或 `/cowork` 等不支持的视图中调用时会显示提示。 |
| **新建语音聊天** | `newVoiceChat` | `new-voice-chat` | 结束正在进行的语音会话，前往 `/new`，等输入框的防误触时间过去后，在新对话中启动语音模式。 |
| **朗读最新回复** | `readAloud` | `read-aloud` | 若朗读功能正在播放或加载，快捷键可暂停或继续播放。否则会开始朗读 Claude 最近一条已完成的回复，按需加载延迟显示的消息操作，同时让输入框保持焦点。适用于聊天和 Code 标签页中的会话，即使回复与操作栏之间隔着一张卡片也可使用。再次按下可暂停。 |
| **立即发送排队中的消息** | `sendNow` | `send-now` | 在 Code、聊天或 Cowork 中点击排队消息旁可见的**立即发送**（或**立即发送 N 条**）按钮，让 Claude 立即读取消息，无需等到当前轮次结束，输入框仍保有焦点。 |
| **取消快速写作** | `cancelQuickWrite` | `cancel-quick-write` | 在 X11 和 Wayland 上取消正在进行的[快速写作](quick-write.md)，不输入任何文字。没有进行中的快速写作时，按键无效。仅支持**全局**快捷键。详见[下文](#取消快速写作)。 |
| **停止电脑操控** | `stopComputerUse` | `stop-computer-use` | 在 Claude 操作电脑时停止电脑操控，效果与 `Escape` 相同。Claude 没有使用电脑时，按键无效。仅支持**全局**快捷键。详见[下文](#停止电脑操控)。 |

## 快捷键录制规则

在**设置 → 扩展 → 自定义快捷键**中点击快捷键按钮，按下要使用的组合键。

- **修饰键**。至少需要一个主要修饰键（`Ctrl`、`Alt`、`Super`），也可以单独绑定功能键（`F1` 至 `F24`）。单独使用 `Shift` 会影响正常输入，因此不接受这种绑定。
- **保留按键和冲突**。常用的编辑和应用快捷键（`Ctrl+C`、`Ctrl+V`、`Ctrl+X`、`Ctrl+A`、`Ctrl+Z`、`Ctrl+Y`、`Ctrl+W`、`Ctrl+Q`、`Ctrl+N`、`Ctrl+T`、`Ctrl+R`、`Ctrl+F`、`Ctrl+P`、`Ctrl+D`、`Ctrl+,`、`Ctrl+Tab`、`Ctrl+Shift+Tab`、`Ctrl+Alt+Space`、`Ctrl+Shift+I`、`Ctrl+Alt+I`、`Ctrl+Shift+T`、`Ctrl+Shift+J`、`Ctrl+Shift+P`、`Ctrl+Shift+R`、`Alt+F4`、`F5`、`F11`、`F12`）和 `AltGr` 均不可用。不同的自定义操作也不能重复绑定相同的快捷键。
- **取消或清除**。录制时按 `Escape` 可取消录制并保留原绑定。录制时按 `Backspace` 或 `Delete`，或点击快捷键按钮上的 `×`，即可清除绑定。
- **键盘布局（QWERTZ、AZERTY 和非拉丁布局）**。拉丁字母按当前布局实际输入的字符匹配（例如德语 QWERTZ 布局下的 `Z`）。数字按 `Digit0` 至 `Digit9` 的键码匹配，即使按住 Shift 输入符号也能正常工作。当前使用非拉丁字母的 XKB 键盘组时，会回退到物理按键的 `Key*` 代码。应用忽略自动重复和输入法组合事件，任何快捷键录制控件（`[data-keyboard-shortcut-input]`）获得焦点时都不会触发快捷键。

## 取消快速写作

按 `Escape` 可以取消快速写作。如果其他应用已将 `Escape` 注册为自己的全局快捷键，Claude 就收不到 `Escape`。可以为此操作另设一个快捷键。

从你说话，到 Claude 整理文字或撰写内容，再到卡片打开后，所有阶段都能取消。取消后不会输入文字、改动剪贴板或保存回答。此操作的取消范围比 `Escape` 更广。在整理听写内容时，按 `Escape` 会直接输入你的原话。在询问是否允许读取窗口的卡片上，按此键表示“永不允许”。已经开始粘贴的文字无法中止。

- **仅支持全局快捷键**。你按键时焦点位于其他应用中，应用内快捷键无法触发。
- **快捷键会被持续占用**。Claude 运行期间，即使你没有听写，其他应用也收不到这个快捷键。请选择在其他地方用不到的按键。
- **在你仍按住快速写作键时**，按照 Anthropic 的规则，其他按键也能取消操作。在 X11、sway、Hyprland、Umbriel 和 Wayfire 下，任何按键都可以取消（Wayfire 上移动鼠标时按下的键除外）。在 KDE Plasma 下，可以额外按下 `Ctrl` 或 `Alt`。因此，每次按住快速写作键时，你设置的取消键都能取消操作，且当前应用不会收到它。X11 下，其他按键仍会传给当前应用。这项操作主要用于松开按键后取消，例如整理文字、撰写内容、打开卡片时，以及双击保持听写的过程中。
- **GNOME 使用本软件包的版本时**，只有你设置的取消键能在各个阶段取消操作。按住快速写作键期间，其他按键（包括 `Escape`）都不能取消。
- **Anthropic 官方的 Wayland 版本**尚未测试在按住快速写作键时其他按键的行为。
- **按住的快速写作键会计入修饰键**，前提是使用 `Ctrl`、`Shift` 或 `Alt`。功能键不会计入。假设取消键设为 `Ctrl+Alt+Q`，按住听写键（右 Ctrl）时，只需按 `Alt+Q`；按住键入键（右 Alt，除非当前布局将其用作 AltGr）时，只需按 `Ctrl+Q`。按住说话键（右 Ctrl + 右 Shift）时，X11 上可按 `Alt+Q`，Wayland 上实际匹配的是 `Ctrl+Alt+Shift+Q`。此时按其他键也能取消，但当前应用会收到按键。松开后，请按你设置的完整组合键。
- **KDE Plasma**。如果其他程序占用了 `Escape`，在按住右 Ctrl 或右 Ctrl + 右 Shift 时，`Escape` 仍能取消操作，除非该程序也占用了相应的组合键。松开按键后，请改用你设置的取消键。

| 会话 | 设置方法 |
|---------|------------|
| X11 | 在设置中的对应行录制快捷键 |
| KDE Plasma，使用本软件包或 [Anthropic 的版本](quick-write.md#支持的环境) | 在设置中的对应行录制快捷键 |
| sway | 按下文添加绑定。sway 不向应用提供全局按键 |
| Hyprland | 按下文添加绑定。全局快捷键只有通过你自己设置的绑定才会触发 |
| Umbriel | 按下文添加绑定。Umbriel 也提供全局按键门户，尚未测试 |
| Wayfire | 添加下方两行配置。Wayfire 不向应用提供全局按键 |
| GNOME Wayland，使用[本软件包的版本](quick-write.md#gnome-上的快速写作)或 [Anthropic 的版本](quick-write.md#gnome-上的-anthropic-官方版本) | 建议[在 GNOME 中绑定命令](#gnome-wayland-上的全局按键)。GNOME 48 及以上版本也能接受在设置行中录制的按键。请避开快速写作已占用的按键（默认为 F7、F8、F9）。发生冲突时 GNOME 不会提示，两个操作中只有一个能生效 |
| 以上任意 Wayland 桌面，已设置 `CLAUDE_USE_XWAYLAND=1` | 在桌面环境中绑定命令。全局快捷键仅在 X11 窗口获得焦点时生效 |
| [niri 26.12 及以上版本](quick-write.md#niri-上的快速写作) | 在 niri 配置中绑定 `claude-desktop --trigger-shortcut cancel-quick-write` |
| COSMIC 及其他桌面 | 无需设置。这些环境[不支持快速写作](quick-write.md#支持的环境)，因此该操作无效 |

**sway**（`~/.config/sway/config`）

```text
bindsym Ctrl+Alt+Q exec claude-desktop --trigger-shortcut cancel-quick-write
```

**Hyprland**（`~/.config/hypr/hyprland.conf`）

```text
bind = CTRL ALT, Q, exec, claude-desktop --trigger-shortcut cancel-quick-write
```

**使用 Lua 配置的 Hyprland**

```lua
hl.bind("CTRL + ALT + Q", hl.dsp.exec_cmd("claude-desktop --trigger-shortcut cancel-quick-write"))
```

**Umbriel**（`~/.config/umbriel/config.toml` 中的 `[keybinds]`）

```toml
"Ctrl+Alt+Q" = "spawn claude-desktop --trigger-shortcut cancel-quick-write"
```

**Wayfire**（`~/.config/wayfire.ini` 中的 `[command]`，同时在 `plugins` 列表中加入 `command`）

```ini
binding_cancel_quick_write = <ctrl> <alt> KEY_Q
command_cancel_quick_write = claude-desktop --trigger-shortcut cancel-quick-write
```

使用此命令需要开启**启用自定义快捷键**，设置行中可不绑定按键。命名配置请使用 `claude-desktop --profile=NAME --trigger-shortcut cancel-quick-write`。如果使用 AppImage，请把 `claude-desktop` 换成对应文件的路径。设置页会根据当前配置和安装包显示相应命令。

## 快速写作按键

“听写”“说话”和“键入”三行用于设置 Claude Desktop Next 版快速写作需要按住的按键。各桌面允许使用的按键和相关限制见[自定义按键](quick-write.md#自定义按键)。

- **没有独立开关**。快速写作始终有按键，在自己的设置中启用。**启用自定义快捷键**对此处没有影响。未自行设置时，默认使用 Anthropic 菜单中选择的按键。在 GNOME 和 niri 下则默认为 F8、F9 和 F7。
- **录制方法**。点击对应行，按下按键再松开。可以录制一个键，包括单独的 `Ctrl`、`Shift` 或 `Alt`，也可以录制其中两个键的组合。录制器会区分左右键。KDE Plasma 还支持 `Ctrl+Space` 等组合键。GNOME 仅支持功能键和组合键。按 `Escape` 可取消，按 `Backspace` 或点击 `×` 可恢复默认键。录制期间，快速写作会释放已占用的按键，因此你也能录制当前正在使用的按键。
- **只读情况**。在 X11 和运行 Anthropic 官方版本的环境中，这些行显示 Anthropic 菜单中的按键。你可以在这里清除为其他桌面保存的自定义按键。
- **冲突**。无法重复使用其他模式、自定义快捷键、快捷输入或 Claude 听写已绑定的按键。自定义快捷键也不能占用快速写作按键。如果桌面能报告按键占用情况，相关行会显示桌面或其他应用的占用信息。例如，Hyprland 的 `hyprland.conf` 中有一条子映射内的绑定时，可能提示“你的 Hyprland 配置已使用 F8（子映射 resize 中的 x）。请选择其他按键。”
- **GNOME**。先在各行修改按键，然后点击**应用（GNOME 会询问一次）**，即可打开 GNOME 的统一确认窗口。
- **重置所有快捷键**也会重置这些行，包括为其他桌面保存的按键。如需更改按键，GNOME 会询问一次。
- 需要按住的按键无法通过 `--trigger-shortcut` 触发。

设置以 `holdKeys` 保存，参见[下文](#配置格式claude-desktop-extrajson--jsonc)。

## 停止电脑操控

自行指定一个按键，在 Claude 操作电脑时停止电脑操控。适用于 Code 会话、本地和云端 Cowork 以及 Dispatch。在 GNOME、niri 等[按 Esc 无法停止电脑操控](cu-escape-abort.md)的桌面环境下，或想改用其他键时，都可以设置此项。它独立于**按 Esc 停止电脑操控**开关，`Escape` 原有的行为也会保留。

- **仅支持全局快捷键**。Claude 在其他应用中操作时，应用内快捷键无法触发。
- **快捷键会被持续占用**。Claude 运行期间，即使它没有操作电脑，其他应用也收不到此键。请选择你和 Claude 在其他地方都用不到的按键。
- 此键与 `Escape` 一样，会停止当前会话的这一轮操作。Claude 没有使用电脑时，按键无效。

| 会话 | 设置方法 |
|---------|------------|
| X11 | 在设置中的对应行录制快捷键 |
| KDE Plasma（Wayland） | 在设置中的对应行录制快捷键 |
| GNOME（Wayland） | 建议[在 GNOME 中绑定命令](#gnome-wayland-上的全局按键)。GNOME 48 及以上版本也能接受在设置行中录制的按键 |
| sway | 按下文添加绑定。sway 不向应用提供全局按键 |
| Hyprland | 按下文添加绑定。全局快捷键只有通过你自己设置的绑定才会触发 |
| niri 及其他不向应用提供全局按键的桌面 | 在桌面环境中绑定 `claude-desktop --trigger-shortcut stop-computer-use` |
| 已设置 `CLAUDE_USE_XWAYLAND=1` 的 Wayland 会话 | 在桌面环境中绑定同一命令。全局快捷键仅在 X11 窗口获得焦点时生效 |

**sway**（`~/.config/sway/config`）

```text
bindsym Ctrl+Alt+J exec claude-desktop --trigger-shortcut stop-computer-use
```

**Hyprland**（`~/.config/hypr/hyprland.conf`）

```text
bind = CTRL ALT, J, exec, claude-desktop --trigger-shortcut stop-computer-use
```

**使用 Lua 配置的 Hyprland**

```lua
hl.bind("CTRL + ALT + J", hl.dsp.exec_cmd("claude-desktop --trigger-shortcut stop-computer-use"))
```

使用此命令需要开启**启用自定义快捷键**，设置行中可不绑定按键。命名配置和 AppImage 的设置页面会显示对应的命令。

## 作用范围与 Linux 桌面兼容性

每个操作都可以选择**应用内**或**全局**范围（**取消快速写作**和**停止电脑操控**仅支持全局）。你还可以执行 `claude-desktop --trigger-shortcut <action>`，通过每份配置独立的快捷输入 Unix 套接字触发任意操作。

| 会话类型或桌面环境 | 应用内快捷键 | 全局范围（`electron.globalShortcut`） | 建议的全局备用方案 |
|-------------------|----------------|------------------------------------------|-----------------------------|
| **X11**（XFCE、i3、Cinnamon、MATE、GNOME Xorg、Plasma X11） | 通过 `before-input-event` 原生支持 | 通过 `electron.globalShortcut` 原生支持，除非已被其他应用占用 | 可选，在窗口管理器或桌面环境中绑定 `claude-desktop --trigger-shortcut <slug>` |
| **XWayland**（`CLAUDE_USE_XWAYLAND=1`） | 在 Claude 内原生支持 | 焦点位于 X11 或 XWayland 窗口时生效 | 焦点位于原生 Wayland 窗口时，可在合成器中绑定按键调用 `claude-desktop --trigger-shortcut <slug>` |
| **KDE Plasma Wayland** | 在 Claude 内原生支持 | 直接从 KDE（`kglobalaccel`）获取，无需弹出对话框。参见 [KDE Plasma 上的全局按键](#kde-plasma-上的全局按键) | 在 KWin 中设置自定义快捷键运行 `claude-desktop --trigger-shortcut <slug>` |
| **GNOME Wayland（48 及以上）** | 在 Claude 内原生支持 | 通过桌面门户（`org.freedesktop.portal.GlobalShortcuts`）注册，在 GNOME 的提示中确认一次后生效。参见 [GNOME Wayland 上的全局按键](#gnome-wayland-上的全局按键) | GNOME 设置 → 键盘 → 自定义快捷键 → `claude-desktop --trigger-shortcut <slug>` |
| **wlroots / Sway / Wayfire / Niri / River / 较旧的 GNOME（<48）** | 在 Claude 内原生支持 | `xdg-desktop-portal-wlr` 未提供 `GlobalShortcuts` 门户。Claude 会动态检测，显示**应用内**并提供命令行设置说明 | 将 `claude-desktop --trigger-shortcut <slug>` 绑定到 `~/.config/sway/config`、`niri` 等桌面配置中（套接字往返耗时约 5–25 毫秒） |
| **Hyprland** | 在 Claude 内原生支持 | 门户行为因 `xdg-desktop-portal-hyprland` 的构建版本而异 | 在 `hyprland.conf` 中添加 `bind = SUPER SHIFT, V, exec, claude-desktop --trigger-shortcut voice-mode` |

使用命名配置（`--profile=NAME`）时，若通过 `--profile=NAME` 或 `claude-desktop-NAME` 启动，`--trigger-shortcut` 会自动连接到当前配置的套接字。

### KDE Plasma 上的全局按键

- 如果按键已被占用，Claude 会拒绝绑定，并在相应行显示占用方。例如“Ctrl+F9 已被 KWin 占用：切换展示窗口（当前桌面）”。请换用其他按键，或在系统设置 > 快捷键中释放该键，再重新打开本页。
- 默认的 Plasma 环境已占用 `Ctrl+F1` 至 `Ctrl+F4`、`Ctrl+F7`、`Ctrl+F9`、`Ctrl+F10` 和 `Ctrl+F12`。`Ctrl+F5`、`Ctrl+F6`、`Ctrl+F8`、`Ctrl+F11`、`Ctrl+Alt+Q` 和 `Ctrl+Alt+J` 可用。
- 在 KDE 上，`Shift` 与数字或符号的组合（例如 `Ctrl+Shift+1`），以及 `Ctrl+Alt+F1` 至 `F12` 都不能设为全局快捷键，设置行会显示提示。如果当前布局需要按住 `Shift` 才能输入数字（如 AZERTY），在设置行录制数字时也会受到相同限制。直接写入配置文件或通过旧版本保存的数字键不会经过检查，仍会显示为已注册。请重新录制该键以修正。
- 更换快捷键会立即释放旧按键。如果强制结束 Claude，KDE 会保留该按键，直到 Claude 再次启动或你注销。
- **Claude 自己的按键**（快捷输入、听写）始终归 Claude 所有，对应行会显示“由 Claude 自身占用”。
- **从 v19.39161.7-5 或更早版本升级后**，你曾经更改或清除的按键可能仍阻止其他应用使用它。如果快捷输入也绑定了功能键，过去使用的某个功能键甚至可能打开快捷输入。Claude 无法区分这些旧条目和快捷输入的条目，因此会保留它们。只需清理一次，在系统设置 > 键盘 > 快捷键 > Claude 中清除不再使用的按键，然后点击“应用”。保留快捷输入的按键（默认为 `Ctrl+Alt+Space`）。目前正在使用的按键会自动接管，无需这一步。

X11 同样会拒绝绑定其他程序已占用的按键，但无法告知占用者。GNOME、sway 和 Hyprland 也不会报告占用者。

### GNOME Wayland 上的全局按键

**在 GNOME 中绑定命令**。此方法无需门户，适用于 GNOME 47 及更早版本。前往设置 > 键盘 > 查看及自定义快捷键 > 自定义快捷键，添加你选择的组合键（例如 `Ctrl+Alt+Q`），并填写以下命令。

```text
claude-desktop --trigger-shortcut cancel-quick-write
```

如需执行其他操作，请使用上表中相应的命令行操作名，例如 `stop-computer-use`。必须开启**启用自定义快捷键**，设置行中无需绑定按键。

**在设置行中录制的按键**通过 GNOME 门户注册，仅适用于 GNOME 48 及以上版本。GNOME 会询问一次，只有在提示中确认后快捷键才会生效。Claude 无法得知你的选择，因此无论是否确认，设置行都会显示“已注册”。请避免用这种方式注册功能键，因为只有一个功能键能生效。

取消快速写作适用于两种快速写作版本。GNOME 下搭配 Anthropic 官方版本的用法尚未测试。

## 配置格式（`claude-desktop-extra.json` / `.jsonc`）

每份配置的设置都保存在 `~/.config/Claude/claude-desktop-extra.json`（或 `~/.config/Claude-3p/`、`~/.config/Claude-<profile>/`）下的 `customShortcuts` 中。将值写入 `claude-desktop-extra.jsonc` 后，相应按键设置会被覆盖，并在界面中锁定。

```jsonc
{
  "customShortcuts": {
    "enabled": true,
    "bindings": {
      "voiceMode": { "accelerator": "Ctrl+Shift+V", "scope": "app" },
      "newVoiceChat": { "accelerator": "Ctrl+Alt+V", "scope": "global" },
      // Shorthand string form defaults to scope "app"
      "readAloud": "Ctrl+Alt+R",
      "sendNow": "Alt+Return",
      // Always global
      "cancelQuickWrite": "Ctrl+Alt+Q",
      "stopComputerUse": "Ctrl+Alt+J"
    },
    // The keys you hold for Quick write: dictate, talk (Speak), card (Type)
    "holdKeys": { "dictate": "F8", "talk": "RightCtrl+RightShift" }
  }
}
```

- 在 `.jsonc` 中设置 `"customShortcuts": false` 会禁用并锁定整个功能和全部按键绑定。
- `holdKeys` 可用值包括 `RightCtrl`、`RightShift`、`RightAlt`、`LeftCtrl`、`LeftShift`、`LeftAlt`，用 `+` 连接的上述任意两键，`F1` 至 `F24`，以及 `Pause`、`ScrollLock`、`Insert`、`Menu`。KDE Plasma 和 GNOME 还支持 `Ctrl+Space` 或 `Ctrl+Alt+D` 之类的组合键。某个桌面无法使用的按键，在该桌面上视为未设置。KDE Plasma 下，`Ctrl+C` 等[保留](#快捷键录制规则)组合键也按未设置处理。`"customShortcuts": false` 表示使用默认按键并锁定。在 `.jsonc` 中设置某个按键时，仅锁定对应行。
- 如果在 `.jsonc` 中只设置 `"bindings"`，就只会锁定相应操作所在的行，总开关仍可编辑。

## 实现文件

- [`patches/community/add_feature_custom_shortcuts.nim`](../../patches/community/add_feature_custom_shortcuts.nim)
- [`js/custom_shortcuts_main.js`](../../js/custom_shortcuts_main.js)
- [`js/custom_shortcuts_page.js`](../../js/custom_shortcuts_page.js)
- [`js/quick_write_wayland.js`](../../js/quick_write_wayland.js)（将快速写作按键交给桌面环境对应的辅助程序）
- [`patches/core/fix_quick_entry_cli_toggle.nim`](../../patches/core/fix_quick_entry_cli_toggle.nim) 和 [`scripts/claude-desktop-launcher.sh`](../../scripts/claude-desktop-launcher.sh)（`shortcut:<slug>` 套接字和 `--trigger-shortcut`）
- [`js/extra_settings_bridge.js`](../../js/extra_settings_bridge.js) 和 [`js/extra_settings_page.js`](../../js/extra_settings_page.js)（**设置 → 扩展 → 自定义快捷键**）
