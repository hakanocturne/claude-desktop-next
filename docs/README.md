# 文档 · <sub>Documentation</sub>

[Claude Desktop Next](../README.md) 的使用和开发文档。初次安装请先看[安装步骤](../README.md#quick-install)。<br>
<sub>Guides and reference for [Claude Desktop Next](../README.md). To install it for the first time, start with the [installation steps](../README.md#quick-install).</sub>

## 日常使用 · <sub>Getting started</sub>

- [多配置](zh-CN/profiles.md) · 同时登录多个账号，分开保存聊天记录、设置和 CLI 数据。<br>
  <sub>[Multiple profiles](en/profiles.md) · Sign in to several accounts with separate chat history, settings and CLI data.</sub>
- [快捷输入](zh-CN/quick-entry.md) · 用全局快捷键在鼠标所在的屏幕上打开输入框。<br>
  <sub>[Quick Entry](en/quick-entry.md) · Open a prompt on the display under the pointer.</sub>
- [快速写作](zh-CN/quick-write.md) · 在其他应用中听写、说话或输入，选择适合当前桌面的实现。<br>
  <sub>[Quick write](en/quick-write.md) · Dictate, speak or type in another app and choose a version for your desktop.</sub>
- [自定义快捷键](zh-CN/custom-shortcuts.md) · 修改按键组合，处理与桌面快捷键的冲突。<br>
  <sub>[Custom shortcuts](en/custom-shortcuts.md) · Rebind keys and resolve conflicts with desktop shortcuts.</sub>
- [自定义主题](zh-CN/themes.md) · 选择内置主题、修改配色或从壁纸取色。<br>
  <sub>[Custom themes](en/themes.md) · Pick a theme, change its palette or use colors from your wallpaper.</sub>
- [侧边栏会话入口](zh-CN/sidebar-sessions.md) · 在聊天和 Code 里查看活跃及已归档的会话。<br>
  <sub>[Sessions in the sidebar](en/sidebar-sessions.md) · Open active and archived sessions in Chat and Code.</sub>

## 模型与网关 · <sub>Models and gateways</sub>

- [自定义模型](zh-CN/custom-models.md) · 在 Code 中同时使用订阅模型和自己的 API 密钥。<br>
  <sub>[Custom models](en/custom-models.md) · Use your own API keys alongside subscription models in Code.</sub>
- [第三方推理](zh-CN/third-party-inference.md) · 让聊天、Cowork 和 Code 使用同一个网关或云服务。<br>
  <sub>[Third-party inference](en/third-party-inference.md) · Configure a gateway or cloud provider for Chat, Cowork and Code.</sub>
- [配置实例](zh-CN/cookbook/README.md) · 按服务商选教程。<br>
  <sub>[Cookbook](en/cookbook/README.md) · Step-by-step guides by provider.</sub>
  - [Ollama 本地模型](zh-CN/cookbook/ollama.md) · 设置上下文长度，检查模型能否调用工具。<br>
    <sub>[Local models with Ollama](en/cookbook/ollama.md) · Set the context window and check tool support.</sub>
  - [Opper 欧洲网关](zh-CN/cookbook/opper-gateway.md) · 通过兼容 Anthropic API 的接口使用其他模型。<br>
    <sub>[Opper EU gateway](en/cookbook/opper-gateway.md) · Use other models through an Anthropic-compatible endpoint.</sub>
  - [TrustedRouter](zh-CN/cookbook/trustedrouter.md) · 用同一把密钥访问 Claude 和开放模型。<br>
    <sub>[TrustedRouter](en/cookbook/trustedrouter.md) · Access Claude and open models with a single key.</sub>

## Cowork 与电脑操控 · <sub>Cowork and Computer Use</sub>

- [Linux 上的 Cowork](zh-CN/cowork.md) · 了解云端任务和本地虚拟机的选择条件，配置 TPM 或 KVM。<br>
  <sub>[Cowork on Linux](en/cowork.md) · Check when Cowork uses the cloud or a local VM and set up TPM or KVM.</sub>
- [电脑操控](zh-CN/computer-use.md) · 选择屏幕、授权应用、停止操作，排查截图和输入问题。<br>
  <sub>[Computer Use](en/computer-use.md) · Choose a display, approve apps, stop control and troubleshoot capture or input.</sub>
- [KVM 隔离桌面](zh-CN/kvm-desktop.md) · 比较独立显示器、隔离虚拟机和官方 Cowork，了解接管、联网与文件保留规则。<br>
  <sub>[Isolated KVM desktop](en/kvm-desktop.md) · Compare a separate display, an isolated VM and Cowork. Check takeover, network access and file lifetime.</sub>
- [数据与存储](zh-CN/storage.md) · 保留虚拟桌面文件，管理快照、日志、缓存和 CLI 版本，备份与恢复配置。<br>
  <sub>[Data and storage](en/storage.md) · Save guest files, manage snapshots, logs, caches and CLI versions, and back up preferences.</sub>
- [运行依赖](zh-CN/computer-use-dependencies.md) · 按桌面环境查找所需的桥接程序和系统工具。<br>
  <sub>[Dependencies](en/computer-use-dependencies.md) · Find the bridges and system tools for your desktop.</sub>
- [按 Escape 停止操控](zh-CN/cu-escape-abort.md) · 检查全局按键监听是否生效。<br>
  <sub>[Stop with Escape](en/cu-escape-abort.md) · Check whether the global key watcher is running.</sub>
- [NixOS 后台显示器](zh-CN/nixos-background-display.md) · 为 Claude 单独启动一个图形会话。<br>
  <sub>[Background display on NixOS](en/nixos-background-display.md) · Run a separate graphical session for Claude.</sub>

## Code 与项目协作 · <sub>Code and project workflows</sub>

- [Code 标签页](zh-CN/code-tab.md) · 用 Ctrl+P 查找文件并跳到指定行。<br>
  <sub>[The Code tab](en/code-tab.md) · Find a file with Ctrl+P and jump to a line.</sub>
- [Code 会话指令](zh-CN/code-session-instructions.md) · 为当前配置下的新会话设置通用规则。<br>
  <sub>[Code session instructions](en/code-session-instructions.md) · Set rules for new sessions in a profile.</sub>
- [启动其他会话的权限](zh-CN/session-start-permission.md) · 查看「始终允许」记住哪些目录，以及如何撤销授权。<br>
  <sub>[Session start permissions](en/session-start-permission.md) · Check which folders “Allow always” covers and revoke stored approvals.</sub>
- [侧面板系统信息](zh-CN/system-info.md) · 在本地会话中查看 CPU、内存和磁盘占用。<br>
  <sub>[System info](en/system-info.md) · View CPU, memory and disk usage in a local session.</sub>
- [Jira 工单跟踪](zh-CN/jira-tracker.md) · 连接 Jira Cloud、查看看板并把工单交给 Code 会话。<br>
  <sub>[Jira issue tracker](en/jira-tracker.md) · Connect Jira Cloud, browse a board and send an issue to a Code session.</sub>
- [PR 可合并通知](zh-CN/autofix-merge-ready.md) · 查看自动修复在什么条件下会提醒你合并。<br>
  <sub>[Ready-to-merge notices](en/autofix-merge-ready.md) · See which GitHub checks trigger an Auto-fix notice.</sub>
- [合并后的评论](zh-CN/autofix-post-merge.md) · 将合并后七天内的审查意见转给原会话。<br>
  <sub>[Post-merge comments](en/autofix-post-merge.md) · Forward review feedback to the original session for seven days after merge.</sub>
- [延迟自动归档](zh-CN/auto-archive-grace.md) · PR 合并或关闭后，让会话在侧边栏多留一段时间。<br>
  <sub>[Auto-archive delay](en/auto-archive-grace.md) · Keep a session in the sidebar after its PR merges or closes.</sub>

## 配置与排错 · <sub>Configuration and troubleshooting</sub>

- [隐私与数据传输](zh-CN/privacy.md) · 区分模型请求、使用统计、错误报告和桌面网页，核对本地安装包。<br>
  <sub>[Privacy and data transfers](en/privacy.md) · Review model traffic, metrics, error reports and desktop web content in local packages.</sub>
- [补丁会改变什么](zh-CN/patch-behavior.md) · 按生效条件查看对模型、消息、授权和本机的影响。<br>
  <sub>[Patch behavior](en/patch-behavior.md) · Check when each patch affects models, messages, permissions or the local system.</sub>
- [命令行参数](zh-CN/command-line.md) · 启动指定配置、切换部署模式或生成诊断报告。<br>
  <sub>[Command-line flags](en/command-line.md) · Launch a profile, switch deployment modes or run diagnostics.</sub>
- [环境变量](zh-CN/environment-variables.md) · 调整启动器、Electron 和桌面集成的行为。<br>
  <sub>[Environment variables](en/environment-variables.md) · Configure the launcher, Electron and desktop integration.</sub>
- [功能开关](zh-CN/feature-flags.md) · 查看可覆盖的设置和[配置文件模板](claude-desktop-extra.jsonc)。<br>
  <sub>[Feature flags](en/feature-flags.md) · Review available overrides and the [configuration template](claude-desktop-extra.jsonc).</sub>
- [故障排查](zh-CN/troubleshooting.md) · 查日志，排查启动、登录、快捷键和模型问题。<br>
  <sub>[Troubleshooting](en/troubleshooting.md) · Find logs and diagnose startup, sign-in, shortcut and model issues.</sub>

## 开发 · <sub>Development</sub>

- [补丁目录](zh-CN/patches.md) · 按功能查找补丁源码、应用顺序和新增补丁的步骤。<br>
  <sub>[Patch catalog](en/patches.md) · Browse patch sources, application order and instructions for adding a feature.</sub>
- [构建时的覆盖检查](zh-CN/census-gates.md) · 检查上游新增的平台判断和拒绝提示。<br>
  <sub>[Census gates](en/census-gates.md) · Review new platform checks and refusal messages in upstream releases.</sub>
- [桥接程序命令行约定](zh-CN/computer-use-bridge-contract.md) · 查阅电脑操控命令、参数、输出格式和退出码。<br>
  <sub>[Bridge CLI contract](en/computer-use-bridge-contract.md) · Look up Computer Use commands, arguments, output formats and exit codes.</sub>
