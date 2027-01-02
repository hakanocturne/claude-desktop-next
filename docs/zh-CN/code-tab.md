# 像用 IDE 一样使用 Code 标签页

[文档目录](../README.md) · [English](../en/code-tab.md)

在「设置 → 扩展 → 社区」中开启「**快速打开文件**」，即可像在 VS Code 中一样查找文件。开关默认关闭，切换后立即生效。关闭后恢复 Anthropic 原有的 Code 标签页。

![按 Ctrl+P 在文件面板上方打开搜索框](../images/code-tab/quick-open-and-panel-tabs.png)

## 快速打开文件

在 Code 标签页按 <kbd>Ctrl</kbd>+<kbd>P</kbd>，文件面板上方就会弹出搜索框。

- 输入文件名的一部分，用方向键和 <kbd>Enter</kbd> 或鼠标选中文件。文件会在面板中以标签页形式打开。
- 输入 `path:42` 可直接跳到该文件的第 42 行。
- 留空时列出最近打开的文件。
- 用空格分隔多个关键词，文件名须包含全部关键词，顺序不限。例如 `user service` 可以找到 `user-service.spec.ts`。文件面板的筛选框和输入框里的 `@` 选择器也支持这种匹配。文件索引下次启动后生效，也可以直接重启应用。

快速打开和文件面板的筛选框共用 Anthropic 的文件索引，搜索结果一致。

## 出现问题时

Code 标签页由 claude.ai 远程提供，桌面客户端版本没变，页面也可能更新。若更新后找不到快速打开所依赖的页面元素，应用会保留原有布局，在 `claude.ai-web.log` 里写入一条带 `[cdb-qopen]` 的警告。请在[提交问题](https://github.com/hakanocturne/claude-desktop-next/issues)时附上这条日志。

补丁说明见 [`patches/community/`](patches.md#社区功能)。
