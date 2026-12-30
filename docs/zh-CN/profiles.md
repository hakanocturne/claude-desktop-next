# 多配置

[文档目录](../README.md) · [English](../en/profiles.md)

可以同时运行多个 Claude Desktop 实例，分别登录不同账号。每份配置都有独立的数据目录，Desktop 启动的 Claude Code CLI 也会使用对应的配置。这样就能分开工作和个人账号、切换不同的 SSO 租户，或单独开一份配置试用新设置。简要用法见 [README 的多配置一节](../../README.md#multiple-profiles)。

### 快速上手

下面创建 `work` 和 `personal` 两份配置。每份只需创建一次，以后可以从应用菜单打开「Claude (work)」，也可以用命令启动。

```bash
# One-time setup per profile
claude-desktop --create-profile=work
claude-desktop --create-profile=personal

# Launch (any of these work)
claude-desktop-work                     # via the per-profile shortcut
claude-desktop --profile=work           # via the system launcher
# …or click "Claude (work)" in your application menu

# Inspect / clean up
claude-desktop --list-profiles
claude-desktop --delete-profile=work    # removes entry points; user data preserved
```

直接运行 `claude-desktop`，不带 `--profile=`，也不用带名称的快捷方式，就会进入**默认配置**。它沿用单实例安装的 `~/.config/Claude`、`~/.claude`、套接字和窗口管理器标识，可以和任意多份命名配置同时使用。

**命名配置**用 `--create-profile=NAME` 创建。名称须符合 `[a-zA-Z0-9_-]+`，其中 `default` 是保留名。命令会在主目录里创建三项内容，无需 root 权限。用户数据在首次启动时才会生成。

- 独立的 Electron 可执行文件 `~/.local/lib/claude-desktop/claude-NAME`。
- 启动器符号链接 `~/.local/bin/claude-desktop-NAME`。Nix 下这里是一个用 `exec` 调用软件包包装器的小脚本。
- 应用菜单项 `Claude (NAME)`。

启动时，`claude-desktop --profile=NAME`、`CLAUDE_PROFILE=NAME claude-desktop` 和 `claude-desktop-NAME` 三种写法等效。最后一种从启动器文件名读取配置名。三种方式都会导出 `CLAUDE_PROFILE`，传给 Electron 及其启动的 `claude` CLI。

### 哪些内容相互独立

| 资源 | 默认配置 | 命名配置（以 `work` 为例） |
|---|---|---|
| Electron userData（登录信息、日志、设置、主题、Cowork 会话和空间、门户令牌） | `~/.config/Claude` | `~/.config/Claude-work` |
| Claude Code 配置（设置、项目、会话、插件） | `~/.claude` | `~/.claude-work` |
| 快捷输入的开关套接字 | `$XDG_RUNTIME_DIR/claude-desktop-qe.sock` | `…/claude-desktop-qe-work.sock` |
| systemd 用户作用域（cgroup、门户标识） | `app-com.anthropic.Claude-PID.scope` | `app-com.anthropic.Claude-work-PID.scope` |
| WM_CLASS / Wayland app_id（任务栏分组、Alt-Tab） | `com.anthropic.Claude` | 有 `com.anthropic.Claude-work.desktop` 时使用 `com.anthropic.Claude-work`，否则使用 `com.anthropic.Claude`。该文件由 `--create-profile` 写入，AppImage 则在用 `--profile=NAME` 启动时通过桌面集成写入 |
| XDG 自动启动项（登录时启动） | `~/.config/autostart/claude.desktop` | `…/claude-work.desktop` |
| `os-entry-points.json`（系统入口的开关及显示的账号、组织） | `~/.config/Claude` | `~/.config/Claude-work` |
| 托盘图标提示和右键菜单 | `Claude`（无菜单标题） | 悬停时显示 `Claude (work)`，菜单顶部也有一个不可点击的 `Claude (work)` 标题。为兼容密钥环解密，SNI `Id` 仍为 `Claude_status_icon_1` |

不同配置之间看不到对方的插件、MCP 服务器、登录状态和聊天记录。

桌面环境有几个入口由所有配置共用。GNOME 搜索提供程序只读取 `~/.config/Claude`，因此只能搜到默认配置里的 Claude Code 会话。文件管理器中的「在 Claude Code 中打开」和「发送到 Claude」脚本（`~/.local/share/nautilus/scripts`、KIO 服务菜单），以及用户目录下的 `com.anthropic.Claude.desktop`，每个系统用户各有一套，内容取决于最后一次重建它们的配置。

### 删除配置

第一条命令移除三个启动入口，保留用户数据。第二条命令会连同这份配置的登录信息、会话和 CLI 数据一起删除，确定要清空时再运行。

```bash
claude-desktop --delete-profile=work    # removes the three entry points
rm -rf ~/.config/Claude-work ~/.claude-work   # user data is preserved; delete manually for a clean slate
```

### SSO 与链接分发

系统将 `claude://` 注册到默认配置的 `.desktop` 文件。为了把 SSO 回调送回发起登录的配置，Claude Desktop Next 会在调用 `shell.openExternal()` 打开认证网址时，将时间戳写入 `$XDG_RUNTIME_DIR/claude-desktop-pending-auth-<profile>`。启动器收到未指定配置的 `claude://` 回调时，会选取最近 5 分钟内最新的标记，切换到对应配置重新执行。实现见 [`fix_profile_url_routing.nim`](../../patches/core/fix_profile_url_routing.nim)。

逐个登录时，配置数量没有限制。若在登录中途点了其他外部链接，或同时进行两次 SSO，最近的标记可能属于另一个配置。这时重新登录即可。标记的权限为 `0600`，只存时间戳。也可以手动指定接收回调的配置，运行 `claude-desktop --profile=NAME 'claude://<callback-url>'`。

**打开共享的 Artifact**。点击真正的 `claude://cowork/shared-artifact?uuid=…` 超链接就能启动 Claude Desktop。浏览器出于安全考虑，通常会把粘贴到地址栏的未知协议当作搜索词。已经复制了链接时，可以用 `xdg-open 'claude://cowork/shared-artifact?uuid=…'` 打开。

### 使用细节

- **磁盘占用**。每份命名配置都有一个独立的 Electron 可执行文件。启动器依次尝试硬链接、reflink（btrfs/xfs 写时复制）和普通复制。通常只有跨文件系统且无法使用写时复制时，才会额外占用约 200 MB。其余文件（`libffmpeg.so`、`.pak`、`locales/` 等）都用符号链接共享。软件包升级后，启动器会在下次启动时自动更新过期副本。Nix 下的源目录由 `CLAUDE_ELECTRON` 指定。
- **窗口标识**。如果 XDG 应用目录里有 `com.anthropic.Claude-NAME.desktop`，窗口的 WM_CLASS 或 Wayland `app_id` 就是 `com.anthropic.Claude-NAME`。`--create-profile` 会写入这个文件并设置对应的 `StartupWMClass`，AppImage 在用 `--profile=NAME` 启动时写入。支持按 `.desktop` 匹配窗口的桌面可以把各份配置分开显示。弹出窗口和主窗口的标题都带配置名，如 `Claude (work)`。给各自的 `.desktop` 文件设置不同的 `Icon=` 更容易区分。为默认应用 `.desktop` 标识 `com.anthropic.Claude` 编写的窗口规则不会匹配独立标识。通知和 `claude://` 仍归默认应用处理。

  只传 `--profile=NAME` 而没有对应的 `.desktop` 时，用户数据照常隔离，窗口沿用 `com.anthropic.Claude`。启动器不会添加菜单项或快捷方式，并会打印提示，设 `CLAUDE_PROFILE_QUIET=1` 可隐藏提示。仅有旧版 `claude-desktop-NAME.desktop` 的配置也沿用共享标识。要更新入口，先运行 `claude-desktop --delete-profile=NAME` 移除该配置的 Electron 副本、`claude-desktop-NAME` 启动链接及新旧两种 `.desktop` 文件，保留用户数据，再运行 `claude-desktop --create-profile=NAME`。

  菜单编辑器移除条目时可能写入 `Hidden=true`，这类条目按缺失处理。想让某份配置和默认配置归在一组，可以删除它自己的 `.desktop` 文件。KDE Plasma 会在「系统设置 → 快捷键」里为有独立入口的配置注册 `Claude (NAME)` 快捷输入快捷键，首次使用时请求确认。如果两份配置绑定了同一个键，先注册的那份会收到按键，请分别设置。
- **AppImage** 每次启动时的文件位置都会变化，无法使用 `--create-profile`。用 `--profile=NAME` 启动 AppImage，桌面集成会写入 `com.anthropic.Claude-NAME.desktop`，提供独立菜单项和窗口标识。
- **托盘图标**。命名配置在 SNI 和 XEmbed 的悬停提示中显示 `Claude (NAME)`。在 GNOME AppIndicator 等点击图标即弹出菜单的环境里，菜单顶部也会显示这个不可点击的标题。默认配置仍显示原名。Chromium 根据 `app.getName()` 生成 StatusNotifierItem 的 `Id`，系统密钥环（`safeStorage`）解密也依赖这个值，因此 `Id` 固定为 `Claude_status_icon_1`。按 `Id` 记录固定或隐藏状态的托盘会将所有图标视作同一个。
- **[快捷输入](quick-entry.md)的 GNOME 快捷键**。`--install-gnome-hotkey` 针对默认配置。要指定其他配置，请手动绑定 `claude-desktop --profile=NAME --toggle`。
