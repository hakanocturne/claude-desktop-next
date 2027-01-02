# 补丁会改变什么

[文档目录](../README.md) · [English](../en/patch-behavior.md) · [隐私与数据传输](privacy.md)

按官方 Linux 20.10192.1 核对，覆盖 Next 当前源码。对照 Extra 的 `59d84736` 和 Next 首版的 `10535d83`，两版和当前工作树使用同一组 80 个补丁文件。文件名相同，内部实现和载入的 JS 可以不同。文中 P1 指首版之后的本地开发改动，尚待实包验收。

## 想尽量保留原版体验

使用 claude.ai 订阅时，保持「Code 会话指令」为空。即使添加了第三方服务商，默认以 Claude 新建的本地 Code 会话也会直连。若要从订阅模型切换到第三方模型，先在「扩展 → 模型」关闭直连，再开启新会话。切换前请留意已有上下文会随请求发给所选服务商。

| 关心的行为 | 实际作用范围 | 关闭后 |
|---|---|---|
| [Code 会话指令](../../js/extra_settings_main.js) | 非空内容写入新 Code 会话的系统提示词。不会把这段设置写到普通 Chat。 | 清空后不再向新会话追加。已有会话保留原上下文。 |
| [自定义模型](../../js/custom_models_main.js) | 默认关闭。启用后，只有以自定义模型启动或明确选择混合路由的新进程走转发器。追加说明、注册子智能体分别由 `announce` 和各模型的 `agent` 控制。 | 两者默认关闭。关闭总开关不改动已有进程的连接，重启会话后恢复原路由。 |
| [请求转换](../../js/custom_models_gateway.js) | 兼容服务可调整消息分块、工具定义、工具选择、思考参数和联网搜索。Anthropic API 密钥预设也有单独转换。混用后切回订阅模型时可能需要替换外部工具 ID 和上条消息 ID。 | 未接入转发器的会话不经过这条转换路径。默认模型、历史消息和子请求要分开判断。 |
| [电脑操控](../../patches/linux/fix_computer_use_linux.nim) | 保留上游的文件系统说明、示例和平台参数。Linux 仍需说明实际授权、截图范围、文件管理器和输入限制。 | 关闭无障碍读取移除附加工具。停止虚拟桌面后仍拒绝操控，需手动切回本机。 |
| [Auto-fix](../../js/autofix_merge_ready.js) 和 [合并后评论](../../js/autofix_post_merge.js) | 两种通知共用一个开关。通知会作为消息进入关联会话，包含处理说明。 | 关闭停止后续通知，已经发出的消息仍在会话中。 |
| [Jira](../../js/jira_tracker_send.js) | 用户确认后，工单字段和模板组成新 Code 会话的首条消息。 | 停用入口不会删除已有的会话或工单。 |

上表中的请求转换属于自定义模型补丁。按主要影响统计，直接改动模型输入的有 3 个补丁，能发新消息的有 3 个。这里没有把模型名称校验、按键发送已排队的用户消息、工具授权或日志记录混入这两个数字。

## 默认行为与例外

- **权限和功能开关**。保留 Linux 的 Code 和电脑操控能力声明、浏览器发现及必要的 Wayland 桥接。应用授权和操控时的屏幕边缘提示默认开启。关闭询问会扩大操控范围。

