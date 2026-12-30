# PR 合并或关闭后延迟自动归档

[文档目录](../README.md) · [English](../en/auto-archive-grace.md)

**适用于 Linux，已在上游 4.23118.0 验证。** 在「设置 → 扩展 → 社区功能 → **PR 合并或关闭后延迟自动归档**」里，可以让 Code 会话在关联的 PR 合并或关闭后继续留在侧边栏一段时间，方便查看结果。

## 设置延迟

可选「**立即**」（默认）、**5 分钟、15 分钟、30 分钟、1 小时**。「**自定义分钟数**」接受 **1 到 10,080** 之间的整数，最长一周。主进程也会校验，输入无效时不会保存。选择「立即」时沿用官方行为，跳过延迟相关的读写和等待。

是否自动归档，仍由官方的全局偏好和各会话的单独设置决定。延迟同时适用于已合并和直接关闭的 PR。单独的「归档不活跃的会话」规则继续生效。若满足该规则的条件，会话即使还在宽限期内也可能归档。

延迟保存在当前配置的 `claude-desktop-extra.json` 中，键名为 `autoArchiveMergeDelayMinutes`。选择「立即」会删除该键。`claude-desktop-extra.jsonc` 中若有 0 至 10,080 的整数值，应用优先使用它并锁定此项。其他值会被忽略，设置项旁会显示警告。修改从下一轮扫描开始生效。

## 何时归档

- 从官方归档扫描首次确认 PR 已合并或关闭时开始计时。GitHub 记录的合并或关闭时间不参与计算。因此，重启后才发现的合并也有完整的宽限期。
- 官方客户端每 5 分钟扫描一次，部分会话事件也会触发扫描。宽限期结束后，下次扫描才会归档，所以实际归档可能再晚 5 分钟。
- 宽限期内，扫描会提前跳过这个会话，省略 PR 状态查询、重新读取上次显示已关闭的 PR、查询尚未记录的 PR、分配本轮 GitHub 请求额度和检查 Git 工作树。宽限期结束后恢复所有检查，包括当前轮次是否仍在运行、会话是否置顶或正在显示、是否等待输入、是否有活跃的旁支会话、未保存的工作，以及工作树是否安全。唯一的例外是尚未确认的关闭事件。每轮都先读取 GitHub 确认关闭，确认后再应用延迟。
- 调整延迟时从原来的起点重新计算。缩短后可能在下一轮扫描时就具备归档条件，延长后则继续等待。选择「立即」会在下一轮扫描时清除所有待处理的宽限期。
- 如果确认 PR 已重新打开、该会话的自动归档被关闭、会话被手动归档或删除，或会话关联的 PR 发生变化，本次延迟就会取消。之后再次合并或关闭时重新计时。
- 只有明确的结果才会终止计时。PR 读取失败、找不到 PR 或关闭状态无法确认时，宽限期及其开始时间都会保留。

## 查看剩余时间和保留会话

延迟由主进程管理，两种模式下的 Code 标签页都能显示剩余时间和保留按钮。3P 模式（已设置 `inferenceProvider`）将两者编译进随包提供的 Code 界面（ion-dist）。1P 模式使用 claude.ai 的远程页面，由一段页面脚本在官方元素旁添加相同的内容。

延迟大于零、会话开启了 PR 自动归档且 PR 已合并或关闭时，原有暂缓归档提示下方会多出一行，显示剩余时间（例如「about 12 min left」）、将在下次扫描时开始计时（尚未记录开始时间），或延迟已结束。原有提示照常显示。新增的一行只说明 PR 延迟，最终归档时间还取决于官方扫描、安全检查和独立的不活跃规则。这一行位于官方的实时播报区域之外，以分钟计，每 30 秒刷新一次。更改延迟或会话设置后，下次刷新就能看到变化。

右侧会话栏（「环境」和「更改」所在的列）会在「更改」卡片的 PR 列表下方显示「**保留此会话**」（Keep this session），3P 模式下按钮位于整栏底部。点击后只关闭当前会话的「**合并或关闭时自动归档**」，与在 PR 菜单里修改的是同一项持久设置。自动修复、全局默认值、其他会话和不活跃规则各自独立。

选择「立即」或关闭当前会话的 PR 自动归档时，使用官方界面。3P 渲染进程只在提示或侧栏出现时查询一次主进程，不启动定时器。1P 页面读取一次设置后即返回。在「设置 → 扩展」里修改延迟，已打开的 claude.ai 页面无需重载即可生效。云端会话始终使用官方界面。

### 1P 模式的运行时检查

