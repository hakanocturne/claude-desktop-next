# Code 会话指令

[文档目录](../README.md) · [English](../en/code-session-instructions.md)

在每个新 Code 会话的系统提示词末尾追加一段文字，用法类似 CLI 的 `--append-system-prompt`。可以给当前配置下的所有会话指定回复语言、语气，或要求在完成修改前运行某条测试命令。

## 设置

打开「**设置 → 扩展 → 社区功能 → Code**」，点击「**Code 会话指令**」旁的「**编辑**」。在弹窗中输入指令，点击「**保存更改**」。指令从下一个新建的 Code 会话起生效。清空并保存即可关闭。点击「取消」或按 Esc 会放弃本次编辑。

默认留空。清空后，此项不会再向新会话追加文字。[自定义模型的说明](custom-models.md)和[电脑操控的 Linux 适配](patch-behavior.md)分别生效。

## 指令放在哪里

应用先在 Anthropic 的 Claude Code 系统提示词后补充桌面端的内容，再追加组织指令。个人指令位于两者之间，顺序如下。

1. Anthropic 的 Claude Code 系统提示词
2. 桌面应用补充的内容（工具、旁聊等）
3. **你设置的 Code 会话指令**
4. 组织管理员设置的指令（如有）

应用通过传递组织指令的同一个会话选项传递个人指令，完整保留 Anthropic 的原始提示词。

## 使用细节

- 会话启动时读取指令。保存后从下一个新会话开始生效。
- 旁聊单独构建提示词，不读取这项设置。
- 默认上限为 50,000 个字符，可在[配置文件](#配置文件)中修改。
- `CLAUDE.md` 仍会照常加载。项目专用的规则写在项目的 `CLAUDE.md` 里，当前配置下所有项目共用的规则写在这里。
- 每份[配置](profiles.md)分别保存自己的指令。
- 每个会话会在 `claude-patches.log` 中写入一条 `[ExtraSettings] Code session instructions: N characters added to the session's system prompt`，只记录字符数。

## 配置文件

编辑器把指令保存在当前配置目录的 `claude-desktop-extra.json` 中，键名为 `codeSessionInstructions`。手动编辑的 `claude-desktop-extra.jsonc` 中若有同名项，应用会优先采用它并锁定编辑器。

```jsonc
"codeSessionInstructions": "Answer in Portuguese. Run the tests before you say a change works."
```

值不是文本或长度超过上限时，应用会跳过这段指令，并在对应设置项旁显示警告。

长度限制可以防止误粘贴的大段文本或手动编辑错误占用每个会话的上下文。两个文件都可以用 `codeSessionInstructionsMaxChars` 指定 1,000 到 500,000 之间的整数，`.jsonc` 优先。

```jsonc
"codeSessionInstructionsMaxChars": 100000
```

值无效时，应用使用默认上限 50,000 并在设置项旁提示。每个新会话都会发送全文，50,000 个字符大约相当于 12k 个 token。

## 致谢

这个想法来自 [tweakcc](https://github.com/Piebald-AI/tweakcc) 为 Claude Code CLI 提供的系统提示词定制功能。tweakcc 会重写 CLI 的提示词，这里的设置只在后面追加内容，Anthropic 修改原文后仍然适用。

对应补丁为 [`add_feature_code_session_instructions.nim`](../../patches/community/add_feature_code_session_instructions.nim)。