- **桌面集成**。集成式标题栏沿用 Next 现有选择，可切回原生标题栏。GNOME 优先使用官方快速写作，其他合成器仍需核对按键捕获和输入支持。主题库快捷键、持续清除窗口提醒、强制启用蓝牙外设均改为按需开启。
- **升级已有配置**。没有指定的 `customModels.directClaude` 按开启处理，`announce` 和每个模型的 `agent` 按关闭处理。明确填写的值和 `agent` 对象保留，详见[自定义模型](custom-models.md)。
- **启动时已经决定的行为**。切换主题、窗口外观、索引、历史加载或模型配置时，正在运行的窗口、工作进程和既有会话不一定同步改变。快捷输入、快速写作长按键和自定义快捷键是三条不同路径。
- **P1 的改动**。启动和二次启动日志省略参数值。文件索引和历史读取只接收各自的专用参数，不再额外复制主进程的实时环境。更新与诊断增加手动检查和下载。虚拟桌面增加独立显示器、暂停及交接，未给模型增加控制桌面的指令。停止后必须明确切回本机，宿主的无障碍控件树不向虚拟桌面开放。
- **P2 的改动**。可选择[一次性 KVM 来宾](kvm-desktop.md)，默认断网，不会接管 Cowork 任务。隐藏窗口会停止查看器截图，重复画面仅确认帧编号。重新交还后仍需要新的模型截图。
- **P3 的改动**。在[数据与存储](storage.md)窗口管理数据盘、快照、CLI 版本和配置备份。持久化和自动清理默认关闭。文件传输需要从本地查看器发起，保留原有电脑操控工具和授权流程。
- **会话数据盘**。选择「每个会话」后，Next 根据本地 Code 请求的会话标识检查电脑操控权限。普通聊天、其他会话和无会话标识的调用不能使用该桌面。没有增加工具或提示词。
- **补丁外的范围**。[启动器](../../scripts/claude-desktop-launcher.sh)还负责配置目录、平台、图形后端、密钥环及启动参数。[构建脚本](../../scripts/build-patched-tarball.sh)处理语言资源、桥接程序和随包模块。仅关掉社区开关无法获得与官方包逐字节相同的行为。

## 原版行为保护的边界

这是一套维护约定，当前没有额外的总开关。每个功能在最接近自身的入口做选择，避免全局拦截用户消息。

1. **功能关闭**时，保留官方模型请求、工具清单、授权和原有网络路径。平台适配需要改变默认行为的，在下表单列。禁止为了“兼容”静默开启外部服务。
2. **功能开启**时，让用户分得清添加指令、注册子代理、切换请求目的地和发送新消息。首次设置、已有配置迁移和已有会话分别处理。现有选择不能被静默重置。
3. **环境说明**应符合实际执行位置。不能仅凭 Linux 平台就断定会话与宿主共享文件系统。
4. **后续验证**用同一版本、同一任务和独立配置对照开关前后。先用合成请求比较消息、系统提示词、工具结构和目标服务，再核对已运行进程的撤销时机。只保留差异类型及数量，不采集真实请求正文或凭据。

## 逐项清单

每行按主要影响归类。**默认**表示无需额外选择即注册或改变行为，**按需**表示需用户开启或填写配置，**条件**表示由桌面环境、会话状态或操作触发。界面和进程间接口可能常驻，不代表功能正在运行。表中的开关、事件和组件名称用来定位源码，不能都当作设置键。

### 社区功能（27）

