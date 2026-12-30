# 自动修复通知：PR 已可合并

[文档目录](../README.md) · [English](../en/autofix-merge-ready.md)

在 Linux 上，应用的「**自动修复**」会定期检查已开启该功能的 PR。GitHub 确认 PR 可以合并后，应用可以唤醒对应的 Code 会话。

## 开启通知

打开「设置 → 扩展 → 社区功能 → **自动修复通知（可合并的 PR 和合并后评论）**」。开关默认关闭，下次自动修复扫描即生效，无需重启。设置保存在 `<userData>/claude-desktop-extra.json` 的 `autoFixMergeReady` 项。手动维护的 `claude-desktop-extra.jsonc` 中若有同名布尔值，应用会优先读取它并锁定开关。

同一开关还管理合并后的评论通知。合并后 7 天内，仓库所有者、成员、协作者和机器人发表的新评论会作为引用转发到 Code 会话。这部分由单独的补丁 `add_feature_autofix_post_merge.nim` 处理，有独立的读取逻辑和投递记录。详见[合并后评论通知](autofix-post-merge.md)。

只有 PR 自身开启了「**自动修复**」才会发送通知。仅关联会话的 PR 不会收到通知。补丁复用现有的扫描机制，无需额外的定时器、CLI 轮询或自动合并操作。

`<ci-monitor-event>` 要求会话报告 PR 已可合并，然后等待用户决定。消息本身不授予合并、开启自动合并、部署或修改仓库的权限。即使另行获得授权，执行前也要重新核对 HEAD 和 GitHub 当前的规则。

## 判断条件

应用通过已认证且带速率限制的 `GhRestClient.graphqlWithErrors` 查询 GraphQL。连续两轮实际执行检查的自动修复扫描必须读到相同的 PR 头提交和基准提交 ID，且两次结果都满足以下条件。

- `state: OPEN`、`isDraft: false`，头提交和基准提交 SHA 有效。
- `mergeable: MERGEABLE` 且 `mergeStateStatus: CLEAN`。后者是 GitHub 对合并状态的综合判断，仅消除文本冲突还不够。
- `reviewDecision: APPROVED`，或 GitHub 没有给出必需的审查结论时明确返回 `null`。
- `isMergeQueueEnabled: false`。仓库启用合并队列时，应用不判断能否直接合并。
- 最后一次提交的 OID 与 PR 的头提交相同。检查汇总必须明确为 null（没有检查），或完整返回且状态为 `SUCCESS`。每个 CheckRun 都应为 `COMPLETED/SUCCESS`，只有 `isRequired(pullRequestNumber)` 明确为 `false` 才接受 `COMPLETED/SKIPPED`。所有 StatusContext 必须为 `SUCCESS`。

GitHub 根据分支保护和规则计算合并状态与审查结论。通知包含读取到的两个 SHA，反映当时的 GitHub 判断。应用没有独立的规则引擎，无法据此推断所有合并方式都可用。权限、基准分支和规则随后也可能变化。

遇到 `UNKNOWN`、字段缺失、GraphQL 部分错误、认证或网络故障、速率限制，或上下文超过首批 100 条需要翻页时，均视为无法确认。两次读取之间出现这些情况，需要重新开始确认。状态为 `BLOCKED`、`BEHIND`、`DIRTY`、`UNSTABLE`，PR 还是草稿、已关闭或已合并，审查尚未完成，或检查处于等待、失败、取消、中立状态时，都不会通知，即使检查是可选的。

跳过的检查若为必需项，或无法确认是否必需，也会阻止通知。只有明确标为非必需的跳过项（例如 fork 测试 PR 上的 CodeRabbit），且 GitHub 汇总结果同时为 `CLEAN` 和 `SUCCESS`，才可通过。汇总检查被取消时，即使没有必需检查也不能通过。空列表或缺失列表不用于推断检查要求。

扫描会先按原有逻辑处理失败、冲突和评论，再在独立的 try/catch 中检查合并条件。异常不会传回扫描流程，也不会影响其他 PR 的唤醒。检查复用已选中的 PR、会话和 `sendMessage` 发送流程（`origin: auto-continuation`、`initiator: ci-monitor`）。CLI 达到并发上限时推迟到下次扫描。网络读取后会再次核对持久化的关联信息和内存中的 PR 记录，避免向已解除关联、禁用或归档的目标发通知。

## 开销

应用获得焦点时，自动修复每 60 秒扫描一次，其他时候每 5 分钟一次。

