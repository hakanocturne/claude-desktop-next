# 排查问题

[文档目录](../README.md) · [English](../en/troubleshooting.md)

本文介绍日志、问题报告、常见解决方法和已知限制。简要说明见 [README 中的故障排查](../../README.md#troubleshooting)。

## 更新与诊断

进入「设置 → 扩展 → 更新与诊断」查看当前的 Next 版本、安装格式和处理器架构。点击「检查更新」后，页面会分别查询 Next 的 GitHub 正式版和 Anthropic 官方 Linux 稳定版。Next 会为同一上游版本单独计算打包修订号。

在「历史版本与回退」中选择版本。Next 会匹配当前系统的安装包，在你选择的目录中下载，并对照 GitHub 发布记录和 `SHA256SUMS` 校验文件。校验通过后，点击「打开所在文件夹」。等正在运行的任务结束，退出 Claude，在该目录运行页面给出的命令。Nix 用户可从对应发布页获取归档的 SRI。

Claude Code 一栏显示 Desktop 下载的最新本地副本、指定的程序路径以及系统 PATH 中的命令行程序。已启动的任务可能仍在使用启动时的版本。

「环境检查」会显示密钥环、托盘、快捷键、音频服务、电脑操控和 Cowork 的状态。音频一项只检查服务套接字。提交问题前可以展开「预览并复制诊断报告」，核对其中的版本、桌面类型和各项状态。完整日志和本地路径由你另行选择是否提供。

## 报告问题

提交 issue 时，请附上以下两份文件。

```bash
claude-desktop --diagnose
cat ~/.config/Claude/logs/claude-patches.log
```

3P 模式下，日志位于 `~/.config/Claude-3p/logs/`。命名配置的日志位于 `~/.config/Claude-<profile>/logs/`，使用 3P 时位于 `~/.config/Claude-<profile>-3p/logs/`。

`--diagnose` 会输出会话类型、应用无法加载的共享库、门户和热键状态。**Host capabilities** 列出应用运行的每个主机工具、是否找到工具以及缺失时哪些功能会失效。**Cloud Cowork device key** 列出 TPM 访问权限、可选的授权规则和上次远程设备连接情况。**Local Cowork VM** 显示应用对 QEMU、固件、virtiofsd、`/dev/kvm` 和 `/dev/vhost-vsock` 的检测结果。**Computer Use** 显示软件包版本、各内置桥接程序的运行检查和截图过滤情况，在 KDE Wayland 下还会检查 KWin 6.6 并执行无需门户的自检。报告中不会包含窗口标题。末尾的 **Problems found** 列出发现的问题。诊断不会在用不到 KWallet 的桌面上启动它。如果当前桌面不是 KDE、没有运行 kwalletd，也未指定 KWallet 密码存储，凭据存储一行会注明未查询 KWallet。将诊断结果与 `claude-patches.log` 一起提交，通常就能提供排查所需的全部信息。

## 日志

运行日志位于 `~/.config/Claude/logs/`，包括 `main.log`、`claude.ai-web.log` 和 `mcp.log`。启用 3P 模式后（通过部署面板配置 `inferenceProvider`、使用 `--3p` 或通过 `/etc/claude-desktop/managed-settings.json` 配置），日志和应用状态改存到 `~/.config/Claude-3p/` 下。命名配置使用 `~/.config/Claude-<profile>/`，3P 模式下使用 `~/.config/Claude-<profile>-3p/`。

```bash
# Tail logs in real-time
tail -f ~/.config/Claude/logs/main.log

# Search for errors across all logs
grep -ri 'error\|exception\|fatal' ~/.config/Claude/logs/

# Launch with DevTools + full logging
CLAUDE_DEV_TOOLS=detach ELECTRON_ENABLE_LOGGING=1 claude-desktop 2>&1 | tee /tmp/claude-debug.log
```

**清理过期的 Cowork 会话**（卡在“正在设置工作区”，或模型反复重现以前的错误）。

```bash
rm -rf ~/.config/Claude/local-agent-mode-sessions/
```

电脑操控会将以 `[claude-cu] diagnostics:` 开头的诊断记录写到 `claude-patches.log`，包括检测到的会话、可用和缺失的工具，以及截图方式的回退顺序。从终端启动时，还会输出到标准错误流。官方版本会丢弃普通的 `console.log` 输出，因此只看终端通常只有 Chromium 的杂项消息。报告问题时请附上日志文件。

## 在原生 Wayland 下启动几秒后退出

在某些系统上，GPU 进程在原生 Wayland 下反复启动失败，应用随之退出。已知环境包括使用 AMD RDNA3 的 Nobara 43/KDE 和使用 Intel Xe 的 Fedora 44/GNOME，两者均采用 7.0.x 内核和 Mesa 26.1（[#180](https://github.com/patrickjaja/claude-desktop-extra/issues/180)）。

```text
GPU process launch failed: error_code=1002
GPU process isn't usable. Goodbye.
```

这是上游 Electron/Chromium 的间歇性问题。先尝试影响最小的方法，找到能让应用持续运行的方案后即可沿用。

```bash
CLAUDE_GPU_BACKEND=angle-gl claude-desktop                   # ANGLE OpenGL, keeps GPU acceleration
CLAUDE_DISABLE_GPU=1 claude-desktop                          # GPU compositing off
CLAUDE_DISABLE_GPU=full claude-desktop                       # GPU fully off
CLAUDE_USE_XWAYLAND=1 CLAUDE_DISABLE_GPU=full claude-desktop # + XWayland (confirmed working in #180)
```

**保存为长期设置**。对菜单、自动启动和 `claude://` 链接均生效，软件包更新后仍保留。

```bash
cp /usr/share/applications/com.anthropic.Claude.desktop ~/.local/share/applications/
sed -i 's|^Exec=claude-desktop|Exec=env CLAUDE_USE_XWAYLAND=1 CLAUDE_DISABLE_GPU=full claude-desktop|' \
  ~/.local/share/applications/com.anthropic.Claude.desktop
```

请将示例中的变量换成实际对你有效的变量。删除文件即可恢复默认设置。所有变量见 [environment-variables.md](environment-variables.md)。

## 主窗口变空白，Ctrl+R 没有反应

主视图的渲染进程已退出，无法再接收重新加载的快捷键。渲染进程崩溃（`reason: 'crashed'`）时，应用会自行重新加载视图。从 [#287](https://github.com/patrickjaja/claude-desktop-extra/issues/287) 起，若渲染进程未经应用要求而正常退出（`reason: 'clean-exit', exitCode: 0`，曾在 niri Wayland 下打开大量 Code 会话时出现），也会自动重新加载。可以这样检查是否已执行重载。

```bash
grep -h "render process gone\|cdb-renderer" ~/.config/Claude/logs/main.log ~/.config/Claude/logs/claude-patches.log | tail
```

如果 `[cdb-renderer] ... handing it to the reload path` 后紧接着 `Main webview render process gone`，说明视图已重新加载。`leaving it suppressed` 会给出暂缓重载的原因，例如应用正在退出，或视图在十分钟内已正常退出三次。对于反复退出的渲染进程，应用沿用上游的处理方式，停止自动重载，此时需要重启应用。Code 会话独立于主视图，在重载时会继续运行，与崩溃后的行为相同。若经常遇到此问题，请在 issue 中附上这些日志行。

## KDE Plasma 上全局快捷键失效

Electron 通过 `kglobalaccel` 注册快捷键。会话崩溃或被强制结束后留下的旧条目会阻止新注册，且没有报错。

列出已注册的 Electron 快捷键。

```bash
gdbus call --session --dest org.kde.kglobalaccel \
  --object-path /component/electron \
  --method org.kde.kglobalaccel.Component.allShortcutInfos
```

移除一条失效的记录（`<action-id>` 是列表输出的第一个字段，例如 `5DB35CB47F569991B62AF33B8F5CA3A0-Ctrl+Alt+Space`）。

```bash
gdbus call --session --dest org.kde.kglobalaccel \
  --object-path /kglobalaccel \
  --method org.kde.KGlobalAccel.unregister \
  'electron' '<action-id>'
```

一次移除所有失效的 Electron 快捷键。

```bash
gdbus call --session --dest org.kde.kglobalaccel \
  --object-path /component/electron \
  --method org.kde.kglobalaccel.Component.allShortcutInfos 2>/dev/null \
| grep -oP "'[A-F0-9]+-[^']+'" | tr -d "'" | while read id; do
  gdbus call --session --dest org.kde.kglobalaccel \
    --object-path /kglobalaccel \
    --method org.kde.KGlobalAccel.unregister 'electron' "$id"
done
```

然后重启 Claude Desktop，门户会重新提示你批准快捷键。其他桌面的设置方法见 [quick-entry.md](quick-entry.md)。

## Plasma 6.7.4 及以上版本重启后快捷输入热键失效

表现为首次启动时显示“Claude 想要注册以下快捷键”，热键可以使用。此后每次重启应用，热键都失去响应，但系统设置 → 快捷键仍在 Claude 名下列出它。

随包提供的 Electron 通过 GlobalShortcuts 门户注册热键，只会绑定尚未保存的快捷键。从 xdg-desktop-portal-kde 6.7.4 起，已保存的快捷键在应用重新绑定之前都不会激活。内置补丁 `fix_quick_entry_kde_portal_rebind` 会在每次启动时额外打开一个门户会话，重新绑定已保存的快捷键。Plasma 会直接接受，无需弹出对话框。可通过总线查看门户侧的行为。

```bash
dbus-monitor --session "interface='org.freedesktop.portal.GlobalShortcuts'"
```

正常启动时，`ListShortcuts` 后会出现 `BindShortcuts`，每次按下快捷键都会出现 `Activated`。绑定成功后，`~/.config/Claude/logs/claude-patches.log` 会记录 `[quick-entry] kde-rebind: armed 1 stored shortcut(s) for this session: Ctrl+Alt+Space`。如果补丁未激活，日志会给出原因。使用 `CDB_KDE_GS_REBIND=0` 可禁用此补丁。也可以在系统设置 → 快捷键 → 添加新项目 → 命令中把 `claude-desktop --toggle` 绑定到按键，无需使用门户。

已保存但未分配按键的快捷键，无论重新绑定多少次都不会触发。即使你关闭了“注册以下快捷键”对话框，Plasma 仍会保留该项。此时 `~/.config/kglobalshortcutsrc` 中 `[com.anthropic.Claude]` 下面的记录为 `...=none,Ctrl+Alt+Space,...`。日志会明确显示 `armed 1 stored shortcut(s) for this session: <id> (no key assigned - set one in System Settings > Shortcuts > Claude)`。请前往系统设置 → 快捷键 → Claude 分配按键，或移除 Claude 条目并重启应用，让系统重新弹出对话框。

## 快捷输入打开后不显示文本框或无法输入

输入栏打开后只显示 Claude 标志，输入的文字不可见，按 Enter 会关闭输入栏且不发送消息，但先按 Ctrl+V 再按 Enter 却能发送。会话记录中的行内代码会缩成没有文字的圆角框，代码块只显示语言标签，周围的文字显示正常。

原因是应用的渲染进程找不到系统字体。claude.ai 自带网页字体，所以正文可以显示；快捷输入窗口的字体、行内代码和所有后备字形都依赖 fontconfig 提供的字体，找不到字体时文字尺寸会变为零。Electron 的 Chromium 内置了自己的 fontconfig 和缓存格式。它在 `~/.cache/fontconfig` 中以字体目录路径的哈希为键，读写 `*.cache-NN` 文件，与发行版采用另一种格式的文件并存。共用 `$HOME` 的 distrobox、toolbox 容器或其他 Electron 版本，会按各自的目录布局给同一个键写入缓存。应用信任这份缓存，却找不到字体，而主机上的 `fc-match` 读取另一种格式，看起来一切正常。为此，启动器会让应用使用专用字体缓存。它根据发行版的 `/etc/fonts/fonts.conf` 生成 `~/.cache/claude-desktop/fontconfig/fonts.conf`，将共享的 `<cachedir>` 条目替换为 `~/.cache/claude-desktop/fontconfig/cache`。字体目录、`conf.d` 和用户自定义的 fontconfig 仍按原配置使用，升级后首次启动时会重新扫描一次字体。`claude-desktop --diagnose` 的 **Fonts** 部分列出应用使用的配置和缓存，以及 `FONTCONFIG_FILE`、`FONTCONFIG_PATH`、`FONTCONFIG_SYSROOT` 和 `fc-match` 的信息。已显式设置的 `FONTCONFIG_*` 变量会保留，指向不存在路径的变量会被丢弃并记入日志。设置 `CLAUDE_PRIVATE_FONT_CACHE=0` 可恢复共享缓存。对于没有专用缓存的版本，可在容器运行后执行 `rm ~/.cache/fontconfig/*.cache-11` 临时解决问题。

每次显示快捷输入时，`claude-patches.log` 都会新增一行，描述窗口渲染进程看到的状态。

```
[quick-entry] shown 606x470 focused=true {"textarea":[536,40],"focused":true,"docFocus":true,"font":"anthropic-sans","color":"rgb(252, 252, 252)","placeholder":"rgb(161, 169, 177)","caret":"rgb(252, 252, 252)","fonts":"anthropic-sans:loaded ...","body":"darkTheme"}
```

正常情况下，文本区高度约为 40 像素，`focused` 和 `docFocus` 都为 true，并已加载随包提供的 `anthropic-sans` 字体。缺少字体时会显示 `anthropic-sans:error`，文本区高度为 24 像素。`focused:false` 表示键盘焦点存在问题，可能与输入法或合成器有关。如果字体已加载且 `focused:true`，但文字仍不可见，应检查颜色设置（主题）。报告时请附上该行日志和 `~/.config/Claude/logs/main.log`。

## 快速写作按键无响应或录不到声音

运行 `claude-desktop --diagnose`，查看 **Quick write** 一节。使用 niri 时，用 `niri msg version` 确认当前合成器版本。26.12 及以上版本需要在配置中[引入快捷键文件](quick-write.md#niri-上的快速写作)。

如果听写栏能打开却录不到声音，请检查麦克风输入和 [PulseAudio 客户端库及音频服务](quick-write.md#麦克风)。Arch 的 `libpulse` 包提供两个客户端库。使用 PipeWire 时，可由 `pipewire-pulse` 提供兼容服务。

## Cowork 或 Dispatch 在使用电脑操控时提示“No matching tools found”

云端 Cowork 和 Dispatch 仅向使用 TPM 保护的设备密钥注册的桌面提供本机的电脑操控功能。如果无法访问 `/dev/tpmrm0`，桌面会以无密钥方式注册，会话也无法获得电脑工具。Code 标签页中的会话不受影响。

1. 检查设置 → 扩展 → Cowork（Linux），或运行 `claude-desktop --diagnose`，也可执行 `grep 'connect frame sent' ~/.config/Claude/logs/main.log`。其中 `device_id keyed` 表示正常，`keyless` 表示存在问题。
2. 在「设备密钥（TPM）」旁点击「管理」，选择**启用 TPM 访问权限**（`.deb`、`.rpm` 和 pacman 包），或运行页面上显示的命令（AppImage 或没有 logind 时）。在 NixOS 上可设置 `programs.claude-desktop-extra.tpmAccess.enable = true;`。也可以执行 `sudo usermod -aG tss $USER` 后重新登录。
3. 重启 Claude，打开 **Cowork** 标签页，让 `claude.ai` 注册本机的 TPM 密钥，然后启动新的 Cowork 任务。如果一直停留在聊天页面，即使可以访问 `/dev/tpmrm0`，桌面的状态也会保持在 `keyless (row_pk_no_row)`。

如果电脑没有 TPM 2.0，云端 Cowork 和 Dispatch 就无法在这里使用电脑操控，Code 会话仍然可以使用。安全影响和关闭方法见[云端 Cowork 和 Dispatch 中的电脑操控](computer-use.md#云端-cowork-和-dispatch-中的电脑操控)。

在未注册设备密钥的桌面上，claude.ai 每个聊天和 Cowork 会话的标题栏（`/chat/...`、`/cowork/...`）都会显示一个带叉的笔记本电脑图标。“No device key”表示云端任务无法使用电脑操控，但仍可访问文件和运行命令。点击图标可打开该设置页的“云端 Cowork”部分。如果桌面已注册密钥，但聊天尚未与桌面关联，则会显示琥珀色圆点。

## Code 会话提示“Computer use is not available here right now”

完整提示还包括“The user's organization may have turned it off, or its answer could not be checked”，意思是用户所在的组织可能已关闭此功能，或无法确认组织的设置。如果 Anthropic 仅为聊天开启了电脑操控，聊天可用而 Code 会话不可用时，也会出现此提示。

1. 运行 `grep 'chicago_config' ~/.config/Claude/logs/main.log | tail -1` 检查。如果同时出现 `"enabled":false` 和 `"alsoEnabledFor":["confirmed_chat"]`，说明只有聊天可以使用电脑操控。
2. 在设置 → 扩展 → 电脑操控 → 选项中开启 **Code 会话中的电脑操控**，然后重启 Claude。
3. 如果仍然被拒绝，说明组织的电脑操控设置已关闭或无法读取。请联系组织管理员。

此开关的作用见[聊天可用但 Code 会话被拒绝](computer-use.md#聊天可以使用但-code-会话被拒绝)。

## Cowork 没有“在你的电脑上运行”选项

使用 claude.ai 账号时，本地 Cowork 虚拟机是可选功能。若应用检测失败，本地选项会被隐藏，只提供云端 Cowork。第三方推理模式没有云端 Cowork，因此这种情况下无法使用 Cowork。检测在应用启动时执行一次，需要能够访问 `/dev/kvm` 和 `/dev/vhost-vsock`，还需要安装 QEMU、OVMF 固件和 virtiofsd。

1. 检查设置 → 扩展 → Cowork（Linux）→ 本地 Cowork 虚拟机，或查看 `claude-desktop --diagnose` 的 **Local Cowork VM** 部分。
2. 根据提示修复对应项目。在「硬件虚拟化（KVM）」旁点击「管理」，选择**启用 KVM 访问权限**（`.deb`、`.rpm` 和 pacman 包），运行页面中显示的命令（AppImage 或没有 polkit 代理时），在 NixOS 上设置 `programs.claude-desktop-extra.kvmAccess.enable = true;`，或执行 `sudo usermod -aG kvm $USER` 后重新登录。按 [Cowork 设置指南](cowork.md#配置本地-cowork-虚拟机)安装缺失的虚拟机工具。
3. 重启应用以重新检测。使用“启用 KVM 访问权限”后无需重新登录。

## 找不到仅为当前用户安装的工具

从 4.23118 起，应用在启动时会将自身的 `PATH` 限定为系统目录（`/usr/bin`、`/bin`、`/usr/sbin`、`/sbin`、`/snap/bin`、`/run/current-system/sw/bin`、`/run/current-system/profile/bin`，以及只有 root 可写时的 `/usr/local/bin` 和 `/usr/local/sbin`），确保应用自行调用的程序不会来自当前用户可写的目录。补丁调用的工具包括打开链接的 `xdg-open`、用于“打开方式”编辑器的 `xdg-mime`、为快捷输入定位的 `hyprctl`、供本地 Cowork 使用的 `qemu-system-<arch>`、导入 Chrome Cookie 的 `secret-tool` / `kwallet-query`，以及电脑操控辅助程序。这些工具也可以从启动 Claude Desktop 时 `PATH` 中仅 root 能修改的目录中获取，包括 NixOS 软件包的 store 目录、`/etc/profiles/per-user/<you>/bin`（`users.users.<you>.packages` 或 home-manager NixOS 模块）和 RHEL 的 `qemu-shim` 目录。位于 `~/.local/bin`、`~/.nix-profile/bin`（独立安装的 home-manager）或你自己拥有的其他目录中的副本不会被执行。

1. 运行 `claude-desktop --diagnose` 检查。它会显示 **TOOL PATH**，并在 **Host capabilities** 中列出仅在你可写的目录里找到的工具。`claude-patches.log` 会为每个此类工具记录一行 `[tool-path] <tool> found only in <folder>, a user-writable folder - ignored`。
2. 通过系统包管理器为所有用户安装该工具（NixOS 下可用 `environment.systemPackages` 或 `users.users.<you>.packages`），也可以 root 身份将其安装到 `/usr/local/bin`。
3. 打开链接、选择“打开方式…”和登录时会调用系统目录中的 `xdg-open`。若系统目录中没有安装 `xdg-open`，但能在上述某个由 root 管理的目录中找到它（例如 Nix 包的包装器自带 `xdg-utils`），应用会仅在这次调用时将这些目录加入 `PATH` 以打开链接。如果系统目录中已有 `xdg-open`（NixOS 上即系统配置），则沿用原有行为。

由你自己指定的程序（如 MCP 服务器命令、Code 会话工具、`CLAUDE_QEMU_PATH`、`COWORK_SCREENSHOT_CMD`，以及电脑操控打开的应用）保留应用启动时的 `PATH`。

## Hyprland 下电脑操控因捕获错误拒绝截图

在 Hyprland 上，内置 wlroots-bridge 会单独捕获每个已授权窗口。如果你的系统无法完成这种捕获，所有截图请求都会被拒绝，避免返回未经过滤的截图。

1. 检查 `claude-desktop --diagnose` 的 Computer Use 部分（`screenshot filter:`），以及 `claude-patches.log` 中以 `[claude-cu] screenshot:` 开头的记录。报告问题时请同时附上这两项。
2. 临时解决方法是在启动应用的环境中设置 `WLROOTS_BRIDGE_MASK_CAPTURE=output`。此时桥接程序会捕获整个屏幕，再遮盖已授权窗口以外的内容。如果通知或其他浮层覆盖了已授权的应用，被遮住的区域在截图中也会不可见。

## 模型选择器中缺少自定义模型

已在设置 → 扩展 → 模型中添加了服务商，并且开启了**自定义模型**，但 Code 标签页的模型选择器中仍然只有 Claude 模型。

只有在应用能够转发请求时，它才会列出自定义模型。设置 → 扩展 → 模型页面顶部会显示“These models are not listed right now: \<reason>.”并注明原因。例如，环境变量、`~/.claude/settings.json`、项目的 `.claude/settings.json` 或 `.claude/settings.local.json`、托管设置或会话设置中配置了其他网关（提示中会说明来源）；应用正处于 3P 模式（“the app runs in third-party mode (a managed inference provider) - custom models are not available there”）；或转发服务未能启动。若提示“the local forwarder did not start within 3 s”，请重启应用。

1. 检查模型页上的提示，以及 `~/.config/Claude/logs/claude-patches.log` 中以 `[custom-models] routing:` 开头的日志行。
2. 按提示处理。如果应用环境中有其他基础 URL 或 `CLAUDE_CODE_USE_*` 变量，请在启动应用前移除。如果这些设置位于 `~/.claude/settings.json` 或项目的 `.claude/settings.json` / `.claude/settings.local.json` 文件的 `env` 部分，请在对应文件中移除。3P 模式下或使用托管服务商时无法列出自定义模型。
3. 如果没有提示，请至少在一张服务商卡片上勾选一个模型，打开开关并点击**重新加载 Code 标签页**。

自定义模型仅适用于本地 Code 会话。详情和完整限制列表见 [custom-models.md](custom-models.md#限制)。

## 服务商拒绝了自定义模型的密钥

使用自定义模型时，某一轮请求失败，提示“claude-desktop-next 自定义模型：服务商 \<id> 拒绝了为其保存的密钥（拒绝访问）。请在设置 > 扩展 > 模型中更换密钥。服务商的响应见 logs/custom-models.log。”如果服务商设为无需密钥，提示则为“……服务商 \<id> 拒绝了请求（拒绝访问）。目前设为无需密钥，请在设置 > 扩展 > 模型中检查它是否需要密钥。……”

服务商返回了 401 或 403。为避免 Claude Code 将其误认为 Claude 登录失败，应用会自行组织提示文字。运行 `grep '<- <id>/' ~/.config/Claude/logs/custom-models.log` 可查看服务商的原始响应。在设置 → 扩展 → 模型中，把正确的密钥粘贴到服务商卡片上。如果服务器无需密钥，请勾选“此端点无需 API 密钥”。

## 提示“The custom model X cannot run in this session”

Code 会话无法启动或切换模型失败，提示“自定义模型 X 无法在此会话中运行，原因是 \<reason>。请新建会话，或将当前会话切换到其他模型。”

这些会话的请求未经过应用的本地转发服务。可能的情况包括 SSH、WSL 或 Cowork 会话；在转发服务就绪前启动的会话；环境或设置中另有网关；以及自定义模型已关闭，但保存的会话仍指定某个自定义模型。最后一种情况下，提示会说明“自定义模型已关闭。请在设置 → 扩展 → 模型中开启，或将此会话切换到其他模型。”应用会拒绝请求，以免将自定义模型名发送给 Anthropic。`~/.config/Claude/logs/claude-patches.log` 中以 `[custom-models]` 开头的日志行会列出原因。

解决方法是启动一个新会话，或将当前会话切换到其他模型。

应用在界面上仅显示简短的错误标题“Something went wrong”或“Try sending your message again.”，展开错误详情可以看到完整内容“CustomModelNotRouted: The custom model \<id> cannot run in this session: \<reason>. ...”。

如果会话已连接到转发服务，提示会有所不同。当会话请求已移除的模型，或自定义模型已关闭时，转发服务会返回“\<id> 已不在配置中（模型已移除，或已在设置 > 扩展中关闭自定义模型）。请选择其他模型”，同时在 `logs/custom-models.log` 中记录一行 `refused:`。应用会显示“Invalid request”或“The request couldn't be completed. If it happens again, rewind to an earlier message or start a new session.”，详情中包含“400 claude-desktop-next custom models: \<id> is no longer configured ...”，当前会话的模型选择器会显示“Unsupported model”。请检查开关是否打开，并确认服务商卡片上仍勾选了该模型，或选择其他模型。如果应用丢失了已移除模型的列表，提示会变为“\<id> 既不是已配置的自定义模型，也不是 Claude 模型（应用已丢失已移除模型的列表）。请选择其他模型”。

## 开启自定义模型后无法启用远程控制

Code 会话只能在自定义模型和远程控制之间二选一，因为 Claude Code 只允许直接连接 api.anthropic.com 的会话使用远程控制。当你对使用 Claude 模型的会话开启远程控制时，应用会自动重启该会话，并在重启时停用自定义模型。多数会话无需手动处理，详见[远程控制](custom-models.md#远程控制)。为使用远程控制而停用自定义模型的会话，会在记录中提示一次“This session runs without custom models so that Remote Control can connect. ...”。以下情况需要单独处理。

**当前会话使用自定义模型。**

开启远程控制时会话中会显示提示，说明此会话正在使用自定义模型（\<model>），无法使用远程控制。请将会话切换到 Claude 模型，然后重新开启远程控制。

使用自定义模型的会话需要继续使用自定义模型功能，无法在停用该功能后重启。

请将会话切换到 Claude 模型，再打开远程控制。也可以在启动会话时直接选择 Claude 模型。

**在一轮操作进行中切换了开关。**

会话中提示“本轮操作结束后将开启远程控制。随后会话将停用自定义模型并重启。”此时远程控制还未连接。

会话只有在空闲时才能重启。

请等待本轮操作结束，随后应用会自动重启会话并连接。等待期间，远程控制开关显示为正在连接（变暗且带有加载动画），无法点击取消。可以在连接成功后关闭远程控制。如果应用通过其他方式（组织策略、退出登录或远程客户端）收到关闭请求，则会立即取消。再次输入 `/remote-control` 会发起新的尝试。重启完成后，会话中会提示“远程控制已开启。此会话已重启并停用自定义模型……”。重启会停止此会话中的后台 Shell 命令。

**始终没有切换，或会话重启失败。**

会话提示“本轮操作结束后将开启远程控制”后，开关始终显示正在连接，且 `logs/claude-patches.log` 中出现 `rc: <id>: still busy - waits for the turn's result or idle`。另一种情况是会话提示“无法开启远程控制：此会话无法在停用自定义模型的情况下重启（\<reason>）。请新建会话并在其中开启远程控制。”

无论本轮操作完成、停止还是失败，应用都会在收到结果时检查是否需要切换。仍可能出现三种情况。一是进程仍在运行，但本轮操作始终没有返回任何结果，此时状态会在该会话的下一轮操作或下次启动时清除，也可以在会话中输入 `/remote-control` 立即切换。二是重启耗时超过 60 秒，日志中先出现 `the restart did not finish within 60 s`，稍后出现 `the restart finished after the time limit - not used for Remote Control`。三是重启失败。重启失败或超时后，应用会撤销切换请求，会话继续使用自定义模型。

会话空闲后，可输入 `/remote-control` 重新尝试（日志会显示 `(asked again: a fresh attempt)`），也可以新建会话并在其中打开远程控制。

如果希望默认开启远程控制，并让新会话从启动时就停用自定义模型，请在设置 → 扩展 → 模型中开启**新会话优先使用远程控制**，并同时打开应用自带的“默认开启远程控制”设置。若要在所有会话中使用远程控制，请关闭**自定义模型**开关。

## 本地模型提示缺少函数

Ollama 或其他本地服务器提供的模型回复“the provided functions are insufficient”，反复输出“assistant”，或忽略 Claude Code 的工具。

可能是模型或服务器为其使用的提示词模板不支持 Claude Code 的工具。已知例子是 Ollama 上的 Llama 4（Scout、Maverick）。每当请求包含工具时，其模板就会替换调用方的系统提示词。

请改用支持工具调用的模型，例如 `qwen3-coder`、`gpt-oss:20b` 或 `glm-4.7-flash`。操作示例见[通过 Ollama 使用本地模型](cookbook/ollama.md#故障排查)。

## 本地模型响应很慢

本地模型会话中，每轮交互耗时数分钟，或显示“Connection problem - Check your internet connection, VPN, or proxy and try again”，同时出现“No response from API (waited 3m, then 15m on the retry)”。

在 Claude Desktop 19.9903.1 和 Claude Code 2.1.345 中，即使还没有对话内容，Code 会话本身的请求就包含 55 个工具，约 43,000 到 48,000 个 token。每个会话首轮都要完整读取这些内容。Claude Code 会等待约 3 分钟接收首字节，随后重试，单次请求达到 15 分钟时放弃（应用设置了 `API_TIMEOUT_MS=900000`）。在一台没有 GPU 的 16 线程笔记本电脑上用 Ollama 0.40.21 测试时，`qwen3.5:4b` 每秒读取约 30 个 token，`qwen3.5:0.8b` 每秒约 60 个，速度都过慢，未能及时返回回答。如果一轮操作结束却看不到回复，说明模型没有生成可用内容。这可能是模型太小，处理不了如此大的请求。请改用更大且支持工具调用的模型。先“思考”再回复的模型最耗时。

请在设置 → 扩展 → 模型中点击模型旁的**编辑**，取消勾选**思考**，或者在 GPU 或内存充足的 Apple Silicon 设备上运行模型，让提示词读取速度达到每秒几百个 token 或更高。对某些模型，点击“重试”会让 Ollama 从头再次读取整个请求，因此建议等待自动重试。使用预设时，Ollama 需要至少 128k 的上下文（`OLLAMA_CONTEXT_LENGTH=128000`，可通过 `ollama ps` 检查），上下文太小会导致提示词被拒绝。参见[通过 Ollama 使用本地模型](cookbook/ollama.md)。

如果 Ollama 仍在处理另一项请求，将运行中的会话切换到本地模型时，可能提示“Couldn't switch to \<model>. Claude Code couldn't reach the API to confirm the model. Pick it again in a moment.”。请等 Ollama 空闲后重新选择模型。

## 已知限制

- **Wayland 下的应用标识**。`xdg-desktop-portal` 通过 systemd 用户作用域识别未使用沙箱的应用。应用在 `app-com.anthropic.Claude-*.scope` 下启动，`.desktop` 文件安装为 `com.anthropic.Claude.desktop`。此反向域名标识与官方版本一致，Chromium 也会据此生成窗口的 `app_id` / `WM_CLASS`。因此作用域、`app_id`、`StartupWMClass` 和 `.desktop` 文件主名均相互对应。KDE 全局快捷键和持久化的门户授权（屏幕共享、电脑操控授权）绑定到该 ID，跨会话保持有效。
  - 旧版固定到任务栏或程序坞的快捷方式（`claude-desktop.desktop` 或更早的名称）升级后会失效，请**重新固定一次**。
  - 自定义 X11/Wayland 窗口管理器规则如果匹配 `claude-desktop`（或更早的 `claude` / `com.anthropic.claude-desktop`），需要更新为 `com.anthropic.Claude`。默认配置的窗口 `app_id` 为 `com.anthropic.Claude`。带有独立 `.desktop` 文件的命名配置会报告 `com.anthropic.Claude-<name>`，因此匹配基本 ID 的规则对它无效。参见[多账号配置](profiles.md)。
  - 更名前授予的 KDE 屏幕共享和电脑操控权限使用旧 ID，请重新授权一次，之后就会持久保留。
  - GNOME Shell 扩展（Rounded Window Corners、Unite、Blur My Shell）的黑名单若包含 `com.anthropic.claude-quick-entry`，请改为 `claude-quick-entry`。
  - **沙箱或容器**（如 bwrap、distrobox、权限受限的 Flatpak）无法连接用户级 systemd 时，启动器会自动跳过作用域包装。若套接字存在但无法连接，可通过 `--no-systemd-scope` 或 `CLAUDE_DISABLE_SYSTEMD_SCOPE=1` 强制跳过（[#89](https://github.com/patrickjaja/claude-desktop-extra/issues/89)）。
- **没有托盘宿主的桌面**。Wayland 会话中若没有程序提供系统托盘（`org.kde.StatusNotifierWatcher`，例如未安装 AppIndicator 扩展的 GNOME，或没有托盘栏的 sway、niri），关闭窗口时会退出应用，不会隐藏窗口。“登录时启动”会显示窗口。登录启动时的托盘检测只执行一次。
- **平铺式合成器上的“保持电脑唤醒”**。没有运行 GNOME 或 freedesktop 电源管理服务时（如 Sway、Hyprland、niri、i3），此设置会通过 `systemd-inhibit` 向 logind 申请阻止空闲操作，在没有 systemd 但使用 elogind 的系统上则用 `elogind-inhibit`。logind 的 IdleAction 和 hypridle 会遵循这个请求，单独使用 `swayidle` 设置的超时则不受影响。
- **X11 下未运行合成管理器时，没有“Claude 正在使用你的电脑”的发光边框**。在 i3、openbox 或禁用合成器的 xfwm4 下，Electron 无法绘制透明窗口，显示发光边框会让屏幕全黑，因此会关闭此效果。启用 picom 或 xfwm4 自带的合成器后，从启用后的第二次电脑操控任务起就会恢复。X11 的教学模式也需要合成器，否则教学浮层会把屏幕遮成黑色。参见 [computer-use.md](computer-use.md)。
- **电脑操控默认使用主显示器**。可以使用 `switch_display` 重新指定截图或点击的目标显示器。在 X11 下，发光边框和教学浮层跟随正在使用的显示器。上游在 Wayland 会话中不显示这两者。参见 [computer-use.md](computer-use.md)。
- **原生 Wayland 下，设计和幻灯片卡片没有封面图**。上游仅在 XWayland 和 X11 下捕获封面，遇到原生 Wayland 窗口时会跳过。设置 `CLAUDE_USE_XWAYLAND=1` 可让应用在 XWayland 下启动，上游就会执行封面捕获。
- **对设置了应用白名单的组织，Linux 下的电脑操控会被关闭**。如果服务器下发了管理员设置的应用白名单，本版本会在所有 Linux 会话中关闭电脑操控（上游在 Wayland 下同样关闭，在 X11 下则逐个应用执行白名单限制）。未设置白名单时不受影响。限制生效期间，设置 → 扩展 → 电脑操控会显示说明，其他禁用电脑操控的策略也会在此显示（[详情](computer-use.md#电脑操控已关闭或无法使用时)）。
- **CoworkSpaces 在所有平台上都仅保存在本地**，无法通过账号同步。因此你在 macOS 或 Windows 上创建的内容不会转移到 Linux。这是上游的行为。
