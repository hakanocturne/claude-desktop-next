# 电脑操控桥接程序命令行接口约定（v1）

[文档目录](../README.md) · [English](../en/computer-use-bridge-contract.md)

Claude Desktop Next 在应用旁的 `resources/` 目录中提供一个或多个电脑操控桥接程序的二进制文件（`x11-bridge`、`wlroots-bridge`、`gnome-portal-bridge`、`kwin-portal-bridge`）。启动器（`--diagnose`、`--reset-screen-sharing`）和电脑操控执行器通过统一的命令行接口与各桥接程序通信，因此新增、替换或更新桥接程序时，无需在 Claude Desktop Next 中单独为其编写代码。CI 通过 `scripts/check-bridge-contract.sh` 检查实现是否符合约定。

## 通用规则

- 命令成功时，标准输出只打印一个 JSON 值，以退出码 0 结束。
- 运行时错误的退出码为 1。标准错误输出可供人阅读的提示，标准输出为空。
- 用法错误（未知子命令、无效参数）的退出码为 2。
- 使用门户会话的桥接程序另有以下约定退出码：
  - **3**：目标显示器未在当前门户会话中共享。标准错误输出为 `monitor <ID> (<x>,<y> <w>x<h>) is not shared in the portal session (shared: <ID> at <x>,<y> <w>x<h>[, ...])`。如果桥接程序无法将某个流映射到显示器，共享条目可能名为 `stream-<node>`。桥接程序不提供解决方法，由调用方自行补充。
  - **4**：没有活动会话（会话守护进程已退出）。
  - **5**：屏幕共享已停止（用户通过桌面的屏幕共享指示器关闭了门户会话，或桌面自行关闭）。桥接程序会在 `${XDG_RUNTIME_DIR:-/tmp}/<bridge>/stopped-by-user` 中记录此状态。只要该标记存在，输入和截图命令以及其他需要门户会话的命令（如没有 Mutter 时的 `screens`）均以退出码 5 结束，绝不会自行打开门户会话。标准错误输出为 `screen sharing was stopped (the portal session was closed by the user or the desktop)`。桌面自行结束会话时（例如拔掉已共享的显示器），同样使用退出码 5。如果 `session-start` 启动的新守护进程在就绪前被关闭，也会返回退出码 5。`session-start`、`session-end` 和 `forget-session` 会移除此标记。
  调用方根据退出码选择处理方式，仅在桥接程序的接口约定版本低于 1 时，才回退到文本匹配。
- `--version` 输出 `<bridge> <semver>`。
- 所有坐标参数（`--x`、`--y`、`--from-x`、`--from-y`、`--to-x`、`--to-y`、区域原点）都接受负值。
- `doctor`、`screens`、`windows`、`session-end` 和 `forget-session` 绝不会打开门户会话或显示授权对话框。
- 支持会话的桥接程序采用以下文件布局：
  - 恢复令牌：`${XDG_STATE_HOME:-$HOME/.local/state}/<bridge>/restore-token.json`
  - 会话套接字：`${XDG_RUNTIME_DIR:-/tmp}/<bridge>/session.sock`
  两者的路径均由 `doctor` 报告，调用方不应硬编码这些路径。

## 命令

### `doctor`

即使无法连接到显示服务器、合成器或会话总线，也会以退出码 0 结束。下表列出必需字段。调用方只读取这些通用字段，各桥接程序还可在顶层提供自己的字段。

| 字段 | 类型 | 含义 |
|---|---|---|
| `contract` | number | `1` |
| `bridge` | string | 二进制文件名，例如 `gnome-portal-bridge` |
| `version` | string | 语义化版本号（semver） |
| `backend` | string | `x11`、`wlroots`、`gnome-portal` 或 `kwin-portal` |
| `session_match` | bool | 桥接程序自行检查后确认能够支持当前图形会话 |
| `backend_reachable` | bool | 显示服务器、合成器或门户已响应 |
| `backend_error` | string 或 null | 无法连接时的原因 |
| `session_supported` | bool | 桥接程序支持持久会话或保存屏幕共享授权 |
| `restore_token_present` | bool | 存在已保存的授权（不支持时为 false） |
| `restore_token_path` | string 或 null | 授权文件路径（不支持时为 null） |
| `daemon_running` | bool | 会话守护进程在其套接字上响应请求 |
| `session_socket` | string 或 null | 套接字路径（不支持时为 null） |

可选字段 `stopped_by_user`（bool）表示是否存在用户停止共享的标记。

