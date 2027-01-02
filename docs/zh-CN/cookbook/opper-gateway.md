# 通过 Opper（欧盟网关）使用非 Anthropic 模型

[文档目录](../../README.md) · [English](../../en/cookbook/opper-gateway.md)

[Opper](https://opper.ai) 是托管在欧盟的 AI 网关，提供与 Anthropic 兼容的 Messages API。接入后，便可在 Claude Desktop 的聊天、Cowork 和 Code 标签页使用 GLM、Kimi、Qwen、DeepSeek 和 gpt-oss 等开放权重模型。

![Cowork 的模型选择器中列出了 GLM-5.3、Kimi K2.7 Code、Qwen3.8 2.4T、DeepSeek V4.1 Flash 和 gpt-oss-120b，并标注了欧盟地区](../../images/cookbook/img/opper-model-picker.png)

## 该选哪种方式？

Claude Desktop 可以通过两种方式接入 Opper。

- **1P，保留 claude.ai 登录。** Opper 模型和 Claude 模型在 Code 标签页的模型选择器中并列显示。只有选用 Opper 模型的会话才会连接 Opper。配置入口是 **设置 → 扩展 → 模型**（见 [1P 配置](#1p让-opper-和-claude-模型并列显示模型页面)）。
- **3P，改用 Opper 取代 claude.ai 登录。** 聊天、Cowork 和 Code 都使用 Opper 提供的模型。配置入口是 **设置 → 扩展 → 部署**（见 [3P 配置](#3p以-opper-作为推理后端)）。

两种方式都需要第 1 步中的 Opper 账号和密钥，建议先按第 2 步用 curl 验证。

## 能实现什么？

本节介绍 3P 方式。Claude Desktop 的第三方推理模式可以使用任何兼容 Anthropic Messages API 的网关。不过，Anthropic 官方客户端默认会逐一检查网关模型的 ID。如果 ID 看起来属于其他模型系列（`deepseek`、`qwen`、`glm`、`kimi`、`moonshot`、`gpt` 等），或没有指明 Anthropic 的模型系列（`sonnet`、`opus`、`haiku` 等），客户端就会从配置向导的模型列表和模型选择器中移除该 ID。会话请求使用这些模型时，客户端会自动改用默认模型，不会报错。

本软件包增加了 **允许使用非 Anthropic 模型** 开关，需要手动开启。它只放宽上述网关模型名称检查，HIPAA 限制和管理员设置的模型白名单仍然生效。使用 Opper 的欧盟路由时，提示词和回复由在欧盟境内执行推理的服务商处理。Opper 自身托管在斯德哥尔摩。

## 准备工作

- 安装本项目打包的 Claude Desktop（任一发行版），并至少启动过一次。
- 准备 Opper 账号和 API 密钥（第 1 步）。
- 安装 `curl`，用于验证配置。

## 1. 获取 Opper 账号和 API 密钥

1. 在 [platform.opper.ai](https://platform.opper.ai) 注册。也可以在 [opper.ai/sign-up/free](https://opper.ai/sign-up/free) 免费注册，无需信用卡。
2. 在 **Settings → API keys** 下创建 API 密钥（[platform.opper.ai/settings/api-keys](https://platform.opper.ai/settings/api-keys)）。密钥按项目划分，给 Claude Desktop 单独建一个项目就能分开统计用量。
3. 选择模型 ID。Opper 使用 `provider/model` 的格式标识模型，服务商前缀决定了模型的运行地点。
   - [opper.ai/models](https://opper.ai/models) 列出所有模型以及价格、上下文窗口和地区。
   - [opper.ai/models/eu](https://opper.ai/models/eu) 仅列出托管在欧盟的路由，也提供 [JSON 格式](https://opper.ai/models/eu.json)。
   - 也可以在终端中查询，无需密钥。
     ```bash
     curl -s "https://api.opper.ai/v3/models?type=llm&inference_location=EU&storage_location=EU&limit=0"
     ```

   请填写完整的路由 ID（例如 `melious/deepseek-v4.1-flash`）。只填模型名称会指向一个路由池，其中可能同时包含欧盟和非欧盟路由。如需在整个组织内强制使用欧盟路由，参见 Opper 的[欧盟数据驻留说明](https://docs.opper.ai/control-plane/eu-data-residency)。

本文使用的路由都在 Opper 的欧盟目录中。

| 路由 ID | 模型 |
|---|---|
| `inceptron/zai-org/GLM-5.3` | GLM-5.3 |
| `inceptron/moonshotai/Kimi-K2.7-Code` | Kimi K2.7 Code |
| `tensorx/qwen/qwen3.8-2.4t-a95b` | Qwen3.8 2.4T |
| `melious/deepseek-v4.1-flash` | DeepSeek V4.1 Flash |
| `evroc/gpt-oss-120b` | gpt-oss-120b |

## 2. 用 curl 验证

在配置 Claude Desktop 之前，先确认密钥和模型 ID 可用。

```bash
export OPPER_API_KEY='<your Opper API key>'

curl -s https://eu.gw.opper.ai/v1/messages \
  -H "Authorization: Bearer $OPPER_API_KEY" \
  -H "anthropic-version: 2023-06-01" \
  -H "content-type: application/json" \
  -d '{
    "model": "melious/deepseek-v4.1-flash",
    "max_tokens": 64,
    "messages": [{"role": "user", "content": "Say hello in one sentence."}]
  }'
```

配置正确时，返回的消息符合 Anthropic 格式，包含 `"type": "message"`、`content` 数组（其中包含 `text` 块）和 `usage` 对象。如果密钥缺失或错误，返回的错误信息会提到 `Authorization: Bearer` 请求头。

Opper 文档还将 `https://api.opper.ai/v3/compat` 列为兼容 Anthropic API 的基础 URL（见[可直接替换的 SDK](https://docs.opper.ai/build/gateway/drop-in-sdks) 和 [Messages API 参考](https://docs.opper.ai/v3-api-reference/compatibility/create-message)）。本文使用 `https://eu.gw.opper.ai`。

## 1P：让 Opper 和 Claude 模型并列显示（模型页面）

保留 claude.ai 登录，并将 Opper 模型添加到 Code 标签页的模型选择器。选用 Opper 模型的会话会使用你的密钥访问 Opper，其他请求仍使用订阅。子智能体和工作流也可以使用这些模型。此方式仅适用于本地 Code 会话，聊天、Cowork、Dispatch 和 SSH 会话仍使用 Anthropic 的模型。3P 模式的模型选择器不显示自定义模型，请按下文的 3P 方式配置。

1. 打开 **设置 → 扩展 → 模型**，点击 **添加服务商**。选择 **Opper (EU)** 预设（基础 URL 为 `https://eu.gw.opper.ai`），粘贴第 1 步获取的密钥并保存。
2. 在服务商卡片上点击 **获取模型**。应用会读取 `https://eu.gw.opper.ai/v1/models`，列出各条路由的名称和上下文窗口，勾选需要的路由即可。也可以点击 **添加模型**，手动输入路由 ID，例如 `melious/deepseek-v4.1-flash`。
3. 如需测试，点击卡片上的 **测试** 按钮。应用会使用已保存的密钥发送一次请求，要求模型只生成 1 个 token。
4. 开启页面顶部的 **自定义模型** 开关。**社区功能 → 模型与第三方推理** 中也有同一个开关。
5. 点击 **重新加载 Code 标签页**。新模型会出现在模型选择器中，排在 Claude 模型之后。

详情见[自定义模型](../custom-models.md)。以下第 3 至 5 步仅用于 3P，使用 1P 时可以跳过。**允许使用非 Anthropic 模型** 开关只放宽 3P 网关的筛选条件。

## 3P：以 Opper 作为推理后端

以下步骤将 Claude Desktop 切换到第三方推理模式，使用 Opper 作为网关。

### 3. 配置网关

无需 `sudo`。在 Claude Desktop 中打开 **设置 → 扩展 → 部署**（详见[第三方推理的方式 A](../third-party-inference.md#方式-a应用内的部署面板)）。

1. 在 *推理与连接* 中将服务商设为 **gateway**。选中后，下方会显示网关相关字段。
2. **网关基础 URL** 填 `https://eu.gw.opper.ai`。Claude Desktop 会自动追加 `/v1/messages`。
3. **网关 API 密钥** 填你的 Opper 密钥。此字段只写，保存后可以替换，无法在面板中再次查看。
4. **网关认证方式** 选 `bearer`。
5. **模型列表** 每行填一个第 1 步选定的路由 ID，第一项为默认模型。如需指定选择器中的显示名称，可以将该行写成 JSON 对象，例如 `{"name":"melious/deepseek-v4.1-flash","labelOverride":"DeepSeek V4.1 Flash (EU, Germany)"}`。
6. 将页面顶部的模式切换到 **3P**，按提示重启应用。

面板会将当前生效的配置写入 `~/.config/Claude-3p/configLibrary/<id>.json`（命名配置的目录为 `~/.config/Claude-<profile>-3p/`），并通过 `configLibrary/_meta.json` 指向该文件。

```json
{
  "appliedId": "<id>",
  "entries": [{ "id": "<id>", "name": "Default" }]
}
```

生成的 `<id>.json` 示例可供参考。

```json
{
  "inferenceProvider": "gateway",
  "inferenceGatewayBaseUrl": "https://eu.gw.opper.ai",
  "inferenceGatewayApiKey": "<your Opper API key>",
  "inferenceGatewayAuthScheme": "bearer",
  "inferenceModels": [
    { "name": "inceptron/zai-org/GLM-5.3", "labelOverride": "GLM-5.3 (EU, Sweden)" },
    { "name": "inceptron/moonshotai/Kimi-K2.7-Code", "labelOverride": "Kimi K2.7 Code (EU, Sweden)" },
    { "name": "tensorx/qwen/qwen3.8-2.4t-a95b", "labelOverride": "Qwen3.8 2.4T (EU)" },
    { "name": "melious/deepseek-v4.1-flash", "labelOverride": "DeepSeek V4.1 Flash (EU, Germany)" },
    { "name": "evroc/gpt-oss-120b", "labelOverride": "gpt-oss-120b (EU, Sweden)" }
  ]
}
```

由于配置中含有密钥，这两个文件的权限均为 `0600`，所在目录的权限为 `0700`。

**在 claude.ai 账号（1P）和 Opper（3P）之间切换。** 可以使用「部署」面板中的模式开关，也可以用 `claude-desktop --1p` 或 `claude-desktop --3p` 启动应用（参见[命令行参数](../command-line.md)）。使用 1P 期间，Opper 配置会保留在磁盘上。

**批量部署。** `/etc/claude-desktop/managed-settings.json` 支持相同的配置项。此文件必须归 root 所有，且同组用户及其他用户均不可写入。只要出现一个未知配置项，Claude Desktop 就会忽略整个文件。有效的策略文件会取代用户个人配置。参见[第三方推理的方式 C](../third-party-inference.md#方式-c手动配置-managed-settingsjson)。无论使用哪种部署方式，下面的 **允许使用非 Anthropic 模型** 开关都按用户分别设置。

### 4. 开启「允许使用非 Anthropic 模型」并重启

打开 **设置 → 扩展 → 社区功能**，向下滚动到 **模型与第三方推理** 分组，开启 **允许使用非 Anthropic 模型**，然后完全退出并重新启动 Claude Desktop。客户端在启动时构建模型列表，因此只有重启后开关才会生效。旁边的 *自定义模型* 对应单独的 **扩展 → 模型** 页面，用于在 claude.ai 订阅之外添加服务商。该页面不会向 3P 选择器添加模型，此处无需配置。

![设置 → 扩展 → 社区功能，「模型与第三方推理」分组中已开启「允许使用非 Anthropic 模型」](../../images/cookbook/img/allow-non-anthropic-models-switch.png)

此开关会将 `"allowNonAnthropicModels": true` 写入 `~/.config/Claude-3p/claude-desktop-extra.json`。如需手动设置，可将同一配置项写入 `~/.config/Claude-3p/claude-desktop-extra.jsonc`。`.jsonc` 文件优先级更高，此时开关会显示为已锁定。补丁源码见 [`add_feature_allow_non_anthropic_models.nim`](../../../patches/community/add_feature_allow_non_anthropic_models.nim)。

### 5. 选择模型

新建聊天、Cowork 或 Code 会话，在选择器中选择模型（见页首截图）。每个条目都会显示 `labelOverride`，因此可以把地区写进标签，选模型时就能看到。各会话可以分别选择模型。

## 故障排查

- **Code 的模型选择器中没有 Opper 模型（1P）。** 可能是 **自定义模型** 开关未开启、服务商卡片上没有勾选模型，或 Code 标签页尚未重新加载。请开启开关，至少勾选一个模型，再点击 **重新加载 Code 标签页**。
- **3P 模式的选择器中没有自定义模型。** 请按 3P 方式配置（第 3 至 5 步），或通过「部署」面板的开关或 `claude-desktop --1p` 切换到 1P。
- **模型选择器只显示了部分模型，或会话实际由默认模型回答。** 可能是开关未开启，或开启后未重启 Claude Desktop。请检查补丁日志。
  ```bash
  grep cdb-models ~/.config/Claude-3p/logs/claude-patches.log | tail -n 3
  ```
  开启开关并重启后，日志中应出现 `[cdb-models] installed - non-Anthropic model bypass active`。若看到 `... bypass off`，说明该配置项尚未设置，或在 `.jsonc` 文件中设为了 `false`。
- **401 / “No API key was sent”。** 将认证方式设为 `bearer`，在「部署」面板重新输入密钥，再用同一密钥重新运行第 2 步的 curl 命令。
- **Opper 拒绝了模型 ID。** 请从 [opper.ai/models](https://opper.ai/models) 原样复制路由 ID。ID 区分大小写，例如 `inceptron/zai-org/GLM-5.3`。如果 Opper 组织设置了 Model access 规则，不在许可范围内的路由会返回 `403`。
- **配置向导提示 “Doesn't look like an Anthropic model”，且无法点击「应用更改」。** 向导会在窗口打开时读取开关状态。请开启开关、重启应用，再次打开「开发者 → 配置第三方推理」。
- **出现琥珀色的 “Configuration may need attention” 横幅。** 横幅列出了被过滤掉的模型。开启开关并重启应用后，客户端会接受这些模型，横幅随之消失。
- **只在 1P 中开启了开关。** 此设置按模式分别保存。在 1P 下开启时，设置会写入 `~/.config/Claude/`，对 3P 无效。请先切换到 3P 再开启。
- **`main.log` 中仍有 `... is not an Anthropic model and was removed from the list`。** 启动时有一次配置读取早于开关检查，会为每个模型各记录一次此消息。这不影响使用，应用随后会重新读取配置并保留这些模型。
- **仍在使用 claude.ai 账号。** 此时为 1P 模式。请通过「部署」面板开关或 `claude-desktop --3p` 切换模式并重启。3P 的日志和设置保存在 `~/.config/Claude-3p/`，1P 的则在 `~/.config/Claude/`。
- **不同模型的功能表现有所差异。** Claude Desktop 的工具、Cowork 任务、Claude Code 和电脑操控都针对 Claude 模型设计和调优。其他厂商的模型会通过 Opper 兼容 Anthropic 的 API 收到相同的请求，但工具调用、长时间执行多步任务和理解截图的表现取决于模型和路由。例如，纯文本路由无法读取图片。正式使用前请先用实际任务测试模型，如有需要，可在列表中保留一条 Claude 路由备用。

## 另请参阅

- [Linux 上的第三方推理](../third-party-inference.md)：各配置方式、配置项和模式切换详情。
- [Opper 的 Claude Code 集成指南](https://docs.opper.ai/integrations/coding-agents/claude-code)和[集成概览](https://docs.opper.ai/integrations/overview)：Opper 官方配置说明。