| 补丁 | 影响 | 生效 | 具体行为 | 设置或入口 |
|---|---|---|---|---|
| [`add_feature_allow_non_anthropic_models`](../../patches/community/add_feature_allow_non_anthropic_models.nim) | 模型选择 | 按需 | 第三方部署放宽模型名称检查。仍要通过组织和版本限制。重启后更新列表。 | `allowNonAnthropicModels` |
| [`add_feature_allow_non_anthropic_models_ion`](../../patches/community/add_feature_allow_non_anthropic_models_ion.nim) | 模型选择 | 按需 | 让第三方设置向导接受同一批名称。只影响本地设置页的验证。 | `allowNonAnthropicModels` |
| [`add_feature_allow_non_anthropic_models_schemas`](../../patches/community/add_feature_allow_non_anthropic_models_schemas.nim) | 模型选择 | 按需 | 使托管配置解析和模型档位校验与列表一致。不会添加转发器。 | `allowNonAnthropicModels` |
| [`add_feature_auto_archive_grace`](../../patches/community/add_feature_auto_archive_grace.nim) | 会话 | 按需 | 官方 PR 自动归档已开启且延迟大于零时才推迟归档。设为零即沿用官方时机。 | `autoArchiveMergeDelayMinutes` |
| [`add_feature_auto_archive_grace_ion`](../../patches/community/add_feature_auto_archive_grace_ion.nim) | 界面 | 按需 | 在随包网页显示剩余时间和保留会话入口。没有待归档会话时不显示。 | `autoArchiveMergeDelayMinutes` |
| [`add_feature_auto_archive_grace_web`](../../patches/community/add_feature_auto_archive_grace_web.nim) | 界面 | 按需 | 在订阅账号的在线界面显示同一提示。网页结构变化会影响显示。 | `autoArchiveMergeDelayMinutes` |
| [`add_feature_autofix_author`](../../patches/community/add_feature_autofix_author.nim) | 权限 | 按需 | 按主机和登录名扩展 PR 归属判断。留空只认当前 gh 用户，列表本身不会启动 Auto-fix。 | `autoFixTrustedAuthors` |
| [`add_feature_autofix_merge_ready`](../../patches/community/add_feature_autofix_merge_ready.nim) | 会话消息 | 按需 | 向原 Auto-fix 会话发送可合并通知和等待指示，并补发批量回合的完成事件。不能据此合并。 | `autoFixMergeReady` |
| [`add_feature_autofix_post_merge`](../../patches/community/add_feature_autofix_post_merge.nim) | 会话消息 | 按需 | 同一开关还会把符合条件的合并后评论和处理说明发给原会话。关闭不撤回已发送内容。 | `autoFixMergeReady` |
| [`add_feature_code_session_instructions`](../../patches/community/add_feature_code_session_instructions.nim) | 模型输入 | 按需 | 非空时把文字追加到新 Code 会话的系统提示词，位于组织指令之前。已有会话和侧边对话不走此入口。 | `codeSessionInstructions` |
| [`add_feature_cu_escape_abort`](../../patches/community/add_feature_cu_escape_abort.nim) | 桌面 | 按需 | 在支持的桌面监听 Esc 以中断操控。关闭后保留官方停止方式。niri 用单独的停止快捷键。 | `computerUseEscapeAbort` |
| [`add_feature_custom_models`](../../patches/community/add_feature_custom_models.nim) | 模型输入 | 按需 | 配置并启用后可改变本地 Code 的模型目录、转发路径、子代理、系统提示词和工具格式。已启动进程可能保留原路由。 | `customModels.enabled` |
| [`add_feature_custom_shortcuts`](../../patches/community/add_feature_custom_shortcuts.nim) | 桌面 | 按需 | 用户绑定的快捷键可触发朗读、语音、发送队列消息或停止操作。快速写作的长按键另行配置。 | `customShortcuts` |
| [`add_feature_dev_tools_toggle`](../../patches/community/add_feature_dev_tools_toggle.nim) | 桌面 | 按需 | 写入官方开发者设置。快捷键实时生效，菜单需重启，组织策略仍适用。 | `allowDevTools` |
| [`add_feature_files_quick_open`](../../patches/community/add_feature_files_quick_open.nim) | 会话 | 按需 | 开启 Ctrl+P。页面会读取开关。共用的进程启动点只为文件索引或会话读取传入专用参数，详见下文。 | `filesQuickOpen` |
| [`add_feature_files_quick_open_bridge`](../../patches/community/add_feature_files_quick_open_bridge.nim) | 界面 | 默认 | 预加载时注册固定的查询和设置接口。注册接口不会启用快捷键。 | `filesQuickOpen` |
| [`add_feature_files_quick_open_worker`](../../patches/community/add_feature_files_quick_open_worker.nim) | 会话 | 按需 | 下次启动文件索引时启用空格分词。文件筛选和输入框的 @ 选择器共用该索引，关闭后原查询透传。 | `filesQuickOpen` |
| [`add_feature_github_alerts`](../../patches/community/add_feature_github_alerts.nim) | 界面 | 按需 | 把特定引用渲染成提示框，图标另有开关。保留原消息文本。 | `githubAlerts` |
| [`add_feature_jira_tracker`](../../patches/community/add_feature_jira_tracker.nim) | 会话消息 | 按需 | 开启后连接指定 Jira 站点。确认发送时，用工单模板创建新 Code 会话的第一条消息。 | `jiraTracker` |
| [`add_feature_session_start_always_allow`](../../patches/community/add_feature_session_start_always_allow.nim) | 权限 | 按需 | 为 start_session 增加可记住授权的本机对话框。关闭会清除已记住的授权，恢复原审批卡。 | `sessionStartAlwaysAllow` |
| [`add_feature_sidebar_sessions`](../../patches/community/add_feature_sidebar_sessions.nim) | 界面 | 按需 | 添加会话列表入口，不重写历史记录。 | `sidebarSessions` |
| [`add_feature_system_info`](../../patches/community/add_feature_system_info.nim) | 界面 | 按需 | 本地 Code 侧栏展示 CPU、磁盘、内存和温度。关闭时采样接口拒绝请求。 | `systemInfo` |
| [`add_feature_theme_picker`](../../patches/community/add_feature_theme_picker.nim) | 桌面 | 按需 | 选中后由主题库使用 Ctrl+Shift+T。默认保留官方重新打开会话的快捷键。 | `themePicker` |
| [`add_feature_transcript_limits`](../../patches/community/add_feature_transcript_limits.nim) | 会话 | 按需 | 提高历史读取和缓存上限，重启生效。不会扩大模型的上下文窗口。 | `transcriptLimits` |
| [`add_feature_transcript_limits_worker`](../../patches/community/add_feature_transcript_limits_worker.nim) | 会话 | 按需 | 仅把四个字节上限传给 heavy-work。关闭、参数缺失或格式错误时，使用官方默认值。 | `transcriptLimits` |
| [`add_feature_window_controls`](../../patches/community/add_feature_window_controls.nim) | 桌面 | 按需 | 重启时选择原生或无边框窗口。启动参数和环境变量也会影响选择，原生标题栏优先。 | `nativeTitlebar / noWindowControls` |
| [`add_feature_window_transparency`](../../patches/community/add_feature_window_transparency.nim) | 界面 | 按需 | 主窗口和弹出窗口使用透明背景。开关需重启，已启用的窗口可实时调整透明度。 | `windowTransparency` |