应用还会根据 `wlroots-bridge` 的响应选择桥接程序。[开关](computer-use.md#在其他-wayland-合成器上使用-wlroots-bridge)开启后，仅在满足全部以下条件时，应用才会在启动时调用一次 `doctor`：当前为 Wayland 会话且 `XDG_SESSION_TYPE` 不为 `x11`，`SWAYSOCK`、`HYPRLAND_INSTANCE_SIGNATURE`、`NIRI_SOCKET` 和 `UMBRIEL_SOCKET` 均未设置，桌面环境既非 GNOME 也非 KDE，未启用后台显示器，`CLAUDE_CU_MODE` 不为 `kwin-wayland`，且 `XDG_CURRENT_DESKTOP` 中没有 sway 或 Hyprland。该调用限时 6 秒。如果 `contract` 为 1，`backend_reachable` 和 `session_match` 都为 true，且存在数值型字段 `globals.foreign_toplevel_wlr`（所提供的 wlr foreign-toplevel 协议版本），应用就会使用该桥接程序。对于 `wlroots-bridge`，`session_match` 表示合成器提供虚拟指针、虚拟键盘和屏幕复制功能。其他情况继续使用备用方案。因此，应用还依赖 `wlroots-bridge` 的 `doctor` 响应中的 `globals.foreign_toplevel_wlr`，该字段不在上表通用字段中。`claude-desktop --diagnose` 使用相同的检查条件。

### `screens`、`windows`

输出结构已固定。`screens` 返回由 `{id, name, geometry{x,y,width,height}, scale, refresh_millihz, is_active, is_primary}` 构成的数组。`is_shared` 可选，缺失时表示状态未知。

### `session-start [--foreground]`

返回 `{"ok": true, "session": "daemon" | "noop"}`。绝不输出恢复令牌。如果会话守护进程已在运行，支持会话的桥接程序会以退出码 1 结束，标准错误中含有 `already active`。只需要确保会话存在的调用方应将其视为成功。

### `session-end`

返回 `{"ok": true, "ended": <bool>, "daemon": "exited" | "sigterm" | "sigkill" | "shutdown-requested" | "none"}`。仅当此前确实存在守护进程时，`ended` 才为 true。

### `forget-session`

结束正在运行的会话守护进程（回收方式与 `session-end` 相同），删除已保存的授权。输出包含 `session-end` 的全部字段，并增加 `"token_removed": <bool>, "token_path": <string or null>`。不得创建目录，不得调用 D-Bus，重复执行必须幂等（无需移除任何内容时返回退出码 0）。

不支持会话（`session_supported: false`）的桥接程序必须严格返回以下内容：

```json
{"ok":true,"ended":false,"daemon":"none","token_removed":false,"token_path":null}
```

## 可选功能：白名单遮罩（`screenshot` / `zoom`）

桥接程序可以支持截图时仅保留部分窗口。这是一项可选的增量扩展，接口约定 v1 不变。只有在 `doctor` 报告支持时，调用方才会传入相应参数。x11-bridge 和 wlroots-bridge（sway、Hyprland）已实现此功能。

- `screenshot` 和 `zoom` 接受 `--keep-window <id>`（可重复，ID 来自 `windows`）或 `--mask-all`（不保留任何窗口）。两者互斥，同时使用时退出码为 2。两者都不传时，截图行为和输出保持原样。
- 所有保留窗口可见区域之外的像素都用纯色覆盖，包括桌面、面板、栏、其他应用的窗口，以及未被指定保留的 Claude 自己的窗口。
- 结果中新增 `mask`，至少包含 `mode`（`"keep"` 或 `"all"`）和 `kept`。各桥接程序还提供以下字段：
  - x11-bridge：`{mode, fill, kept: [id], kept_hidden: [id], kept_missing: [id], auto_kept: [id], masked: [{id, frame, pid, desktop_file_name, resource_class, resource_name, override_redirect}]}`。`masked` 按从最上层到最下层的顺序列出画面中实际占有像素、已被遮挡的窗口，使用与 `windows` 相同的客户端 ID，绝不报告窗口标题。
  - wlroots-bridge：`{mode, capture, kept: [{id, appId, title, visible, shown, reason, coveredBy, pid}], regions: [{x, y, width, height}], children, childrenSkipped}`（详见下文）。其 ID 是每次协议连接中按位置分配的编号，从调用 `windows` 到实际截图之间可能变化。例如 Hyprland 按窗口列表顺序宣告窗口，而列表顺序会随焦点变化。因此调用方要在带遮罩的截图调用前立即获取 `windows` 列表，`kept` 则回传截图时每个保留 ID 实际对应的应用 ID、标题和 PID。
- 无法构建遮罩时必须拒绝截图。桥接程序以退出码 1 结束，不返回图像，绝不能返回未经遮挡的图像。
- 仅 x11-bridge 支持的可选参数 `--ignore-window <id>`（可重复，仅限遮罩模式）用于指定调用方的透明浮层（Claude 的电脑操控发光边框和教学浮层）。这类浮层在计算遮挡时视为不存在，既不保留也不遮罩，不遮住下方内容。因此下方保留窗口的像素会保留，画面与合成后的屏幕一致，应用上方仍可能显示浮层的边框或卡片。只有当某个 ID 对应可见的 override-redirect 窗口、其 `_NET_WM_PID` 是桥接程序的父进程且该窗口不在保留列表中时，才会接受此 ID。其他窗口仍按普通窗口遮挡。`mask` 报告新增 `ignored: [id]`、`ignored_missing: [id]` 和 `ignored_refused: [{id, reason, pid?, caller_pid?}]`。`reason` 的可能值为 `kept`、`not_override_redirect`、`no_pid`、`foreign_pid`、`no_caller_pid`。`doctor` 通过 `capabilities.screenshot_mask_ignore: true` 宣告支持此功能。
- 仅 x11-bridge 支持的可选功能：`doctor` 会报告 `capabilities.compositing`。如果当前屏幕上有合成管理器运行（`_NET_WM_CM_S<screen>` 选择区有所有者），值为 `true`。没有合成管理器时为 `false`。无法判断时（没有显示器）为 `null`，并附带 `compositing_error`。每次调用 `doctor` 时都会重新读取。调用方对 `false` 和 `null` 采取相同处理，均按无合成器处理，不使用透明窗口。此时 Claude Desktop Next 会关闭发光边框。
- `doctor` 会宣告遮罩支持情况。x11-bridge 使用 `capabilities.screenshot_mask: true`，wlroots-bridge 使用顶层字段 `screenshot_mask: true` 和 `screenshot_mask_gaps`（列出遮罩无法覆盖的内容的字符串列表，见下文）。缺少字段表示不支持。

### wlroots-bridge 遮罩报告

`doctor` 总会另外输出两个顶层字段：`screenshot_mask_mode`（`"toplevel"`、`"output"` 或 null。若无法连接合成器，或合成器不支持桥接程序生成遮罩，例如 niri、river，值为 null）和 `screenshot_mask_protocol`（`"ext-image-copy-capture-v1"`、`"hyprland-toplevel-export-v1"` 或 null）。`"toplevel"` 模式始终附带协议名称。两者说明如何进行保留指定窗口的截图：

- `"toplevel"`（Hyprland）：单独捕获目标输出上绘制的每个保留窗口，再按从后到前的顺序将其绘制到纯色画布上。Hyprland 0.54+ 使用 ext 协议，旧版使用 Hyprland 自己的导出协议。图像不包含图层表面、通知、其他窗口或光标，保留的窗口不会被遮挡。
- `"output"`（sway 及所有不支持逐窗口捕获的合成器）：捕获合成后的输出，用纯色覆盖保留窗口可见区域之外的全部内容。

各模式下的 `screenshot_mask_gaps`：`toplevel` 会列出 `popups_outside_window`（保留窗口自身的弹窗超出窗口边界的部分会被裁剪）。如果无法判断 X11 弹窗的归属，还会列出 `xwayland_unmanaged`。`output` 在 Hyprland 上列出 `popups`，在 sway 上列出 `popups`、`layer_shell_top_overlay` 和 `xwayland_unmanaged`。

`screenshot|zoom --keep-window` 返回的 `mask` 对象包含以下内容：

- `capture`：值为 `"toplevel"` 或 `"output"`，缺失时按 `output` 处理。即使桥接程序的 `doctor` 报告 `toplevel`，某次调用也可能返回 `output`（捕获缓冲区与窗口矩形不匹配时，会回退到裁剪整个输出的方式）。
- `kept[]` 的元素为 `{id, appId, title, visible, shown, reason, coveredBy, pid}`：
  - `shown`：图像中包含该窗口的像素。
  - `reason`：未显示时的原因，包括 `other_workspace`、`minimized`、`other_output`、`covered`。两种模式都可能返回最后一种原因。在输出模式下，裁剪后没有任何像素保留时会返回此值。在两种模式下，若窗口位于正在显示的工作区、合成器却未绘制它（例如隐藏的标签页或窗口组成员），也会返回此值。`capture_failed` 是保留值，实际捕获失败属于桥接程序错误（退出码 1，无图像）。
  - `coveredBy`：列出矩形区域与此窗口相交的窗口所属的应用 ID（缺失时为 `unknown`），以及顶层或覆盖层表面的 `layer:<namespace>`。对图层的判断较保守，仅以矩形区域为准。
  - `pid`：捕获时所用合成器快照中的窗口进程 ID，或 null。
- `regions`：在 `output` 模式下为裁剪后保留的可见区域。在 `toplevel` 模式下为各个已显示窗口绘制到画布上的目标矩形。
- `children: [{address, pid, parent, rect}]` 和 `childrenSkipped`（计数）：在 Hyprland 的 `toplevel` 模式下，记录已显示且保留的 X11 窗口所属的 override-redirect 窗口，如菜单、下拉列表等。仅当该子窗口所属进程没有任何未保留窗口，且该子窗口与父窗口相接时，才会绘制该子窗口（`parent` 为保留的父窗口 ID）。
- 如果没有窗口显示，结果仍是格式正确的图像（全部为遮罩颜色），退出码为 0，`kept[]` 会说明原因。

若旧版桥接程序未提供 `shown` 字段，执行器会根据 `visible` 和 `regions` 是否为空推断该值。

Claude Desktop Next 在 `js/cu_linux_executor.js` 中使用这份报告。若字段类型有误、保留项或子窗口未通过检查，执行器会丢弃图像。未通过检查的情况包括保留了未请求的 ID、应用未获准、同一窗口重复报告、已显示的窗口却被报告为不可见、子窗口的父窗口并非已显示的保留窗口，或子窗口 PID 与父窗口不符。如果没有显示任何窗口，执行器会改为返回文字，按获批应用逐一说明原因。被遮挡的窗口会完整显示，旁边的简短说明会列出挡在前面的应用。在 `toplevel` 模式下，如果只有图层表面遮挡，不会特意说明。在 `output` 模式下，所有被裁去的内容都会列出。窗口 ID 必须来自进行遮罩截图前刚调用 `windows` 所得的列表。如果报告与列表不一致（保留项或子项指向未请求的窗口、未获准的应用或 Claude 自己的窗口，保留项数量不符，或子窗口的 PID 与所属窗口不符），程序会重新调用 `windows` 并重试一次，重新执行全部检查。格式错误的报告不会重试。此类拒绝信息不会向模型透露窗口 ID、应用 ID、PID 或桥接程序名称，详细信息记录在 `claude-patches.log` 中。上游的「整个屏幕」虚拟授权项（`com.anthropic.cu.screen`）不代表具体应用，绝不会被保留、列名或计入获批应用。

构建时会检查桥接程序。`scripts/check-bridge-contract.sh --wlroots-caps <wlroots-bridge>` 要求 `doctor` 的响应包含 `screenshot_mask_mode` 和 `screenshot_mask_protocol`，且 `toplevel` 模式必须提供协议名称。若使用较旧的 wlroots-bridge，构建将失败。

构建时也会以类似方式检查 Wayland 上的快速写作。`scripts/check-bridge-contract.sh --quick-write <bridge>` 要求在未发送 `activate` 且标准输入已关闭的情况下启动 `quick-write` 后，程序输出一行 `ready` 或 `unavailable`，以退出码 0 结束（`wlroots-bridge`、`kwin-portal-bridge`、`gnome-portal-bridge`），同时要求 `x11-bridge` 支持 `hold-watch`。

Claude Desktop Next 在 js/cu_linux_executor.js 中按以下规则使用遮罩：如果调用方传入了获批应用（`allowedBundleIds`，上游分发器始终传入，Code 会话处理程序只在开启「操控应用前询问」时传入），则保留这些应用的窗口，绝不保留 Claude 自己的窗口。若屏幕上没有获批窗口，则使用 `--mask-all`。发生下列任一情况时会丢弃本次截图，不尝试其他截图后端：`doctor` 失败、桥接程序发生任何错误、不支持参数的桥接程序返回退出码 2、结果缺少 `mask`，或 wlroots 保留项的应用 ID 已不在允许范围内。若后端明确无法使用遮罩，则截取未遮挡画面。这包括没有支持遮罩的截图桥接程序（GNOME、仅 XWayland、Electron 备用方案），以及 `doctor` 不提供相应字段的情况（niri、river、较旧的桥接程序）。每次捕获的结果均包含 `masked`（true / false）、`filtering`（`"mask"` / `"none"`）和 `maskGaps`。`capabilitiesNow().screenshotFiltering` 反映缓存的 `doctor` 响应。

x11-bridge 支持 `screenshot_mask_ignore` 时，执行器只在主机显示器上通过 `--ignore-window` 传入 Claude 自身可见浮层窗口的 XID，不会向后台显示器传入。此类窗口是显示上游电脑操控发光边框页面的 BrowserWindow，在 v19 中地址为 `<tmpdir>/cu-glow-<random>/index.html` 或 `claude-ui-generated://page/cu-glow/<id>`，执行器也接受早期版本的 `<tmpdir>/cu-glow.html`。如果结果的 `ignored` 中有执行器未传入的 ID，结果将被丢弃。若缺少这项能力，浮层会覆盖所有应用，使带遮罩的图像中看不到任何应用。`claude-patches.log` 会针对每个桥接程序记录一次此情况。

x11-bridge 的保留窗口只需检查 ID（`kept` 必须是请求所列 ID 的子集）。这在 X11 上已经足够：桥接程序截图时独占 X 服务器，XID 由各客户端自己的资源 ID 范围分配。因此，在 `windows` 调用与截图之间消失的窗口，其 ID 即使再次出现，也只可能属于同一客户端的窗口，不会属于其他应用。wlroots-bridge 使用每次连接独立的协议 ID，无法提供这种保证，因此需要回传 `appId` / `title`，由执行器再次检查。

## 可选功能：窗口几何信息字段

`windows` 条目的结构已固定。能够定位窗口的桥接程序会填写 `geometry`（Wayland 上为全局逻辑像素，X11 上为根窗口像素，与 `screens` 使用相同坐标空间）、`output`（`screens` 中的 ID）、`is_visible`（其他工作区、隐藏标签页和最小化窗口为 false）以及 `stacking_order`（从后到前的堆叠序号）。如果无法定位窗口，桥接程序将其 `geometry` 设为 `{0,0,0,0}`，`output` 设为 null。调用方不得猜测位置。

如果合成器 IPC 已响应（sway 的 `GET_TREE`、Hyprland 的 `j/clients`），wlroots-bridge 的 `doctor` 会附带 `window_geometry: true`。niri、river 等环境会报告 false。若有几何信息，Claude Desktop Next 会用它自动选择目标显示器并执行命中测试（`appUnderPoint` 按 `stacking_order` 选择最上方的窗口，只要有未最小化的窗口缺少位置信息，结果就视为未知）。

`app-under-point --x X --y Y` 返回指定位置接收点击的窗口所属应用的 `{bundleId, displayName}`。若没有窗口接收点击（空白桌面），则返回 JSON `null`。窗口外框上的点（标题栏、标题栏按钮或重设父窗口的窗口管理器绘制的边框）与客户区的点一样，返回所属客户端的信息。使用客户端装饰的窗口周围不可见的阴影边距（`_GTK_FRAME_EXTENTS`）不计入窗口。输入区域不包含该点的窗口（例如 Claude 允许点击穿透的发光边框）会被穿透。如果客户端未提供应用名称，会返回其自身的客户端窗口 ID（十进制，与 `windows` 一致），绝不返回装饰窗口的 ID。Claude Desktop Next 会通过窗口列表和相应进程解析该 ID，若无法解析，则按照上游方式明确拒绝并提示「无法确定窗口归属」。自 2026-11-11 起 x11-bridge 采用此行为（`doctor` 报告 `capabilities.input_shape`）。更早的版本在点击外框时返回装饰窗口的数字 ID，无法匹配任何授权。

## 可选功能：辅助功能（AT-SPI）命令

桥接程序可增加四条命令，用于读取和操作窗口的辅助功能树。这些命令是可选的增量扩展，不改变接口约定 v1，调用方仅在桥接程序支持时调用。四种桥接程序（x11、wlroots、kwin、gnome）均通过共享的 `cu-atspi` crate 实现了这些命令。

- `ax-enable --holder-pid <pid>` 为长期运行的持有进程（Claude 主进程，而非短暂运行的桥接进程）开启桌面辅助功能服务（`IsEnabled`），并记录原值。绝不干预正在运行的屏幕阅读器。输出包含 `previous`、`changed`、`screen_reader`、`holders`，未发生更改时还会提供 `reason`。
- `ax-restore --holder-pid <pid>` 移除该持有者，并且仅当服务由本程序开启且已无其他持有者时才将其关闭。随时可以安全调用，没有需要清理的状态时不执行操作。
- `ax-find --window <id> [--role R] [--title-contains T] [--all] [--include-hidden] [--max-nodes N] [--max-depth N]` 列出窗口中的元素（角色、名称、状态、值、位置），并返回一个不透明的 `scope` 和每个元素的 `ref`。`<id>` 是 `windows` 返回的 ID。原版 GNOME 的窗口列表不含 ID，因此 gnome 桥接程序接受 `--app-id <id> [--title <t>]` 来代替 `--window`，也允许同时使用。wlroots-bridge 还接受 `--expect-app-id <id>` 和 `--expect-title <t>`，即调用方曾为该窗口列出的应用 ID 和标题。若不匹配，则返回不可用原因 `window_changed`。
- `ax-action --scope <scope> --ref <ref> --action click|focus|set-text` 操作由 `ax-find` 找到的元素。对于 `set-text`，须从标准输入读取完整的 UTF-8 文本，不裁剪首尾空白，绝不从 argv 读取。

退出码规则：缺少辅助功能总线、已有屏幕阅读器运行、窗口未知或匹配不唯一、元素失效或操作不受支持时，返回**不可用结果**（带有 `unavailable` 原因和 `hint` 的 JSON 对象，退出码 0），这些情况不算错误。用法错误（包括 `set-text` 标准输入不是有效的 UTF-8）返回退出码 2，其他运行时错误返回退出码 1。

`doctor` 可增加可选字段 `atspi`，内容为 `{"bus": <bool>, "is_enabled": <bool>, "screen_reader": <bool>}`，会话总线不可达时还会附带 `error`。此检查绝不会激活辅助功能总线，也不会导致命令失败。总线无响应时最多可能耗时 5 秒，调用方应设置更长的超时时间。

这四条命令的不可用原因包括 `no_atspi_bus`、`no_tree_exposed`、`app_not_found`、`ambiguous_window`（附带 `candidates`，列出匹配应用的窗口标题）、`out_of_scope`、`stale_element`、`no_action`（如果元素提供操作，`candidates` 会列出操作名称）、`not_editable`，以及仅限 wlroots-bridge 的 `window_changed`。`screen_reader_active` 是 `ax-enable` / `ax-restore` 的一个 `reason` 值。下述扩展完整保留这些值及其含义。

### 辅助功能能力协商（`ax-features`）

本节余下内容均为接口约定 v1 的增量扩展，每一项都由能力名称控制。只实现四项基础功能的桥接程序仍按上文所述运行。

- `<bridge> ax-features` 输出 `{"ax_features": [<string>, ...]}`，以退出码 0 结束。它不会连接 D-Bus、启动会话或读取文件，也不接受参数。列表在每个构建版本中固定不变，顺序没有含义。
- 不支持该子命令的桥接程序会返回退出码 2（clap 用法错误）。对于退出码 2 及其他探测失败情况（退出码 1、超时、输出结构不符），调用方均按空列表处理。空列表意味着仅支持上文的基础命令和参数，按原有方式使用。
- `doctor.atspi.features` 包含同一份列表，即使 `doctor.atspi` 报告 `error` 也是如此。能力信息以 `ax-features` 为准，`doctor` 用于诊断。调用方可在其进程的生命周期内按桥接程序二进制文件路径缓存该列表。
- **规则：** 调用方不得传入对应能力未列在列表中的参数、`--action` 值或标准输入数据结构，也不得依赖对应能力未列出的输出字段。调用方应忽略不认识的能力名称。能力名称一旦确定，含义就不再改变。数据结构变更后须使用新名称。

```json
{"ax_features":["find.v1","action.click","action.focus","action.set_text","find.identity","action.expect","find.window_ref","find.deadline","find.root","find.skeleton","action.ensure","action.scroll_to","action.set_value"]}
```

| 能力 | 控制的接口内容 |
|---|---|
| `find.v1` | `ax-find` 的上述基础参数（包括 gnome 的 `--app-id` / `--title` 和 wlroots 的 `--expect-app-id` / `--expect-title`）及基础输出 |
| `action.click` | `ax-action --action click` |
| `action.focus` | `ax-action --action focus` |
| `action.set_text` | `ax-action --action set-text`，从标准输入读取文本 |
| `find.identity` | 每个 `ax-find` 结果中的元素字段 `accessible_id`、`depth`、`parent_index`、`path`、`unique` |
| `action.expect` | `ax-action --expect-json`（从标准输入读取 JSON 对象）。每个 `ax-action` 输出都包含 `delivery`，包括正常结果和不可用结果。新增原因 `element_changed`。仅在同时支持 `find.identity` 时列出 |
| `find.window_ref` | `ax-find --window-ref <ref>`，结果字段 `window_ref_used` |
| `find.deadline` | `ax-find --deadline-ms <n>` |
| `find.root` | `ax-find --root-ref <ref> --scope <scope>`，结果字段 `root_ref` |
| `find.skeleton` | `ax-find --skeleton`，元素字段 `child_count` |
| `action.ensure` | `--action` 的可用值 `ensure-checked`、`ensure-unchecked`、`ensure-expanded`、`ensure-collapsed`、`ensure-selected`，结果字段 `already`、`post.expanded`、`post.selected`，原因 `unsupported_action`、`requires_input` |
| `action.scroll_to` | `--action scroll-to`，原因 `unsupported_action` |
| `action.set_value` | `--action set-value`（数值放在 `--expect-json` 对象中），原因 `unsupported_action`、`value_out_of_range` |

只有同时支持 `action.expect` 时，才会列出 `action.ensure`、`action.scroll_to` 和 `action.set_value`。

### `ax-find` 扩展

**`find.identity`：元素字段。** 每个元素均包含以下五个字段：

| 字段 | 类型 | 含义 |
|---|---|---|
| `accessible_id` | string 或 null | AT-SPI 的 `Accessible.AccessibleId`（工具包中开发者指定的 ID）。若该属性缺失或为空，或元素的 `name` 因受终端内容影响而被清空（见「信息脱敏」），则为 null |
| `depth` | number | 相对于遍历根节点的层数。窗口框架的直接子节点为 1 |
| `parent_index` | number 或 null | 同样出现在当前 `elements` 列表中的最近祖先节点的 `index`。若没有列出任何祖先节点，则为 null。遍历根节点本身永远不会列出 |
| `path` | 数字数组 | 从遍历根节点到该元素，各层子节点的位置，每层一个数字（`path.length == depth`）。每个数字是遍历时读取到的该节点在父节点所有子节点中的位置。此信息仅用于布局提示和诊断，不能用来确定元素身份，因为在前面插入同级节点就会改变它 |
| `unique` | bool 或 null | 表示遍历到的其他节点中，没有任何一个同时具备相同的 `role`、`name` 和 `accessible_id`（均按脱敏后实际输出的值精确比较）。统计涵盖遍历时读取的所有节点，包括未列出和因可见区域裁剪被排除的节点。只有指定 `--include-hidden` 时才计入状态非 `showing` 的子树。结果为 `truncated`（无论 `truncated_reason` 为何）或使用 `--root-ref` 指定遍历根节点时，由于未查看窗口的其余部分，此值为 null。如果遍历中有任何节点或子节点列表未能完整读取，也会返回 null，因为可能遗漏相同的元素。具体情况包括无法读取节点属性或 `ChildCount`、按索引读取子节点失败、`GetChildren` 返回的节点数少于 `ChildCount`、子节点引用为 null，或子节点与遍历根节点不在同一条总线上（遍历不会进入该节点） |

`index` 保持原义，表示广度优先搜索（BFS）的访问顺序，遍历根节点为 0。

读取 `name`、`description` 和 `accessible_id` 时，每项最多保留 4 KiB，按字符边界截断后附加 `...`。截断发生在计算 `unique` 和执行 `--expect-json` 比较之前，因此 `ax-find` 输出的截断值与后续 `ax-action` 读取的对应值仍会匹配。

**`find.window_ref`：`--window-ref <ref>`。** `<ref>` 是上一次对同一窗口执行 `ax-find` 时返回的 `window.ref`。桥接程序先按未传此参数时的相同方式匹配应用（先匹配 PID，再匹配应用 ID / WM_CLASS）。随后，当且仅当 `<ref>` 位于该应用的总线上、父节点是该应用的根节点、未处于 `defunct` 状态且处于 `showing` 状态时，才会使用 `<ref>` 指定的窗口，跳过按标题选择窗口的步骤。否则会忽略此参数，按原方式解析窗口（可能返回 `app_not_found` 或 `ambiguous_window`）。其他检查均照常执行，包括匹配应用、检查结果中的 `app.pid` 和 `matched_by`（以及调用方自己对 PID 和 `matched_by` 的检查）、根据桥接程序的窗口矩形判断框架类型。结果新增 `window_ref_used`（bool，仅在传入该参数时出现）。**使用 `--window-ref` 时的几何信息。** 桥接程序提供的矩形描述的是 `--window` 解析到的窗口，可能与引用指向的窗口不同。如果实际使用了引用，桥接程序也提供了窗口标题和矩形，而引用窗口当前的辅助功能标题与该标题不同（比较时合并连续空白、统一各种连接号并忽略大小写），则结果中不会包含由该矩形推算出的屏幕几何信息：返回 `coords: "window_only"`、`frame_class: "unknown"`，省略 `window.rect_screen` 和元素的 `rect_screen`，保留 `rect_window`。唯一的例外是在 X11 上，引用窗口的全局边界与桥接程序的窗口或客户区矩形相差不超过 2 像素，此时可认定为同一窗口。没有提供矩形的桥接程序不受影响。

wlroots-bridge：当 `window_ref_used` 为 true 时，只要应用 ID 与 `--expect-app-id` 匹配，且结果中的 `window.title`（引用窗口当前的辅助功能标题）与 `--window` 解析到的顶层窗口的当前标题一致（比较方法同上），即使标题与 `--expect-title` 不同，也不会返回 `window_changed`。这样既能接受「调用方列出窗口后标题发生了变化」的情况，也能拒绝「此 ID 现在指向同一应用的另一个窗口」的情况。拒绝时返回 `window_changed`，不附带元素数据。没有传入 `--expect-app-id` 时仍按原方式检查标题。gnome-portal-bridge：当 `window_ref_used` 为 true 时，允许 `--title` 不匹配。

**`find.deadline`：`--deadline-ms <n>`。** 缩短单次查找的时间，供轮询使用。`n` 会被限制在 100..=5000 之间。从命令启动开始计时，遍历在 `n` 毫秒后停止（原为 5 秒），整个命令须在 `n + 2000` 毫秒内结束（原为 10 秒），剩余时间用于读取详细信息。遍历因时限而停止时，会返回截至该时刻已读取的内容，并标明 `truncated: true`、`truncated_reason: "deadline"` 和 `unique: null`。与原有的 10 秒时限一样，超过整条命令的时限属于运行时错误（退出码 1）。调用方为进程设置的超时时间须大于 `n + 2000` 毫秒。

**`find.root`：`--root-ref <ref> --scope <scope>`**（两项必须同时提供。只传一项时退出码为 2。与 `ax-action` 一样，若 `<ref>` 或 `<scope>` 字符串无法解析，则属于运行时错误，退出码为 1）。仅遍历窗口中某个元素的下级节点。`<scope>` 来自前一次对此窗口执行 `ax-find` 时返回的 `scope`，`<ref>` 是该结果中某个元素的 `ref`。仍须按原方式传入并解析窗口参数（`--window`，或 gnome 的 `--app-id` / `--title`），然后进行以下检查：

1. 解析得到的窗口必须与 `<scope>` 指定的窗口一致（总线唯一名称、窗口路径和应用 PID 均相同），否则返回不可用原因 `out_of_scope`。
2. 对 `<ref>` 执行与 `ax-action` 操作前相同的检查：总线必须相同，对端 PID 不能改变，元素仍然存在且未处于 `defunct` 状态，否则返回 `stale_element`。沿 Parent 链向上最多 64 步必须能到达作用域指定的窗口，否则返回 `out_of_scope`。如果元素已脱离树（到达该窗口前 Parent 已为 null，例如 GTK 3 销毁控件后仍将其留在总线上），则视为元素已消失，返回 `stale_element`，`ax-action` 也遵循此规则。若链条经过另一个窗口，只有在应用根节点自身的 Parent 为 null 时，才会以 `out_of_scope` 结束。

随后从 `<ref>` 开始遍历（`index` 为 0，`depth` 为 0，`path` 为 []，根节点本身不列出），沿用常规的资源上限和筛选规则。元素只按窗口框架裁剪，不受根节点上方滚动容器的裁剪。敏感标记按与 `ax-action` 完全相同的计算方式从根节点的祖先继承（见「信息脱敏」），因此脱敏结果与遍历整个窗口时一致。结果中的 `scope` 和 `window` 仍属于原窗口，另增 `root_ref`（本次遍历的 `<ref>`）。指定根节点的遍历绝不会返回 `no_tree_exposed`，空列表是有效结果。`unique` 始终为 null。

**`find.skeleton`：`--skeleton`。** 只列出容器，即遍历中至少有一个子节点的所有节点，无论其角色是什么，取代原有的交互元素筛选条件。该参数与 `--role`、`--title-contains` 和 `--all` 互斥（退出码 2）。骨架结果中的每个元素都带有 `child_count`（数字，对应 AT-SPI 的 `ChildCount`，实际遍历读取的子节点可能更少）。可与 `--root-ref`、`--max-depth` 和 `--max-nodes` 一起使用。若未指定 `--skeleton`，则不提供 `child_count`。

上述扩展均不改变资源上限：`--max-nodes` 默认 300，限制在 1..=2000 之间。`--max-depth` 默认 32，限制在 1..=64 之间。未指定 `--deadline-ms` 时，遍历限时 5 秒，命令限时 10 秒。

带有 `find.identity` 的元素示例（各桥接程序特有的 `rect_*` 字段与原先相同）：

```json
{"index": 7, "ref": ":1.42/org/a11y/atspi/accessible/12", "role": "check box", "ax_role": "AXCheckBox",
 "name": "Word wrap", "states": ["checked"], "actions": ["click"],
 "accessible_id": "wrap-toggle", "depth": 3, "parent_index": 4, "path": [0, 2, 1], "unique": true,
 "rect_window": {"x": 12, "y": 80, "width": 120, "height": 24}}
```

### `ax-action` 扩展

**`action.expect`：`--expect-json`。** 传入此参数后，标准输入必须只有一个 UTF-8 JSON 对象，可在前后保留空白，不能包含其他内容。它将替代 `set-text` 原先的纯文本输入。未传入此参数时，标准输入仍按以往方式处理：`set-text` 读取原始文本，其他操作忽略标准输入。

```json
{"expect": {"role": "check box", "name": "Word wrap", "accessible_id": "wrap-toggle"}, "text": "only for set-text", "value": 42.5}
```

- 必须提供 `expect`，并包含全部三个字段：`role`（字符串，按 `ax-find` 输出的 AT-SPI `role` 填写）、`name`（字符串，按原输出填写，没有名称时为 `""`）、`accessible_id`（字符串或 null，与原输出一致）。
- `set-text` 必须提供 `text`（字符串），其他操作不得提供此字段。`set-value` 必须提供 `value`（有限数值），其他操作不得提供此字段。
- 出现未知字段、缺少必需字段、类型不符、UTF-8 或 JSON 无效，或末尾带有多余数据时，命令会在调用任何 D-Bus 接口之前以退出码 2 结束。桥接程序绝不会回显或记录 `text`、`value` 或 `expect`。
- 无论是否使用 `--expect-json`，桥接程序最多从标准输入读取 16 MiB，`set-text` 的原始文本也受此限制。超出上限属于运行时错误（退出码 1），不会发送任何操作。
- 此检查在原有检查（总线相同、PID 未变、元素仍存在且未处于 `defunct` 状态、Parent 链通向作用域指定的窗口）完成后、规划或发送任何操作之前执行。桥接程序读取元素的角色、名称和辅助功能 ID，应用与 `ax-find` 相同的敏感标记规则（终端后代节点按 `name: ""` 和 `accessible_id: null` 比较），逐一精确比较各字段。任何字段不同，都会返回不可用原因 `element_changed` 和 `delivery: "not_sent"`。

`--action set-value` 必须与 `--expect-json` 一同使用，否则退出码为 2。桥接程序一旦列出 `action.expect` 能力，调用方就会在每次操作时发送 `--expect-json`。

**新增的 `--action` 值。** 结果中的 `action` 名称沿用现有 `set_text` 的 snake_case 格式，例如 `ensure_checked`、…、`scroll_to`、`set_value`。

| `--action` | 能力 | 目标 | 实现方式 |
|---|---|---|---|
| `ensure-checked` / `ensure-unchecked` | `action.ensure` | `ensure-checked`：已设置 `checked` 且未设置 `indeterminate`。`ensure-unchecked`：未设置 `checked`，无论是否设置了 `indeterminate`。同时处于 `checked` 和 `indeterminate` 状态的复选框仍会执行操作 | 元素必须可勾选（有 `checkable` 状态，或角色为复选框、单选按钮、开关按钮、复选菜单项或单选菜单项）。调用一次 `DoAction`（方法 `action:<name>`）。针对 `ensure-checked` 优先使用 `check`，针对 `ensure-unchecked` 优先使用 `uncheck`，绝不使用相反的操作。如果没有对应操作，则使用类似点击的操作。对已选中的单选按钮或单选菜单项使用 `ensure-unchecked` 会返回 `unsupported_action` |
| `ensure-expanded` / `ensure-collapsed` | `action.ensure` | 处于 `expanded` 状态 / 处于 `collapsed` 状态（或没有 `expanded` 状态） | 元素必须具有 `expandable` 状态或报告 `expanded` / `collapsed` 状态。可使用 `expand` / `collapse`、GTK 3 的 `expand or contract`、`open` / `close`（不适用于行、单元格、列表项或树项），或 `toggle`（对于开关按钮以外的可勾选元素禁用，以免切换复选框状态）。若无合适操作，可对组合框、普通按钮、开关按钮、菜单或菜单项使用 `click`、`press` 或 `ShowMenu`。普通按钮和开关按钮还可以使用 `activate`，因为 GTK 3 的展开控件只有这一种操作。行、单元格、列表项和树项绝不会回退到 `activate`、`jump`、`open` 等操作，此时返回 `unsupported_action`。方法为 `action:<name>` |
| `ensure-selected` | `action.ensure` | 已设置 `selected` 状态 | 元素必须为 `selectable`。如果父节点有 Selection 接口，则对父节点调用 `Selection.SelectChild`（方法 `select_child`）。桥接程序会先确认父节点在该元素索引位置的子节点仍为此元素，否则返回 `stale_element` 和 `delivery: "not_sent"`。没有该接口时，先尝试 `select` 操作，再尝试 `ensure-expanded` 的按钮备用操作（不适用于行、单元格或列表项、树项） |
| `scroll-to` | `action.scroll_to` | 将元素滚动到可见区域 | 使用 `ANYWHERE` 调用 `Component.ScrollTo`（方法 `scroll_to`）。即使元素已可见也会发送 |
| `set-value` | `action.set_value` | `Value.CurrentValue` 等于请求中的 `value` | 元素必须具有 Value 接口，且不得为 `read_only`。如果请求值小于 `MinimumValue` 或大于 `MaximumValue`，则以 `value_out_of_range` 拒绝，不会将值限制到范围边界，因为调整后的值与请求不符，调用方可自行选择范围内的值。若元素报告 `MinimumValue >= MaximumValue`，则范围视为未知，按原值发送。方法为 `set_current_value` |

- **操作名称**按不区分大小写的方式比较。优先使用能明确表达目标的名称（例如 Chromium 和 Firefox 使用的 `check`、`uncheck`、`select`、`expand` / `open`、`collapse` / `close`），其次才是通用名称。
- **ensure 操作的幂等性。** 桥接程序先读取当前状态。如果已经达到目标状态，就不发送任何操作，返回 `{"ok": true, "already": true, "method": "none", "delivery": "not_sent", "post": {...}}`。每个 ensure 结果都包含 `already`（bool），其他操作均不包含此字段。
- **规划阶段的拒绝。** 如果没有受支持的方式达到目标（元素类型不符、没有合适的操作或接口），则返回不可用原因 `unsupported_action`，不发送操作。对于 Wayland 上弹出列表为原生窗口的 Qt 组合框（在 X11 以外的环境中对 Qt `combo box` 使用 `ensure-expanded` / `ensure-collapsed`），返回不可用原因 `requires_input`，不发送操作，调用方改用指针输入。程序会先检查是否已达到目标状态，再判断是否需要返回 `requires_input`，因此已折叠的此类组合框在请求折叠时会返回 `already: true`。`click` 在所有元素上均保持原有行为。
- **`set-value` 的范围。** 如果无法读取 `MinimumValue` 或 `MaximumValue`，桥接程序会发送该值，并根据回读结果判断是否成功。
- **响应。** 如果调用 `ensure-*`、`scroll-to` 或 `set-value` 收到 D-Bus 错误响应，且元素仍存在（如应用不支持 `ScrollTo`，或拒绝写入），返回 `ok: false`、`delivery: "sent"`，并附上通用 `error` 文本，绝不包含应用自身的消息或字段值。如果错误响应后元素已消失，返回 `stale_element` 和 `delivery: "sent_unverified"`。如果未及时收到响应（包括连接本身 2 秒的方法调用超时）、传输错误或响应类型不符，返回 `ok: null`、`method: "dispatched"` 和 `delivery: "sent_unverified"`，省略 `post`。
- **回读。** 发出 `ensure-*` 或 `set-value` 操作并收到响应后，桥接程序会轮询读取状态，最多等待 1.5 秒（GTK 3 会在响应后通过空闲处理函数执行操作）。回读结果表明目标已达成时，验证通过。对于 `set-value`，判断条件为 `|read - requested| <= max(MinimumIncrement / 2, 1e-9 * max(1, |requested|))`。验证通过则返回 `ok: true` 和 `delivery: "sent"`。如果工具包已响应，但回读结果未达到目标或无法读取，则返回 `ok: null`、`delivery: "sent_unverified"`、实际使用的 `method` 和说明回读情况的 `error`。错误信息中绝不会包含需脱敏的元素或终端元素的值。用于验证的回读只在内部进行，信息脱敏规则仅约束最终输出。

**`post` 的新增字段。** `post` 保留 `focused`、`checked`（原始 `checked` 位，即使设置了 `indeterminate` 也一样）、`value`（字符串，与 `ax-find` 输出的预览一致。对具有 Value 接口的元素，使用数值的十进制字符串）和 `value_redacted`。新增 `expanded`（bool，元素为 `expandable` 或报告 `expanded` / `collapsed` 时出现）和 `selected`（bool，元素为 `selectable` 时出现）。这两个字段都随 `action.ensure` 提供，在具备该能力的桥接程序中，所有操作的 `post` 都会按上述条件提供它们。

### 操作发送状态（`action.expect`）

只要桥接程序列出 `action.expect`，每个 `ax-action` 输出均携带 `delivery`，无论是否传入 `--expect-json`，正常结果和不可用结果均适用：

| `delivery` | 含义 |
|---|---|
| `not_sent` | 没有执行任何可能改变应用状态的调用（`DoAction`、`GrabFocus`、`SetTextContents`、`DeleteText`、`InsertText`、`SelectChild`、`ScrollTo` 或写入 `CurrentValue`）。可以安全重试 |
| `sent_unverified` | 已发出此类调用，但桥接程序无法判断应用是否执行。可能是未及时收到响应、元素在调用期间或之后消失，或 `ensure-*`、`set-value` 的回读结果无法确认目标状态。请勿盲目重复操作 |
| `sent` | 已发出此类调用且工具包已响应。对于 `ensure-*` 和 `set-value`，还会通过回读确认目标状态。工具包的响应仍可能是拒绝（`ok: false`） |

与 `ok` 的对应关系：

- `ok: true` 对应 `sent`，当 `already` 为 true 时则对应 `not_sent`。
- `ok: false` 对应 `sent`。这包括工具包返回 false、`set_text` 失败且已回滚，或 `ensure-*` / `scroll-to` / `set-value` 调用收到 D-Bus 错误响应但元素仍存在。
- `ok: null` 对应 `sent_unverified`。未及时收到响应时，沿用原来的 `method: "dispatched"`。如果 `ensure-*` / `set-value` 的回读结果无法确认目标状态，则返回实际使用的方法。
- `ax-action` 的所有不可用结果都对应 `not_sent`。唯一例外是调用发出后元素消失所导致的 `stale_element`，此时对应 `sent_unverified`。
- 退出码 2 表示未发送任何操作。退出码 1 表示运行时错误（包括超过 8 秒的命令时限），不返回 JSON，调用方按 `sent_unverified` 处理。

对于不支持 `action.expect` 的桥接程序，调用方自行推断发送状态：不可用原因 `stale_element` 对应 `sent_unverified`，其他不可用原因对应 `not_sent`，`ok: null` 对应 `sent_unverified`，其余情况对应 `sent`。

### 新增的不可用原因

| 原因 | 命令 | 含义 | `delivery` |
|---|---|---|---|
| `element_changed` | `ax-action` | 引用处元素的 `role`、`name` 或 `accessible_id` 已与 `--expect-json` 中的内容不符 | `not_sent` |
| `unsupported_action` | `ax-action` | 此元素没有支持 `ensure-*`、`scroll-to` 或 `set-value` 的操作方式 | `not_sent` |
| `requires_input` | `ax-action` | 达成目标需要指针或键盘输入（Wayland 上 Qt 组合框的原生弹出窗口） | `not_sent` |
| `value_out_of_range` | `ax-action` | `set-value` 请求的数值超出了元素允许的范围，附带 `range: {"min": <number>, "max": <number>}` | `not_sent` |

在 `ax-find` 中使用 `--root-ref` 时，沿用 `out_of_scope` 和 `stale_element`。以上所有原因均附带 `hint`。

```json
{"ok": true, "action": "ensure_checked", "method": "action:toggle", "already": false, "delivery": "sent", "post": {"focused": false, "checked": true}}
{"unavailable": "element_changed", "hint": "The element at this ref is no longer the one that was listed; list the window again.", "delivery": "not_sent"}
```

### 信息脱敏

`ax-find` 的脱敏规则适用于所有新增字段和命令。执行 `ax-action`（包括 `--expect-json` 比较和 `post`）或用 `--root-ref` 指定根节点遍历时，元素会按遍历本身的规则继承祖先节点直至窗口的敏感标记。角色为 `password text` 或 `terminal` 的祖先，或标有敏感信息的可编辑字段，都会使后代节点继承敏感标记，以最外层的标记为准。判断字段是否敏感时，会检查其名称、说明以及通过 AT-SPI 的 `labelled-by` 关系关联的标签名称。如果向上查找到达窗口前读取 Parent 或节点属性失败，一律按最严格的终端敏感标记处理，绝不视为没有敏感标记。角色为 `password text` 的元素、标有敏感信息的可编辑字段和这些元素的所有后代都不会暴露值：`ax-find` 中不提供 `value`，任何操作（包括 `set-text`、`set-value` 和 `ensure-*`）之后也不提供 `post.value`，改为返回 `value_redacted: true`。`terminal` 元素只暴露名称，不暴露值。其后代不暴露值，`name` 设为 `""`，`accessible_id` 设为 null。这些规则同样适用于 `ax-find`、`--expect-json` 比较和 `unique` 判断。`error` 文本绝不引用字段值，也绝不会回显或记录从标准输入读取的文本、值或预期信息。

## 可选功能：停止操作监听器（`abort-watch`）

x11-bridge、wlroots-bridge 和 kwin-portal-bridge 提供长期运行的 `abort-watch` 子命令，用于报告用户实际按下 Escape 的事件，供可选的[按 Escape 停止电脑操控](cu-escape-abort.md)开关使用。这是一项可选的增量扩展。应用启动监听器前不会先询问 `doctor`。若桥接程序不支持此命令，会返回用法错误，应用将其视为「无法启用监听」。各桥接程序共用 [`cu-abort-watch`](https://github.com/patrickjaja/cu-abort-watch) crate 实现此功能，该项目也提供完整的协议说明。

- 标准输出每行一个 JSON 对象。就绪时输出 `{"event":"ready","mechanism":"xi2|sway|hyprland|kglobalaccel","syntheticSafe":<bool>}`，每次按键输出 `{"event":"abort"}`，另有 `{"event":"ack","cmd":"suspend"|"resume"}` 和 `{"event":"error","message":...}`。`syntheticSafe: true` 表示模型注入的 Escape 绝不会产生 `abort` 事件。
- 标准输入每行一条命令，支持 `suspend`（停止报告和拦截 Escape）和 `resume`。
- 退出码：标准输入到达 EOF、收到 SIGTERM/SIGINT/SIGHUP 或父进程结束时返回 0（`CLAUDE_CU_PARENT_PID` 指定要监视的进程）。运行时失败会先输出一行 `error`，再以退出码 1 结束。启用监听失败时，先输出一行 `error`，再以退出码 2 结束，不遗留任何绑定。
- 退出时不会遗留任何绑定。若多个用户配置共享同一绑定，下次第一个取得绑定的持有者会负责修复它。
- `doctor.abortWatch` 说明该桥接程序在当前会话中能否监听以及采用何种监听方式。

## 快速写作辅助程序（`quick-write`）：GNOME 上的剪贴板

`<bridge> quick-write` 是长期运行的命令。标准输入每行一个 JSON 请求（`{"id","op",...}`），标准输出每行一个响应（`{"id","ok":true,"result":{...}}` 或 `{"id","ok":false,"error":"<sentence>"}`），也会输出不带 `id` 的事件（`{"ev":...}`）。在 GNOME 上，没有键盘焦点的程序只能通过门户会话访问剪贴板。门户会话可能响应缓慢或崩溃，锁屏时也会结束，因此 gnome-portal-bridge 在这种环境下有专门的处理规则。wlroots-bridge 和 kwin-portal-bridge 均不支持 `wait` 和 `deferred`，Claude Desktop Next 不会向它们发送 `wait`。

下文的「恢复」指插入文字后还原用户原先的剪贴板内容。「查询」指 `clip-read`、`clip-read-text` 和 `clip-has`。

1. **哪些操作算作恢复。** 带有 `wait` 且不含 `ClaudePastedText` 标记的 `clip-write`，以及所有 `clip-clear` 操作，都算作恢复。带有该标记时，`wait` 只表示时限。普通复制请求不附带 `wait`，未能及时完成时会报错，应用会使用备用方案。
2. **恢复的响应。** `{}` 表示已完成，或用户已复制了更新的内容，无需恢复。`{"deferred": true}` 表示辅助程序保留了数据，稍后会写入。两者都视为成功。
3. **恢复可能被拒绝。** 原因包括尚未取得权限、GNOME 拒绝或已忘记授权、数据有误、快速写作未激活、桌面未及时响应等。最后一种情况仍有可能稍后写入数据。无论响应中给出什么说明，应用都会以相同方式处理失败。
4. 每个 `clip-*` 请求都可以附带 **`wait`**（毫秒），默认为 2000，实际使用范围为 800 至 30000。响应会在期限结束前约 400 毫秒返回。
5. **待恢复的数据仍在保留期间**，查询返回保留的数据。有两种例外：用户已复制了更新的内容时，查询会返回新内容并丢弃保留的数据。在一次插入过程中，从带有标记的写入开始到对应的恢复为止，查询会返回正在插入的文本。因此客户端在为下一次插入保存剪贴板之前，会先检查标记，并且每次都必须在写入后的 10 秒内发送恢复请求。超过这一时限且会话已结束时，写入的文本将视为有意留在剪贴板上。此时查询会将该文本作为用户的剪贴板内容返回，并丢弃保留的数据。
6. **查询可能失败。** 原因有多种，其中之一是 `GNOME does not say what is on the clipboard`。这种情况绝不能视为剪贴板为空，检查密码标记时也不能视为没有标记。如果 `clip-read` 响应中含有 `"incomplete": true` 且没有条目，同样不能视为空。收到此类响应后，应用绝不会用空内容恢复剪贴板。插入前若 `clip-has` 失败，应用会拒绝插入，将文本保留在卡片上或复制到剪贴板。如果只有 `clip-read` 失败或没有返回任何内容，则继续插入，但不还原剪贴板，面板会说明这一点。
7. 如果同一次插入中没有先执行带有标记的写入，或该写入失败，**`paste`** 将被拒绝。
8. **在恢复过程中请求 `paste`** 时，最多等待 2 秒就会拒绝（`"pasted": false`），不会按下任何键。应用会将文本保留在卡片上。
9. **`{"ev":"error","msg":"The clipboard from before the last text could not be put back."}`** 表示辅助程序已用尽自身的重试次数。只要辅助程序仍在运行，就会保留数据。此事件可能重复发出，也可能与 `deferred` 一起发出，或在程序结束时因最后一次重试失败而发出。数据恢复后不会另发通知。应用会记录此事件，并在快速写作面板中将其显示为最近一次问题。
10. **门户在处理用户数据时崩溃三次后**，`caps.paste` 变为 `failed`，`caps.clipboard` 变为 `false`，`caps.setup` 中会列出 `gnome-allow-paste` 步骤。应用会保留已设置的长按键，因为下次长按就能让状态恢复为 `ready`。只有辅助程序此前已达到过 `ready` 状态时才会如此。如果首次得到的就是 `failed`，表示未能向用户请求授权，此时快速写作将保持关闭，直到执行了该步骤。恢复就绪后，该步骤会从列表中消失，应用只会发送辅助程序列出的步骤。此后最长 10 分钟内，每次恢复都会返回 `deferred`，听写文本会留在剪贴板上。超过这段时间后，下一次剪贴板请求会将用户数据写回。届时门户可能再次崩溃，重新进入 `failed` 状态。在该步骤仍列于列表中时执行它，可立即结束这一状态。
11. **请求的等待顺序。** 恢复期间仍会响应 `probe`、`focus` 和 `read-window`。但它们需要等到 `paste`（2 秒）或查询（最长为其 `wait` 时限）完成后才能执行。`clip-*` 和 `paste` 依次执行。只要 `paste` 或带有 `wait` 的请求尚未完成，应用就不会把其他请求超时算作辅助程序的故障。
12. **上一个 `clip-*` 请求收到响应后，才会发送下一个。** 应用使用同一个队列管理这类请求。
13. **结束进程。** 在收到 `deactivate`、`quit`、标准输入关闭或 SIGTERM 后，若恢复已推迟、尚未得到响应，或 GNOME 尚未读取要恢复的数据，进程最多约需 5.5 秒才能结束。其他情况下，结束所需时间远少于 1 秒。如果恢复请求已发送但尚未收到完成确认，或完成时间距今不足 10 秒，应用会等待 6 秒后发送信号，否则等待 2 秒。再过 1 秒发送 SIGKILL。SIGKILL 会导致数据丢失。恢复被推迟或未收到响应时，`deactivate` 本身也可能在恢复请求发出后最多 6 秒才到达。

## 可选功能：发光浮层（`overlay`）

桥接程序可以在对应的合成器中绘制 Claude 的「Claude 正在使用你的电脑」发光边框和光标。这是一项可选的增量扩展，不改变接口约定 v1。wlroots-bridge、kwin-portal-bridge 和 gnome-portal-bridge 均通过共享的 [`cu-overlay`](https://github.com/patrickjaja/cu-overlay) crate 实现此功能，该项目也提供完整的协议说明。wlroots-bridge 和 kwin-portal-bridge 使用其中的 wlr-layer-shell 后端。由于 Mutter 不支持 layer-shell，gnome-portal-bridge 使用 x11 后端（允许点击穿透的 override-redirect XWayland 窗口，`ready.backend` 为 `"x11"`）。

- `doctor` 通过 `capabilities.overlay: true` 宣告支持此功能。wlroots-bridge 和 gnome-portal-bridge 还会提供 `overlay_alpha_modifier` 和 `overlay_fractional_scale`，kwin-portal-bridge 除这两项外还提供 `session_overlay_opt_out`。Claude Desktop Next 仅在缓存的 `doctor` 响应中读到 `overlay` 为 `true` 时才会启动浮层，缺失该字段表示不支持浮层。
- `<bridge> overlay` 为长期运行的命令，标准输入和标准输出每行一个 JSON 对象，标准输出不得含有其他内容。协议版本为 1，所有坐标均为合成器的全局逻辑坐标（与 `screens` 使用同一坐标空间）：
  - 标准输出：就绪时输出一次 `{"event":"ready","protocol":1,"backend","alphaModifier","fractionalScale","badge":true|false,"captureScopes":["all","cursor"],"outputs":[{name,x,y,width,height,scale}]}`，每当布局改变时输出 `{"event":"outputs","outputs":[...]}`。其他事件包括 `{"event":"shown","output","scale"}`、`{"event":"hidden"}`、`{"event":"ack","id"}` 和 `{"event":"error","message","fatal"}`。
  - 标准输入：`{"cmd":"show","output","look":"glow"|"rim","badge","badgeText","reducedMotion","arrow":{x,y}|null}`（浮层已显示时，再次请求显示会原地更新或移动浮层。指定未知输出会引发致命错误。`badge: true` 会短暂显示「Claude 正在使用你的电脑」胶囊形提示牌，先居中，再滑到右上角，共 6 秒。启用 `reducedMotion` 时不显示该动画。可以用 `badgeText` 替换文字。每次带 `badge: true` 的显示命令都会重新开始播放，不带此项的显示命令会清除正在播放的提示牌。因此客户端只在每次开始显示时发送一次，且仅当 `ready.badge` 为 `true` 时发送。提示牌显示期间，客户端使用 `all` 范围截图）、`{"cmd":"move","output"}`（未知输出为非致命错误）、`{"cmd":"glide","frames":[[x,y,deg,lift],...],"frameMs"}`（frameMs 为 1..1000，默认 16，最多 4096 帧）、`{"cmd":"jump","x","y"}`、`{"cmd":"press","x","y"}`、`{"cmd":"look","look"}`、`{"cmd":"hide"}`、`{"cmd":"capture","phase":"hide"|"restore","id","scope":"all"|"cursor"}`（默认范围 `all` 使所有元素透明，`cursor` 只使箭头和按下时的圆环透明，边框和提示牌仍显示。浮层通过 `ready.captureScopes` 宣告支持的范围。合成器处理完每条命令后，浮层会用相应 `id` 确认。隐藏后 3 秒会自动恢复）。
  - 退出码：标准输入到达 EOF 或父进程（`CLAUDE_CU_PARENT_PID`）结束时为 0。无法运行时（无显示器、既无 layer-shell 也无运行合成管理器的 XWayland，或 `show` 指定了未知输出）会先输出致命 `error`，随后以退出码 2 结束。与合成器断开连接或标准输出丢失时为 1。
  - 在 x11 后端，`ready.outputs[].scale` 表示 X 绘图比例（未启用 Mutter 的 `xwayland-native-scaling` 时为 1），与显示器缩放比例的含义不同。输出名称为 `screens` 报告的接口名称，几何信息使用 `screens` 的布局坐标空间。`capture` 隐藏请求发出 50 至 64 毫秒后会收到确认（更新不透明度、一次 X 往返通信，再给 Mutter 留出 50 毫秒重绘）。恢复请求会立即得到确认。
- 外观：在所有后端上，两种 `look` 值都会绘制与上游当前样式相同的发光边框，即沿输出边缘显示静态的 4 像素边框，颜色为 rgb(198,97,63)，没有脉动或模糊效果。`look: "rim"` 还会绘制箭头和按下时的圆环（`glide`、`jump`、`press`），`look: "glow"` 则只显示边框。
- 浮层表面允许点击穿透（输入区域为空，不接受键盘焦点），归浮层进程所有。进程一旦退出，这些表面就会被移除。
- 仅 kwin-portal-bridge：屏幕共享会话守护进程还会自行绘制发光边框。`doctor` 报告 `capabilities.session_overlay_opt_out: true` 表示，在环境中设置 `KWIN_PORTAL_BRIDGE_SESSION_OVERLAY=0` 后执行 `session-start` 就不会启动该边框（此时 `set-overlay-display` 仍返回成功，但不执行操作）。在 KDE Plasma Wayland 上，仅当 `doctor` 同时报告 `overlay` 和 `session_overlay_opt_out` 时，Claude Desktop Next 才会使用浮层。每次获取电脑操控锁时，都会在该锁对应的 `session-start` 之前做一次决定，然后向持锁期间的每次 `session-start` 传入该变量。缺少任一字段时则不传入，保留桥接程序自身的边框（开启发光边框开关时也一样）。开关关闭时，只要报告了 `session_overlay_opt_out`，就会传入该变量。桥接程序会为浮层表面设置 KWin 的 `excludeFromCapture`，因此它们绝不会出现在截图中，Claude Desktop Next 也不会向它发送 `capture` 命令。
- Claude Desktop Next 直接从应用主进程启动浮层，不经 Shell 或包装程序。该主进程也负责运行桥接程序的截图命令。只有浮层表面属于桥接程序的父进程或该父进程的直接子进程时，wlroots-bridge 的截图遮罩才会透过该图层。对于 wlroots-bridge，每次截图或局部放大时，如果边框中显示箭头，应用就会发送范围为 `cursor` 的 `capture`、`hide` 请求（仅在 `captureScopes` 列出此能力时）。提示牌显示期间使用 `all` 范围，其他情况下绝不会隐藏全部内容。应用最多等待 50 毫秒接收确认，随后截图，再发送 `restore`，即使截图失败或被取消也会恢复。对于 gnome-portal-bridge（`ready.backend` 为 `"x11"`），XWayland 窗口会出现在每一帧 ScreenCast 画面中，无法排除。因此每次放大都会发送范围为 `all` 的 `hide` 请求（无论外观如何，都会隐藏边框、箭头、圆环和提示牌），最多等待 150 毫秒接收确认。如果捕获持续超过 2 秒，就会再次发送 `hide`，重置浮层的 3 秒自动恢复计时，持续到发出 `restore` 为止。每次持有电脑操控锁只使用一个浮层进程，在持锁期间首次显示边框时启动。释放锁时发送 `hide` 并关闭标准输入，1 秒后发送 SIGTERM，再过 1 秒发送 SIGKILL。每次持锁期间只允许重新启动浮层一次，之后须等到下次获取锁。

## 旧版桥接程序

如果桥接程序的 `doctor` 返回退出码 2 或缺少 `contract` 字段，则视为接口约定版本 0。调用方会回退到针对各桥接程序的原有处理方式。若 `forget-session` 返回退出码 2，说明该桥接程序无法重置授权，启动器会说明情况并提示用户更新。
