# 环境变量

[文档目录](../README.md) · [English](../en/environment-variables.md)

这些环境变量用于调整 `claude-desktop` 的启动行为。所有变量均可选。未设置时，`claude-desktop` 会直接启动默认配置。

| 变量 | 可选值 | 说明 |
|----------|--------|-------------|
| `CLAUDE_PROFILE` | 名称 | 按名称选择[配置](profiles.md)。Electron 和 Claude Code 都会继承此变量，以便在各处使用相应配置的套接字和配置目录 |
| `CLAUDE_PROFILE_QUIET` | `1` | 当 `CLAUDE_PROFILE` 指向的配置未通过 `--create-profile` 创建时，隐藏启动器输出的提示 |
| `CLAUDE_CONFIG_DIR` | 路径 | 覆盖 Claude Code 的配置目录。使用 `CLAUDE_PROFILE` 时，启动器会自动设置此变量 |
| `CLAUDE_DISABLE_GPU` | `1`、`full` | 修复部分 GPU 与驱动组合下的白屏问题（[#13](https://github.com/patrickjaja/claude-desktop-extra/issues/13)）。`1` 仅禁用合成，`full` 完全禁用 GPU |
| `CLAUDE_USE_XWAYLAND` | `1` | 强制使用 XWayland，替代原生 Wayland。需要运行 X 服务器，即已设置 `DISPLAY`（niri 下可运行 `xwayland-satellite`）。如果没有 `DISPLAY`，启动器会继续使用原生 Wayland，并记录原因 |
| `CLAUDE_GPU_BACKEND` | `angle-gl` | 使用 ANGLE 的 OpenGL 后端（`--use-gl=angle --use-angle=gl`）渲染，替代原生 Wayland/GBM 路径，同时保留 GPU 加速。如果 GPU 进程在启动时崩溃，建议先尝试此选项，再尝试 `CLAUDE_DISABLE_GPU`（[#180](https://github.com/patrickjaja/claude-desktop-extra/issues/180)） |
| `CLAUDE_DISABLE_SANDBOX` | `1` | 启动时添加 `--no-sandbox`。各发行包均带有可用的 Chromium 沙箱，此选项仅用于应急。AppImage 始终禁用沙箱，因为 FUSE 挂载点无法提供 `chrome-sandbox` 所需的 SUID 位 |
| `CLAUDE_ENABLE_VULKAN` | `1` | 在原生 Wayland 下保持 Vulkan 开启。默认关闭，因为 Chromium 无法同时使用 Vulkan 和 `--ozone-platform=wayland`，可能导致启动时没有窗口且无报错（在 Electron 42 上观察到）。仅影响 Wayland |
| `CLAUDE_ENABLE_HARDWARE_BUDDY` | `1` | 按需启用 Hardware Buddy 的功能开关和 Web Bluetooth。未设置时保留原状态。 |
| `CLAUDE_SUPPRESS_WINDOW_ATTENTION` | `1` | 抑制 Linux 任务栏反复闪烁。未设置时保留 Claude 的窗口提醒设置。 |
| `CLAUDE_NEXT_DISABLE_UPDATE_CHECK` | `1` | 不自动查询 Next 的 GitHub 版本。仍可在「更新与诊断」中手动检查。 |
| `CLAUDE_PRIVATE_FONT_CACHE` | `0` | 使用共享的 `~/.cache/fontconfig`，替代应用的专用字体缓存。默认情况下，启动器会生成并使用 `~/.cache/claude-desktop/fontconfig/fonts.conf`，即在发行版的 `/etc/fonts/fonts.conf` 中指定私有 `<cachedir>`。原因是 Electron 自带的 fontconfig 会与共用 `$HOME` 的容器和其他 Electron 版本共用缓存文件。缓存失效时，应用可能无法加载任何字体（[#281](https://github.com/patrickjaja/claude-desktop-extra/issues/281)）。已设置 `FONTCONFIG_FILE`、`FONTCONFIG_PATH` 或 `FONTCONFIG_SYSROOT` 时，启动器会跳过此项处理 |
| `CDB_QUICK_WRITE_WAYLAND` | `0` | 关闭本软件包在 Wayland 上提供的[快速写作](quick-write.md)支持，恢复官方版的行为。在 GNOME 46 至 50 和 KDE Plasma 上，若 Anthropic 或[你自己](quick-write.md#提前开启-anthropic-官方版本)为账号开启了官方版，官方版仍可使用。此环境变量优先于[设置中的版本选择](quick-write.md#选择版本)，设置项会被锁定。X11 会话不受影响 |
| `CDB_POPOUT_RAF_SHIM` | `0` | 关闭本软件包为原生 Wayland 弹出窗口菜单提供的备用动画帧机制（[#280](https://github.com/patrickjaja/claude-desktop-extra/issues/280)）。关闭后，当主窗口隐藏，而弹出窗口可见但未获得焦点时，其中的菜单可能会卡住。启动时读取一次，X11 和 XWayland 会话不受影响 |
| `CDB_WAVEFORM_CANVAS_FIX` | `0` | 关闭原生 Wayland 下的听写波形修复（[#408](https://github.com/patrickjaja/claude-desktop-extra/issues/408)）。启动时读取一次，X11 和 XWayland 会话不受影响 |
| `CLAUDE_DEV_TOOLS` | `detach` | 启动时打开 Chromium 开发者工具 |
| `CLAUDE_ELECTRON` | 路径 | 指定 Electron 可执行文件。Electron 会自动加载旁边的 `resources/app.asar`。Nix 包装器和 AppImage 会设置这个变量，命名配置也以此为来源刷新程序文件 |
| `CLAUDE_LAUNCHER` | 命令或路径 | 指定“登录时启动”和命名配置入口执行的命令。启动器会导出自身路径。如果发行包的包装器已经设置了此变量（例如 Nix 包将其设为 `claude-desktop`），启动器会沿用该值，让这些入口通过包装器启动。目标不可执行时忽略 |
| `CLAUDE_NATIVE_TITLEBAR` | `1` | 恢复原生窗口边框（默认为集成标题栏）。弹出窗口也会使用窗口管理器的边框。等同于 `--native-titlebar`。参见 [#100](https://github.com/patrickjaja/claude-desktop-extra/pull/100) |
| `CLAUDE_NO_WINDOW_CONTROLS` | `1` | 打开无边框主窗口，隐藏窗口控制按钮和阴影。拖动窗口边缘仍可调整大小，通过窗口管理器（如 Alt+F4）关闭或最小化。弹出窗口与原生模式一样，使用窗口管理器的边框。同时设置 `CLAUDE_NATIVE_TITLEBAR` 时，以它为准。等同于 `--no-window-controls` |
| `CLAUDE_WINDOW_TRANSPARENCY` | `1`、`0` | 本次启动时覆盖已保存的**透明窗口**开关（`windowTransparency`）。`1` 让主窗口及其弹出窗口透明，其他非空值则保持不透明。需要使用集成标题栏，开启原生标题栏时会忽略此项。透明主窗口隐藏窗口控制按钮和阴影，请通过窗口管理器关闭或最大化，从最外侧几个像素处拖动调整大小。弹出窗口使用窗口管理器的边框，保留按钮和阴影。在 X11 上必须运行合成器，否则窗口会变黑 |
| `CLAUDE_WINDOW_TRANSPARENCY_LEVEL` | `0` 至 `0.9` | 控制透明窗口及其弹出窗口的透明程度，数值越大越透明，默认为 `0.2`。本次启动时会覆盖 `windowTransparencyLevel`（“透明窗口”下的“透明度”滑块）并禁用滑块。超出范围的值会调整到最近的边界，非数值输入会被忽略。未设置此项时，仍会读取旧变量 `CLAUDE_WINDOW_OPACITY`（`0.1` 至 `1`），以 `1 -` 该变量的值计算透明度 |
| `CLAUDE_DISABLE_SYSTEMD_SCOPE` | `1` | 跳过 `systemd-run --user --scope` 包装器。适用于无法访问 systemd 私有套接字的沙箱（如 bwrap、distrobox）。等同于 `--no-systemd-scope`。参见 [#89](https://github.com/patrickjaja/claude-desktop-extra/issues/89) |
| `CLAUDE_PASSWORD_STORE` | 后端名称、`auto` | 强制使用 Chromium 的 `--password-store=<backend>`（`gnome-libsecret`、`kwallet6`、`basic` 等）。未设置时，如果 Chromium 没有为桌面环境（如 Hyprland、sway、river、niri、XFCE、LXQt）分配密钥环后端，并且 Secret Service（`org.freedesktop.secrets`）正在运行或可激活，启动器会自动添加 `gnome-libsecret`，使登录状态在重启应用后仍然有效。KDE 下 Chromium 默认始终选择 kwallet，启动器会先通过实际的 D-Bus 调用检测 `kwalletd`。若无响应（例如在 `kwalletrc` 中设置 `Enabled=false` 禁用了 KWallet，或未安装 KWallet），启动器会采用相同的备用方案，让使用 gnome-keyring 的 Plasma 会话也能保留登录状态。`auto` 会关闭自动检测，沿用 Chromium 自己的选择。显式传入的 `--password-store=...` 启动参数总是优先。切换掉 `basic_text` 后，需要重新登录一次。参见 [#191](https://github.com/patrickjaja/claude-desktop-extra/issues/191) |
| `CLAUDE_KEEP_TTY` | `1` | 应用作为后台作业在控制终端上启动时保留该终端。默认情况下，启动器会调用 `setsid`，并将应用的标准输出和错误输出写入 `~/.cache/claude-desktop/stdout.log`。只有通过 `startx` 或 `xinit` 启动的会话才会触发此行为。此类桌面运行在虚拟终端（VT）上，从面板或菜单启动的每个应用都会继承 `ctty=/dev/ttyN` 和会话进程组。应用集成的 Claude Code 通过 `bash -l -i -c` 获取环境变量，后台进程组中的交互式 bash 会向整个进程组发送 `SIGTTIN`，使桌面暂停运行。直接在终端中启动时，`tpgid == pgid`，启动器始终保留终端。参见 [#213](https://github.com/patrickjaja/claude-desktop-extra/pull/213) |
| `ELECTRON_ENABLE_LOGGING` | `1` | 将 Electron 主进程日志输出到标准错误流 |

`CLAUDE_NATIVE_TITLEBAR`、`CLAUDE_NO_WINDOW_CONTROLS` 和 `CLAUDE_WINDOW_TRANSPARENCY` 可覆盖原本会持久保存的设置。两种标题栏模式和透明窗口都可在设置 → **扩展** → **社区功能**中切换，分别以 `nativeTitlebar`、`noWindowControls`、`windowTransparency` 的名称保存到每份配置的 `claude-desktop-extra.json` 中。本次启动的环境变量或对应的启动参数优先于已保存的值。无论这些选项来自哪里，原生边框都优先于隐藏窗口控件和透明窗口。

应用会从实际使用的 userData 目录中自行读取两个开关。因此，即使在上游将 userData 迁移到 `<userData>-3p` 的[第三方或企业部署](third-party-inference.md)中，行为也相同。启动器仅透传 `--native-titlebar`、`--no-window-controls` 及两个环境变量。变量既可以强制开启，也可以强制关闭已保存的开关。例如，设置 `CLAUDE_NATIVE_TITLEBAR=0` 可仅在本次启动时停用已保存的原生标题栏设置。

可在 `~/.bashrc` 或 `~/.zshrc` 中长期设置这些变量，也可以只对一次启动生效，例如 `CLAUDE_DISABLE_GPU=1 claude-desktop`。

## 持久化 Electron 参数

若要让 Chromium/Electron 开关对每次启动（包括应用菜单和自动启动）都生效，请将其写入 `~/.config/claude-desktop-flags.conf` 或 `$XDG_CONFIG_HOME/claude-desktop-flags.conf`。每行可写一个或多个参数，`#` 开始注释，空行会被忽略。

```
# ~/.config/claude-desktop-flags.conf
--password-store=basic
--enable-features=VaapiVideoDecoder
```

文件中的参数相当于放在你自己指定的命令行参数之前。它们会覆盖启动器自动选择的参数（`--ozone-platform=`、`--password-store=`，后者还会关闭密钥环检测）。`--enable-features` 和 `--disable-features` 会与启动器的列表合并。命令行中显式传入的参数优先级更高。所有配置共用这一份文件，参数值不能包含空格。

## 特定功能的环境变量

一些环境变量只对特定功能生效，详情见对应的功能文档。

- `CDB_CUSTOM_MODELS_DEBUG=1` 记录请求类别、模型选择器和转发路径。日志中仍可能有模型名及本机路径。参见[自定义模型](custom-models.md)。
- `CDB_CU_DEBUG=1` 跟踪 Wayland 下电脑操控的屏幕共享会话检查。每次轮询都会向 `claude-patches.log` 写入一行 `[claude-cu] session check:`。即使未设此变量，应用也会记录锁的获取和释放，以及启动或跳过检查的原因。如果当前 Wayland 会话由桥接程序绘制发光边框，应用还会为每条浮层命令写入一行 `[claude-cu] wl-glow: trace: t=<ms> send <command> ...`（光标滑动时包括帧数、预计到达时间（毫秒）和目标），并为每条实际指针命令写入一行 `[claude-cu] wl-glow: trace: t=<ms> input <bridge command> <x>,<y>`，两者使用同一个单调时钟。每次启动电脑操控时都会读取该变量。参见[电脑操控](computer-use.md)。
- `COWORK_SCREENSHOT_CMD` 覆盖电脑操控对截图方式的自动检测。参见[电脑操控依赖项](computer-use-dependencies.md)。
- `CLAUDE_CU_MODE` 强制指定电脑操控执行器。`kwin-wayland` 代表驱动 `kwin-portal-bridge` 的 KDE Plasma 执行器，`regular` 代表其他会话的执行器。未设置时，应用会自动选择。在运行 KWin 6.6 及以上版本且 `kwin-portal-bridge` 可用的 KDE Wayland 会话中使用 `kwin-wayland`，其他环境使用 `regular`。选定的模式和原因会记录到 `claude-patches.log`。
- `X11_BRIDGE_BIN`、`WLROOTS_BRIDGE_BIN`、`GNOME_PORTAL_BRIDGE_BIN`、`KWIN_PORTAL_BRIDGE_BIN` 指定电脑操控桥接程序的可执行文件，替代 `resources/` 中随包提供的版本。应用选用前仍会通过 `--version` 检查它是否可运行，适合测试本地编译的桥接程序。如果 `WLROOTS_BRIDGE_BIN` 无法运行，[其他合成器上的 wlroots 检查](computer-use.md#在其他-wayland-合成器上使用-wlroots-bridge)也会返回否，电脑操控就会保留备用方案。
- `CLAUDE_VIRTIOFSD_PATH` 指定本地 Cowork 虚拟机能力检测所用的系统 `virtiofsd` 可执行文件路径，优先于所有固定候选路径。仅在 virtiofsd 位于探测目录（`/usr/libexec`、`/usr/lib`、`/usr/lib/qemu`、`/run/current-system/sw/bin`、`/usr/bin`）之外时需要，例如在 NixOS 上使用 AppImage。Nix flake 包会自动设置此变量。仅 Ubuntu 22.x 使用内置的 virtiofsd（[#177](https://github.com/patrickjaja/claude-desktop-extra/issues/177)）。
- `CLAUDE_QEMU_PATH` 指定本地 Cowork 虚拟机所用 `qemu-system-x86_64`（aarch64 下为 `qemu-system-aarch64`）可执行文件的绝对路径，优先于 `/usr/bin/qemu-system-<arch>` 和 `PATH` 查找。仅当 QEMU 位于 `/usr/bin` 之外，且应用的 `PATH` 也找不到它时需要设置。路径中不能包含 `,` 或 `=`，Cowork 辅助程序会拒绝这些 QEMU 选项分隔符。Nix flake 包会自动设置此变量。
- `CLAUDE_OVMF_CODE_PATH` 指定本地 Cowork 虚拟机能力检测所用的 OVMF/AAVMF UEFI *CODE* 固件镜像路径，优先于 `/usr/share/...` 中的固定候选项。配套的 `*_VARS*` 文件必须在同一目录内，命名模式也需一致。应用会在文件名中将 `OVMF_CODE` 替换为 `OVMF_VARS`，或将 `AAVMF_CODE` 替换为 `AAVMF_VARS`，以此推导配套文件名。Nix flake 包会自动设置此变量（[#177](https://github.com/patrickjaja/claude-desktop-extra/issues/177)）。

本地 Cowork 虚拟机的环境变量必须传入**应用进程**。在 `~/.bashrc` 中导出变量仅对终端启动生效。通过图标或图形界面启动时，请将它们加入会话环境。NixOS 可设置 `environment.sessionVariables = { CLAUDE_VIRTIOFSD_PATH = "${pkgs.virtiofsd}/bin/virtiofsd"; ... }`，其他发行版可使用 `~/.config/environment.d/`。使用 flake 包时，包装器已内置这些设置，无需手动配置。`claude-desktop --diagnose` 也会读取这些变量，因此路径错误能立即显示出来。

## 另请参阅

- [命令行参数](../../README.md#command-line-flags)列出了本项目在官方版本基础上添加的启动参数，其中一些也可通过上文的环境变量设置。
- [调试](../../README.md#debugging)介绍如何结合 `CLAUDE_DEV_TOOLS` 和 `ELECTRON_ENABLE_LOGGING` 获取详细日志。
