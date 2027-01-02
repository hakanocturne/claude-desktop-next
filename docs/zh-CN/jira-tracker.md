# Jira 工单跟踪

[文档目录](../README.md) · [English](../en/jira-tracker.md)

在「设置 → 扩展 → 社区功能 → Code」里打开「**Jira 工单**」。默认关闭，切换后立即生效。点击主窗口 Code 标签页侧边栏的 **Jira**，或在任意标签页按 <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>J</kbd>，就能在内容区域打开 Jira Cloud 工单页，查看列表和详情、修改状态，或选择「**发送给代理**」。如果在「**编辑侧边栏**」中取消了固定，可以从「**更多**」里打开。仅支持 Jira Cloud（`*.atlassian.net`），不支持 Jira Server 和 Data Center。

对应补丁为 [`add_feature_jira_tracker.nim`](../../patches/community/add_feature_jira_tracker.nim)，页面定位依据见 [baseline/JIRA_TRACKER_ANCHORS.md](../../baseline/JIRA_TRACKER_ANCHORS.md)。

## 设置

1. 在 [Atlassian 账号页面](https://id.atlassian.com/manage-profile/security/api-tokens)创建 API 令牌。经典令牌拥有与 Jira 账号相同的权限。使用限定范围的令牌时，`read:jira-work`、`read:jira-user` 和 `write:jira-work` 这组权限已在 2026-11-12 验证可用，最小权限组合尚未确认。

   看板和待办分组、看板列以及移动工单调用 Jira Software 的 Agile API。这些接口没有经典权限范围，限定范围的令牌还需下表列出的细粒度权限。缺少时 Jira 会返回 401「Unauthorized; scope does not match」。列表会改为按状态分组并提示一次，看板则用项目的工作流状态作列（通过 `read:jira-work` 读取）。经典令牌不受影响。可在诊断日志的 `[cdb-jira] groups: agile unavailable` 或 `board: configuration unavailable` 行查看 Jira 返回的原因。详见 [Atlassian 权限范围列表](https://developer.atlassian.com/cloud/jira/platform/scopes-for-oauth-2-3LO-and-forge-apps/)。

   | 功能 | 接口 | 细粒度权限 |
   |---|---|---|
   | 查找看板 | `GET /rest/agile/1.0/board?projectKeyOrId=` | `read:board-scope:jira-software`、`read:project:jira`（2026-11-12 对比有、无该权限的令牌后推断） |
   | 看板和待办分组 | `GET /rest/agile/1.0/board/{id}/backlog` | `read:board-scope:jira-software`、`read:issue-details:jira` |
   | 看板列 | `GET /rest/agile/1.0/board/{id}/configuration` | `read:board-scope.admin:jira-software` |
   | 活跃冲刺（Scrum） | `GET /rest/agile/1.0/board/{id}/sprint` | `read:sprint:jira-software`（未验证） |
   | 移至待办 | `POST /rest/agile/1.0/backlog/{boardId}/issue` | `write:board-scope:jira-software` |
   | 移至看板（团队管理或 Kanban） | `POST /rest/agile/1.0/board/{id}/issue` | `write:board-scope:jira-software` |
   | 移至看板（Scrum） | `POST /rest/agile/1.0/sprint/{id}/issue` | `write:sprint:jira-software`（未验证） |

   权限依据为 [Jira Software 看板 API 文档](https://developer.atlassian.com/cloud/jira/software/rest/api-group-board/)和上面的权限列表。2026-11-12 的测试中，缺少 `read:issue-details:jira` 和 `read:board-scope.admin:jira-software` 的令牌能查找看板，但读取待办和看板配置时收到 401。
2. 开启「**Jira 工单**」，点击旁边的「**配置**」。首次开启时会自动打开配置窗口。填写站点、Atlassian 邮箱和令牌。粘贴看板或工单链接时，应用会提取 `https://<name>.atlassian.net`。点击「**保存更改**」。再次打开「**配置**」，点击「**测试连接**」。

   「API 令牌」旁的 **i** 会按上表的功能分组列出所需权限。悬停或聚焦即可查看，点击可保持展开，方便复制权限名。「**测试连接**」先验证邮箱和令牌并显示令牌类型。经典令牌走站点地址，限定范围的令牌走 `api.atlassian.com`。随后逐项调用接口，最多发出 4 个请求，Scrum 看板最多 5 个。测试内容包括工单搜索、看板与待办（查找看板并读取页面上次选择项目的待办，如无记录则用搜索结果中的第一个项目）、看板列配置，以及 Scrum 看板的活跃冲刺。

   每项会显示 OK、Not checked 及原因，或列出可能缺少的权限和仍可使用的功能。Jira 的 401 不说明具体权限，应用根据接口表推断。测试只读，日志只记录请求方法、路径和状态。
3. 令牌经过系统密钥环加密后保存在当前配置中。没有 GNOME Keyring 或 KWallet 时，设置项会提示并拒绝保存。
4. 修改站点会清除已保存的令牌。可以将令牌和新站点一起保存，也可以之后重新填写。保存后会有提示。

令牌输入框位于设置页，页面由 claude.ai 提供。和「自定义模型」里的密钥一样，输入期间 claude.ai 同源脚本能看到内容。保存后输入框会清空，已保存的令牌不会回传给任何页面。

## 请求如何发送到 Jira

- 先用邮箱和令牌通过 Basic 认证访问你的站点。若站点返回 401（使用限定范围令牌时），应用会在不带凭据的情况下访问 `<site>/_edge/tenant_info` 读取云 ID，然后改用 `https://api.atlassian.com/ex/jira/<cloudId>`。应用会记住成功的路径。后续遇到 401 时重新探测一次，修改站点、邮箱或令牌会清空记录。
- 只访问你的站点和 `api.atlassian.com`，拒绝重定向。读取附件时带上 `?redirect=false`，仍然重定向的附件会显示为文件标签。最多同时处理 4 个请求，每个超时为 15 秒。遇到 429 时按 `Retry-After` 等待，最多 30 秒，然后重试一次。

## 工单页

- **工单列表**。默认显示「分配给我且未完成」，也可选「我报告且未完成」、按项目筛选、输入 JQL（最多 2,000 个字符），或使用命名查询（保存在本机）。「**排序**」可按更新时间（默认）、优先级、创建时间或工单编号排列，每份配置分别记忆。每页 50 条，可点击「**加载更多**」和「**刷新**」。页面重新获得焦点时，数据超过 60 秒就会刷新。新搜索会取代仍在加载的旧搜索，旧搜索迟到的响应会被丢弃，加载中切换标签页也不会显示上一页的工单。
- **列表行**。第二行显示编号、类型、彩色优先级图标和经办人。「**分配给我**」下省略经办人。列表、子任务行、卡片和详情中的状态标签按 Jira 状态类别着色，名称前有一个圆点。待办（To Do）为空心，进行中（In Progress）和已完成（Done）为实心。列表和详情中，最近 7 天显示相对时间（如「3h ago」），更早的显示月日（如「Oct 13」），跨年时带年份。悬停可查看完整日期和时间。
- **子任务**。有子任务的工单旁会显示展开箭头和「N subtasks · M done」。Jira 将状态归为 Done 的子任务在列表和详情中都会置底、淡化。点击箭头，或在选中该行时按左右方向键，可以展开或收起下方的紧凑子任务行。每次搜索只读取一次子任务的经办人、优先级和日期。父工单也在当前页时，子任务只出现在父工单下方。各分区、看板和「**Backlog N**」只统计顶层工单。还有更多页可加载时，只计算已加载的行数，并加上「+」，例如「23+」。详情中的子任务列在描述之后。
- **详情**。点击工单可查看描述、附件和最近五条评论，使用「**在 Jira 中打开**」、状态菜单和「**发送给代理**」。链接通过浏览器打开，只接受 https 和 mailto。详情卡片隐藏空字段，点击「**父工单**」打开上级工单。窄面板中，标题下依次是操作按钮、折叠的「**详情**」卡片和描述。在窄面板中展开详情只对本次会话有效，宽布局的偏好单独保存。
- **附件**。主进程确认文件属于当前打开的工单后，才会使用凭据下载并将文件字节交给页面。令牌始终留在主进程。PNG、JPEG、GIF、WebP 在 10 MB 以内可直接显示，MP4、WebM 在 50 MB 以内可直接播放。其他文件（包括 SVG）显示为标签，可选「**保存到下载目录**」（在 Downloads 下使用安全且不重名的文件名）或「**在 Jira 中打开**」。描述中的图片按 Jira 渲染方式匹配附件。

  点击图片、视频或图片标签，或按 Enter，可在页面上方打开查看器。滚轮、+ / - / 0 用于缩放，在这里 Ctrl+= 和 Ctrl+- 只缩放图片。拖动可平移，双击在适应窗口和 100% 之间切换，工具栏显示缩放百分比。用两侧的大箭头或键盘方向键切换同一描述或评论中的其他图片。还可选择「**下载**」「**在 Jira 中打开**」，按 Escape 关闭。内存最多缓存 50 MB 文件，下载上限为 200 MB。
- **看板、待办和已完成**。应用会查询当前页各个项目的看板及其待办列表。默认选第一个看板，可在「**筛选**」中另选，按项目记忆。待办列表中的工单归入「**待办**」，其他未完成工单归入「**看板**」，已完成的归入「**已完成**」。如果 Agile API 拒绝访问（如限定范围令牌缺少 Jira Software 权限）或项目没有看板，当前冲刺中及进行中的工单归入「**看板**」，其余未完成工单归入「**待办**」，并提示一次。
- **移至看板、移至待办**。可从每行的「**...**」菜单或工单侧栏操作。团队管理的看板或 Kanban 直接把工单加入看板，Scrum 则加入活跃冲刺。显示「No active sprint」时该操作不可用。工单行显示「pending...」，直到 Jira 的待办列表反映新位置。Jira 更新可能有延迟，应用会在约 6 秒内最多读取 5 次，再提示「Jira accepted the move but the ticket did not move.」。
- **状态**。菜单列出 Jira 允许的状态转换。需要补填字段的选项会置灰并显示「Needs fields - open in Jira」。等待 Jira 响应时，该行显示「pending...」。
- **打开**。点击 Code 标签页侧边栏的 Jira，取消固定后从「**更多**」里打开，也可在任意标签页按 Ctrl+Shift+J。
- **编辑侧边栏**。Code 标签页的「**编辑侧边栏**」里有 **Jira** 复选框，默认勾选，按配置保存。取消勾选后，**Jira** 移到「**更多**」菜单。
- **关闭**。点击侧边栏其他条目、在 claude.ai 中跳转、再次点击 Jira 或再次按快捷键。

## 看板

点击「**列表**」旁的「**看板**」可把看板分组的工单显示为卡片，待办分组不在这里显示。列来自项目的 Jira 看板配置，顺序与 Jira 一致，一列可以含一个或多个状态。无法读取 Agile 配置时，使用当前工单类型在项目工作流中的状态，每个状态都可以接收拖放。同时显示多个项目的工单时，按画面上已有的状态各建一列。没有看板配置的列按待办、进行中、已完成排序，同组再按名称排列。每列宽 260 px，超出页面时可横向滚动。

- **拖动规则**。将卡片拖到另一列，或选「**... → 移至列**」。只有一个适用的转换时立即执行。有多个时，在放下卡片的位置弹出菜单供选择。没有可用转换，或所有转换都需要补填字段时，卡片回到原位并显示原因。按 Escape 取消拖动。
- **顺序**。同列中的卡片保留原顺序，不支持手动排名。一列包含多个状态时，每张卡片都会显示自己的状态。
- 点击看板上方的「**Backlog N**」返回列表。

## 主题

页面采用 claude.ai 的颜色，也能使用「设置 → 扩展 → 主题」里的自定义主题。打开页面、页面获得焦点、系统主题改变时都会重新读取颜色。自定义主题和 claude.ai 的外观开关会直接修改 CSS，应用收不到相应事件，所以页面打开期间也会每秒读取一次。

浅色主题下，次要文字和弱化文字的 oklch 亮度上限分别为 0.5、0.48，不透明度下限分别为 0.66、0.62。待办状态、菜单、选中的标签页和悬停行使用正文颜色，亮度上限为 0.45。这样可以改善 Solarized、使用半透明黑色的 claude.ai 默认主题等配色下次要文字过浅的问题。文字已足够深时沿用原色。深色主题使用原有配色。

## 发送给代理

可以点击列表行的闪光图标，从「**...**」菜单选择，或点击工单详情的主按钮「**发送给代理**」。

1. 应用从 Jira 重新读取工单。
2. 文件夹选择器打开在该 Jira 项目上次使用的目录，取消即停止。
3. 如果应用尚未信任该目录，会先询问「**信任并启动**」或「**取消**」。只有选择「信任并启动」才会保存信任，即使随后取消下一步的确认对话框，这条记录也会保留。Jira 页面无法调用官方的 `pinOriginAtTrust`，所以这里授予信任时不会像 Code 标签页那样固定目录的 Git origin。
4. 确认对话框会显示目录、权限模式和实际发送的第一条消息。预览最多显示 2,000 个字符，发送时使用全文。所有能编辑工单的人都能写入内容，应将工单文字视为不可信数据。「**取消**」是默认选项，点击「**启动会话**」才会发送消息。
5. 应用在选定目录中新建一个普通的用户发起的 Code 会话，使用默认权限模式。若该文件夹是至少有一次提交的 Git 仓库，会话会使用独立工作树。
6. Jira 页面关闭，应用打开新会话，或提示「`Started <KEY> in <folder>`」。

在「**配置 Jira → 发送给智能体时的提示词**」中可以编辑首条消息模板。点击「**保存更改**」会保存模板并回到账号设置。可用占位符为 `{{key}}`、`{{summary}}`、`{{url}}`、`{{type}}`、`{{priority}}` 和 `{{description}}`（Markdown 格式的描述，最多 20,000 个字符）。工单文字作为数据放在 `<ticket>...</ticket>` 内，正文中的 `</ticket>` 会替换为 `</ticket_>`。点击「**恢复默认**」即可重置模板。

## 限制

- claude.ai 在内容区域打开的菜单、对话框或命令面板会被 Jira 页面遮挡。侧边栏菜单超出边界的部分会被裁掉。关闭 Jira 页面即可操作。
- 页内查找和 Cowork 的 Artifact 视图可能显示在 Jira 页面上方。在同一窗口打开 Artifact 时，Jira 页面会关闭。
- claude.ai 上的侧边栏条目、「**编辑侧边栏**」和「**更多**」菜单依靠英文标签定位，包括「Scheduled」「Artifacts」「Customize」「On-call」「Meetings」「More」「Search」「New」和「Edit sidebar」。使用其他界面语言时，侧边栏条目还会尝试 `[data-nav-item="more"]`。Ctrl+Shift+J 始终可以打开页面。
- 页面打开时会盖住侧边栏部分宽度调节手柄。要调整宽度，先关闭页面。
- 打开 Jira 后，原先选中的官方条目（如 Scheduled）仍会高亮。
- 看板的列宽固定为 260 px。宽窗口下更合适的列宽尚未确定。
- 使用浅色主题时，「设置 → 扩展 → 社区功能」中 Jira 设置项的状态行、说明文字和按钮可能达不到 AA 对比度。它们共用扩展设置的样式，需要在共用样式里修复。
- 「**发送给代理**」的文件夹选择器、信任对话框和确认对话框均为原生 GTK 对话框，跟随系统主题。
- 目前无法编辑字段、发表评论、上传附件、显示头像（只显示首字母）、使用 Jira 已保存的筛选器、创建冲刺或调整其顺序、调整同列卡片顺序，也无法发送到已打开的会话。

## 隐私和文件

- 当前配置目录中的 `cdb-jira-credentials.json` 保存站点、邮箱、检测出的访问路径、云 ID 和经密钥环加密的令牌。`cdb-jira-state.json` 保存命名查询、上次的预设和项目、各项目上次选择的目录、提示词模板和 **Jira** 是否固定在 Code 侧边栏。两个文件的权限均为 0600。页面文件位于 `cdb-jira-tracker/`。
- `claude-patches.log` 中带 `[cdb-jira]` 的行记录请求方法、路径（工单编号替换为 `<key>`）、状态和固定的事件名。日志不含工单文字、JQL、令牌或 URL 查询参数。

## 故障排查

| 日志 | 含义 |
|---|---|
| `[cdb-jira] anchor:sidebar` | 找不到插入侧边栏条目的位置，仍可用快捷键打开。 |
| `[cdb-jira] anchor:row-text` | 侧边栏有条目，却找不到名为「Scheduled」或「Artifacts」的条目，可能是界面语言不同或名称有变。仍可用快捷键打开。 |
| `[cdb-jira] anchor:content` | 找不到侧边栏边界，页面会覆盖整个视图并显示关闭按钮。也可按 Ctrl+Shift+J 关闭。 |
| `[cdb-jira] hook:native-view missing` / `hook:session-manager missing` | 上游代码位置有变。重新适配补丁前，发送给代理或打开 Artifact 时关闭页面的功能暂不可用。 |
| `[cdb-jira] navigate: no dispatcher` | 应用无法打开新会话，改为在提示中显示会话名称。 |
| `[cdb-jira] view: page load failed <code> <desc>` | Jira 页面未能加载，应用已移除对应视图。`-20 ERR_BLOCKED_BY_CLIENT` 表示请求被过滤器取消。官方默认会话设置 `uiSchemesLatched` 后，允许列表会阻止 `file://` 页面，因此 Jira 页面在独立会话（`cdb-jira-tracker`）中加载。 |
