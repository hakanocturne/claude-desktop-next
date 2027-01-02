# 隐私与数据传输

[文档目录](../README.md) · [English](../en/privacy.md) · [补丁行为清单](patch-behavior.md)

## 保留官方订阅时怎么选

如果要保留远程控制，先检查 Claude 账号的「设置 → 隐私」，按需关闭帮助改进模型的选项。对命令行，可单独关掉错误报告。P1 的「设置 → 扩展 → 更新与诊断 → Claude Code 命令行 → 终端会话的隐私选项」提供可复制的命令，不会自动执行或写入配置。下面这条命令只影响这次新启动的进程，不会让已经运行的会话重新加载设置。

```sh
env DISABLE_ERROR_REPORTING=1 claude
```

如果希望同时关闭常规使用统计，且能接受远程控制可能不可用，可以用下列命令。关闭使用统计也会停用 CLI 的功能开关评估。需要保留这项能力时，撤掉 `DISABLE_TELEMETRY`，不要把它改成字符串 `"0"`。

```sh
env DISABLE_ERROR_REPORTING=1 DISABLE_TELEMETRY=1 claude
```

长期使用时，可将所需的键合并进 Claude Code 用户设置 `~/.claude/settings.json` 的 `env` 对象。保留其他配置和已有环境变量。使用独立配置目录时，按该目录下的设置为准。以下示例仅关闭错误报告。

```json
{
  "env": {
    "DISABLE_ERROR_REPORTING": "1"
  }
}
```

这些设置有不同的作用范围。