### 核心（12）

| 补丁 | 影响 | 生效 | 具体行为 | 设置或入口 |
|---|---|---|---|---|
| [`add_feature_about_extra`](../../patches/core/add_feature_about_extra.nim) | 界面 | 默认 | 关于窗口显示 Next 的版本、项目和发布地址。点击项目链接时才打开外部网页。 | — |
| [`add_feature_custom_themes`](../../patches/core/add_feature_custom_themes.nim) | 界面 | 默认 | 注册主题、配置迁移和文件监听。未选主题时仍可单独应用背景和输入框外观。 | `activeTheme / activeBackdrop` |
| [`add_feature_extra_settings`](../../patches/core/add_feature_extra_settings.nim) | 权限 | 默认 | 嵌入扩展设置与本机操作接口。第三方部署中的组织指令沿用官方机制。P1 增加诊断、更新和虚拟桌面管理。 | — |
| [`add_feature_extra_settings_bridge`](../../patches/core/add_feature_extra_settings_bridge.nim) | 权限 | 默认 | 为设置页提供固定的预加载方法。主进程另行检查调用来源、输入和需确认的操作。 | — |
| [`add_growthbook_overrides`](../../patches/core/add_growthbook_overrides.nim) | 功能可用性 | 默认 | 合并本地开关。未手动启用时，Hardware Buddy 保留服务端结果。 | `growthbookOverrides`, `CLAUDE_ENABLE_HARDWARE_BUDDY` |
| [`add_tool_path_resolver`](../../patches/core/add_tool_path_resolver.nim) | 桌面 | 默认 | 区分启动桌面应用的路径和查找系统工具的可信目录。实际使用哪个工具由各调用点决定。 | `PATH` |
| [`fix_profile_app_identity`](../../patches/core/fix_profile_app_identity.nim) | 桌面 | 条件 | 为具备桌面入口的命名配置设置独立窗口标识，影响任务栏分组。 | `CLAUDE_PROFILE` |
| [`fix_profile_os_entry_points`](../../patches/core/fix_profile_os_entry_points.nim) | 会话 | 条件 | 命名配置单独保存桌面入口的账号、组织和开关，避免覆盖默认配置。 | `CLAUDE_PROFILE` |
| [`fix_profile_tray_identity`](../../patches/core/fix_profile_tray_identity.nim) | 界面 | 条件 | 托盘提示和菜单标明所属配置。 | `CLAUDE_PROFILE` |
| [`fix_profile_url_routing`](../../patches/core/fix_profile_url_routing.nim) | 会话 | 条件 | 发起登录时写入临时标记，供启动器把回调送回发起登录的配置。 | `claude://` |
| [`fix_profile_window_title`](../../patches/core/fix_profile_window_title.nim) | 界面 | 条件 | 给命名配置的主窗口和弹出窗口标题加后缀，不改会话名。 | `CLAUDE_PROFILE` |
| [`fix_quick_entry_cli_toggle`](../../patches/core/fix_quick_entry_cli_toggle.nim) | 桌面 | 条件 | 接收启动器转交的快捷输入、主题重载和快捷键动作。只消费已知命令。 | `--toggle / --reload-theme / --trigger-shortcut` |