桌面包不含 claude.ai 的实时页面结构。1P 模式只在 Code 路由（`/epitaxy`）下随页面变化检查定位条件。官方的暂缓归档提示是一个 `role="status"` 元素，React 组件带有 `{hold, sessionRef}` 属性。侧栏是一个 `aside`，组件带有 `{session, pullRequests, outputsSession}`。脚本只处理 `sessionRef.type === "local"` 的会话。

任一定位条件失效时，页面在 `claude.ai-web.log` 中写入一条 `[archive-grace-ui] <key>: ...`，保留官方界面。日志键、预期的页面结构和 DevTools 检查方法（包括用模拟状态渲染的调试钩子）见 [baseline/AUTO_ARCHIVE_GRACE_WEB_ANCHORS.md](../../baseline/AUTO_ARCHIVE_GRACE_WEB_ANCHORS.md)。保留按钮使用固定的 `cdb-archive-grace:keep` 通道。主进程检查发送方来源和会话 ID，再调用官方会话管理器的设置方法保存会话并通知界面。`claude-patches.log` 会记录 `[archive-grace] <id>: kept`。

## 状态和异常处理

配置目录里的 `cdb-auto-archive-grace.json` 保存每个待处理的宽限期，记录开始时间和会话关联的 PR（服务商、主机、仓库、PR 编号）。文件以 0600 权限原子写入。重启后沿用原来的起点，应用关闭期间也计时。

已设置延迟但无法读写此文件时，应用会保留已合并或关闭 PR 的会话，避免提前归档。原因见 `claude-patches.log` 里带 `[archive-grace]` 的行。即使文件损坏，也可以选择「立即」恢复官方行为。

## 实现

- [`add_feature_auto_archive_grace.nim`](../../patches/community/add_feature_auto_archive_grace.nim) 包装 `AutoArchiveEngine`。每轮扫描只读取一次延迟，结束后核对状态记录。在官方执行归档前的 GitHub 和 git 检查之前，先检查已确认的 MERGED/CLOSED 结果。已知结果仍在宽限期内时跳过 PR 查询。对尚未确认的关闭事件，在官方确认后检查。钩子把非终态结果传给辅助模块，在官方确认重新打开的路径上取消宽限期。每个定位条件都必须恰好匹配一次，重复执行时逐处验证注入结果。
- [`auto_archive_grace.js`](../../js/auto_archive_grace.js) 维护每份配置的状态记录，本身不发网络请求，也不启动定时器。
- [`add_feature_auto_archive_grace_web.nim`](../../patches/community/add_feature_auto_archive_grace_web.nim) 将 [`auto_archive_grace_web_main.js`](../../js/auto_archive_grace_web_main.js) 注入主进程，在每次加载 claude.ai 页面时运行 [`auto_archive_grace_web_page.js`](../../js/auto_archive_grace_web_page.js)（1P）。页面使用扩展设置桥（`autoArchiveGraceRead`、`autoArchiveGraceKeep`）。保留通道调用 `auto_archive_grace.js` 在归档引擎上定义的钩子。重复执行时，当前版本的完整注入内容必须恰好出现一次。
- [`add_feature_auto_archive_grace_ion.nim`](../../patches/community/add_feature_auto_archive_grace_ion.nim) 将 [`auto_archive_grace_ui.js`](../../js/auto_archive_grace_ui.js) 注入两个 ion-dist 代码块，包装原有的暂缓归档提示和会话栏。从上游代码解析 React 和 JSX，通过两个代码块共用的 vendor 导入建立映射。每处必须恰好匹配一次，重复执行时还原原始代码并要求重新生成的结果完全相同。
- [`test-auto-archive-grace.mjs`](../../scripts/tests/community/test-auto-archive-grace.mjs) 覆盖状态记录、无法确认时的处理、重新打开、重启、异常，以及在模拟上游结构上测试编译后的注入代码（包括宽限期内和结束后的执行路径）。还会验证幂等性、设置 IPC、渲染进程补丁（有原始解包目录时也测真实 ion-dist 代码块）、延迟关闭、开启及保留会话时的渲染辅助逻辑。1P 部分检查注入及执行位置（也会使用原始 `index.js`）、基于官方提示和侧栏结构搭建的简化 DOM 中的页面脚本（延迟关闭、两种提示结构、保留、定位失效、调试钩子），以及保留通道。[`test-extra-settings-dom.mjs`](../../scripts/tests/core/test-extra-settings-dom.mjs) 覆盖对应设置项、预设、自定义输入和锁定状态。
