# TrustedRouter：用一个密钥调用 Claude 和开放模型

[文档目录](../../README.md) · [English](../../en/cookbook/trustedrouter.md)

[TrustedRouter](https://trustedrouter.com) 是提供 Anthropic 兼容 Messages API 的模型网关。一个密钥即可调用 Claude、GPT、DeepSeek、GLM、Kimi、Qwen 及其他数百个模型，模型 ID 采用 `vendor/model` 格式。TrustedRouter 表示，其网关运行在经过证明的机密计算环境中（见[信任说明](https://trustedrouter.com/trust)）。这项保障涵盖网关本身，路由背后的模型服务商仍会收到提示词（见[谁可以查看你的数据](https://trustedrouter.com/who-can-see-your-data)）。本文介绍在 Linux 版 Claude Desktop 中接入 TrustedRouter 的三种方式。

![Code 标签页的模型选择器中，TrustedRouter 模型列在 Claude 模型之后](../../images/cookbook/img/trustedrouter-code-picker.png)

## 该选哪种方式？

| 需求 | 方式 | 配置位置 |
|---|---|---|
| 在 **Code 标签页** 同时使用 TrustedRouter 模型和订阅中的 Claude 模型 | [自定义模型](#在-code-标签页与-claude-订阅一起使用) | 设置 → 扩展 → 模型 |
| 不登录 claude.ai，让 **聊天、Cowork 和 Code** 都使用 TrustedRouter | [第三方推理](#不登录-claudeai在聊天cowork-和-code-中使用) | 设置 → 扩展 → 部署 |
| 直接向自己的服务商（OpenAI、Anthropic 等）付费，不使用 TrustedRouter 余额 | [自带服务商密钥](#自带服务商密钥byok) | TrustedRouter 控制台，并在配置文件中添加一行 |

## 1. 创建密钥并快速验证

在 [Console → API Keys](https://trustedrouter.com/console/api-keys) 中创建密钥。建议为密钥设置预算，Code 会话每轮会发送数万个 token。

```bash
export TRUSTEDROUTER_API_KEY='sk-tr-...'

curl -s https://api.trustedrouter.com/v1/messages \
  -H "x-api-key: $TRUSTEDROUTER_API_KEY" \
  -H "anthropic-version: 2023-06-01" \
  -H "content-type: application/json" \
  -d '{"model":"anthropic/claude-haiku-5.5","max_tokens":32,
       "messages":[{"role":"user","content":"Say hello in one sentence."}]}'
```

响应是符合 Anthropic 格式的消息。`usage.provider_usage` 会指出实际处理请求的服务商，以及本次调用是从余额扣费还是使用了你自己的密钥。模型 ID 和价格见[模型目录](https://trustedrouter.com/models)。

## 在 Code 标签页与 Claude 订阅一起使用

继续使用 claude.ai 登录，聊天和 Claude 模型照常使用。只有选用 TrustedRouter 模型的 Code 会话才会连接 TrustedRouter。

1. 打开 **设置 → 扩展 → 模型**，点击 **添加服务商**，选择 **TrustedRouter** 预设。粘贴密钥，点击 **添加服务商**。
2. 在新卡片上点击 **获取模型**。列表中有数百个条目，可以在筛选框输入 `claude`、`glm`、`deepseek` 或 `gpt`，勾选需要的模型。上下文大小由列表提供。
3. 点击卡片上的 **测试**，应用会使用已保存的密钥发送一个小型测试请求。
4. 开启页面顶部的 **自定义模型**，再点击 **重新加载 Code 标签页**。新模型会出现在模型选择器中，排在 Claude 模型之后。

![设置 → 扩展 → 模型，显示 TrustedRouter 服务商卡片及其模型](../../images/cookbook/img/trustedrouter-provider-card.png)

使用时有几点值得留意。

- **模型名称。** TrustedRouter 的 `Anthropic: Claude Haiku 5.5` 会和订阅中的 `Haiku 5.5` 并列显示。点击模型旁的 **编辑** 可设置选择器中显示的名称。
- **无需逐个调试模型。** 各模型支持的参数和限制不同，有的接受思考预算，有的支持自适应思考，有的只接受推理强度。输出长度、工具数量和工具结构的校验要求也各不相同。服务商拒绝请求时，应用的转发器会调整请求格式并重试。若两次请求都需要同一项调整，转发器就会记住它，之后的请求只需发送一次。服务商明确返回的数值上限会立即被记住。`custom-models.log` 会逐步记录调整过程（见[工作原理](../custom-models.md#服务商拒绝请求时)）。
- **Claude 模型支持提示词缓存。** 从第二轮开始，提示词会从 TrustedRouter 的缓存读取。
- **只有 Claude 模型会收到图片。** TrustedRouter 的 Messages API 仅对 Claude 模型接受图片块。其他模型会收到一行占位文字。

详情见[自定义模型](../custom-models.md)。

## 不登录 claude.ai，在聊天、Cowork 和 Code 中使用

当前配置将改用第三方推理取代 claude.ai 登录。所有标签页均使用 TrustedRouter，按 token 计费。

1. 打开 **设置 → 扩展 → 部署**。在 *推理与连接* 中将服务商设为 **gateway**，填写以下字段。

   | 字段 | 值 |
   |---|---|
   | 网关基础 URL | `https://api.trustedrouter.com`（不加 `/v1`） |
   | 网关 API 密钥 | 你的 TrustedRouter 密钥 |
   | 网关认证方式 | `bearer` |
   | 模型列表 | 每行一个 ID，第一项为默认模型 |

2. 如果要使用 Claude 以外的模型，请开启 **设置 → 扩展 → 社区功能 → 允许使用非 Anthropic 模型**。否则，Claude Desktop 会移除所有未指明 Claude 模型的 ID。
3. 将「部署」页面顶部的模式切换到 **3P**，按页面提示重启应用。

以下是经过验证的模型列表，按配置文件（`~/.config/Claude-3p/configLibrary/<id>.json`）中的格式列出。

```json
{
  "inferenceProvider": "gateway",
  "inferenceGatewayBaseUrl": "https://api.trustedrouter.com",
  "inferenceGatewayApiKey": "<your TrustedRouter key>",
  "inferenceGatewayAuthScheme": "bearer",
  "inferenceModels": [
    { "name": "anthropic/claude-haiku-5.5", "labelOverride": "Claude Haiku 5.5" },
    { "name": "deepseek/deepseek-v4.1-flash", "labelOverride": "DeepSeek V4.1 Flash" },
    { "name": "z-ai/glm-5.3-flash", "labelOverride": "GLM 5.3 Flash" },
    { "name": "openai/gpt-oss-120b", "labelOverride": "gpt-oss-120b" },
    { "name": "openai/gpt-5.4-mini", "labelOverride": "GPT-5.4 mini", "behavesAs": "claude-3-7-sonnet" },
    { "name": "openai/gpt-4o-mini", "labelOverride": "GPT-4o mini", "behavesAs": "claude-3-5-haiku" }
  ]
}
```

**使用 OpenAI 模型需要设置 `behavesAs`。** 在 3P 模式下，应用直接发出请求，其中包含推理设置。OpenAI 的 GPT-4o 和 GPT-5.4 模型会拒绝同时带有此设置和工具的请求，报错为 “function tools conflict with the requested 'reasoning_effort'” 或 “Unrecognized request argument supplied: reasoning_effort”。`behavesAs` 指定应用构造该条目的请求时应参照哪个 Claude 模型。填入 `claude-3-7-sonnet` 或 `claude-3-5-haiku` 后，应用就不会发送推理设置，聊天、Code 和子智能体均可正常使用。在「部署」页面的模型列表中，每个此类条目写成一行 JSON 对象。

![3P 模式下的聊天界面，模型选择器列出了模型列表中的 TrustedRouter 模型](../../images/cookbook/img/trustedrouter-3p-picker.png)

要切回 claude.ai 账号，可使用同一个模式开关，或运行 `claude-desktop --1p`。详情见[第三方推理](../third-party-inference.md)和 TrustedRouter 的 [Claude Desktop 指南](https://trustedrouter.com/docs/claude-desktop)。

## 自带服务商密钥（BYOK）

TrustedRouter 可以通过你在上游服务商处的账号处理请求。模型调用由该服务商直接向你收费，不会消耗 TrustedRouter 余额。

1. 在 [Console → BYOK](https://trustedrouter.com/console/byok) 中保存上游服务商的密钥，支持 OpenAI、Anthropic、Google、DeepSeek 等。
2. 只有在请求体中明确指定，才能保证使用该密钥。如果使用 Code 标签页，请在服务商配置中添加 `extraBody` 字段，配置文件位于 `~/.config/Claude/claude-desktop-extra.json`。请先退出应用，或改用同目录下的 `.jsonc` 文件。

   ```jsonc
   {
     "id": "trustedrouter",
     "baseUrl": "https://api.trustedrouter.com",
     "preset": "trustedrouter",
     "extraBody": { "provider": { "usage": "byok" } }
   }
   ```

   这样，该服务商的每个请求都只能使用你自己的密钥。如果某个模型的厂商没有对应的已存密钥，请求就会被拒绝，不会从余额扣费。要两种方式都保留，可以再添加一个服务商条目，使用不同的 `id`、相同的基础 URL 和密钥，并省略 `extraBody`。

同一个 `provider` 对象也支持 TrustedRouter 的其他[路由控制选项](https://trustedrouter.com/docs/provider-routing)，例如 `{ "provider": { "zdr": true } }` 表示只使用零数据保留路由。3P 模式下，Claude Desktop 直接发送请求，无法添加此字段。实测即使已经保存了服务商密钥，缺少该字段时 TrustedRouter 仍会从余额扣费。

可以向 TrustedRouter 查询该密钥的用量，确认请求走了哪条计费路径。`byok_usage` 统计由你自己的服务商密钥支付的用量，`usage` 统计从余额扣费的用量。单次请求也可以查看响应中的 `usage.provider_usage.usage_type`（见第 1 步的 curl 命令）。

```bash
curl -s https://api.trustedrouter.com/v1/key -H "Authorization: Bearer $TRUSTEDROUTER_API_KEY"
```

## 实测模型

2026 年 12 月的测试通过 Code 标签页的转发器运行 Code 会话，包括一轮带思考的对话、一条 shell 命令和并行读取两个文件。价格和可用性会变化，以[模型目录](https://trustedrouter.com/models)为准。

| 结果 | 模型 |
|---|---|
| 直接可用 | `anthropic/claude-haiku-5.5`、`z-ai/glm-5.3-flash`、`deepseek/deepseek-v4.1-flash`、`moonshotai/kimi-k3.2-flash`、`qwen/qwen3.7-flash`、`minimax/minimax-m3.1-flash`、`openai/gpt-oss-120b`、`mistralai/mistral-5-nano`、`trustedrouter/auto`、`trustedrouter/zdr` |
| 转发器调整请求后可用（前两轮有少量请求被拒绝，后续正常） | `openai/gpt-5.1`、`openai/gpt-5.4-mini`、`openai/gpt-4o-mini`、`openai/gpt-4.1-mini`、`openai/gpt-5.6-luna`、`openai/gpt-6-luna`、`openai/gpt-6.1-terra`、`meta/muse-ember-1.1` |
| 不适合 Code 会话 | `google/gemini-3.6-flash` 和 `google/gemini-3-flash-preview`（无法通过路由器回传工具调用结果）、`nvidia/nemotron-3.5-decision`（评分模型）、`meta-llama/meta-llama-3.1-8b-instruct-turbo`（工具调用不稳定） |

按照 OpenAI Chat Completions API 的规则，提供工具时，GPT-5.4 系列模型不会进行推理。`openai/gpt-5.1` 和 `openai/gpt-6-luna` 仍能推理。

3P 模式下，应用直接发送请求，转发器不会调整请求。实测 Claude、DeepSeek、GLM 和 gpt-oss 模型在聊天和 Code 中直接可用，`openai/gpt-5.4-mini` 和 `openai/gpt-4o-mini` 则需要设置 `behavesAs`（见[上文](#不登录-claudeai在聊天cowork-和-code-中使用)）。

## 故障排查

- **401。** 密钥错误或已停用。在 3P 模式下，还应检查认证方式是否为 `bearer`。
- **每个请求都返回 404。** 基础 URL 末尾多了 `/v1`，请去掉它。
- **402 或 429。** 账号余额不足，或密钥已达到预算上限。每个执行中的请求结算前，TrustedRouter 都会按可能产生的最高费用预占密钥预算。预算较小时，预占金额就可能耗尽预算。建议为密钥预留比预计支出多几美元的预算，使用 `trustedrouter/zdr` 或并行智能体时再多留一些。
- **“No authorized route candidates are available for this workspace”。** 设置了 `"usage": "byok"`，但未保存该模型所属厂商的密钥。如果提示 “No route candidates match the requested provider filters”，则是其他路由字段或控制台的服务商来源策略筛掉了该模型的所有路由。
- **Code 模型选择器中缺少某个 TrustedRouter 模型。** 可能是 **自定义模型** 开关未开启、没有勾选模型，或 Code 标签页尚未重新加载。
- **3P 模式中只列出了 Claude 模型。** 可能是 **允许使用非 Anthropic 模型** 开关未开启，或开启后尚未重启应用。
- **转发器执行的操作** 记录在 `~/.config/Claude/logs/custom-models.log` 中。每个请求对应一行，包含模型及服务商报告的用量。
