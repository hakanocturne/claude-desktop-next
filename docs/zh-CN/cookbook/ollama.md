# 通过 Ollama 使用本地模型

[文档目录](../../README.md) · [English](../../en/cookbook/ollama.md)

用 [Ollama](https://ollama.com) 在自己的电脑上运行模型，就能在 Code 标签页中像选择 Claude 模型一样选择它。这些会话的提示词和回复都留在本机，无需 API 密钥。聊天标签页、Claude 模型和登录状态等照常使用。如果也想在聊天中使用本地模型，还可以选择另一种方式，见[该选哪种方式？](#该选哪种方式)。

![服务商表单中已选择「Ollama (local)」预设，并勾选「此端点无需 API 密钥」](../../images/cookbook/img/ollama-preset.png)

## 该选哪种方式？

在 Claude Desktop 中使用 Ollama 模型有两种方式，适用的标签页各不相同。

- **在 Code 标签页中与 Claude 模型一起使用，保留 claude.ai 登录。** 本地模型会列在 Code 模型选择器中的 Claude 模型之后。聊天、Cowork 和 Claude 模型继续使用订阅。按照下方第 1 至 4 步，在 **设置 → 扩展 → 模型** 中配置。
- **聊天、Cowork 和 Code 都使用 Ollama，无需登录 claude.ai。** 在第三方推理（3P）模式下，将 Ollama 设为网关。该配置的所有标签页都使用本地模型，无法选用 Claude 模型。可通过三个小文件或 **设置 → 扩展 → 部署** 进行配置，详见[聊天、Cowork 和 Code 都使用 Ollama（3P 模式）](#聊天cowork-和-code-都使用-ollama3p-模式)。

两种方式不能在同一配置中混用，因为 3P 模式下不会列出自定义模型。要同时使用，可以在默认配置中保留登录，另建一个[配置](../profiles.md)运行 Ollama。

第 1 至 3 步（安装 Ollama、设置上下文、拉取模型）适用于两种方式。

## 能实现什么？

Ollama 提供与 Anthropic 模型相同的 Messages API，应用的[自定义模型](../custom-models.md)功能可直接连接 Ollama。在 **设置 → 扩展 → 模型** 中添加一次 Ollama，勾选已拉取的模型，就能在 Code 标签页的模型选择器中看到它们。选用这些模型后，会话仍会执行 Claude Code 完整的工具调用流程，包括读写文件和运行命令，推理由本地模型完成。

开启 **自定义模型** 后，应用会在自身进程中运行一个小型转发器。Code 会话向它发送模型请求。本地模型的请求直接发往 Ollama，无需登录或密钥，其他请求原样转发给 Anthropic。转发器监听一个只有当前用户可以打开的 Unix 套接字，不开放网络端口。

## 准备工作

- 安装本项目打包的 Claude Desktop（任一发行版）。使用 Code 标签页接入时，需要先登录 claude.ai 账号，因为第三方推理（3P）模式下无法使用自定义模型。通过 3P 方式接入则无需登录。
- Ollama 0.14 或更新版本。下文的测量使用 Ollama 0.40.21。
- 硬件需要能快速处理长提示词。即便尚未开始对话，Code 会话的一次请求也包含 43,000 至 48,000 个 token 和 55 个工具（Claude Desktop 19.9903.1、Claude Code 2.1.345）。Claude Code 等待回复首字节约 3 分钟后会重试，每个请求最多等待 15 分钟。使用 Ollama 0.40.21 在一台配有 16 线程 CPU、无 GPU 的笔记本上测试，`qwen3.5:4b` 每秒处理约 30 个 token，未能在时限内回复。`qwen3.5:0.8b` 平均每秒处理约 60 个 token，仍然太慢。只有一个 3.5 亿参数的测试模型能及时读完请求（每秒约 120 至 160 个 token，每轮约 9 分钟），但回复无法使用。**在纯 CPU 设备上，通过 Code 标签页使用本地模型的速度无法满足实际工作需要。** 需要每秒能处理数百个甚至更多 token 的硬件（GPU 或内存充足的 Apple 芯片），以及支持工具调用的模型。在配备 11 GB 显存的显卡上（Claude Desktop 19.9903.1-3、Ollama 0.40.22），处理速度足够快。聊天约 5 秒即可回复，Code 标签页中一次包含 44,607 个 token 的请求约 40 秒完成。此时效果取决于模型的工具调用能力。实测 Llama 3.1 系列的一个 8B 模型无法应对 Claude Code 的 37 至 56 个工具。详见 [3P 模式下的实际表现](#3p-模式下的实际表现)。直接使用 `claude` 命令行程序时，每次请求约 12,000 个 token，在同一台只有 CPU 的电脑上，`qwen3.5:4b` 能够完成一次工具调用并回答一个简单问题。

## 1. 安装 Ollama

根据 [ollama.com/download](https://ollama.com/download) 上的官方说明安装 Ollama。也可以根据环境选择以下方式。

- **NixOS** 可使用 `services.ollama` 选项。
- **容器** 可使用 `ollama/ollama` 镜像。

检查 Ollama 是否已运行。

```bash
curl -s http://localhost:11434/api/version
```

## 2. 以 128k 上下文启动 Ollama

Ollama 默认分配给模型的上下文较小（测试设备上为 4096 个 token，显存低于 48 GiB 的设备通常为 4k 至 32k）。此应用的请求要大得多，请 **在发送第一条消息前增大上下文窗口**。否则可能遇到以下两种情况。

- **报错。** 较新的模型系列（例如实测的 `qwen3.5`）会显示 “Couldn't complete this reply.” 提示卡和 `API Error: 400 the prompt is longer than the context length currently available to the model; shorten the prompt, adjust the context length in settings, or use a model with a longer context length`，随后结束本轮对话。错误中的 “settings” 指 Ollama 的设置，需要在 Ollama 中调整。
- **没有报错，但答非所问。** 对于较早的模型系列（实测包括 `qwen2.5:7b`、`llama3.1:8b`、`qwen3:1.7b`），Ollama 会将提示词截断到上下文能容纳的长度。一次测试中，约 14,000 个 token 只保留了 2,047 个，模型的回答与提问毫无关系。

这两种情况的原因和解决办法相同。在 `ollama run` 或 Open WebUI 中使用同一模型可以正常回答简短问题，是因为那里的提示词很短。

各种用途建议分配的上下文大小如下。不同模型的分词器会让实际请求大小略有差异。

| 用途 | 请求大小 | 给 Ollama 分配的上下文 |
|---|---|---|
| 3P 模式的聊天，**桌面应用首页** 设为 `no-vm` | 约 14,000 至 15,000 个 token，14 个工具 | 32k 足够 |
| 3P 模式的聊天，使用默认首页 | 30,000 至 32,000 个 token，17 个工具 | 至少 48k |
| 3P 模式的 Code 会话 | 约 30,000 个 token，37 个工具 | 至少 48k |
| 在 Code 标签页中与 Claude 一起使用（模型页面） | 44,600 至 47,200 个 token，56 个工具 | 预设声明为 128k。要容纳几轮对话至少需要 64k |

上下文要容纳请求、对话历史和回复。一次 Code 标签页首轮测试在 49,152 个 token 的窗口中只剩约 4,500 个 token，难以继续工作。除了模型权重，上下文也会占用内存。在一张 11 GB 显卡上，`llama3.1:8b`（权重占 4.9 GB）使用 49,152 个 token 的上下文时共占用 8.3 GB，`qwen2.5:7b` 使用 32,768 个 token 的上下文时占用 5.7 GB。上下文不能超过模型自身的上限，可运行 `ollama show <model>` 查看 “context length”（`qwen2.5:7b` 的上限为 32768）。

**方式一：为整个服务器设置。** 启动服务器时指定上下文长度。

```bash
OLLAMA_CONTEXT_LENGTH=64000 ollama serve
```

如果通过 Code 标签页接入，请使用 `128000`。如果使用 systemd，运行 `sudo systemctl edit ollama` 并添加以下内容。

```
[Service]
Environment="OLLAMA_CONTEXT_LENGTH=64000"
```

然后运行 `sudo systemctl restart ollama`。使用 Ollama 桌面应用（Windows、macOS）时，可在其设置中使用上下文长度滑块。

**方式二：为单个模型设置，无需重启。** 创建一个单独指定上下文长度的模型副本。

```bash
printf 'FROM qwen2.5:7b\nPARAMETER num_ctx 32768\n' > Modelfile
ollama create qwen2.5-32k -f Modelfile
```

副本与原模型共享权重，无需重新下载。在应用中填写副本名称（`qwen2.5-32k`）。使用 3P 模式时填入「模型列表」，使用「模型」页面时在服务商卡片上添加该模型。

应用无法代为增大上下文。它使用的 Ollama `/v1/messages` 端点会忽略随请求发送的 `num_ctx`。即使通过 Ollama 自身的 API 以更大的上下文加载了模型，下一次 `/v1/messages` 请求也会按默认上下文重新加载它。

发送第一条消息后，查看实际使用的上下文长度（CONTEXT 列）。

```bash
ollama ps
```

通过 Code 标签页接入时，预设为模型声明了 128k 的上下文。接近声明上限时，应用会自动压缩对话。如果 Ollama 实际分配的窗口小于 128k，长会话会先达到 Ollama 的上限，因上下文错误而中止。因此，这种方式最好给 Ollama 分配完整的 128k 上下文，或者尽量缩短会话。

应用会显示实际使用的上下文大小。通过 Code 标签页接入时，服务商卡片上的 **测试**（第 4 步）会在结果中给出该值，例如 “Provider ollama answered (qwen3-coder, HTTP 200). Ollama runs it with a context of 131,072 tokens.”。当上下文不超过 48,000 个 token 时，结果会显示为警告。3P 模式下，如果 Ollama 运行在本机，**设置 → 扩展 → 部署** 会在 **网关基础 URL** 下方显示实际上下文。

![模型页面上两个 Ollama 服务商的测试结果，4,096 个 token 的上下文显示警告，49,152 个 token 的上下文显示与声明值 128k 的差异](../../images/cookbook/img/ollama-models-test-context.png)

## 3. 拉取支持工具调用的模型

Claude Code 依赖工具调用完成工作，因此模型必须支持工具调用。Ollama 的 Claude Code 说明页列出了 `qwen3-coder`、`gpt-oss:20b` 和 `glm-4.7-flash` 等模型。拉取你要使用的模型，例如下方这个。

```bash
ollama pull qwen3.5:4b
```

并非每个模型都适用。已知 Llama 4（Scout 和 Maverick）和 Llama 3.1 的效果较差，参见[故障排查](#故障排查)。

## 4. 在「模型」页面中添加 Ollama

1. 打开 **设置 → 扩展 → 模型**，点击 **添加服务商**。
2. 选择 **Ollama (local)** 预设。它会填入基础 URL `http://localhost:11434`，勾选 **此端点无需 API 密钥**，并在密钥字段显示「无需密钥，仅在端点要求时填写」。点击 **添加服务商**。请勿在基础 URL 后添加 `/v1`，应用会自行追加路径。如果将基础 URL 改为 `http://127.0.0.1:11434`，也要将模型列表 URL 改为同一主机。两者主机不同时，应用会拒绝该模型列表 URL。
3. 在服务商卡片上点击 **获取模型**。应用会读取 Ollama 的模型列表（`/v1/models`），勾选已经拉取的模型即可。也可以点击 **添加模型**，严格按 `ollama list` 显示的名称输入，例如 `qwen3.5:4b`。

   ![已开启「自定义模型」的模型页面，包含转发说明、四项限制，以及标有「无需 API 密钥」并列出一个已获取模型的 Ollama 服务商卡片](../../images/cookbook/img/ollama-provider-card.png)

   卡片上会显示「无需 API 密钥」。
4. 点击卡片上的 **测试**。应用会发送一个最简请求，方便在开始会话前发现地址错误或 Ollama 未运行等问题。
5. 开启页面顶部的 **自定义模型** 开关。
6. 点击 **重新加载 Code 标签页**。本地模型会出现在选择器中，排在 Claude 模型之后。

   ![Code 标签页的模型选择器中，本地模型列在 Claude 模型之后](../../images/cookbook/img/ollama-model-picker.png)

7. 新建 Code 会话，在模型选择器中选择模型并发送消息。请先阅读[准备工作](#准备工作)。如果硬件处理提示词的速度太慢，会话会因连接问题中止，收不到回复。

预设为模型声明 128k 的上下文窗口，卡片上的模型信息会显示 “128k context”。应用会将此值告知 Claude Code，表示模型可容纳的上下文长度，方便会话在达到上限前压缩对话。如果启动 Ollama 时设置了更大的上下文，可点击模型旁的 **编辑**，在上下文列表中选择更大的值（200k，见[上下文窗口](../custom-models.md#上下文窗口)）。表单会提示，同一会话中未标为 1M 的自定义模型都使用其中最小的窗口，并显示当前值，例如 “Now: 128k.”。如果声明的窗口大于 Ollama 实际分配的窗口，提示词就可能被拒绝。

## 速度与思考

小模型默认在回答前先「思考」，首轮大部分时间可能都花在这里。在服务商卡片上点击模型旁的 **编辑**，取消勾选 **思考**，模型就能更快地回答。

## 限制

- **仅适用于本地 Code 会话。** 不适用于 SSH、WSL、Cowork 或 Dispatch 会话，也不适用于 3P 模式。
- **需要登录 claude.ai 账号**，因为 Claude 模型继续使用订阅。
- **同一个 Code 会话只能在自定义模型和远程控制之间二选一。** Claude Code 要求使用远程控制的会话直接连接 api.anthropic.com。在使用 Claude 模型的会话中开启远程控制，会话会重启并停用自定义模型。使用自定义模型的会话无法开启远程控制。参见[远程控制](../custom-models.md#远程控制)。
- **模型必须支持工具调用**，工具调用的质量直接影响 Claude Code 的使用效果。小模型使用工具时比 Claude 模型更容易出错。
- **如果已配置其他网关**（设置了基础 URL 或 `CLAUDE_CODE_USE_*` 变量，来源为环境变量或 `~/.claude/settings.json`，使用了受管理的服务商，或处于 3P 模式），模型列表不会显示自定义模型。「模型」页面会说明原因和解除冲突的方法。
- **一个 128k 模型就会影响其他模型的窗口大小。** 同一会话内，所有未标为 1M 的自定义模型共用一个声明值，即所有已启用模型中最小的窗口。因此，一个 128k 的 Ollama 模型会让所有会话中的其他非 1M 自定义模型也使用 128k。如果想同时使用较大窗口的托管模型，可将其标为 1M。参见[上下文窗口](../custom-models.md#上下文窗口)。
- **经转发的 Code 会话内启动的任何程序**（shell 命令、钩子、MCP 服务器）均可访问转发器，进而使用你配置的服务商。请只在此处运行可信程序。
- 如果关闭开关时转发器已经启动，它会继续为已打开的会话服务，直到应用退出。但从关闭开关起，这些会话发给自定义模型的请求就会被拒绝。

## 聊天、Cowork 和 Code 都使用 Ollama（3P 模式）

在[第三方推理](../third-party-inference.md)模式下，应用会将模型请求全部发往指定网关，Ollama 就可以充当这个网关。启动页随后会显示 “Claude is set up to run through a custom gateway using the configuration saved on this device. No Claude.ai account needed.”，即 Claude 将按设备上保存的配置使用自定义网关，无需 Claude.ai 账号。模型请求只会发送给 Ollama。首次使用时，应用本身仍会从 Anthropic 下载 Claude Code。使用默认首页时还会下载 Cowork 虚拟机包。

![3P 模式中由 qwen3:1.7b 回复的聊天，输入框下方显示模型名称](../../images/cookbook/img/ollama-3p-chat.png)

**首先给 Ollama 分配至少 32k（使用 `no-vm` 的聊天）或 48k（默认首页、Code）的上下文。** Ollama 默认的窗口较小。上下文不足时，本轮对话可能以 “Couldn't complete this reply.” 和 400 错误结束，也可能得到与问题完全无关的回答。设置方法见[第 2 步](#2-以-128k-上下文启动-ollama)。

发出一条消息后，**设置 → 扩展 → 部署** 会在 **网关基础 URL** 下方显示 Ollama 为已加载模型实际分配的上下文，例如 “Ollama 0.40.22 answers at this address. Loaded now: qwen2.5-32k with a context of 32,768 tokens.”。上下文小于 32,000 个 token 时会显示警告。点击 **重新检查** 可再次查询。

![设置 → 扩展 → 部署，网关基础 URL 下方显示警告，当前加载的模型只分配到 4,096 个 token 的上下文](../../images/cookbook/img/ollama-deployment-context.png)

在 3P 模式中，聊天的每一轮都和 Code 会话一样，会发出包含工具列表的 Claude Code 请求，比普通聊天请求复杂。因此能否正常使用仍取决于两个条件：模型支持工具调用（第 3 步），硬件能快速处理长提示词。具体数据见 [3P 模式下的实际表现](#3p-模式下的实际表现)。

### 配置项

| 「部署」页面的设置 | 配置键 | Ollama 的值 |
|---|---|---|
| 推理服务商 | `inferenceProvider` | `gateway` |
| 网关基础 URL | `inferenceGatewayBaseUrl` | `http://localhost:11434`，末尾不要加 `/v1`（应用会自行追加路径） |
| 网关 API 密钥 | `inferenceGatewayApiKey` | 任意值，例如 `ollama`。Ollama 会忽略它，但应用需要填入密钥才能启动会话 |
| 网关认证方式 | `inferenceGatewayAuthScheme` | `bearer` |
| 模型列表 | `inferenceModels` | 使用 `ollama list` 显示的完整名称，首个模型为默认模型。也可以将此项留空，开启 **自动发现模型**（`modelDiscoveryEnabled`）读取 Ollama 的模型列表 |
| 桌面应用首页 | `desktopHome` | `no-vm`，聊天无需启动 Cowork 虚拟机，请求大小也会减少约一半。推荐本地模型使用 |
| 流式响应空闲超时时间（秒） | `inferenceStreamIdleTimeoutSec` | 较慢的硬件上设为 `1800`。使用默认值时，请求约 6 分钟没有返回任何数据就会被中断并重发 |

![3P 模式下的设置 → 扩展 → 部署页面，显示 1P / 3P 开关和设为 http://localhost:11434 的网关基础 URL](../../images/cookbook/img/ollama-3p-deployment.png)

还需开启 **设置 → 扩展 → 社区 → 允许使用非 Anthropic 模型**。否则，应用会移除名称不像 Claude 的所有模型，Ollama 模型会全部被移除。

### 方式 A：通过文件设置第二个配置

这种方式保留默认配置及其中的 claude.ai 登录，新配置无需登录。准备三个文件后启动一次即可。请用 `ls ~/.config | grep Claude-` 检查现有配置，选择一个尚未使用的名称。下方命令会覆盖该配置中的 `_meta.json` 和 `claude-desktop-extra.json`。

```bash
P=ollama   # the profile name
D="$HOME/.config/Claude-$P-3p"
ID=$(cat /proc/sys/kernel/random/uuid)
mkdir -p "$D/configLibrary"
cat > "$D/configLibrary/$ID.json" <<'EOF'
{
  "inferenceProvider": "gateway",
  "inferenceGatewayBaseUrl": "http://localhost:11434",
  "inferenceGatewayApiKey": "ollama",
  "inferenceGatewayAuthScheme": "bearer",
  "inferenceModels": ["qwen3:1.7b"],
  "desktopHome": "no-vm",
  "inferenceStreamIdleTimeoutSec": 1800
}
EOF
printf '{ "appliedId": "%s", "entries": [{ "id": "%s", "name": "Ollama" }] }\n' "$ID" "$ID" > "$D/configLibrary/_meta.json"
echo '{ "allowNonAnthropicModels": true }' > "$D/claude-desktop-extra.json"
claude-desktop --profile=$P
```

上述命令使用 `qwen3:1.7b`，即下文测量所用的小模型（通过 `ollama pull qwen3:1.7b` 拉取）。可以改成你要使用的模型。应用打开后会显示 “Welcome to Claude”，点击 **继续**，输入框的模型选择器中就会出现该模型。

![3P 模式的首页，已展开的模型选择器中列出了 Ollama 模型](../../images/cookbook/img/ollama-3p-picker.png)

- 配置文件必须以 UUID 命名，且 `_meta.json` 必须指向这个 ID。如果缺少 `_meta.json`，或文件名使用了其他格式，应用会按个人模式启动，显示 “Claude for Linux” 和 **开始使用**。
- `claude-desktop-extra.json` 用于设置 **允许使用非 Anthropic 模型** 开关。首次启动前已写入该设置，无需再重启。
- 首次启动时，应用会使用桌面密钥环封存密钥（实测使用 GNOME Keyring）。之后，文件中存储的是 `__sealed__` 值，只有当前用户可以读取此文件。
- 以后可运行 `claude-desktop --profile=ollama` 启动该配置。要添加应用菜单项和 `claude-desktop-ollama` 命令，参见[多配置](../profiles.md)。

### 方式 B：通过「部署」页面设置

如果已经登录某个配置，想将它切换到 Ollama，可以使用此方法。未登录时应用中没有「设置」入口，请使用方式 A。

1. 打开 **设置 → 扩展 → 部署**，在 *推理与连接* 中将 **推理服务商** 设为 `gateway`。选中后即会显示网关相关字段。
2. 按照[配置项](#配置项)中的说明填写各项。**模型列表** 每行填一个名称，填完后要点击该项单独的 **保存** 按钮。

3. 将页面顶部的开关切换到 **3P**，按提示重启应用。
4. 进入 3P 模式后，在 **设置 → 扩展 → 社区** 的 **模型与第三方推理** 分组中，开启 **允许使用非 Anthropic 模型**，然后再次重启。该开关按模式分别保存，因此需要在 3P 模式下设置。在此之前，模型选择器会显示灰色的 “Default model”，并出现琥珀色的 “Configuration may need attention” 横幅。
5. 新建聊天，选择模型并发送消息。

要切回 claude.ai 登录，将同一开关切换到 **1P**，或使用 `claude-desktop --1p` 启动。Ollama 配置会保留在磁盘上。

### 3P 模式下的实际表现

以下数据使用 Claude Desktop 19.9903.1-2 和 Ollama 0.40.21 在一台配备 16 线程 CPU、无 GPU 的笔记本上测得。除非另有说明，模型为 `qwen3:1.7b`，上下文长度为 40960。

- **请求大小。** 将 **桌面应用首页** 设为 `no-vm` 时，聊天每轮约 14,000 个 token，包含 14 个工具。使用默认首页时为 30,000 至 32,000 个 token，包含 17 个工具。3P 模式的 Code 会话每次请求约 29,000 个 token，包含 37 个工具。Ollama 的上下文必须容纳请求和回复，各种情况的建议值见[第 2 步](#2-以-128k-上下文启动-ollama)的表格。
- **默认首页会启动 Cowork 虚拟机。** 发送第一条聊天消息时，应用会直接启动虚拟机，不会先询问。它需要 KVM，会下载 1.4 GB 的数据，占用约 12 GB 磁盘空间。使用 `no-vm` 可以省去这些步骤。此时聊天仍支持文件上传、项目和插件，但无法使用文件夹相关功能（「添加文件夹」「定时任务」）和 shell 工具。
- **速度。** 使用 `no-vm` 并将流式响应空闲超时设为 1800 秒后，一次测试约 7 分钟收到首条回复（367 秒后收到首字节），另一次约 10 分钟。使用默认超时时间时，请求在约 6 分钟后中断，重试后收到了回复，距最初发送约 8 分钟。使用默认首页时，首条回复耗时约 23 分钟，同一次聊天中的第二轮耗时 231 秒。新建聊天又要冷启动，两次聊天之间仅复用了约 6,400 个提示词 token。纯 CPU 设备可以用来试验，实际工作时速度太慢。
- **使用 GPU。** Claude Desktop 19.9903.1-3 通过本地端口转发连接到局域网中的另一台电脑（见本节最后一项），后者运行 Ollama 0.40.22，显卡配备 11 GB 显存。聊天中使用 `no-vm` 和 `qwen2.5:7b` 的 32k 副本时，第一条回复耗时 5.2 秒（提示词 13,939 个 token），同一聊天的第二轮耗时 1.3 秒，回答均合理。相同聊天改用 Ollama 默认上下文时，6.5 秒后给出了答非所问的回复。使用 `no-vm` 和 `llama3.1:8b` 的 48k 副本时，4.5 秒后收到回复，开头多了一个 “assistant”，还拒绝了一个无害请求。3P 模式的 Code 会话使用 `llama3.1:8b`（48k 副本）时，6.9 秒后收到回复。模型只描述了命令，没有调用工具，文件也没有改动。通过 Code 标签页（模型页面）使用 `llama3.1:8b`（48k 副本）时，提示词共 44,607 个 token，36 秒后收到首字节，40 秒后完成。模型把工具调用写成了普通文本，也没有修改任何文件。使用 GPU 后，速度足以应付聊天，也能用于 Code，实际效果取决于模型的工具调用能力。Llama 3.1 系列的 8B 模型应付不了 Claude Code 的 37 至 56 个工具。`qwen2.5:7b` 在 3P 模式下聊天效果不错，但其最大上下文只有 32,768 个 token，无法满足通过 Code 标签页接入的需要。

  ![在 3P 模式中使用局域网显卡运行 qwen2.5:7b 的 32k 副本并回复聊天](../../images/cookbook/img/ollama-3p-chat-gpu.png)

- **模型。** 第 3 步有关工具调用的建议在此同样适用。在较慢的硬件上还有一个问题，部分模型在请求中断后会让 Ollama 重新读取整段提示词。`qwen3.5:4b`（上下文 32768）和 `qwen3.5:0.8b` 都有这种表现。在这台 CPU 设备上使用默认首页和默认超时时间时，两个模型始终没能回复。尚未用 `no-vm` 测试这两个模型。`qwen3:1.7b` 会保留已读取的内容，因此重试时可以续读。此规模的模型适合验证配置，很难用于实际工作。有一次它把工具调用直接当作文本输出了。
- **无法关闭思考。** 选择器中只列出模型。将 **模型默认推理强度** 设为 `low` 后，该值确实随请求发出，但模型仍会在回复前思考。通过 Code 标签页接入时，可以使用模型的 **思考** 复选框关闭此功能。
- **标题。** 每轮开始前会向模型发送两次生成聊天标题的请求，分别在 15 秒和约 30 秒后放弃等待。模型速度太慢时，聊天会保留首条消息作为标题。
- **Cowork 和 Code。** Cowork 需要默认首页和本地 Cowork 虚拟机（见 [Cowork 配置](../cowork.md)），3P 模式下无法使用云端 Cowork。Code 会话和聊天以相同方式向 Ollama 发送请求。上文已给出使用 GPU 运行一轮 Code 会话的结果（文件未被修改）。此次未测试 Cowork 任务。
- **Ollama 在另一台电脑上。** 应用只对以下地址接受明文 `http://` 连接：`localhost`、`127.0.0.1` 和 `[::1]`。其他主机需要 `https://`。可以将本地端口转发到另一台电脑，并把本地地址填为网关基础 URL。例如将网关基础 URL 设为 `http://localhost:11435`，事先运行 `ssh -L 11435:localhost:11434 <other-host>` 或 `socat TCP-LISTEN:11435,bind=127.0.0.1,fork,reuseaddr TCP:<other-host>:11434`。另一台电脑上的 Ollama 必须监听网络接口（使用 socat 时需设置 `OLLAMA_HOST=0.0.0.0`）。

## 故障排查

- **模型选择器中没有本地模型。** 可能是 **自定义模型** 开关未开启、卡片上没有勾选模型、Code 标签页尚未重新加载，或已配置其他网关。「模型」页面会显示原因，参见[故障排查](../troubleshooting.md#模型选择器中缺少自定义模型)。
- **出现 “Couldn't complete this reply.” 及 “API Error: 400 the prompt is longer than the context length currently available to the model”。** Ollama 的上下文小于本次请求。提示中的 “context length in settings” 需要在 Ollama 设置中调整。最快的解决办法是创建上下文更大的模型副本（使用 `PARAMETER num_ctx`，见[第 2 步](#2-以-128k-上下文启动-ollama)），然后在应用中填写副本名称。用 `ollama ps` 检查 CONTEXT 列。只有当提示词超过模型声明的窗口大小（预设为 128k）时，应用才会将服务商的上下文错误转换为 Claude Code 的压缩并重试信号。未超过此值时，会话会直接收到 Ollama 的错误。

  ![聊天以 “Couldn't complete this reply” 和 Ollama 的上下文错误结束](../../images/cookbook/img/ollama-context-error.png)
- **回答与问题毫无关系。** 在较早的模型系列中（实测包括 `qwen2.5:7b`、`llama3.1:8b`、`qwen3:1.7b`），上下文太小时不会报错。Ollama 会将提示词截断到窗口能容纳的长度，模型只根据剩下的内容回答。解决方法相同，增大上下文（见[第 2 步](#2-以-128k-上下文启动-ollama)），再检查 `ollama ps`。

  ![qwen2.5:7b 在 Ollama 默认上下文下的聊天，模型却在回答用户从未问过的图表问题](../../images/cookbook/img/ollama-context-cut.png)
- **模型回复 “the provided functions are insufficient”、重复 “assistant”，或将工具调用写成文本。** 模型或 Ollama 为它提供的模板无法使用 Claude Code 的工具。Llama 4 是已知案例。只要请求中带有工具，Ollama 的模板就会替换调用方的系统提示词，使模型不再知道该做什么。Llama 3.1（实测 `llama3.1:8b`）可能在回复开头加上 “assistant”、只描述命令而不调用工具，或直接输出工具调用文本（“To best answer the prompt, I will use the following function call: ...”）。请改用第 3 步中的模型（`qwen3-coder`、`gpt-oss:20b`、`glm-4.7-flash`）。
- **出现 “Connection problem - Check your internet connection, VPN, or proxy and try again” 及 “No response from API (waited 3m, then 15m on the retry)”。** 本地模型无法在 Claude Code 规定的时间内读完会话请求（43,000 至 48,000 个 token）。首字节等待时间约 3 分钟，超时后会重试，每个请求最多等待 15 分钟。请使用 GPU 或内存充足的 Apple 芯片设备（每秒处理数百个或更多 token），并取消勾选 **思考**。纯 CPU 设备即便使用 0.8B 模型也达不到要求。
- **一轮对话结束后看不到任何回答。** 请求规模超出了小模型的处理能力，模型没有生成可用内容。请改用更大且支持工具调用的模型。对部分模型来说，点击「重试」会让 Ollama 从头读取整个请求，等待自动重试通常更好。
- **“Couldn't switch to \<model>. Claude Code couldn't reach the API to confirm the model. Pick it again in a moment.”** Ollama 仍在处理其他请求。等它空闲后重新选择模型。
- **每轮对话都要几分钟。** Code 会话的一次请求包含 43,000 至 48,000 个 token。可取消勾选 **思考**（见上文）、改用较小的模型，或在有 GPU 的电脑上运行 Ollama。`ollama ps` 可显示模型运行在 GPU 还是 CPU 上。
- **出现 “connection refused” 或测试失败。** Ollama 未运行，或监听的是其他地址。请检查基础 URL，末尾不要加 `/v1`。
- **测试提示模型未知。** 严格按 `ollama list` 显示的完整名称填写，包括标签（例如 `qwen3.5:4b`）。
- **出现 “The custom model ... cannot run in this session” 或 “\<id> is no longer configured ...”。** 前者表示该会话未通过转发器，后者表示经转发的会话请求了已移除或已停用的模型。参见[故障排查](../troubleshooting.md#提示the-custom-model-x-cannot-run-in-this-session)。

3P 模式下的日志位于 `~/.config/Claude-<profile>-3p/logs/`，默认配置的日志位于 `~/.config/Claude-3p/logs/`。

- **出现 “Couldn't complete this reply.” 和有关上下文长度的 400 错误，或回答与问题无关。** Ollama 的上下文太小。参见上面对应的两项说明，为 Ollama 分配至少 32k（使用 `no-vm` 的聊天）或 48k 上下文，详见[第 2 步](#2-以-128k-上下文启动-ollama)。
- **出现 “Your provider setup needs a fix”（“Some required fields are missing or malformed. Open Setup to finish configuring it.”），模型选择器为空。** 缺少网关 API 密钥，可填入任意值，例如 `ollama`。填入应用不接受的设置值也会出现此情况。配置日志目录中的 `main.log` 会指出具体设置项。
- **“Default model” 显示为灰色，并出现 “Configuration may need attention” 横幅。** 可能是 **允许使用非 Anthropic 模型** 未开启、开启后未重启应用，或在 1P 模式下开启了此开关。开启并重启后，`grep cdb-models ~/.config/Claude-<profile>-3p/logs/claude-patches.log | tail -n 1` 应输出 `[cdb-models] installed - non-Anthropic model bypass active`。
- **先出现 “Nothing new from Claude for 3 minutes”，然后提示 “Request failed. Retrying now (attempt 1 of 10)”。** 模型未及时返回首字节。将 **流式响应空闲超时时间（秒）** 设为 `1800`，将 **桌面应用首页** 设为 `no-vm`，并使用处理提示词更快的硬件。
- **启动应用时出现 “Claude for Linux” 和「开始使用」，没有显示 “Welcome to Claude”。** 应用找不到已保存的配置。请检查 `configLibrary/` 中的文件是否以 UUID 命名，以及 `_meta.json` 是否存在。尚未配置过的用户配置无法仅凭 `claude-desktop --3p` 切换到 3P。
- **配置窗口（开发者 → 配置第三方推理）提示 “Doesn't look like an Anthropic model”。** **允许使用非 Anthropic 模型** 处于关闭状态。可以使用方式 A，在首次启动前设置好开关，或在 3P 模式下开启开关、重启应用后再打开该窗口。

## 其他本地服务器

其他在 `/v1/messages` 提供 Messages API 的本地服务器也可以按相同方式接入，包括 llama.cpp 的 `llama-server`（启动时带 `--jinja`）、LM Studio 和 vLLM。点击 **添加服务商**，跳过预设选择，输入基础 URL（不加 `/v1`），勾选 **此端点无需 API 密钥**（帮助文字为 “On for a server that takes requests without a key”）。本次只测试了 Ollama，其他服务器尚未测试。

如果服务商位于其他电脑且无需密钥，「模型」页面会提示「此端点位于其他设备上，向它发送的请求将不带密钥」。这里的「本机」指 `localhost`、127.0.0.0/8 和 `[::1]`。

## 另请参阅

- [自定义模型](../custom-models.md)：所有设置、上下文窗口规则和限制。
- [Linux 上的第三方推理](../third-party-inference.md)：3P 模式的所有配置项和接入方式，以及如何在 1P 和 3P 之间切换。
- [故障排查](../troubleshooting.md)：自定义模型相关问题。
- [Ollama](https://ollama.com)：官方文档中列出了适合 Claude Code 的模型。
