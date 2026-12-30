# 自定义模型

[文档目录](../README.md) · [English](../en/custom-models.md)

在 Code 标签页中，可以把其他服务商提供的模型与 Anthropic 的模型一起使用。任何支持 Anthropic Messages API 的端点都可以接入，包括 DeepSeek、Kimi、GLM、MiniMax、Qwen、OpenRouter、OpenCode Go、OpenCode Console（Zen）、[Ollama](cookbook/ollama.md) 等本地模型服务器、LiteLLM 等网关，以及使用 API 余额付费的 Anthropic 官方 API。选用自定义模型的会话会用你的密钥访问相应服务商（本地服务器可免密钥），其他请求仍使用订阅。

使用自定义模型时，可以继续使用现有的登录、聊天标签页和 Claude 模型。[第三方推理](third-party-inference.md)则通过一个网关取代订阅。如果想在聊天和 Cowork 中使用自己的模型，请选择第三方推理。使用本地模型的具体步骤见[聊天、Cowork 和 Code 都使用 Ollama](cookbook/ollama.md#聊天cowork-和-code-都使用-ollama3p-模式)。

![Code 标签页的模型选择器，自定义模型列在 Claude 模型之后](../custom-models/picker.png)

[配置实例](cookbook/README.md) 中有针对各个网关和本地模型服务器的分步配置指南。

## 设置步骤

1. 打开 **设置 → 扩展 → 模型**，点击 **添加服务商**。选择预设，或自行输入 ID 和服务商的基础 URL，然后粘贴 API 密钥并保存。如果服务器无需密钥，可选择 **Ollama (local)** 预设，或勾选 **此端点无需 API 密钥**。参见[无需密钥的服务商](#无需密钥的服务商)。
2. 在服务商卡片上点击 **获取模型**，勾选要使用的模型，或点击 **添加模型** 手动输入 ID。
3. 开启页面顶部的 **自定义模型** 开关。
4. 点击 **重新加载 Code 标签页**。新模型会出现在选择器中，排在 Claude 模型之后。关闭开关后，选择器仍会列出这些模型，直到你点击 **重新加载 Code 标签页** 或重新加载视图。

点击服务商卡片上的 **测试**，应用会使用已保存的密钥发送一个最简请求，方便在开始会话前发现 URL 或密钥错误。如果服务商无需密钥或在本机运行，测试成功后应用还会查询 Ollama 的 `/api/ps`（不发送密钥），在结果中显示被测模型实际使用的上下文长度，例如 “Provider ollama answered (qwen3-coder, HTTP 200). Ollama runs it with a context of 131,072 tokens.”。上下文不超过 48,000 个 token 时会显示警告，因为 Code 会话自身的请求就有约 47,000 个 token。此时应增大 Ollama 的上下文（设置 `OLLAMA_CONTEXT_LENGTH=64000` 或更高的值，或用 `PARAMETER num_ctx` 创建模型副本）。若实际窗口小于此处声明的大小，应用会提醒你：长会话可能在应用压缩对话前就达到 Ollama 的上限。模型有部分在 CPU 上运行时，这里还会显示所占比例。使用其他服务器时，只显示常规测试结果。

![设置 → 扩展 → 模型，显示一个已添加模型的服务商、顶部开关和下方的联网搜索及轻量快速模型设置](../extra/models.png)

自定义模型默认关闭。关闭时转发器不会启动，选择器中没有额外的模型，新会话的行为与 Anthropic 官方版本一致。

使用条件和限制见[限制](#限制)。需要首先了解的是，同一个 Code 会话只能在自定义模型和远程控制之间二选一。Claude Code 要求开启远程控制的会话直接连接 api.anthropic.com。会话如何选择这两项功能以及怎样切换，详见[远程控制](#远程控制)。

## 让 Claude 使用自定义模型

可以在 Code 标签页中像选择其他模型一样选择自定义模型。Claude 也可以主动调用它们。

- **子智能体。** 每个模型同时也是一种子智能体类型，名称取自模型名称（例如 `DeepSeek Flash` 会变成 `deepseek-flash`）。Claude 通过 `Agent(subagent_type: "deepseek-flash")` 启动它。
- **工作流。** 用 `agent(prompt, {agentType: "deepseek-flash"})` 指定子智能体类型，或用 `agent(prompt, {model: "claude-deepseek-flash[1m]"})` 直接指定模型。
- **系统提示词。** 每个新会话的系统提示词中都会添加一行，列出自定义模型、对应的子智能体类型和启动方法。关闭 **告知 Claude 有哪些自定义模型** 即可取消这一行。

Agent 工具自身的 `model` 参数只接受 Anthropic 的模型档位，因此 Claude 通过子智能体类型调用自定义模型。

「模型」页面还有三个应用级设置，可以让自定义模型承担更多工作。

| 设置 | 处理的任务 |
|---|---|
| 联网搜索模型 | CLI 为每次联网搜索单独发出的请求。默认使用 Anthropic 的小型模型。 |
| 轻量快速模型 | CLI 的轻量后台任务，包括 WebFetch 的网页摘要和对话过程中运行的分类器。默认使用 CLI 自带的小型模型。 |
| 默认子智能体模型 | 未指定模型的子智能体，包括内置的 `general-purpose` 和 `Plan` 类型，以及工作流中没有指定模型的 `agent()`。`Explore` 始终使用会话模型。默认值为会话模型。 |

这三项也都可以指定其他 Claude 模型。

## 参考

### 配置文件

「模型」页面会把服务商和模型写入当前配置目录下的 `claude-desktop-extra.json`。默认目录为 `~/.config/Claude`，命名配置则使用 `~/.config/Claude-<name>`（参见[多配置](profiles.md)）。密钥写入 `custom-models/secrets.json`（文件权限为 0600，所在目录权限为 0700），保存后无法再次查看。密钥文件所在目录还包含 `aliases.json`，记录所有曾经列出的自定义模型名称（只记名称，不含密钥）。因此，移除模型后，发给该模型的请求会被拒绝，避免误发给 Anthropic。启动时，应用会删除旧版本在该目录遗留的 `routes.json` 或 `preload.js`。

在[第三方推理（3P）模式](third-party-inference.md)下（受管理的部署或网关部署），也可以使用「模型」页面，路由文件会写入 3P 的配置目录。不过，只有登录 claude.ai 后，自定义模型才会出现在 Code 标签页的模型选择器中。3P 模式使用网关自己的模型列表（`inferenceModels`），并按应用的规则筛选非 Anthropic 模型 ID（参见[允许使用非 Anthropic 模型](cookbook/opper-gateway.md)）。要在 3P 模式下使用其他服务商的模型，请在网关配置中列出相应模型。

同样的设置也可以写在 `customModels` 下，手动编辑 `claude-desktop-extra.jsonc` 即可。在该文件中定义的服务商会在页面上显示为已锁定，在其中设置 `enabled` 还会锁定开关。应用会同时读取两个文件，合并其中的服务商。如果 ID 相同，优先使用 `.jsonc` 中的定义，覆盖 `.json` 中的同名项。

```jsonc
"customModels": {
  "enabled": true,
  "webSearch": "deepseek-flash",       // model id, claude-<id>, or an Anthropic id
  "smallFastModel": "deepseek-flash",  // same
  "subagentModel": "deepseek-flash",   // same, custom models only
  "announce": true,                    // the system-prompt line (default: true)
  "preferRemoteControl": false,        // new sessions on a Claude model start without custom models when the app's "Remote Control on by default" is on (default: false)
  "surfaces": ["ccd", "code"],         // the pickers that list them (default: the Code tab's two)
  "providers": [
    {
      "id": "deepseek",
      "baseUrl": "https://api.deepseek.com/anthropic",
      "apiKeyFile": "~/.config/deepseek.key", // or apiKey, or apiKeyEnv: "DEEPSEEK_API_KEY"
      "preset": "deepseek",
      "modelsUrl": "https://api.deepseek.com/v1/models", // optional, used by Fetch models
      "effort": ["low", "high", "max"],  // effort levels the API accepts (default: all five)
      "context": "1m",                   // "1m", "both", "200k" or "128k" (default: "1m")
      "noKey": true,                     // optional, the endpoint needs no API key (a local server); only the boolean true counts
      "headers": { "x-extra": "1" },     // optional, added to every request
      "extraBody": { "provider": { "usage": "byok" } }, // optional, fields added to every request body
      "userAgent": "MyAgent/1.0",        // optional, the User-Agent of every request to it
      "sessionHeader": "x-opencode-session", // optional, sends the conversation UUID on every /v1/messages request
      "stripBillingHeader": true,        // optional, leaves out the CLI's billing line (not on Anthropic's API)
      "effortMap": { "xhigh": "high" },  // optional, renames a level for this API
      "models": [
        {
          "id": "deepseek-flash",        // the provider's model id
          "name": "DeepSeek Flash",      // picker label (default: the id)
          "description": "V4.1 Flash",   // picker subtitle
          "badge": "beta",               // optional badge next to the name
          "context": "1m",               // default: the provider's
          "vision": true,                // false: images are replaced by a placeholder line
          "thinking": true,              // false: no effort menu, thinking always off
          "webSearch": true,             // false: the API cannot run Anthropic's web_search tool
          "effortDefault": "max",        // the level preselected in the picker
          "agent": { "name": "deepseek-flash", "description": "...", "prompt": "..." } // or false
        }
      ]
    }
  ]
}
```

如果将密钥单独保存在文件中，就不必把密钥写进配置。

```bash
install -m 600 /dev/null ~/.config/deepseek.key && $EDITOR ~/.config/deepseek.key
```

### 模型 ID

CLI 只允许将会话切换到以 `claude-` 开头的 ID，因此每个自定义模型都会以 `claude-<id>` 的形式列出。例如 `deepseek-flash` 会显示为 `claude-deepseek-flash`。服务商收到的仍是自己的原始 ID。

以下两种情况还会加入服务商 ID。

- **通过其他服务商使用 Claude 模型。** Anthropic API 上的 `claude-opus-5-5` 会列为 `claude-anthropic-opus-5-5`。如果沿用原始 ID，就会占用模型选择器中 Opus 5.5 的条目，导致这些会话不再使用订阅。
- **两个服务商提供同一模型。** 两个条目都以 `claude-<provider>-<model>` 的形式列出（例如 `claude-deepseek-deepseek-chat`、`claude-openrouter-deepseek-chat`），各自的请求会发给对应的服务商。引用该模型的设置也会随之更新。

如果两个模型的 ID 仅大小写或 `[...]` 后缀不同，就不能同时配置。表单会拒绝第二个，手动编辑的文件则以第一项为准。

### 上下文窗口

CLI 根据模型 ID 判断上下文窗口大小。带有 `[1m]` 后缀的 ID 表示 1M，CLI 不认识的 ID 也会按 1M 处理。窗口大小决定上下文用量指示器的读数，以及会话何时压缩对话。因此，如果模型的实际窗口较小，就必须声明更小的值，否则服务商可能在会话压缩前就拒绝提示词。

| `context` | 列出的 ID | 选择器中的显示方式 |
|---|---|---|
| `"1m"`（默认） | `claude-<id>[1m]`，显示原名称 | 一个条目 |
| `"200k"` 或 `"128k"` | `claude-<id>` | 一个条目 |
| `"both"` | 两个 ID，分别为 200k 的无后缀 ID 和 1M 的对应 ID | `<name>`（200k）和 `<name> 1M` |

服务商的默认窗口大小取自预设或配置文件。服务商表单不提供上下文选项，模型表单中才有上下文列表。除非另选其他值，模型会继承服务商的设置。

声明的大小（200k、128k）表示模型实际能容纳的上下文长度。对于所有未标为 1M 的自定义模型，CLI 在同一会话中只能接受一个这样的值，因此所有这些模型共用已启用模型中最小的声明值。Claude 模型保留各自的窗口。上下文列表下方会提示「同一会话中，所有未标为 1M 的自定义模型共用其中最小的上下文窗口」，随后显示当前使用的大小，例如 “Now: 128k.”。模型在卡片上的说明会显示 “128k context” 或 “200k context”。如果你已经在会话环境中设置了 `CLAUDE_CODE_MAX_CONTEXT_TOKENS`，应用会沿用该值。

如果服务商提示请求超出上下文窗口，并且应用能确定提示词长度确实超过该模型声明的上限，应用会向 Claude Code 报告 “prompt is too long”，促使 Claude Code 压缩对话并重试。如果服务商的实际窗口小于声明值，例如 Ollama 实际使用的窗口不到应用中声明的 128k，会话会收到服务商的原始错误。此时应让服务商分配与声明值一致的上下文空间。即使服务商标明的窗口小于 128k，应用仍会按最小可选值 128k 声明。模型的实际限制会体现在服务商返回的错误中。

如果服务商的列表中提供了上下文大小，**获取模型** 会据此设置各个模型的窗口。OpenRouter 和 TrustedRouter 都提供这一信息。OpenCode Go、OpenCode Console 等目录还提供 `limit.context`、`modalities.input` 或 `capabilities.reasoning` 等字段，可用于设置上下文窗口、图片和思考的默认值。OpenRouter 和 TrustedRouter 提供的 `architecture.input_modalities` 也能让应用为不接收图片的模型关闭图片功能。应用会将服务商给出的长度映射到不超过它的最大可选窗口（1M、200k，其余按 128k），未提供长度时采用服务商的默认值。若使用 **兼容 Anthropic 的网关** 预设或未使用预设，且模型列表中没有这些信息，「获取模型」还会查询该主机的 `/v1/model/info`。LiteLLM 代理和基于它的网关会提供此端点。`max_input_tokens` 用于设置上下文窗口，`supports_vision` 或 `supports_reasoning` 为 false 会分别关闭模型的图片或思考功能。若 `mode` 既非 `chat` 也非 `responses`（如嵌入、语音或转录模型），应用会从勾选列表中排除该模型并在说明中列出名称。缺失的字段沿用默认值，主机没有此端点时也沿用原有设置。

如果模型设置了 `"vision": false`（在表单中取消勾选 **图片**），每张图片都会替换为一行占位文字。如果服务商拒绝图片（模型不支持图片、图片损坏或图片过大），转发器会使用占位文字重发请求。转发器不会记住这类调整，因此不支持图片的模型每次都会拒绝首次尝试。取消勾选该模型的 **图片** 可以避免重复尝试。TrustedRouter 只有 Claude 模型支持图片块。因此，如果服务商使用 **TrustedRouter** 预设（`"preset": "trustedrouter"`）及其基础 URL，**获取模型** 会把其他模型全部标为不支持图片。未指定 `vision` 的模型默认也按此处理。可在表单中勾选 **图片** 或在文件中设置 `"vision": true` 来覆盖默认值。

### 无需密钥的服务商

Ollama 等本地模型服务器无需 API 密钥。在服务商表单中勾选 **此端点无需 API 密钥**（**Ollama (local)** 预设会自动勾选），发给该服务商的请求就不会带上密钥请求头。卡片会显示「无需 API 密钥」。

- 必须明确勾选这个选项。在配置文件中，只有布尔值 `"noKey": true` 生效。既未配置密钥又未勾选此项的服务商仍会被拒绝，以免密钥文件丢失后应用开始发送无密钥请求。
- 如果已保存密钥，或在勾选此项时也填写了密钥，应用仍会发送它。手动编辑配置文件时，若密钥短于 8 个字符，免密钥服务商会按未提供密钥处理（不会发送），要求密钥的服务商则会被拒绝，在「设置」中执行操作时也一样。免密钥时，密钥字段会显示「无需密钥，仅在端点要求时填写」。
- 如果基础 URL 指向其他电脑（`localhost`、127.0.0.0/8 和 `[::1]` 视为本机），「模型」页面会显示警告「此端点位于其他设备上，向它发送的请求将不带密钥」。
- 将基础 URL 改为其他主机时，如果没有重新确认免密钥选项，应用会像清除密钥一样清除此选项，并提示「基础 URL 已移至另一台主机，已取消勾选『无需 API 密钥』」。

**Ollama (local)** 预设使用基础 URL `http://localhost:11434`（不加 `/v1`），从 Ollama 获取模型列表，将上下文声明为 128k，密钥字段显示「无需密钥，仅在端点要求时填写」。分步说明及 Ollama 所需设置见[通过 Ollama 使用本地模型](cookbook/ollama.md)。

### 联网搜索和 WebFetch

会话进行联网搜索时，CLI 会单独发送一个只带有 Anthropic 服务端 `web_search` 工具的请求。服务端设置决定将该请求发给 Anthropic 的一个小型模型，还是当前会话使用的模型。

- **联网搜索模型** 可将这些请求交给你指定的自定义模型或其他 Claude 模型。更改立即生效，已打开的会话也会应用。自定义模型的端点必须支持运行 Anthropic 的 `web_search` 工具。DeepSeek 和 OpenRouter 的端点均支持（2026 年 9 月验证）。
- 留空时，联网搜索会使用轻量快速模型或会话模型。如果该模型是标有 `"webSearch": false` 的自定义模型，搜索会因此被拒绝，「模型」页面也会显示警告。指定联网搜索模型即可解决。
- 为模型设置 `"webSearch": false` 后，应用会从发给该模型的请求中移除 `web_search` 工具，并将其从可选的联网搜索模型中移除。只要指定了联网搜索模型，Claude 在使用该模型的会话中仍能发起搜索，由指定的搜索模型执行。

WebFetch 会自行读取网页，再由 **轻量快速模型** 按提示词的要求生成摘要。指定自定义模型作为轻量快速模型后，这项工作和对话中的分类任务就不再消耗订阅额度。

### 推理强度和思考

选择器中的推理强度菜单会列出服务商支持的档位。预设会提供已知的档位（例如 DeepSeek 支持 `low`、`high` 和 `max`）。点击服务商表单中的 **检测** 可向 API 逐个发送小型请求，每个档位一次。若某个档位不受支持，应用会改为发送高一档的值。使用默认的五档设置时，按照 DeepSeek 的约定，`medium` 和 `xhigh` 分别会以 `high` 和 `max` 发出。

思考设置跟随 CLI。会话的常规对话轮次开启思考，轻量任务则关闭思考（始终省略思考和推理强度两个参数）。思考预算上限为 16,000 个 token，通常只有开启思考时才发送推理强度。通过兼容端点调用支持自适应思考的 Claude 模型（Opus/Sonnet 4.6+、Haiku 5+、Fable 5+、Mythos）时，应用改为发送 `thinking: { type: "adaptive" }` 和未经映射的推理强度（`low..max`，在 4.6 和 Mythos 预览版上按 `xhigh -> max` 处理），省略 `budget_tokens`。对于始终思考且拒绝 `{ type: "disabled" }` 的模型（Fable 5+、Mythos 5+、Haiku 5+、Opus/Sonnet 5.5+），关闭思考时会省略 `thinking` 字段，使低推理强度仍然可用，避免返回 400。4.6 至 5.0 则保留 `{ type: "disabled" }`。**检测** 会使用 `{ type: "adaptive" }` 探测所有支持自适应思考的 Claude 模型。

各服务商支持的思考参数格式不同，转发器依次尝试三种形式：思考 token 预算加推理强度（默认）、自适应思考加推理强度，以及仅发送推理强度并省略思考字段。如果服务商对某个模型拒绝了其中一种形式，就尝试下一种。若只是推理强度档位被拒绝，则仅移除该参数，保留思考。模型关闭思考时，转发器会发送 `{ type: "disabled" }`。若服务商拒绝这种写法，就省略思考字段。**检测** 会为每个档位尝试相同的三种形式（支持自适应思考的 Claude 模型仅尝试其自身的形式），但探测请求不带工具。如果模型只在没有工具时接受推理参数，检测结果中可能出现实际会话无法使用的档位。

### 服务商拒绝请求时

转发器不依赖预先列出的模型清单。它会判断服务商拒绝请求的具体原因，如果路由器仅返回 “Provider returned error”，就读取上游自己的错误文本。转发器每次只调整请求中涉及的那一项，例如推理强度、思考、输出上限、工具数量、图片、工具 ID、工具结构或缓存标记。

- **逐项尝试。** 只有在错误信息提到相应问题，且该步骤确实会改变请求内容时，才会执行调整。尝试顺序为移除推理强度、移除历史记录中的思考块、采用明确给出的输出或工具数量上限、替换图片、只保留强制调用的工具或关闭思考、更换工具 ID、采用更严格的工具结构、移除缓存标记，以及切换到下一种思考参数格式。
- **无效就撤销。** 如果服务商仍返回相同的拒绝原因，转发器会撤销本次调整，再尝试下一步。若所有调整均无效，会话会收到服务商返回的错误。
- **连续两次请求验证有效后记住调整。** 如果同一模型的连续两次请求都需要相同的调整，并且问题都通过这种方式解决，转发器就会记住它。对于数值上限，两次的数值还必须相同。只与某次请求内容或历史有关的调整不会被记住，包括省略思考块、替换图片、被标记的工具 ID、因数量或长度遭拒的缓存标记、因与 `temperature` 等采样参数或 `max_tokens` 的大小冲突而遭拒的思考或推理强度，以及因前文消息而遭拒的思考参数格式。如果第二次验证前有一次请求未经调整也能通过，之前的记录就会清除。若一次请求需要多项调整，当服务商转而报告另一个问题或接受请求时，前一项调整才计作一次成功。思考和推理强度在此视为同一个问题。因此，新模型的前两次请求可能都要经过几次被拒后的重试。如果模型同时对思考参数格式和推理强度有要求，这一过程可能持续到前四次请求。带工具和不带工具的请求会分别记录思考和推理强度设置。推理强度的调整仅对曾被拒绝的档位生效。所有记录都会在配置变化或应用重启后清除。

`logs/custom-models.log` 会记录每次调整（`400 from <provider> for <model> -> retry with adaptive thinking: <the refusal>`），以及每个被记住的设置（`thinking mode for <provider>/<model>: adaptive (with tools), kept until the routes change`），每项各占一行。

### 服务商会收到什么

转发器只保留 Anthropic 兼容 API 文档中列出的请求内容，包括模型、`max_tokens`、采样参数、`system` 文本、消息（文本、图片、工具调用和结果、思考、联网搜索）、工具和 `tool_choice`、思考与推理强度。只有 Claude 模型（根据 ID 识别 Opus、Sonnet、Haiku、Fable、Mythos 及更早的模型）会收到缓存标记（`cache_control`），因此长对话可按缓存读取价格计费。其他模型的请求会移除缓存标记。如果服务商拒绝这些标记，转发器会移除标记后重发请求。Beta 请求头、MCP 工具集和非文本文件都会被移除。服务商收到的是 `x-api-key` 请求头（免密钥服务商不带此请求头），不会收到订阅账号的登录凭据。

服务商与 Anthropic 之间的部分差异由转发器在本地处理。

- 如果服务商拒绝包含 Claude 签名思考块的对话历史，转发器会移除这些块并重新发送。这项调整只与当前对话有关，不会作为模型设置记住。加密推理内容（`redacted_thinking`）只会传回生成它的路由器（带有 `openrouter.reasoning:` 标记的块发回 `openrouter.ai`）。这样，OpenRouter 上的 OpenAI、Grok 和 Gemini 模型就不必每轮都从头推理。Anthropic 的加密推理内容会被移除。
- 发给服务商的 `max_tokens` 至少为 16。CLI 切换模型时会用 `max_tokens: 1` 检查目标模型。部分上游服务（例如 OpenRouter 上的 `meta/muse-spark`）拒绝小于 16 个输出 token 的请求，原本会导致切换取消。服务商卡片上的 **测试** 按钮也因此使用 16。
- 如果账号启用了服务端线程，CLI 可能只发送对话末尾的一段内容。转发器会在本地拒绝这类请求，并返回能让 CLI 重新发送本轮完整内容的错误。
- 服务商的 401 或 403 错误会被转发器改写为 400 并发给 CLI，内容为 “claude-desktop-next custom models: the key stored for provider "\<id>" was rejected by that provider (an access-denied answer) - replace it in Settings > Extra > Models. The provider's answer is in logs/custom-models.log.”。对于免密钥服务商，提示为 “claude-desktop-next custom models: provider "\<id>" refused the request (an access-denied answer) - it is set to need no key; check in Settings > Extra > Models whether it needs one. The provider's answer is in logs/custom-models.log.”。前者提示更换被拒绝的密钥，后者提示检查是否需要密钥。服务商的原始错误只会写入 `logs/custom-models.log`。如果将 `x-api-key` 或 `authentication_error` 等字样直接传给 CLI，CLI 会误判用户的 Claude 登录失败，提示 “Sign in again” 并重试。其他状态码的错误只要包含这些字样，也会按相同方式改写。对于直连 Anthropic API 的服务商，如果 `count_tokens` 返回 401 或 403，转发器会返回本地估算值，并在接下来的 60 秒内暂停向该服务商请求 `count_tokens`。若密钥提前更换，则立即恢复。
- 如果仅提示词就超过了模型的上下文上限，Claude Code 会收到 “prompt is too long”。若只是提示词加上 `max_tokens` 后才超限，转发器会采用 Anthropic 对此类错误的措辞，Claude Code 随后会减小 `max_tokens` 并重试。
- 并行工具调用的结果会按调用顺序发送。部分模型按位置匹配结果，顺序不对时会混淆各次调用。
- 工具 ID 通常会原样发回服务商。如果模型拒绝某个 ID（例如其他模型生成的 ID 超过 64 个字符，或包含字母、数字、`_` 和 `-` 之外的字符，Claude 和 OpenAI 模型就会拒绝），转发器会用较短的 ID 替换后重发请求，同一调用及其结果使用相同的新 ID。Gemini 模型会原样收到带有自身思考签名的 ID。如果 Gemini 拒绝其他模型发起的对话（“Invalid thought signature.”），转发器会为其他模型的工具 ID 添加跳过检查的标记并重发请求。部分 Gemini 模型（3.6 Flash、3 Flash Preview）即便如此也会拒绝包含工具调用的对话。
- 如果 403 错误明确表示拒绝某个参数、字段或实参（例如 “parameter 'thinking' is not allowed”），转发器会按参数错误 400 处理，不会判为密钥无效。Claude Code 只会看到参数名称。
- 如果模型在思考时拒绝强制调用某个工具（例如 Kimi），转发器会只保留指定的工具，将工具选择方式设为 “any”，以保留思考功能。如果仍然遭拒，就关闭思考重试。其他请求仍按原方式发送。
- 如果模型允许的工具数量少于会话提供的数量，且服务商在错误中给出了上限，转发器会将列表裁剪至该数量。优先保留本次对话中已使用的工具和 Claude Code 自带的工具，然后按顺序保留 MCP 服务器提供的工具。`logs/custom-models.log` 会记录省略的工具数量。减少 MCP 服务器数量，让工具总数降至上限以内，就能保留所有工具。
- 兼容接口未提供 `count_tokens`，因此由转发器在本地估算。
- 某些服务会以 `thinking_delta` 事件发送推理模型的思考内容，却将它放在以 `text` 类型开启的块内，例如基于 LiteLLM 的 TensorX 网关上运行的 GLM 5.3。转发器会重新划分数据流，把每段连续的思考或文本放进独立的对应类型块中。否则，Claude Code 会以 “Stream event unreadable” 拒绝混合数据流，改用非流式请求重发整轮内容，导致该轮重复计费，流中的推理内容也会丢失。如果服务商没有关闭某个思考或文本块，转发器会在下一个块开始前将其关闭，让 Claude Code 保留思考内容。不存在这两类问题时，数据流会逐个事件原样转发（行尾的 `\r\n` 会转换为 `\n`）。
- 工具结构定义中某些校验器不接受的正则表达式写法（`\0`、`[\b]`、`[^]`）会被替换为等效形式。否则，DeepSeek 会拒绝所有包含 Claude Code 的 `Artifact` 工具的请求。缺少 `items` 的数组会补上一个空定义，缺少类型的 `enum` 则会根据其值补上类型。如果服务商仍然拒绝工具结构，转发器会以更严格的结构重试。第一级调整会改变结构，将类型列表改写为 `anyOf`，省略集合大小限制（`maxItems`、`minItems`、`uniqueItems`、`maxProperties`、`minProperties`）和错误中点名的关键字，并去掉顶层的 `anyOf`、`oneOf` 或 `allOf`。各备选分支的属性会移到顶层，工具说明中会增加一句话列出各分支的必填字段，无法解析的分支会被略过。如果仍不够，第二级还会把 `enum` 的值写成文本，把 `oneOf` 改为 `anyOf`，并移除校验器可能不认识的其他关键字（`pattern`、`format`、`additionalProperties`、`not`、`default` 等）。改写会尽量保留原结构允许的所有输入。例外包括转换为文本的数字型 `enum` 值，以及备选分支中的字段，后者会在各个分支中保留其原有形式。如果结构中有其他部分引用某个联合类型，该联合类型会原样保留，并在 `logs/custom-models.log` 中记录一行。

可在表单或配置文件中为每个服务商分别设置客户端标识及随请求发送的其他内容。服务商卡片只列出额外请求头（通过文件设置）和额外请求体字段的名称，不显示具体值。例如 “Also sent to this provider: header X-Title with every request; body field provider with every model request.” 表示向该服务商发送的每个请求都带有 X-Title 请求头，每个模型请求的请求体都带有 provider 字段。

- **User-Agent。** 留空时，发给服务商的请求（包括会话请求和「设置」中的获取模型、测试、检测请求）会带上 `node`，这是本地转发器和应用使用的默认值。调用 Anthropic API 时使用 CLI 自己的值（`claude-cli/<version> (external, claude-desktop, …)`）。如果设置了 `userAgent`，发给该服务商的所有请求都会用它，即使另有 `user-agent` 请求头写在 `headers` 中，也以此值为准。仅限可打印的 ASCII 字符，最多 300 个字符。
- **会话请求头。** 默认留空，即关闭。填入有效的请求头名称后（最多 100 个字符，拒绝认证、消息分帧和原型相关的保留键），`/v1/messages` 请求会通过该请求头携带一个在同一对话中保持不变的 UUID。它由 Claude Code 会话 ID 派生，跨轮次、重试、子智能体、辅助进程和 `--resume` 均保持一致。「设置」中的探测请求（`test`、`detect`）每次都会发送新的 UUID。**OpenCode Go** 和 **OpenCode Console (Zen)** 预设会自动填写 `sessionHeader: "x-opencode-session"`、`userAgent: "claude-desktop-next/1.0"` 和 `stripBillingHeader: true`。
- **额外请求体字段。** 配置文件中的 `extraBody` 是一个对象。应用会将其中的字段添加到发给该服务商的每个 `/v1/messages` 请求的请求体中，包括会话请求以及「设置」里的 **测试** 和 **检测** 请求。已有字段不会被覆盖。以下保留字段会被省略，并在 `logs/claude-patches.log` 中记录一行：`model`、`messages`、`system`、`tools`、`tool_choice`、`max_tokens`、`stream`、`temperature`、`top_p`、`stop_sequences`、`thinking`、`output_config`、`metadata`、`context_management`、`diagnostics` 和 `thread`。对象大小上限为 4096 字节，超过时整个对象都不会发送。字段名超过 64 个字符时也会忽略该字段。此选项只能在文件中设置，调用 Anthropic API 时不生效。与自定义请求头一样，在「设置」中将服务商基础 URL 改为其他主机时，这个对象会被移除。常见用途是设置路由器的 `provider` 对象（TrustedRouter 和 OpenRouter），指定允许处理请求的上游服务商或仅使用零数据保留路由（`{ "provider": { "zdr": true } }`）。在 TrustedRouter 上，还可指定使用自己的上游密钥（`{ "provider": { "usage": "byok" } }`）。完整示例见 [TrustedRouter](cookbook/trustedrouter.md)。
- **计费信息行。** Claude Code 的系统提示词以 Anthropic 的计费信息块（`x-anthropic-billing-header: cc_version=…; cc_entrypoint=claude-desktop; …`）开头。`stripBillingHeader` 会从发给此服务商的请求中移除该块。系统提示词的其余部分会保留，包括告知模型它在 Claude Code 中运行的内容。Anthropic API 需要使用此行，因此不提供该选项。

**Anthropic 官方 API**（**Anthropic API** 预设）是例外。转发器会用你的 API 密钥取代订阅登录凭据，保留 CLI 的请求内容，包括提示词缓存和 Beta 功能。系统提示词开头的归属信息块中有一行会改用 `cc_entrypoint=cli`，取代 `cc_entrypoint=claude-desktop`，因为使用 API 密钥时，接口会拒绝 `claude-desktop`。`cli` 是 Claude Code 本身使用 API 密钥以交互方式运行时发送的值。请求按正常费率计入你的 API 账号。

### 本地转发器

开启 **自定义模型** 且至少有一个服务商可用时，应用会在自身进程内运行一个小型转发器。本地 Code 会话会将模型请求发给它，由它逐个决定去向。

- 自定义模型的请求会携带相应服务商的密钥，发给该模型所属的服务商。
- 其他请求会携带登录凭据原样转发给 Anthropic。转发器仅传递凭据，不会将其保存、写入日志或发给其他服务商。这些请求始终转发到 `https://api.anthropic.com`，转发目的地不会从请求中读取。
- 自定义模型名称不会发送给 Anthropic。以下两种情况会分别被拒绝。
  - 未经转发的会话在尝试启动或切换到自定义模型时会失败。这包括 SSH、WSL、Cowork 会话，在转发器就绪前启动的会话，已配置其他网关的会话，以及关闭自定义模型后仍指定自定义模型的已保存会话。错误提示为 “The custom model \<name> cannot run in this session: \<reason>. Start a new session, or switch this one to another model.”。若开关已关闭，原因会显示 “custom models are switched off. Turn them on in Settings -> Extra -> Models, or switch this session to another model.”。这项检查在存在服务商或自定义模型名称历史记录时才生效，从未配置该功能的安装不受影响。错误会记录在 `claude-patches.log` 中。
  - 经过转发的会话请求已移除的模型，或在自定义模型关闭后仍请求自定义模型时，转发器会自行回复 “\<id> is no longer configured (removed, or custom models turned off in Settings > Extra) - pick another model”，并将一条带有 `refused:` 前缀的记录写入 `custom-models.log`。如果应用丢失了已移除模型的列表，未知模型的请求会被拒绝，提示为 “\<id> is neither a configured custom model nor a Claude model (the app lost its list of removed models) - pick another model”。如果 Messages API 的请求体无法解析为 JSON，请求也会被拒绝，提示为 “claude-desktop-next custom models: a request on the Messages API could not be read”。

在 Linux 上，转发器监听一个只有当前用户可以打开的 Unix 套接字（权限为 0600，所在目录为 0700）。设置了相应环境变量时，目录为 `$XDG_RUNTIME_DIR/claude-desktop-extra`（命名[配置](profiles.md)会带上配置名后缀）。否则，应用会在当前配置的数据目录下创建一个子目录。转发器不开放网络端口。（下游项目的 Windows 版本使用带有每次启动时生成的密钥的回环端口，代替 Unix 套接字。）

开关关闭时，应用不会启动转发器，新会话的行为与上游一致。如果关闭开关时转发器已在运行，它会继续服务已打开的会话，直到应用退出。这些会话仍可请求 Claude 模型，自定义模型的请求则会被拒绝。

「模型」页面的开关旁会显示状态行，正常运行时例如 “On - 1 model from 1 provider in the Code picker”，启动转发器期间为 “On - \<what>; they are listed once the local forwarder has started”，无法运行时则为 “On, but not listed right now - \<what> configured; the note below says why”。「社区功能」中的对应状态分别为 “on - \<what>”、“on - \<what> (listed once the local forwarder has started)” 和 “on, but not listed right now - \<what> (\<reason>)”。下方的说明也会随状态变化。运行时提示「开启自定义模型后，Code 标签页的请求会经过应用内的本地转发器。自定义模型的请求会发给对应的服务商，其他请求会原样转发给 Anthropic。」启动时提示「正在启动自定义模型的本地转发器。」无法运行时提示「目前未列出这些模型：\<reason>。」页脚会注明「路由变更（密钥、模型或服务商）会立即应用于已打开的会话」。主开关下方还有 **新会话优先使用远程控制** 开关（默认关闭，见[远程控制](#远程控制)）。无论开关状态如何，页面都会列出以下限制。「自定义模型仅适用于本机 Code 会话，不适用于聊天、SSH、WSL 或 Cowork 会话。如需在聊天和 Cowork 中使用自己的模型，请启用第三方推理（扩展 → 部署），取代当前配置下的 claude.ai 登录。」「同一 Code 会话只能在自定义模型和远程控制之间二选一。在使用 Claude 模型的会话中开启远程控制，会话会重启并停用自定义模型，后台 shell 命令也会停止。使用自定义模型的会话无法开启远程控制。」「在 Code 会话中启动的程序（shell 命令、钩子、MCP 服务器）可以访问本地转发器并使用这些服务商。」「同一会话中，所有未标为 1M 的自定义模型共用其中最小的上下文窗口。」

如果已经配置其他网关，应用就不会启动转发器，也不会列出自定义模型。原因说明的末尾会给出解除冲突的方法，例如 `remove it from the "env" section of that file to use custom models`、`in the app's environment - unset it before starting the app to use custom models` 或 “the app runs in third-party mode (a managed inference provider) - custom models are not available there”。基础 URL 或 `CLAUDE_CODE_USE_*` 变量可能来自应用环境、配置文件的 `env` 部分（包括 `~/.claude/settings.json`、项目的 `.claude/settings.json` 或 `.claude/settings.local.json`）、托管设置或会话设置。使用受管理的服务商或 [3P 模式](third-party-inference.md) 也会触发该限制。页面上的原因说明会指出具体来源。若来自设置文件，还会提示从该文件的 “env” 部分移除相应条目。

### 对 Anthropic 请求的影响

除了转发自定义模型会话的请求，此功能还会在本地做几项调整。

- 在 `/api/bootstrap` 响应中加入自定义模型选择器条目。
- 在选择器中选用自定义模型后，这项选择会保存在本地，因为 claude.ai 会拒绝它不认识的模型 ID。
- 某轮对话由自定义模型回复后，如果 `diagnostics.previous_message_id` 包含其他服务商的消息 ID，发给 Anthropic 时会将该字段设为 null，否则 Anthropic 会拒绝请求。
- 对话中如有其他模型生成的工具 ID，且这些 ID 含有字母、数字、`_` 和 `-` 以外的字符，Anthropic 会拒绝它们。因此应用会替换这些 ID，同一次调用及其结果使用相同的新 ID。未包含此类 ID 的请求不受影响。
- 如果将某个 Claude 模型指定为联网搜索模型，联网搜索请求就会带上该模型的 ID。

除此之外，转发器会原样转发 Claude 模型的请求。

### 哪些更改会立即生效？

密钥、模型、服务商、联网搜索模型和开关的更改会从已打开会话的下一次请求开始生效。模型选择器会在 Code 标签页重新加载时更新。Code 标签页也会在大约十分钟后自动刷新模型列表。

子智能体类型、默认子智能体模型、轻量快速模型和系统提示词中添加的那行说明，都会在会话打开时传入，并一直沿用到会话结束。如果会话在功能关闭期间打开，需要重新打开该会话。

如果会话仍在使用已移除或已停用的模型，请求会被拒绝。错误信息会指明模型名称，详见[本地转发器](#本地转发器)。如果子智能体模型或轻量快速模型指向的模型后来被移除，此会话后续对该模型的调用都会被拒绝。已移除的模型不会再用于联网搜索或轻量快速任务。

### API 密钥

密钥只会发送到保存它时对应的基础 URL 主机。将服务商的基础 URL 改为其他主机时，应用会清除已保存的密钥、自定义请求头和额外请求体字段。请重新输入密钥，并在配置文件中重新添加后两项。User-Agent 和计费信息行设置不属于凭据，会继续保留。模型列表必须与基础 URL 使用同一主机（TrustedRouter 的列表是公开的，读取时不带密钥）。应用不会跟随跨主机重定向，也不会将密钥传回设置页面或输出到日志中。

### 工作原理

[`add_feature_custom_models.nim`](../../patches/community/add_feature_custom_models.nim) 补丁主要负责以下几项功能。

- **模型选择器。** Code 标签页根据 claude.ai 的 `/api/bootstrap` 响应构建模型菜单。`js/custom_models_main.js` 使用 Chrome DevTools Protocol 拦截响应，按照 Anthropic 条目的格式追加自定义模型。服务器发来的 Anthropic 模型列表会原样保留。
- **请求路由。** `js/custom_models_gateway.js` 实现了[本地转发器](#本地转发器)。本地 Code 会话启动 Claude Code CLI 时会额外传入三个环境变量，将其 Messages API 请求指向转发器的套接字。应用先确定会话如何连接 Claude，随后才将这些变量加入 CLI 自己的环境副本，因此应用仍按普通会话处理。每次启动会话的 Claude Code 进程时，应用都会重新决定是否加入这些变量。需要[远程控制](#远程控制)的会话会在不带这些变量、也不启用自定义模型的情况下启动。重启应用、重新打开会话或重启模型时都会重新判断。
- **子智能体。** 应用发给每个新会话的 `initialize` 请求中会加入子智能体类型和那行系统提示词说明。
- **会话检查。** 只有经转发的会话才能使用自定义模型。在未经转发的会话中尝试切换到自定义模型会被拒绝。如果会话为了使用远程控制而停用了自定义模型，错误提示会明确指出远程控制是原因。
- **远程控制。** 每次会话启动时决定请求走向，运行中的会话开启远程控制时按需重启（见[远程控制](#远程控制)）。

SSH 和 WSL 会话的 CLI 在另一台主机上运行，启动时不会应用以上机制。

### 远程控制

Claude Code 要求使用远程控制的会话直接连接 api.anthropic.com，而启用自定义模型的会话连接的是转发器。因此，同一 Code 会话只能在自定义模型和远程控制之间二选一。启动会话的 Claude Code 进程时，应用按以下顺序判断，采用第一条符合的规则。

1. 以自定义模型启动的会话会保留自定义模型，无法开启远程控制。
2. 从手机或 claude.ai 发起、用于远程控制的会话，以及用户明确要求使用远程控制的会话，都会在停用自定义模型的情况下运行。后者包括手动打开开关、在会话开始时选用远程控制，或上次打开会话时已开启远程控制。
3. 如果同时开启 **新会话优先使用远程控制** 和应用自带的「默认开启远程控制」，使用 Claude 模型的新会话会在停用自定义模型的情况下启动。定时任务沿用原有行为，因为上游也不会默认为定时任务连接远程控制。
4. 其他会话都会启用自定义模型，包括定时任务和预热的备用进程（此时尚未分配会话）。

每次启动会话的 Claude Code 进程时都会重新判断，因此已打开且使用 Claude 模型的会话，会在下一次启动 Claude Code 进程时应用开关的新设置。

**新会话优先使用远程控制** 默认关闭（配置键为 `preferRemoteControl`，和其他选项一样可在 `claude-desktop-extra.jsonc` 中锁定）。页面说明为「在同一 Code 会话中，自定义模型和远程控制只能二选一。同时开启此选项和应用的『默认开启远程控制』后，使用 Claude 模型的新会话会停用自定义模型，以便远程控制连接。用自定义模型启动的会话仍可使用自定义模型。」应用自身的检查仍可能拒绝为这些会话开启远程控制，例如所在文件夹被排除、项目关闭了远程控制、策略禁止使用或尚未登录。关闭此选项时，应用的「默认开启远程控制」设置不会影响启用自定义模型的会话。

**在运行中的会话里开启远程控制**，可通过开关、`/remote-control` 或远程客户端接入来触发。

- 如果正在使用 Claude 模型，会话会先重启并停用自定义模型，然后连接远程控制。对话内容会保留，该会话的后台 shell 命令会停止（这是应用重启会话时的常规行为）。若当前轮次仍在运行，切换会等到本轮结束后执行。会话记录会说明发生了什么。重启后会显示「远程控制已开启。此会话已在停用自定义模型的情况下重启。开启远程控制期间，此会话无法使用自定义模型和自定义子智能体。此会话的后台 shell 命令已停止。」本轮运行期间会有一行提示「远程控制将在本轮结束后开启。届时会话将重启并停用自定义模型。」无论本轮正常完成、被停止还是失败，应用都会在收到结果时检查开关。在此之前，远程控制开关会保持正在连接的状态（位于开启位置、变暗并显示加载动画）。此时页面不会响应点击，无法通过该开关取消等待，需要等连接后再关闭远程控制。若应用通过其他方式收到关闭请求（例如组织策略、退出登录、会话自身的工具或远程客户端），就会立即取消等待。会话的 Claude Code 进程结束或重新启动也会取消等待。等待期间再次输入 `/remote-control` 会发起一次新的尝试。
- 如果正在使用自定义模型，会话不会重启。提示会列出当前模型名称，并要求先切换到 Claude 模型，再重新开启远程控制。
- 如果重启失败或耗时超过 60 秒（应用向 Claude Code 请求开启远程控制时的等待上限），远程控制会保持关闭，会话记录中会显示「无法开启远程控制：此会话无法在停用自定义模型的情况下重启（\<reason>）。请新建会话并在那里开启远程控制。」本次请求会撤回，会话继续使用自定义模型。再次切换开关即可重试。

对于因用户请求远程控制，或从手机或 claude.ai 启动而停用自定义模型的会话，每次应用运行期间，都会在该会话的首轮结束时提示一次：「为使远程控制能够连接，此会话已停用自定义模型。此会话开启远程控制期间，自定义模型和自定义子智能体均不可用。」通过上方开关以此方式启动的会话会收到前述提示。会话的侧边聊天和派生会话启动时始终保留自定义模型。

关闭远程控制不会改变当前进程的状态。下次启动会话的 Claude Code 进程时，应用会重新决定使用哪项功能。

**停用自定义模型运行的会话** 无法将自定义模型用作会话模型，没有自定义子智能体类型、子智能体或轻量快速模型的指定位置，也没有自定义联网搜索模型。尝试选择自定义模型会被拒绝，提示会说明原因是远程控制，并建议新建会话或将当前会话切换到其他模型。

如果关闭了「自定义模型」开关，以上逻辑均不运行，应用行为与上游一致。

可在 `logs/claude-patches.log` 中查找带有 `[custom-models]` 前缀的下列日志。

- `session env: marked: Remote Control is wanted for this session (rule N: ...)` 和 `spawn: not routed - Remote Control is wanted for this session (rule N: ...)` 表示会话启动时停用了自定义模型，日志会给出原因。`spawn: routed through the local forwarder` 表示会话已通过本地转发器。`... the session starts on <model>, a custom model (rule 1); Remote Control is not available in it` 表示虽然请求了远程控制，会话仍按规则保留了自定义模型。
- `rc: Remote Control on for <id> (<kind> pass)` 表示该会话收到了远程控制请求。后续日志会记录切换过程，包括 `restarting its Claude Code without custom models`、`restarted without custom models - Remote Control is turned on now`、`busy - switched to Remote Control when its turn has ended`（再次切换时附带 `(asked again: a fresh attempt)`）、`deferred switch done`、`on the custom model <model> - Remote Control stays off`、`the restart finished after the time limit - not used for Remote Control`、`deferred switch cancelled - <why>`（例如 `turned off while it waited`、`its Claude Code started again`、`its Claude Code ended or was replaced`），或未能切换的原因。`runs without custom models for Remote Control (rule N) - noted in its transcript` 对应会话记录中只出现一次的提示。

### 限制

- **仅适用于本地 Code 会话。** SSH、WSL、Cowork 和 Dispatch 会话仍使用 Anthropic 的模型。[3P 模式](third-party-inference.md)也不支持此功能，该模式的选择器列出的是网关提供的模型。
- **需要登录 claude.ai 账号。**
- **请求被拒绝时的提示。** 应用先显示简短标题，完整错误文本在错误详情中。未经转发的会话会显示 “Something went wrong” 和 “Try sending your message again.”，详情中包含 “CustomModelNotRouted: The custom model \<id> cannot run in this session: \<reason>. ...”。经过转发的会话请求已移除或已停用的模型时，会显示 “Invalid request” 和 “The request couldn't be completed. If it happens again, rewind to an earlier message or start a new session.”，详情中包含 “400 claude-desktop-next custom models: \<id> is no longer configured ...”。这类仍在运行的会话中，选择器会显示 “Unsupported model”。
- **同一会话只能在自定义模型和远程控制之间二选一。** Claude Code 要求启用远程控制的会话直接连接 api.anthropic.com，而采用自定义模型的会话连接的是转发器。[远程控制](#远程控制)一节介绍了会话如何在两者之间选择。使用自定义模型的会话无法开启远程控制。以远程控制方式运行的会话无法使用自定义模型、自定义子智能体或自定义联网搜索模型。
- **已配置其他网关时，自定义模型会停用。** 如果已指定基础 URL 或 `CLAUDE_CODE_USE_*` 变量，应用就不会列出自定义模型。设置可能来自环境变量、配置文件的 `env` 部分（包括 `~/.claude/settings.json`、项目的 `.claude/settings.json` 或 `.claude/settings.local.json`）、托管设置或会话设置。受管理的服务商和 3P 模式也会触发这一限制。「模型」页面会说明原因和解除冲突的方法。
- **如果指定的模型后来被移除**（子智能体模型或轻量快速模型），此会话后续对该模型的调用都会被拒绝。
- **经过转发的会话中的程序可以使用你配置的服务商。** 这类 Code 会话中启动的 shell 命令、钩子和 MCP 服务器都能访问转发器，因而可以使用已配置的服务商。这些程序以你的用户身份运行，转发器不会把你的 Anthropic 登录凭据提供给它们。
- **共用一组代理设置。** 如果多个会话使用不同的代理设置，转发器以最近启动的、经转发的会话的代理和 CA 设置为准。处于公司代理后方时，发往 Anthropic 和发往其他服务商的请求都会使用该会话的代理变量及以下证书来源。会话设置了 `CLAUDE_CODE_CERT_STORE` 时，只使用其中指定的证书库（`bundled` 和/或 `system`）。否则使用随附的证书，并在设置了 `NODE_USE_SYSTEM_CA=1` 时额外使用系统证书库（应用会为 Claude Code 设置此变量）。无论哪种情况都会加入 `NODE_EXTRA_CA_CERTS`。如果无法读取系统证书库，转发器会继续使用默认证书列表，并记录 “the system certificate store cannot be read (\<error>) - default CAs only”。
- **同一会话中的所有非 1M 模型共用一个声明的窗口大小**，取其中最小的值（见[上下文窗口](#上下文窗口)）。在经过转发的会话中，此规则也适用于当前指定版本的 Claude Code 尚不认识的 Claude 模型，即比 CLI 更新的模型。
- 服务商端点是否支持图片、工具和联网搜索等功能，取决于服务商。服务商返回的错误会传回会话并记录在日志中。
- Code 标签页中的自定义子智能体卡片不显示模型名称。该部分由 claude.ai 自身的代码控制，只显示 Anthropic 模型的名称。

### 日志

- `logs/custom-models.log` 在转发器启动时记录一行（`gateway listening on <socket> -> https://api.anthropic.com`），每个经转发的请求记录一行（`-> deepseek/deepseek-flash stream=true messages=12 tools=30`）。如果客户端放弃了已转发的请求，会记录 `<- deepseek/deepseek-flash aborted by the client after 3.2 s`。日志还包含服务商报告的用量（包括缓存读取量），以及每次拒绝请求的记录。密钥和登录凭据不会写入日志。如果服务商的流式响应在 `message_start` 事件中没有提供用量，转发器就从最后一个 `message_delta` 事件读取。如果该事件没有缓存字段，会加上 `(end of stream, no cache figures sent)` 标记。重新分块的数据流会额外记录一行 `stream: thinking and text mixed in one block`。
- `logs/claude-patches.log` 记录模型选择器中增加的条目（`[custom-models] bootstrap enriched: …`）、路由不可用的原因（`[custom-models] routing: …`）和配置警告。如果手动给模型填写的 `context` 不是 `200k`、`128k`、`1m` 或 `both` 中的任何一个（例如 `64k`），应用会退回到服务商、预设或默认的窗口大小，并记录 `[custom-models] config: provider <pid>: model <id> has context "<value>", not one of 200k, 128k, 1m, both - the provider's or default size is used`。

在应用环境中设置 `CDB_CUSTOM_MODELS_DEBUG=1`，还会记录转发给 Anthropic 的请求。[`baseline/CUSTOM_MODELS_ANCHORS.md`](../../baseline/CUSTOM_MODELS_ANCHORS.md) 列出了构建时无法验证的 claude.ai 和 CLI 相关假设，以及能指出哪项假设失效的日志。
