# Linux 上的第三方推理

[文档目录](../README.md) · [English](../en/third-party-inference.md)

从 v1.6259 起（#57 修复了 `ion-dist` 的打包问题），上游的 **开发者 → 配置第三方推理** 向导已可在 Linux 上使用。[Anthropic 官方 3P 文档](https://claude.com/docs/cowork/3p/installation)只介绍了 macOS 和 Windows，本文补充 Linux 特有的配置方法，并介绍如何通过 `/etc/claude-desktop/managed-settings.json` 在无图形界面的环境中完成配置，适用于批量部署，以及不方便使用向导的远程主机和 CI 机器。

> **从 `enterprise.json` 迁移？** 本软件包的早期版本从 `/etc/claude-desktop/enterprise.json` 读取托管配置。官方 Linux 版本改为原生读取 `/etc/claude-desktop/managed-settings.json`。**已有部署必须重命名文件**（`sudo mv /etc/claude-desktop/enterprise.json /etc/claude-desktop/managed-settings.json`）。只有文件名发生变化，配置结构和键名保持一致，包括 `managedMcpServers`（数组）、`inferenceProvider`、`deploymentMode` 等。迁移时还要移除 `betaFeaturesEnabled`。当前版本已不再识别这个键，只要出现一个未知键，客户端就会忽略整个文件。