### Linux 兼容性（41）

| 补丁 | 影响 | 生效 | 具体行为 | 设置或入口 |
|---|---|---|---|---|
| [`enable_local_agent_mode`](../../patches/linux/enable_local_agent_mode.nim) | 功能可用性 | 默认 | 仅覆盖 `louderPenguin`、`computerUse`、`computerUseRollout` 并调整 Code 初始偏好。Cowork、插件和虚拟机能力保留官方判定。 | — |
| [`fix_app_quit`](../../patches/linux/fix_app_quit.nim) | 桌面 | 条件 | 退出事件后进程仍滞留三秒才触发结束兜底。 | `quit` |
| [`fix_artifact_apps_linux`](../../patches/linux/fix_artifact_apps_linux.nim) | 桌面 | 条件 | 为 Artifact 应用生成桌面入口时指向当前启动器，并保留命名配置。 | `CLAUDE_LAUNCHER` |
| [`fix_browser_tools_linux`](../../patches/linux/fix_browser_tools_linux.nim) | 功能可用性 | 默认 | 为原生消息主机和扩展发现增加 Chromium、Brave、Vivaldi、Opera，并补上 Linux 打开开发者工具的路径。 | `Claude in Chrome` |
| [`fix_builtin_mcp_browser_env`](../../patches/linux/fix_builtin_mcp_browser_env.nim) | 权限 | 默认 | 向共用启动环境增加桌面会话变量。影响内置和用户配置的标准输入输出 MCP，范围超过登录流程。 | `stdio MCP` |
| [`fix_builtin_mcp_open_url_handler`](../../patches/linux/fix_builtin_mcp_open_url_handler.nim) | 权限 | 条件 | 主进程接收内置连接器的打开链接请求并交给系统浏览器，校验 HTTPS。 | `Microsoft 365` |
| [`fix_computer_use_linux`](../../patches/linux/fix_computer_use_linux.nim) | 模型输入 | 默认 | 适配 Linux 授权、输入和截图。虚拟桌面接管沿用原工具调用，侧面板的本地查看器不改变模型预览的过滤规则。 | `computerUse*` |
| [`fix_cowork_device_icon_web`](../../patches/linux/fix_cowork_device_icon_web.nim) | 界面 | 条件 | 在已登录的网页显示设备连接状态和本地详情入口，不注册设备密钥。 | `claude.ai` |
| [`fix_cowork_firmware_paths_linux`](../../patches/linux/fix_cowork_firmware_paths_linux.nim) | 功能可用性 | 条件 | 扩展虚拟机组件查找路径。缺少依赖时仍报告不可用。 | `QEMU / OVMF / virtiofsd` |
| [`fix_cowork_font`](../../patches/linux/fix_cowork_font.nim) | 界面 | 条件 | 加载 Cowork 页面时应用用户选择的聊天字体。 | `Cowork` |
| [`fix_cowork_install_hint_linux`](../../patches/linux/fix_cowork_install_hint_linux.nim) | 界面 | 条件 | 组件缺失时按发行版显示安装提示，不执行安装。 | `Cowork` |
| [`fix_dictation_waveform_wayland`](../../patches/linux/fix_dictation_waveform_wayland.nim) | 界面 | 条件 | 修正原生 Wayland 上听写波形的画布渲染，不改变录音内容。 | `Wayland` |
| [`fix_dock_bounce`](../../patches/linux/fix_dock_bounce.nim) | 桌面 | 按需 | 按需抑制任务栏反复闪烁。默认保留窗口提醒和原来的焦点行为。 | `CLAUDE_SUPPRESS_WINDOW_ATTENTION` |
| [`fix_host_tool_paths_linux`](../../patches/linux/fix_host_tool_paths_linux.nim) | 桌面 | 条件 | 默认位置不存在时为 busctl、secret-tool、kwallet-query 查找备用路径。 | `PATH` |
| [`fix_keep_awake_linux`](../../patches/linux/fix_keep_awake_linux.nim) | 桌面 | 条件 | 原版请求保持唤醒时补充 logind 空闲抑制，随原请求结束。 | `Keep computer awake` |
| [`fix_marketplace_linux`](../../patches/linux/fix_marketplace_linux.nim) | 界面 | 条件 | 插件列表把主目录下登记为项目范围的个人插件归入用户范围。 | `plugin scope` |
| [`fix_native_frame`](../../patches/linux/fix_native_frame.nim) | 桌面 | 默认 | 默认使用集成标题栏，也可选择原生或无边框窗口。 | `nativeTitlebar / noWindowControls` |
| [`fix_office365_mcp_open_url`](../../patches/linux/fix_office365_mcp_open_url.nim) | 权限 | 条件 | 由连接器把 OAuth 打开浏览器动作交给父进程，独立运行时保留原路径。 | `Microsoft 365` |
| [`fix_open_external_tool_path`](../../patches/linux/fix_open_external_tool_path.nim) | 桌面 | 条件 | 在系统工具目录缺失于默认路径时，为外部链接和单点登录寻找打开程序。 | `xdg-open` |
| [`fix_open_in_editor_linux`](../../patches/linux/fix_open_in_editor_linux.nim) | 桌面 | 条件 | 查询 Linux 协议处理程序并处理取图标失败，让本地 Code 打开外部编辑器。 | `Open in editor` |
| [`fix_popout_menus_wayland`](../../patches/linux/fix_popout_menus_wayland.nim) | 界面 | 条件 | 为可见但失焦的弹出窗口恢复菜单刷新。 | `Wayland` |
| [`fix_process_argv_renderer`](../../patches/linux/fix_process_argv_renderer.nim) | 界面 | 默认 | 向网页的受限 process 对象提供空的 argv，避免 Dispatch 渲染报错。不会暴露真实启动参数。 | `mainView` |
| [`fix_quick_entry_app_id`](../../patches/linux/fix_quick_entry_app_id.nim) | 桌面 | 条件 | 仅在创建快捷输入窗口时更换应用标识，便于窗口规则单独匹配。 | `Quick Entry` |
| [`fix_quick_entry_kde_portal_rebind`](../../patches/linux/fix_quick_entry_kde_portal_rebind.nim) | 桌面 | 条件 | KDE 门户未恢复快捷输入绑定时，通过另一门户会话重新绑定。 | `KDE Plasma` |
| [`fix_quick_entry_position`](../../patches/linux/fix_quick_entry_position.nim) | 桌面 | 条件 | 按指针所在显示器定位快捷输入窗口并调整聚焦顺序。 | `Quick Entry` |
| [`fix_quick_entry_wayland_blur_guard`](../../patches/linux/fix_quick_entry_wayland_blur_guard.nim) | 桌面 | 条件 | 忽略快捷输入窗口首次获得焦点前的伪失焦。 | `Wayland` |
| [`fix_quick_write_hud_host`](../../patches/linux/fix_quick_write_hud_host.nim) | 桌面 | 条件 | 本包的快速写作在独立进程中显示听写条，以保留原应用的输入焦点。 | `GNOME Wayland` |
| [`fix_quick_write_settings_icon`](../../patches/linux/fix_quick_write_settings_icon.nim) | 界面 | 条件 | 在官方快速写作设置旁显示扩展入口，提供按键配置、检查和版本选择。 | `Wayland` |
| [`fix_quick_write_wayland`](../../patches/linux/fix_quick_write_wayland.nim) | 桌面 | 条件 | 在符合条件的桌面适配长按、剪贴板和输入。语音识别沿用官方服务。X11 沿用上游实现。 | `quickWriteRoute` |
| [`fix_renderer_clean_exit_reload`](../../patches/linux/fix_renderer_clean_exit_reload.nim) | 桌面 | 条件 | 仅当正常的无响应处理未能结束卡住的渲染进程时，提供强制结束兜底。 | `renderer hang` |
| [`fix_renderer_gone_suppressed_log`](../../patches/linux/fix_renderer_gone_suppressed_log.nim) | 日志 | 条件 | 记录官方处理器忽略的渲染进程退出事件。 | `renderer exit` |
| [`fix_second_instance_diag`](../../patches/linux/fix_second_instance_diag.nim) | 日志 | 条件 | 记录再次启动后的窗口状态和激活令牌是否存在。P1 移除原始参数、工作目录和附加数据。 | `second-instance` |
| [`fix_sensitive_dirs_linux`](../../patches/linux/fix_sensitive_dirs_linux.nim) | 权限 | 默认 | 扩充受保护的挂载目录，覆盖 Linux 密钥环、证书库和自动启动目录。 | `Cowork` |
| [`fix_startup_settings`](../../patches/linux/fix_startup_settings.nim) | 桌面 | 条件 | 按配置生成自启动入口，恢复会话时结合自启动设置决定是否隐藏主窗口。 | `--startup` |
| [`fix_tray_icon_theme`](../../patches/linux/fix_tray_icon_theme.nim) | 界面 | 默认 | 托盘跟随主题刷新。始终使用白色图标单独选择，默认关闭。 | `trayIconAlwaysWhite` |
| [`fix_tray_left_click`](../../patches/linux/fix_tray_left_click.nim) | 桌面 | 条件 | 左键激活托盘时根据焦点显示或隐藏主窗口。 | `tray` |
| [`fix_tray_less_desktops`](../../patches/linux/fix_tray_less_desktops.nim) | 桌面 | 条件 | 没有可用托盘宿主时避免隐藏启动后无法唤回窗口。 | `Wayland` |
| [`fix_update_check_own_releases`](../../patches/linux/fix_update_check_own_releases.nim) | 网络 | 默认 | 按 Desktop 原检查时机查询 Next 的 GitHub 版本和打包修订号。可关闭自动查询，仍能手动检查。 | `disableAutoUpdates`, `CLAUDE_NEXT_DISABLE_UPDATE_CHECK` |
| [`fix_updater_state_linux`](../../patches/linux/fix_updater_state_linux.nim) | 界面 | 默认 | 补齐更新器空闲状态的版本字段，避免设置页因缺值报错。 | `updater` |
| [`fix_utility_process_kill`](../../patches/linux/fix_utility_process_kill.nim) | 桌面 | 条件 | 辅助进程未按时退出时，第二次结束请求使用强制信号。 | `utilityProcess` |
| [`fix_window_bounds`](../../patches/linux/fix_window_bounds.nim) | 桌面 | 条件 | 窗口尺寸变化时重算内容区域，并在隐藏快捷输入前处理焦点。 | `BrowserWindow` |
