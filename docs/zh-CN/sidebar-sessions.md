# 侧边栏会话入口

[文档目录](../README.md) · [English](../en/sidebar-sessions.md)

在「设置 → 扩展 → 社区功能 → Code」打开「**侧边栏会话入口**」。开关默认关闭，切换后立即生效。聊天和 Code 标签页的侧边栏会在「**搜索**」下方增加「**会话**」，可在「**编辑侧边栏**」或「**更多**」里管理。点击后打开官方的完整会话列表，分为「**活跃**」和「**已归档**」。聊天使用 `/recents`，Code 使用 `/epitaxy/sessions` 或 `/code/sessions`。

对应补丁为 [`add_feature_sidebar_sessions.nim`](../../patches/community/add_feature_sidebar_sessions.nim)，页面定位依据见 [baseline/SIDEBAR_SESSIONS_ANCHORS.md](../../baseline/SIDEBAR_SESSIONS_ANCHORS.md)。

## 界面行为

- **显示范围**为聊天和 Code 标签页。打开 Artifact 视图（`/code/artifact/...`）时隐藏。
- **位置**优先选「**搜索**」下方。找不到「搜索」就放在「**更多**」前面，再找不到就放在「**新建**」后面。
- **打开的页面**在聊天标签页是 `/recents`，在 Code 标签页是 `/epitaxy/sessions`，当前路径以 `/code/...` 开头时则是 `/code/sessions`。两者都有完整的活跃和已归档会话列表。
- **选中状态**在会话列表打开时高亮。
- **外观与编辑**。入口沿用侧边栏现有条目的样式（优先复制 Artifacts），换成列表图标，跟随主题和显示密度。在「**编辑侧边栏**」取消勾选即可把它移入「**更多**」菜单。每份配置用 `sidebarSessionsPinned` 单独记录此选项。
- **关闭开关**后，已打开窗口中的入口立即移除，侧边栏恢复原样。

## 配置

开关写入 `claude-desktop-extra.json`。手动在 `claude-desktop-extra.jsonc` 中设置同名项时，应用优先读取后者并锁定开关。

```jsonc
{ "sidebarSessions": true }
```

## 实现方式

[`js/sidebar_sessions_main.js`](../../js/sidebar_sessions_main.js) 在 claude.ai、claude.com 和第三方模式的 `app://localhost` 页面收到 `dom-ready` 时运行 [`js/sidebar_sessions_page.js`](../../js/sidebar_sessions_page.js)，跳过 `/setup-desktop-3p`，并插入 [`js/sidebar_sessions.css`](../../js/sidebar_sessions.css) 设置选中样式。页面脚本依次执行以下操作。

1. 先检查侧边栏的 React 属性 `frameMode`，再检查路由，判断当前是否为 Code 标签页。
2. 通过 `data-nav-item` 或 `data-action` 查找「搜索」「更多」或「新建」，找不到时匹配文字。复制现有条目，移除状态属性、快捷键、徽标和内嵌按钮。
3. 从 `[data-testid="sidebar"]` 开始沿 React fiber 树向上查找应用的 TanStack 路由器，并用它跳转。找不到路由器时，改用 `history.pushState` 并触发 `popstate` 事件。
4. React 会重新渲染侧边栏，脚本通过 MutationObserver 把入口保持在预定位置。

侧边栏代码来自远程 claude.ai，构建时无法核对这些定位条件。匹配失败时，`claude.ai-web.log` 和 `claude-patches.log` 会记录 `[cdb-sidebar-sessions] <key>: ...`。

| 键 | 含义 |
|---|---|
| `anchor:search` | 连续查找 30 次都没找到「搜索」，入口改放在「更多」之前或「新建」之后 |
| `anchor:row-text` | 「搜索」「更多」「新建」都没找到，未插入入口 |
| `anchor:rows` | 侧边栏中没有带文字的条目，未插入入口 |
| `anchor:router` | 找不到路由器，跳转改用 `pushState` |
| `nav:router`、`nav:history` | 跳转时发生异常 |
| `row:error` | 页面脚本在同步入口时发生异常 |

主进程日志写入 `claude-patches.log`，前缀为 `[sidebar-sessions] ...`。

## 测试

运行 `node scripts/tests/community/test-sidebar-sessions.mjs`，检查主进程模块的路由与配置、设置页面的连接和编译后的补丁。测试还会在无头 Chromium 中用仿照 claude.ai 结构的侧边栏检查 DOM 行为。