> **想查找 `managed-settings.json` 的完整配置项？** 本文是 Linux *操作指南*。全部配置项及权威说明请查阅 Anthropic 官方文档。
> - [配置参考](https://claude.com/docs/cowork/3p/configuration)涵盖所有配置键、服务商、凭据辅助程序和安全配置。
> - [Claude Desktop 企业配置](https://support.claude.com/en/articles/12622667-enterprise-configuration-for-claude-desktop)介绍了受管理的偏好设置。

## 界面语言

在第三方推理模式下，语言菜单包含简体中文、繁体中文等 36 种语言，按官方界面的英文名称排序。选择后会记在当前配置里。扩展设置默认跟随界面语言，也可以在「部署 → 扩展语言」中单独选择英文、简体中文或繁体中文。登录 claude.ai 时，界面语言由账号设置决定。

首次构建一个 Desktop 版本时，脚本用临时 Electron 进程从公开页面读取可用语言列表，下载词库，并按当前安装包的消息 ID 生成本地资源。缺少译文的条目会显示英文。后续构建会校验并复用输出目录下的 `locale-cache/<version>/`。

离线构建可用 `CLAUDE_DESKTOP_LOCALE_SOURCE` 指定含 `manifest.json` 的完整词库目录，并用 `--deb` 提供官方包。设置 `CLAUDE_DESKTOP_LOCALES=bundled` 可只使用官方包自带的语言。

## 三种配置方式

| 方式 | 适用场景 |
|---|---|
| **设置 → 扩展 → 部署** *（本软件包提供）* | 适用于所有单用户安装，也是三种方式中唯一可直接 **切回** 1P 的方式。用一个开关切换模式，每个配置项都有相应的开关或输入框，无需 root 权限。设置写入当前用户配置的目录，各个[配置](../../README.md#multiple-profiles)互相独立。 |
| **文件 → 配置第三方推理** *（上游向导）* | 按服务商引导配置，支持检测凭据和交互式登录（Bedrock SSO、Vertex OAuth、Entra ID）。与上方面板共用存储，两边都能看到对方保存的值。 |
| **`/etc/claude-desktop/managed-settings.json`** | 适用于批量部署、MDM 管理、无图形界面的服务器和脚本化配置。需要 root 权限。文件有效时会取代全部本地配置。 |

三种方式使用相同的配置结构，区别在于写入位置和写入权限。

## 方式 A：应用内的「部署」面板

打开 **设置 → 扩展 → 部署**。这是本软件包提供的功能，参见[「扩展」设置](../../README.md#the-extra-settings)。

![设置 → 扩展 → 部署，显示 1P/3P 开关、当前生效的配置和第三方配置项](../images/extra/deployment.png)

1. 顶部的 **模式开关** 显示当前会话使用的模式和下次启动时将使用的模式。选择 `1P` 会保存上游的 `deploymentMode` 配置项，让已有 3P 配置的电脑也能重新以个人模式启动。选择 `3P` 即可切回。应用在启动初始化阶段、创建任何窗口之前确定模式，因此两者不一致时面板会提示重启。
2. 在 *推理与连接* 中 **选择服务商**。选中后会显示服务商专属的字段，例如网关 URL 和密钥、Vertex 项目和区域、Bedrock 区域和配置、Foundry 资源等。要查看其他字段，可以勾选「显示所有服务商的配置项」。
3. **其余设置均以开关或字段呈现**，按上游配置定义分组，涵盖功能界面和沙盒（聊天、Cowork、Code 标签页，工作区文件夹，出站访问白名单，禁用的内置工具）、连接器和扩展、插件、遥测和更新、用量限制、品牌外观以及启动引导。未设置的键不会写入文件，Claude Desktop 会使用自己的默认值。
4. 底部的 **配置文件** 区域提供原始 JSON 编辑器，可处理表单未覆盖的设置。还可以通过链接在编辑器或文件管理器中打开配置文件、模式文件和策略文件。

写入位置为 `~/.config/Claude-3p/`，命名配置则使用 `~/.config/Claude-<profile>-3p/`。

| 文件 | 内容 |
|---|---|
| `configLibrary/<id>.json` | 配置本身，采用与 `managed-settings.json` 相同的扁平结构。面板编辑的是 **当前生效** 的条目，上游向导使用的也是这一项。 |
| `configLibrary/_meta.json` | 当前生效的条目（`appliedId`）及所有已存配置的列表。可通过面板中的 *当前配置* 选择器切换条目。选 **无** 即可以 1P 模式启动，磁盘上的文件都会保留。 |
| `claude_desktop_config.json` | 保存的 `deploymentMode` 值（`"1p"` 或 `"3p"`）。`claude-desktop --1p` 和 `--3p` 写入的也是这一项。 |

配置涉及推理凭据，因此两个配置库文件的权限均为 `0600`，所在目录的权限为 `0700`。面板中已保存的凭据为 **只写**，可以替换，无法再次查看。另有两个只读配置项必须通过策略文件部署。`disableDeploymentModeChooser` 会禁用 claude.ai 登录，将设备锁定在 3P 模式下。`managedMcpServers` 中的条目可以启动进程。

要把验证可用的本地配置用作批量部署策略，复制文件并重启应用即可。

```bash
sudo install -d -m 755 /etc/claude-desktop
sudo install -m 644 ~/.config/Claude-3p/configLibrary/*.json /etc/claude-desktop/managed-settings.json
```

## 方式 B：上游的应用内向导

1. 在登录界面打开 **文件 → 配置第三方推理…**。菜单栏隐藏时可以按 `Alt+F`。新配置无需先登录 claude.ai 或 Console，也无需开启开发者模式。
2. 在「连接」中选择 **Gateway**，按服务商要求选择凭据类型并填写网关地址。检查模型列表后，点击「应用更改」。
3. 按向导提示重启当前配置。其他命名配置和订阅登录不受影响。

此入口调用官方向导，保留原有的组织和登录策略。若组织禁用了其他推理服务，菜单项可能不可用。已开启开发者模式时，仍可从原来的开发者菜单进入。

如果点击菜单项后只打开一个空窗口，说明缺少向导页面。安装目录中的 `resources/ion-dist.asar`（例如 `/usr/lib/claude-desktop/resources/ion-dist.asar`）应当是一个普通文件。缺失时，`main.log` 会报告 `the app's bundled web pages (ion-dist.asar) are missing or are not a regular file`。请重新安装软件包（v1.6259 之前的版本未附带向导），或改用方式 A。

## 方式 C：手动配置 `managed-settings.json`

应用每次启动时都会读取 `/etc/claude-desktop/managed-settings.json`。设置 `inferenceProvider` 即可切换到 3P 模式，跳过个人 claude.ai 账号的登录流程。

### Vertex AI（已验证）

已在 Ubuntu 25.10 上使用 v1.6259.1-1 测试，使用现有的 `gcloud auth application-default login` 凭据，未使用服务账号文件。

```bash
# 1. Make sure your gcloud ADC is in place and the project has Vertex AI access:
gcloud auth application-default login
gcloud auth application-default print-access-token   # should print a token
gcloud config get-value project                      # should print your project ID

# 2. Drop the policy file (uses ADC by default; no credential paths needed):
sudo install -d -m 755 /etc/claude-desktop
sudo tee /etc/claude-desktop/managed-settings.json >/dev/null <<'JSON'
{
  "inferenceProvider": "vertex",
  "inferenceVertexProjectId": "your-gcp-project-id",
  "inferenceVertexRegion": "global",
  "inferenceModels": [
    { "name": "claude-opus-4-7", "supports1m": true },
    { "name": "claude-sonnet-4-6", "supports1m": true }
  ],
  "disableDeploymentModeChooser": true
}
JSON

# 3. Fully restart the app - config is read once at startup:
pkill -x claude-desktop 2>/dev/null
nohup claude-desktop >/dev/null 2>&1 &
```

**各配置项的作用**

- `inferenceProvider: "vertex"` 为必填项，用于启用 3P 模式。其他有效值包括 `"gateway"`、`"bedrock"` 和 `"foundry"`。
- `inferenceVertexProjectId` 为必填项，填写你的 GCP 项目 ID。
- `inferenceVertexRegion` 为必填项，填写 GCP 区域（例如 `us-east5`、`europe-west1` 等），或填写 `"global"` 使用 Vertex 的全球端点。校验用的正则表达式为 `^([a-z]+-[a-z]+\d{1,2}|global)$`。
- `inferenceModels` 在不使用启动引导时必填。这里列出模型选择器中的各个模型，**第一项为默认模型**。每项可以是字符串（`"claude-sonnet-4-6"`），也可以是对象。比如填写 `{ "name": "claude-opus-4-7", "supports1m": true }`，即可为 Vertex 上支持 100 万 token 上下文窗口的模型开启该功能。
- `disableDeploymentModeChooser: true` 为可选项。设为此值后会完全隐藏个人 claude.ai 登录选项。仅使用 3P 时建议开启，如需切回个人模式则省略此项。

**身份验证方式**（任选其一）

| 方式 | 配置方法 |
|---|---|
| 应用默认凭据（ADC，*默认方式*） | 不设置 `inferenceVertexCredentialsFile`。应用会读取 `~/.config/gcloud/application_default_credentials.json`，该文件由 `gcloud auth application-default login` 生成。 |
| 服务账号密钥文件 | 设置 `inferenceVertexCredentialsFile: "/etc/claude/vertex-sa.json"`（可使用任意绝对路径）。 |
| Vertex OAuth 客户端（使用 Google 登录） | 设置 `inferenceVertexOAuthClientId`、`inferenceVertexOAuthClientSecret` 和 `inferenceVertexOAuthScopes`。 |

### Bedrock 和 Foundry

配置结构与 Vertex 相同，具体键名因服务商而异。完整的校验规则位于 `app.asar`，应用内向导的表单会显示相关字段，按以下步骤配置最方便。

1. 设置 `inferenceProvider: "bedrock"`（或 `"foundry"`）并填写最基本的必填项。
2. 重启后，打开 **文件 → 配置第三方推理**，在向导中填完其余设置。
3. 如有需要，可导出配置，通过 `managed-settings.json` 重新部署。

Bedrock 的配置键包括 `inferenceBedrockRegion`、`inferenceBedrockBearerToken`、`inferenceBedrockProfile`、`inferenceBedrockSso{StartUrl,Region,AccountId,RoleName}` 和 `inferenceBedrockServiceTier`。

Foundry 的配置键包括 `inferenceFoundryResource` 和 `inferenceFoundryApiKey`。

### 网关（LiteLLM、Portkey、自建代理）

```json
{
  "inferenceProvider": "gateway",
  "inferenceGatewayBaseUrl": "https://your-gateway.example.com",
  "inferenceGatewayApiKey": "...",
  "inferenceGatewayAuthScheme": "bearer",
  "inferenceModels": [{ "name": "claude-sonnet-4-6" }]
}
```

v19.9903.1 的网关配置规则如下。

- **基础 URL 末尾不要加 `/v1`。** 应用会自动追加 `/v1/messages` 和 `/v1/models`，因此以 `/v1` 结尾的 URL 会导致请求路径变成 `/v1/v1/...`。明文 `http://` 只适用于 `localhost`、`127.0.0.1` 和 `[::1]`，其他主机都需要使用 `https://`。
- **必须填写 API 密钥。** 如果 `inferenceGatewayApiKey` 为空，应用会以受限状态启动，显示 “Your provider setup needs a fix”，模型选择器为空，也不会发出请求。即使服务器（如本地服务器）无需密钥，也要填入任意非空值。应用会发送这个值，服务器会忽略它。
- **`inferenceGatewayAuthScheme`** 可设为 `"bearer"`（默认值，对应 `Authorization: Bearer <key>`）或 `"x-api-key"`（对应 `x-api-key: <key>`）。`"sso"` 是网关自身交互式登录（`inferenceCredentialKind: "interactive"`）已弃用的别名。其他值都会被拒绝。
- 如果网关提供 `/v1/models` 端点，则 `inferenceModels` 可以省略，模型选择器会自动发现模型。
- **使用其他厂商的模型时，可以指定按哪个 Claude 模型的行为构造请求**，例如 `{ "name": "openai/gpt-5.4-mini", "behavesAs": "claude-3-7-sonnet" }`。应用会按照指定的 Claude 模型生成请求。对于应用本身已识别的模型 ID，`behavesAs` 会被忽略。指定 `claude-3-7-sonnet` 或 `claude-3-5-haiku` 时，应用不会发送推理设置。通过网关使用 OpenAI 的 GPT-4o 和 GPT-5.4 时需要这样配置，否则这些模型会拒绝同时包含工具的请求，报错为 “function tools conflict with the requested 'reasoning_effort'” 或 “Unrecognized request argument supplied: reasoning_effort”。此方法已在 v20.3155.2 的聊天、Code 及子智能体中验证（见[实用指南](cookbook/trustedrouter.md#不登录-claudeai在聊天cowork-和-code-中使用)）。使用非 Claude 模型 ID 还需开启 **设置 → 扩展 → 社区功能 → 允许使用非 Anthropic 模型**。

本地服务器也可用作网关，例如 Ollama。详见 [Ollama 实用指南](cookbook/ollama.md#聊天cowork-和-code-都使用-ollama3p-模式)。

当网关为本机 Ollama（服务商为 `gateway`，`inferenceGatewayBaseUrl` 的主机为 `localhost`、`127.0.0.0/8` 或 `[::1]`）时，**设置 → 扩展 → 部署** 会在 **网关基础 URL** 下方显示 Ollama 版本和每个已加载模型实际使用的上下文长度，例如 “Ollama 0.40.22 answers at this address. Loaded now: llama3.1-48k with a context of 49,152 tokens.”。低于 32,000 个 token 时会显示警告。聊天在「桌面应用首页」设为 “no-vm” 时每次请求约 15,000 个 token，使用默认首页时约 32,000 个 token，Code 会话则约 30,000 个 token。此时需要增大 Ollama 的上下文（设置 `OLLAMA_CONTEXT_LENGTH=64000`，或使用通过 `PARAMETER num_ctx` 创建的模型副本）。点击 **重新检查** 可再次查询。页面只会向该地址的 `/api/version` 和 `/api/ps` 发出不带密钥的请求，不会查询其他主机上的网关。

#### 5 分钟在本机试用（LiteLLM 容器）

想在接入正式的企业网关前，先跑通 Linux 上的 3P 流程？在本地启动一个 [LiteLLM](https://github.com/BerriAI/litellm) 代理并将 Claude Desktop 指向它，几分钟内就能用自己的推理端点运行 Cowork 和 Code。以下配置沿用了生产环境的结构，只保留 Anthropic 转发部分，便于直接复制运行。

**1. 准备最简 LiteLLM 配置**，保存为 `litellm_config.yaml`。此配置只透传 Anthropic 请求，密钥从环境变量读取，文件本身不包含任何密钥。

```yaml
model_list:
  # model_name MUST match the IDs in managed-settings.json inferenceModels.
  # Bare aliases (no dated suffix) are valid Anthropic IDs.
  - model_name: claude-opus-4-8
    litellm_params:
      model: anthropic/claude-opus-4-8
      api_key: os.environ/ANTHROPIC_API_KEY

  - model_name: claude-sonnet-4-6
    litellm_params:
      model: anthropic/claude-sonnet-4-6
      api_key: os.environ/ANTHROPIC_API_KEY

general_settings:
  # The gateway's own bearer token. Clients (Claude Desktop) send this;
  # it is NOT your Anthropic key. Pick any strong string.
  master_key: os.environ/LITELLM_MASTER_KEY

litellm_settings:
  drop_params: true
```

**2. 运行代理**，使用一个容器和两个环境变量。请替换两个变量的值，这些值不会写入镜像。

```bash
docker run --rm -p 4000:4000 \
  -v "$(pwd)/litellm_config.yaml:/app/config.yaml:ro" \
  -e ANTHROPIC_API_KEY="sk-ant-…your-anthropic-key…" \
  -e LITELLM_MASTER_KEY="sk-pick-any-strong-gateway-token" \
  ghcr.io/berriai/litellm:main-stable \
  --config /app/config.yaml --port 4000

# sanity check from another terminal - should list claude-opus-4-8 / claude-sonnet-4-6:
curl -s http://127.0.0.1:4000/v1/models \
  -H "Authorization: Bearer sk-pick-any-strong-gateway-token" | python3 -m json.tool
```

**3. 让 Claude Desktop 连接该代理**，编辑 `/etc/claude-desktop/managed-settings.json`。这里的 `inferenceGatewayApiKey` 要填写第 2 步中网关的 `master_key`，**不要** 填 Anthropic 密钥。

```bash
sudo install -d -m 755 /etc/claude-desktop
sudo tee /etc/claude-desktop/managed-settings.json >/dev/null <<'JSON'
{
  "inferenceProvider": "gateway",
  "inferenceGatewayBaseUrl": "http://127.0.0.1:4000",
  "inferenceGatewayApiKey": "sk-pick-any-strong-gateway-token",
  "inferenceGatewayAuthScheme": "bearer",
  "inferenceModels": [
    { "name": "claude-opus-4-8" },
    { "name": "claude-sonnet-4-6" }
  ],
  "disableDeploymentModeChooser": true
}
JSON
sudo chmod 644 /etc/claude-desktop/managed-settings.json
```

> **功能界面**（v19.9903.1，`scopes:["3p"]`）。聊天、Cowork 和 Code 默认全部开启。`desktopHome` 决定是否开放聊天和 Cowork。留空或设为 `"standard"` 时，提供带文件分析的聊天和 Cowork。设为 `"simple"` 时，保留带文件分析的聊天，关闭 Cowork。设为 `"no-vm"` 时，只保留聊天，关闭文件分析和 Cowork。设为 `"off"` 时，两者都关闭，仅保留 Code。`isClaudeCodeForDesktopEnabled: false` 可隐藏 **Code** 标签页。如果设为 `"off"` 并同时关闭 Code，应用会提示没有可打开的界面。`chatTabEnabled`、`coworkTabEnabled` 和 `chatAdvancedFileAnalysisEnabled` 已由 `desktopHome` 取代，自 2026 年 12 月 17 日起不再接受这些旧配置项。完整设置见下方的[完整示例](#managed-settingsjson-完整示例所有配置项)。

> **文件中的每个键都必须能被当前运行的版本识别。** 哪怕只有一个未知键，Claude Desktop 也会忽略 **整个** 托管文件（日志显示 `[managedConfig] Ignoring …: unrecognized configuration key`），退回到无策略状态。请移除从旧部署复制来的过时配置项。例如 `betaFeaturesEnabled` 在约 v1.14271 及之前的版本中可用，自 v1.24012.9 起已移除（v1.26832.0 同样不支持）。[部署面板](#方式-a应用内的部署面板)会显示当前版本支持的配置键，并拒绝写入其他键，适合用来快速检查配置文件。

**4. 重启并验证**。完整的日志特征见[验证配置是否生效](#验证配置是否生效)。

```bash
pkill -x claude-desktop 2>/dev/null
nohup claude-desktop >/dev/null 2>&1 &
tail -f ~/.config/Claude-3p/logs/main.log | grep -E 'custom-3p|account|inference'
```

几秒钟内应能看到 `[custom-3p] 3P mode active { provider: 'gateway' }` 和一条身份发生变化的日志。新建 Cowork 或 Code 会话，确认模型选择器中列出了配置的两个模型。

> **不要把真实凭据提交到仓库。** `inferenceGatewayApiKey` 和 `ANTHROPIC_API_KEY` 都是凭据，只应保存在 `managed-settings.json` 或环境变量中。上方示例有意使用了脱敏占位值。LiteLLM 会从环境变量（`os.environ/…`）中读取所有密钥，因此可以将 LiteLLM 配置文件本身提交到仓库。

> **接入 Anthropic 以外的服务。** LiteLLM 还可以代理 Bedrock、Vertex、Azure 和任何与 OpenAI 或 Anthropic 兼容的上游服务。只需替换 `model_list` 配置块，沿用相同的 `managed-settings.json` 即可。这样，切换网关背后的推理服务时，客户端可以继续使用原有配置。

## `managed-settings.json` 完整示例（所有配置项）

上方的快速入门仅包含最基本的设置。下面给出一份 **功能齐全** 的网关配置，开启了所有功能界面，并展示企业部署常用的管理、遥测、沙盒和插件选项。示例中的键均是 v19.9903.1 中有效的托管配置项（`scopes:["3p"]` 或 `["3p","1p"]`）。只需添加你用得上且当前版本支持的键，否则客户端会忽略整个文件。在「设置 → **扩展** → **部署**」中可以按相同分组查看当前版本支持的全部配置项。标记为 **secret** 的字段必须填写真实凭据。请按需限制文件读取权限，不要将真实值提交到仓库。

```jsonc
{
  // ── Inference backend (pick ONE provider; gateway shown) ────────────────
  "inferenceProvider": "gateway",                 // anthropic | gateway | bedrock | vertex | foundry
  "inferenceGatewayBaseUrl": "http://127.0.0.1:4000",
  "inferenceGatewayApiKey": "sk-your-gateway-token",   // secret
  "inferenceGatewayAuthScheme": "bearer",         // bearer (default) | x-api-key
  "inferenceModels": [
    // For providers with their own model IDs (Bedrock profiles, gateway aliases),
    // set anthropicFamilyTier so the app knows which Claude tier the ID maps to.
    { "name": "claude-opus-4-8",   "anthropicFamilyTier": "opus",   "supports1m": true },
    { "name": "claude-sonnet-4-6", "anthropicFamilyTier": "sonnet", "supports1m": true }
  ],
  "modelDiscoveryEnabled": false,                 // true = pull model list from the gateway's /v1/models
  "inferenceCustomHeaders": { "x-tenant": "acme" },    // extra headers on every inference request
  "disableDeploymentModeChooser": true,           // lock to 3P; hide personal claude.ai sign-in

  // ── Surfaces / tabs ─────────────────────────────────────────────────────
  "desktopHome": "standard",                      // standard (default) | simple | no-vm | off - Chat and Cowork
  "isClaudeCodeForDesktopEnabled": true,          // the Code tab (Claude Code)
  "autoModeEnabled": true,                        // allow Cowork "Auto" mode

  // ── MCP, plugins, extensions ────────────────────────────────────────────
  "managedMcpServers": [
    { "name": "atlassian-rovo", "transport": "http", "url": "https://mcp.atlassian.com/v1/mcp/authv2" }
  ],
  "isDesktopExtensionEnabled": true,
  "isDesktopExtensionSignatureRequired": true,    // only load signed extensions

  // ── Sandbox / workspace / egress (governance) ───────────────────────────
  "allowedWorkspaceFolders": ["/home", "/srv/projects"],   // restrict where sessions may operate
  "coworkEgressAllowedHosts": ["api.acme.example", "github.com"],  // network allowlist for Cowork
  "disabledBuiltinTools": [],                     // e.g. ["computer-use"] to block desktop control

  // ── Identity ────────────────────────────────────────────────────────────
  "deploymentOrganizationUuid": "00000000-0000-0000-0000-000000000000",

  // ── Updates ─────────────────────────────────────────────────────────────
  "disableAutoUpdates": false,
  "autoUpdaterEnforcementHours": 72,              // force an update after N hours

  // ── Telemetry (OpenTelemetry; all optional) ─────────────────────────────
  "otlpEndpoint": "https://otel.acme.example:4318",
  "otlpProtocol": "http/protobuf",                // grpc | http/protobuf
  "otlpHeaders": { "authorization": "Bearer <otel-token>" },   // secret
  "otlpResourceAttributes": { "service.name": "claude-desktop", "deployment.environment": "prod" },
  "otlpDesktopLogLevel": "info",

  // ── Usage limits (3P) ───────────────────────────────────────────────────
  "inferenceMaxTokensPerWindow": 2000000,
  "inferenceTokenWindowHours": 24,
  "inferenceSessionLifetimeSec": 28800
}
```

> 为便于阅读，示例采用了带注释的 `jsonc` 格式。部署前请 **删除注释**，确保文件是有效的 JSON。部分键仅适用于 `scopes:["1p"]`（使用 claude.ai 登录的部署），在 3P 或网关配置文件中 **不可用**，包括 `requireCoworkFullVmSandbox`、`secureVmFeaturesEnabled`、`forceLoginOrgUUID`、`loginSsoOrgDomain`。各服务商的专用配置块（Bedrock SSO、Vertex OAuth/Workforce、Foundry 租户）及每个键的确切取值范围见[官方配置参考](https://claude.com/docs/cowork/3p/configuration)。

**切换服务商配置。** 从 “Surfaces” 开始的内容全部保留，仅替换推理配置块。

| 服务商 | 最少需要的配置项 |
|---|---|
| **gateway** | `inferenceGatewayBaseUrl`、`inferenceGatewayApiKey`（`inferenceGatewayAuthScheme` 可选，默认为 `bearer`） |
| **vertex** | `inferenceVertexProjectId`、`inferenceVertexRegion`（另需 ADC 或 `inferenceVertexCredentialsFile`） |
| **bedrock** | `inferenceBedrockRegion`，另选一种认证方式：`inferenceBedrockBearerToken` *或* `inferenceBedrockProfile` *或* `inferenceBedrockSso{StartUrl,Region,AccountId,RoleName}` |
| **foundry** | `inferenceFoundryResource`、`inferenceFoundryApiKey`（或 `inferenceFoundryTenantId` 加 `inferenceFoundryClientId`） |
| **anthropic** | `inferenceAnthropicApiKey`（直连 api.anthropic.com） |

如需轮换凭据而不使用静态密钥，所有服务商均支持外部凭据辅助程序。设置 `inferenceCredentialHelper`，并按需配置 `inferenceCredentialHelperTtlSec`、`inferenceCredentialHelperTimeoutSec` 和 `inferenceCredentialHelperSilentRefreshEnabled`。

## 验证配置是否生效

重启后，查看最新日志。3P 模式下日志保存在 `~/.config/Claude-3p/` 目录内，命名配置则在 `~/.config/Claude-<profile>-3p/` 目录内。

```bash
tail -f ~/.config/Claude-3p/logs/main.log | grep -E 'custom-3p|account|inference'
```

启动后几秒钟内应看到以下内容。

```
[custom-3p] Credentials loaded from enterprise config { provider: 'vertex', mcpServerCount: 0 }
[custom-3p] 3P mode active { provider: 'vertex' }
[custom-3p] Model discovery: not supported by provider; picker = 2 (inferenceModels)
[custom-3p] deploymentMode written { mode: '3p' }
[account] Identity changed (loggedOut: true → false, uuid: <none> → <uuid>)
```

如果看到 `[oauth] failed to obtain oauth token … Pro or Max subscription`，说明策略文件未能加载，最可能的原因是 JSON 解析错误。可用下方命令校验。

```bash
python3 -c 'import json; json.load(open("/etc/claude-desktop/managed-settings.json"))'
```

## 常见问题

- **当前用户必须能读取文件。** 上面的 `install -m 644` 权限正确。使用 `chmod 600` 会使 Claude 在不提示的情况下退回默认配置。
- **仅删除 `managed-settings.json` 不会退出 3P 模式。** 初始化过程会在创建任何窗口之前，按以下顺序查找首个包含推理配置块的配置源，并据此决定模式（已在 v1.18286.0 验证）。
  1. 优先读取 `/etc/claude-desktop/managed-settings.json`（托管配置）。如果没有，再读取下一项。
  2. 读取 `~/.config/Claude-3p/configLibrary/` 下 *当前生效* 的本地配置条目。应用内的 3P 配置向导会写入该条目，即使托管文件已删除，每次启动时仍会读取它。**这就是 3P 模式一直生效的原因。** 只要还有 `{"inferenceProvider": "gateway"}` 这样的残留条目，应用就会继续以 3P 模式启动。配置不完整时，应用会以受限状态运行并记录 `Credentials read failed … baseUrl: Required` 和 `inference apiHost=http://custom-3p-unused.invalid`，即使 `/etc` 中已没有策略文件也会如此。无论最终启用哪个 userData 目录，`configLibrary/` 始终从 `-3p` 目录（命名配置为 `Claude-NAME-3p`）读取。

  如果选中的配置含有推理配置块，应用会进入 3P 模式，并将 userData 目录改为 `~/.config/Claude-3p/`。*例外情况是* `"deploymentMode"` 配置键在 `~/.config/Claude-3p/claude_desktop_config.json` 中保存的值为 `"1p"`。此时，即使磁盘上仍有 3P 配置，应用也会强制使用 1P。托管配置中的 `authentication.disableClaudeAiSignIn: true` 始终生效，用户无法覆盖企业强制启用的 3P 模式。模式可以通过以下方式切换。
  - **在应用内切换（本软件包提供）。** 打开「设置 → **扩展** → **部署**」，使用顶部开关。它会写入同一个 `deploymentMode` 配置项，显示下次启动所用的模式及原因，并提供重启选项。参见[方式 A](#方式-a应用内的部署面板)。
  - **使用启动器参数（本软件包提供）。** `claude-desktop --1p` 或 `claude-desktop --3p` 会保存 `deploymentMode` 配置项，直到手动切回。更改在下次完整启动时生效，因此请先退出所有正在运行的实例。`--3p` 只能用于选择已有配置。如果当前用户配置下的已存配置和托管配置都没有推理配置块，应用仍会以 1P 模式启动（v19.9903.1）。MSIX 时代的上游一次性参数 `--boot-1p-once` 已在官方 `.deb` 版本中 **移除**，客户端不再读取它，用户现在只能通过持久化配置键来切换模式。
  - **手动执行等效操作。**
    ```bash
    python3 - <<'PY'
    import json, pathlib
    p = pathlib.Path.home() / ".config/Claude-3p/claude_desktop_config.json"
    d = json.loads(p.read_text()); d["deploymentMode"] = "1p"   # or "3p"
    p.write_text(json.dumps(d, indent=2))
    print("deploymentMode set")
    PY
    ```
  - **完全重置。** 如果希望默认使用 1P，且不依赖覆盖配置项，需要让所有配置源都不再选择 3P。在「部署」面板中，将 *当前配置* 设为 **无**。这会清除 `appliedId` 并保留磁盘上的所有已存配置，之后只需点击一次就能回到 3P。直接删除配置的等效操作是 `rm -rf ~/.config/Claude-3p/configLibrary`，这会清除已有配置。以后切回 3P 时，需要在配置向导中重新填写服务商设置。

  在 1P 模式下直接运行 `claude-desktop` 会重新使用 `~/.config/Claude/`。重新添加 `managed-settings.json`，或在已有服务商配置时使用 `--3p`，即可切回 3P。（`deploymentMode` 和配置源由 Anthropic 上游提供，`--1p` 和 `--3p` 是本软件包给启动器添加的便捷参数。）
- **使用 `global` 区域需要在项目中启用 Vertex 全球端点。** 较新的项目默认启用。较早的项目可能需要在 Cloud Console 的 Vertex AI Studio 设置中手动开启。