| 选择 | 能控制的内容 | 仍需留意 |
|---|---|---|
| 账号的模型改进选项 | 消费者账号是否允许使用新的聊天、编程会话改进模型 | 请求仍要送达所选模型。安全审查、明确提交的反馈有单独规则。[隐私说明](https://privacy.claude.com/en/articles/10023580-is-my-data-used-for-model-training) |
| `DISABLE_ERROR_REPORTING=1` | CLI 内部错误和堆栈报告 | 不关闭使用统计，保留功能开关评估。 |
| `DISABLE_TELEMETRY=1` | CLI 使用统计 | 可能影响 Remote Control。独立的错误报告另有开关。 |
| `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1` | CLI 更广泛的可选网络活动 | 同样影响功能开关。登录、推理、用户发起的工具请求及 WebFetch 主机安全检查仍可能联网。 |
| 反馈和调查 | `DISABLE_FEEDBACK_COMMAND=1`、`CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY=1` | 主动分享记录时可能包含代码、文件和子代理对话，提交前核对范围。 |

依据 [Claude Code 数据使用说明](https://code.claude.com/docs/en/data-usage) 和 [设置参考](https://code.claude.com/docs/en/settings)。终端启动的 CLI、Desktop 的 Code 子进程和桌面网页分别运行。终端里的临时变量不会改变已打开的 Desktop。桌面宿主和组织策略也可能调整子进程设置。以上开关不能证明 Sift 已关闭。

## 数据会发到哪里

| 操作 | 可能离开本机的内容 | 可用的控制 |
|---|---|---|
| 登录和模型请求 | 登录凭据发给对应服务。提示词、项目上下文、工具结果和已授权的截图可能进入模型请求。 | 订阅会话保留直连。切换服务商前检查历史、搜索和子智能体选项。 |
| Desktop 事件及诊断 | 官方主包的端点表列出网页与子进程的事件上报、主进程崩溃报告和网页性能监测。主包中还有向 `/api/event_logging/v2/batch` 提交的代码。 | 实际启用情况取决于客户端、账号和策略。仅凭静态代码无法判断是否发送。 |
| 第三方推理部署 | `disableEssentialTelemetry` 控制崩溃、错误及性能报告，`disableNonessentialTelemetry` 控制使用统计，`disableNonessentialServices` 涉及额外服务。 | 三项在 20.10192.1 中的本地字段默认值均为 `false`。策略和故障回退可能另有取值。它们仅适用于第三方部署，不能用于关闭订阅网页的遥测。[官方说明](https://claude.com/docs/third-party/claude-desktop/telemetry)和[配置参考](https://claude.com/docs/third-party/claude-desktop/configuration) |
| CLI 反馈与调查 | 错误和堆栈、评分、主动分享的报告各有独立路径。同意分享会话后可能包含子智能体记录和会话日志。 | 可单独关闭反馈入口和会话调查。 |
| WebFetch、MCP 和扩展 | WebFetch 会查询目标主机名以检查安全性。其他工具根据用途访问外部站点。 | 保留安全检查，按需启用连接器。 |
| [虚拟桌面](kvm-desktop.md) | 本地查看器可见完整桌面，模型截图另走电脑操控授权。Sway 模式沿用主机网络，KVM 默认无网卡。 | KVM 联网许可仅本次有效，可能访问局域网和本机网络服务。来宾断网不影响主机发送模型请求。 |
| [数据与存储](storage.md) | 本地窗口管理 Next 的数据。持久化磁盘与快照可保留来宾浏览器登录状态，不单独加密。导入的文件可被来宾应用读取。 | 持久化与自动清理默认关闭。手动传输使用本机文件选择器。配置备份仅包含支持的偏好设置。 |
| [KVM 会话数据盘](storage.md) | 每个本地 Code 会话使用自己的主目录。目录名由会话标识生成摘要，磁盘本身未单独加密。 | 删除对话不会自动删除磁盘和快照。需要时请在「数据与存储」中移除。 |

下面的命令只影响新启动的 CLI。它保留使用统计和功能开关评估，远程控制仍取决于账号、策略和连接方式。

```sh
env DISABLE_ERROR_REPORTING=1 DISABLE_FEEDBACK_COMMAND=1 CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY=1 claude
```

## Linux 样本核对

2027-01-01 对 Linux 安装文件做了静态核对。未标架构的样本为 x86_64。表中是 SHA-256 的前 12 位，未登录、读取对话或截取请求。

| 样本 | 文件摘要，依次为 app.asar 和 ion-dist.asar | Sift | Glistening Summit | Umber Finch |
|---|---|---|---|---|
| 官方 20.3155.2 | `8ea4efa264c1` / `a8a0e1d8cf87` | 主包有服务域名，网页包有配置 | 网页包有名称及报告组件名 | 未命中 |
| 官方 20.10192.1 | `32f76922fc2e` / `0c58ff6a0436` | 主包有服务域名，网页包有配置 | 未命中 | 未命中 |
| 官方 20.10192.1 arm64 | `895e1c24876c` / `0c58ff6a0436` | 与同版 x86_64 一致 | 未命中 | 未命中 |
| Next 20.10192.1-1 本地测试构建 | `7050dc1fe1fa` / `d3d7bc3fc21b` | 与同版官方样本一致 | 未命中 | 未命中 |
| Claude Code 2.1.358 | 可执行文件 `b4867406bbf4` | 未命中 | 未命中 | 未命中 |

**Sift。** Anthropic 在[子处理商清单](https://trust.anthropic.com/subprocessors)中把 Sift 列为反欺诈和滥用检测服务商。[LiteLoaderCC 发布的脱敏记录](https://github.com/LiteLoaderCC/claude-risk-control-report/blob/db48eab9c3461a6c2a9f4c23fb795bae805a6e0e/evidence/sift/capture-2026-12-30.json)来自 macOS arm64 的 Desktop 20.10192.1。登录页和登录后的新会话页各有一条成功的图片请求。两条记录分别包含 77 和 79 个参数，浏览器标识占位符相同，后一条还带账号标识。记录涉及页面、浏览器、屏幕及指纹相关信号。参数个数不等同于独立的个人信息种类。这说明该样本存在跨登录状态关联的可能，不能推断这台 Linux 设备也发过同一请求。

**Glistening Summit 和 Umber Finch。** [社区报告](https://github.com/LiteLoaderCC/claude-risk-control-report/blob/db48eab9c3461a6c2a9f4c23fb795bae805a6e0e/README.md)区分了旧版随包网页、原生桌面程序和命令行。旧版能检出 Glistening Summit，说明对照样本有效。新版没有命中已知名称，但订阅登录可加载动态更新的网页，包内缺少某个名字不能证明线上永远不存在这类功能。名字相近的其他开关也不能作为命中依据。

**Claude Code。** 本次比对的 Desktop 缓存副本与独立安装的 CLI 逐字节相同。二者含事件记录路径和遥测控制项。发现字符串只能证明这些文字存在于文件内，不能据此推算发送次数或数据内容。官方将性能和使用统计、错误报告与推理请求分开说明。工作目录、工具结果和项目上下文可能随实际任务进入模型请求。所查证据不足以认定上述组件窃取聊天、源代码或凭据，也不足以保证所有数据只在本机处理。

## 如何复查

在仓库根目录运行下面的只读脚本，可分别传入其中一个参数。它只扫描指定的两个 ASAR 和 CLI 文件，逐块读取，输出文件大小、摘要和各组标记是否出现。请指定真实的可执行文件，避免只检查了指向另一个程序的启动脚本。

```sh
nice -n 19 ionice -c 3 python3 -I scripts/inspect-client-privacy.py \
  --resources /usr/lib/claude-desktop/resources \
  --cli "$HOME/.local/bin/claude"
```

脚本不启动受查程序，也不访问网络。它不解包压缩内容、不扫描网页缓存或原生模块。域名可能只出现在允许列表，开关名也不表示开关取值。复核新版本时保留完整摘要，分开记录随包代码、实际网络请求和服务端用途。

### 官方版本更新时

[更新检查](../../.github/workflows/version-check.yml)在验证签名、包摘要、版本和架构后，分别读取 amd64、arm64 的原始 ASAR。与[已核对的标记](../../baseline/client-privacy.json)相比，新增和消失的标记都会写入任务摘要。文件摘要和布尔值保存在 `desktop-privacy-review` 构件中。缺少受查文件或对照缺项会使检查失败。标记变化会提示复核，不能自动判定风险。

本地构建在修改 ASAR 前生成 `privacy-amd64.json` 或 `privacy-arm64.json`，报告留在输出目录。旧版未封装的网页目录会提示不支持此检查。CLI 由 Desktop 另行获取，复查时单独传入 `--cli` 和 `--baseline baseline/client-privacy.json`。检查变化对应的调用和部署条件后，再手动更新对照。

## Next 自己会接触哪些数据

- 自动检查会查询 Next 的 GitHub 最新正式版。用 `CLAUDE_NEXT_DISABLE_UPDATE_CHECK=1` 启动可关闭这次运行的自动检查。手动检查仍会查询 GitHub 和官方软件源。模型连通性检查仅在点击后发出，可能产生费用。
- 订阅会话默认直连。[自定义模型](custom-models.md)转发器为兼容服务商重建请求头，不复制订阅令牌和 Cookie。服务商能看到请求中的上下文。按需启用的会话请求头和额外字段也会发给服务商。
- 早期构建的启动日志可能包含链接和参数。P1 在启动和二次启动诊断中省略参数值，减少主题、弹出窗口、电脑操控和自定义模型日志里的网址、启动参数和消息标识。旧日志未改写。日志仍可能有应用名、路径、服务商名称和出错详情，分享前请检查。
- 远程控制诊断省略会话 ID。转发器保留状态码、用量和重试方式，不把服务商返回的错误正文写入这些诊断。
- 处理敏感项目时，只授权必要的目录和应用。不要在未核对权限的情况下安装能读写模型请求、登录网页或网络流量的第三方插件。