- **每个已开启自动修复的 PR 每轮读取一次 GitHub GraphQL**。第二次确认放在下一轮扫描。
- **已通知的 PR 至多每 10 分钟读一次**，用于发现新的头提交或状态回退。读到新提交后，下一轮再确认。
- **应用判定额度不足时跳过读取**。GitHub 报告该主机的 GraphQL 额度较低或仍在限流期内时，使用与刷新 PR 行相同的 `readBudgets` / `graphqlBudgetLow` 检查。若后续版本缺少这项检查，也会跳过读取。因额度跳过的扫描会保留第一次观察结果，已发起的读取若返回未知状态或错误则清空该结果。
- **投递失败后逐步延长重试间隔**。与自动修复原有的唤醒机制相同，依次等待 1、3、7、15 轮扫描。
- **每条通知消耗一轮模型调用**。投递记录只在内容变化时重写。

## 投递和持久化

`<userData>/autofix-merge-ready.json` 以原子替换方式写入，权限为 0600。命名配置和第三方配置各自保存，记录主机、仓库、PR、头提交 SHA 和投递元数据，不含凭据或 GitHub 评论正文。诊断日志位于 `claude-patches.log`，前缀为 `[merge-ready]`。

- 以规范化后的主机、仓库和 PR 作为唯一标识。即使归属会话改变，也按头提交及观察到的可合并状态变化区分先后多次通知。
- 出现新头提交，或明确观察到不可合并后又恢复为可合并时，允许再次通知。读取失败或状态未知不会重新触发已投递的通知。
- 只有 `sendMessage` 返回 `delivered: true` 才能登记投递。抛出异常或未送达时，按上述间隔重试。
- 排队中的消息要等到已有的 `turnCompleted` 回调才能确认。一次模型调用处理多条排队消息时，官方只为第一条发送完成事件。开启开关后，补丁也会为同批已回显、仍在缓冲区且未撤回的其他用户消息发送完成事件，排在后面的通知也能得到确认。重复扫描不会重复入队。匹配 UUID 的 `sendsDroppedUnsent` 会让通知可以重试，即使丢弃发生在 `sendMessage` 返回之前。若原因是 `cancelled`（用户删除了队列中的通知或按下停止），则视为用户已忽略，不再为该头提交发送通知。
- 若唤醒消息还在队列中等待，PR 已不满足合并条件或 HEAD 发生变化，补丁会请求队列撤回该消息。已经发出的模型调用无法撤回，因此消息明确要求再次验证。
- 重启后，已完成、已直接接收或用户已忽略的通知会被跳过。引擎重启后仍在队列中的 UUID 会保留，队列里已找不到且尚未确认的通知则重试。这里采用**至少一次**的投递语义。消息被接受后、写入记录或确认完成前发生崩溃，可能导致通知重复。应用的消息存储和投递记录没有共享事务，若为消除这个时间窗口而在接收前标记已送达，就可能丢失事件。
- 记录损坏或不可读时，当前进程停用此辅助功能并保留历史。发送前写入失败会阻止发送。官方的自动修复继续工作。

## 上游定位与验证

已对照上游 **4.16336.0** 检查。补丁包装 `AutoFixEngine.checkSession`，保留原方法和返回结果，在 `handleTurnCompleted` 和 `handleSendsDroppedUnsent` 前加入独立处理异常的回调，后者还传递丢弃原因。批量完成回执由开关控制，插入官方为正常轮次发出 `turnCompleted` 的位置，位于原有的健康状态、查询和接管检查之后。四个位置都必须恰好匹配一次。重复执行时核对开关判断、try/catch 和辅助逻辑的完整注入结果。补丁不固定压缩后的变量名。测试覆盖含 `$` 的标识符，并拒绝缺失、重复、不完整或旧结构的注入结果。

上游变化后需重新核对 `engine.diffState`、`sessionManager.githubPr.config.getSession`、`githubPr.ghRest.graphqlWithErrors`、`githubPr.readBudgets` / `githubPr.graphqlBudgetLow`、`hasLiveQuery`、`cliGovernor.isAtCap`、`isSendParked`、`withdrawParkedSend`，以及 `sendMessage` 的 `delivered/queued` 回执、完成和丢弃事件、丢弃原因 `cancelled`。测试脚本 `scripts/tests/community/test-autofix-merge-ready.mjs` 和检查批量回执的 `test-autofix-batch-receipts.mjs` 覆盖辅助模块的状态变化、开销规则、编译后的包装逻辑及设置开关。`tmp/` 中有原版解包文件时也会使用。Electron 的实际投递需要另行验证。
