# Privacy and data transfers

[Documentation](../README.md) · [简体中文](../zh-CN/privacy.md) · [Patch behavior](patch-behavior.md)

## Keeping a subscription and Remote Control

Review the model improvement preference under **Settings → Privacy** in your Claude account. For the CLI, you can turn off error reporting independently. In P1, **Settings → Extra → Maintenance → Claude Code CLI → Privacy options for a terminal session** offers copyable examples without executing them or writing your settings. The following command starts one new process with the setting and leaves existing sessions alone.

```sh
env DISABLE_ERROR_REPORTING=1 claude
```

To also opt out of usage metrics, use the following command. Disabling metrics also disables feature flag evaluation, which can make Remote Control unavailable. To restore that capability, unset `DISABLE_TELEMETRY` instead of setting it to the string `"0"`.

```sh
env DISABLE_ERROR_REPORTING=1 DISABLE_TELEMETRY=1 claude
```

For a persistent choice, merge the desired keys into the `env` object in the Claude Code user settings at `~/.claude/settings.json`, keeping other settings and variables. If you use a separate configuration directory, use its settings file. This example turns off error reporting only.

```json
{
  "env": {
    "DISABLE_ERROR_REPORTING": "1"
  }
}
```

| Control | Scope | Limits |
|---|---|---|
| Model improvement preference | Use of new consumer chats and coding sessions to improve models | The chosen model still receives requests. Safety reviews and feedback you explicitly submit have separate rules. See [training policy](https://privacy.claude.com/en/articles/10023580-is-my-data-used-for-model-training). |
| `DISABLE_ERROR_REPORTING=1` | CLI internal errors and stack traces | Leaves usage metrics and feature flag evaluation in place. |
| `DISABLE_TELEMETRY=1` | CLI usage metrics | Can affect Remote Control. Error reporting has its own switch. |
| `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1` | A broader set of optional CLI services | Also affects feature flags. Sign-in, inference, requested tools and the WebFetch hostname safety check can still use the network. |
| Feedback and surveys | `DISABLE_FEEDBACK_COMMAND=1` and `CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY=1` | Review the scope before sharing a transcript. It may include code, file contents and subagent conversations. |

See [Claude Code data usage](https://code.claude.com/docs/en/data-usage) and [settings](https://code.claude.com/docs/en/settings). A standalone CLI, a Code process spawned by Desktop and the web renderer are separate. Shell variables on a new command do not change an existing Desktop process. The host and organization policies can affect child process settings. These switches give no assurance that Sift is off.

## Where data may go

| Action | What can leave the machine | Available control |
|---|---|---|
| Sign-in and inference | Credentials go to the relevant service. Prompts, project context, tool results and approved screenshots can enter model requests. | Leave Claude starts direct. Review history, search and agent choices before switching providers. |
| Desktop events and diagnostics | The packaged endpoint table includes renderer and subprocess events, main-process crash reports and web performance monitoring. The main bundle includes a call to `/api/event_logging/v2/batch`. | Client version, account and policy may affect activity. Static code cannot establish that a request ran. |
| Managed third-party inference | `disableEssentialTelemetry` covers crashes, errors and performance, `disableNonessentialTelemetry` covers usage analytics and `disableNonessentialServices` covers extra services. | All three have local defaults of `false` in 20.10192.1. Policy and fallback values can differ. The fields apply only to third-party deployments and cannot disable subscription website telemetry. See [telemetry](https://claude.com/docs/third-party/claude-desktop/telemetry) and [configuration](https://claude.com/docs/third-party/claude-desktop/configuration). |
| CLI feedback | Errors, survey ratings and voluntary reports have separate paths. Sharing a session may include subagent transcripts and raw logs. | Feedback commands and surveys have separate controls. |
| WebFetch, MCP and extensions | WebFetch checks a hostname for safety. Other tools can contact external services. | Keep the safety check. Review unused connectors. |
| [Virtual desktop](kvm-desktop.md) | The viewer sees the full desktop. Model captures follow Computer Use grants. Sway inherits host networking. KVM has no NIC by default. | One-time networking can reach services on the host or LAN. An offline guest does not block model requests from the host. |
| [Data and storage](storage.md) | A local window manages Next data. Guest disks and snapshots may retain sign-ins and have no separate encryption. Guest apps can read imported files. | Persistence and automatic cleanup start off. File transfers use native pickers. Exports of preferences contain only supported settings. |
| [KVM session disks](storage.md) | The guest home is separate for each local Code session. The directory name uses a digest of the session ID. Images have no separate encryption. | Removing the conversation leaves disks and snapshots in place. Remove them in Data and storage. |

This command applies to one CLI launch. It retains usage metrics and feature flag evaluation. Remote Control still depends on the account, policy and connection.

```sh
env DISABLE_ERROR_REPORTING=1 DISABLE_FEEDBACK_COMMAND=1 CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY=1 claude
```

## Linux samples

Static checks on 2027-01-01 covered the following Linux files, x86_64 unless marked otherwise. The first 12 digits of each SHA-256 identify the sample. No login, conversation access or request capture was involved.

| Sample | SHA-256 prefixes for app.asar and ion-dist.asar respectively | Sift | Glistening Summit | Umber Finch |
|---|---|---|---|---|
| Official 20.3155.2 | `8ea4efa264c1` / `a8a0e1d8cf87` | Host in main, configuration in web bundle | Name and browser report component in web bundle | No match |
| Official 20.10192.1 | `32f76922fc2e` / `0c58ff6a0436` | Host in main, configuration in web bundle | No match | No match |
| Official 20.10192.1 arm64 | `895e1c24876c` / `0c58ff6a0436` | Same indicators as x86_64 | No match | No match |
| Next 20.10192.1-1 local test build | `7050dc1fe1fa` / `d3d7bc3fc21b` | Same indicators as the corresponding official sample | No match | No match |
| Claude Code 2.1.358 | Executable `b4867406bbf4` | No match | No match | No match |

**Sift.** Anthropic's [subprocessor list](https://trust.anthropic.com/subprocessors) identifies Sift as a fraud and abuse detection provider. [LiteLoaderCC's sanitized capture](https://github.com/LiteLoaderCC/claude-risk-control-report/blob/db48eab9c3461a6c2a9f4c23fb795bae805a6e0e/evidence/sift/capture-2026-12-30.json) covers Desktop 20.10192.1 on macOS arm64. Two successful image requests appear, one on the sign-in page and one on a new session page after sign-in. Their 77 and 79 parameters include page, browser, screen and fingerprint-related signals. The browser ID placeholder is the same in both, with an account ID also present in the second. Parameter counts do not measure distinct categories of personal information. The sample is consistent with linking visits across sign-in. It does not establish that either request occurred on the Linux host.

**Glistening Summit and Umber Finch.** The [community report](https://github.com/LiteLoaderCC/claude-risk-control-report/blob/db48eab9c3461a6c2a9f4c23fb795bae805a6e0e/README.md) distinguishes the bundled web client, the native app and the CLI. The older Linux archive gives a positive comparison for Glistening Summit. The newer samples lack these known names, but a signed-in app can load a different web client. A missing string cannot rule out future or remote behavior. Similar names are insufficient for attribution.

**Claude Code.** The cached Desktop CLI and the standalone executable compared here were byte-identical. Both contain an event logging path and telemetry controls. Strings cannot establish how many events were sent or what they contained. Anthropic documents operational metrics and errors separately from inference requests. A task may put project context, working directories and tool results into the latter. The evidence does not establish theft of chats, source code or credentials by these components, or that all processing stays local.

## Repeat the inspection

Run the read-only script at the repository root. Either argument can be used alone. It reads the specified ASARs and CLI in chunks and prints sizes, digests and presence flags. Pass the executable itself if your usual launch command is a wrapper.

```sh
nice -n 19 ionice -c 3 python3 -I scripts/inspect-client-privacy.py \
  --resources /usr/lib/claude-desktop/resources \
  --cli "$HOME/.local/bin/claude"
```

The script neither executes the inspected files nor connects to a network. It does not decompress resources or inspect browser caches and native modules. A host may occur in an allowlist. A flag name does not reveal its value. Record the full digests for subsequent releases and distinguish bundled code, observed traffic and server-side use.

### Reviewing an upstream update

The [upstream workflow](../../.github/workflows/version-check.yml) checks signatures, package digests, versions and architectures before inspecting pristine amd64 and arm64 archives. The job summary lists additions and removals against the [reviewed markers](../../baseline/client-privacy.json). The `desktop-privacy-review` artifact contains digests and booleans. Missing inputs or incomplete references fail the scan. Changed markers prompt review without assigning a risk verdict.

Local builds write `privacy-amd64.json` or `privacy-arm64.json` to the output directory before patching. Legacy unpacked web directories produce an explicit unsupported notice. Desktop downloads its CLI separately. Check that executable with `--cli` and `--baseline baseline/client-privacy.json` when the CLI changes. Review affected callers and deployment conditions before manually updating the reference.

## Where Next handles data

- Launch with `CLAUDE_NEXT_DISABLE_UPDATE_CHECK=1` to skip background requests for Next releases on GitHub. Manual checks still query GitHub and the official repository. Testing a model sends a small, potentially billable request on demand.
- Subscription sessions start direct by default. The [custom model](custom-models.md) forwarder builds separate compatible-provider headers without copying subscription credentials or cookies. Providers receive the context and any configured session header or extra body fields.
- Earlier launcher logs may contain links and arguments. P1 omits argument values from launch and second-instance diagnostics and reduces URLs, arguments and message identifiers in theme, pop-out, Computer Use and model routing logs. Older logs remain untouched. Review logs before sharing because app names, paths, providers and error details may remain.
- Remote Control diagnostics omit session IDs. The forwarder retains status codes, token counts and retry choices without copying provider refusal bodies into the log.
- Limit sensitive work to the necessary folders and applications. Review the permissions of any third-party plugin with access to model requests, sign-in pages or network traffic before installing it.
