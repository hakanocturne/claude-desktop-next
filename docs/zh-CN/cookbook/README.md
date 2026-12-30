# 模型与网关配置实例

[文档目录](../../README.md) · [English](../../en/cookbook/README.md)

每篇指南都从头介绍如何在 Linux 版 Claude Desktop 中接入一个服务。更多配置选项见[文档目录](../../README.md)。

- [通过 Opper（欧盟网关）使用非 Anthropic 模型](opper-gateway.md)：借助 Opper 兼容 Anthropic API 的网关，选择托管在欧盟的路由，在聊天、Cowork 和 Code 中使用 GLM、Kimi、Qwen、DeepSeek 或 gpt-oss。
- [TrustedRouter：用一个密钥调用 Claude 和开放模型](trustedrouter.md)：通过预设把 TrustedRouter 模型加入 Code 标签页，与订阅中的 Claude 模型并列显示。也可以在不登录 claude.ai 的情况下让聊天、Cowork 和 Code 都使用 TrustedRouter（3P 模式），或改由自己的服务商账号计费（BYOK）。文中列出了测试过的模型及其实际表现。
- [通过 Ollama 使用本地模型](ollama.md)：在自己的电脑上运行模型。可以通过预设将本地模型加入 Code 标签页，与 Claude 模型并列显示，无需 API 密钥。也可以在不登录 claude.ai 的情况下让聊天、Cowork 和 Code 都使用本地模型（3P 模式，使用 Ollama 作为网关）。文中介绍了两种方式的上下文大小、支持工具调用的模型、运行速度和限制。
