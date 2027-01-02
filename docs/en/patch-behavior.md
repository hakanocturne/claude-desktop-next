# What the patches change

[Documentation](../README.md) · [简体中文](../zh-CN/patch-behavior.md) · [Privacy and data transfers](privacy.md)

Reviewed against official Linux 20.10192.1 and the current Next source. Extra at `59d84736`, the first Next release at `10535d83` and this working tree share the same 80 patch filenames. Implementations and embedded scripts can differ. P1 denotes local development changes after the first release, pending packaged verification.

## Staying close to upstream

Leave Code session instructions blank for a claude.ai subscription. Even with providers configured, new local Code sessions starting on Claude connect directly by default. To switch from Claude to a provider in one conversation, turn off direct routing in Extra → Models and start a new session. Earlier context can travel with the next request.

| Behavior | Scope | After switching off |
|---|---|---|
| [Code session instructions](../../js/extra_settings_main.js) | Appends nonblank instructions to the system prompt of new Code sessions. This hook does not add them to ordinary Chat. | Clearing stops future additions. Existing sessions keep their context. |
| [Custom models](../../js/custom_models_main.js) | Off by default. Once enabled, new processes use the forwarder for a custom starting model or explicit mixed routing. Instructions and agent definitions have separate `announce` and per-model `agent` settings. | Both are off by default. Existing processes keep their route until restarted. |
| [Request conversion](../../js/custom_models_gateway.js) | Compatible providers may need changes to message blocks, tool schemas, tool choice, thinking or search. The Anthropic API-key preset has its own conversion. Switching back to a subscription after mixing providers can require replacing foreign tool IDs and the previous message ID. | Sessions outside the forwarder do not use this code path. Check default model choices, history and subrequests separately. |
| [Computer Use](../../patches/linux/fix_computer_use_linux.nim) | Preserves upstream filesystem guidance, examples and platform parameters. Linux still describes its app approvals, capture scope, file manager and input limits. | Disabling accessibility removes those extra tools. Stopping a virtual desktop keeps control blocked until explicitly switched back. |
| [Auto-fix](../../js/autofix_merge_ready.js) and [post-merge comments](../../js/autofix_post_merge.js) | The same setting controls both. Notices enter the associated session as messages with handling instructions. | Disabling stops future notices. Sent messages remain in history. |
| [Jira](../../js/jira_tracker_send.js) | On confirmation, ticket fields and the template form the first message of a new Code session. | Disabling does not remove existing sessions or tickets. |

Request conversion belongs to the custom models patch. By primary effect, three patches change model inputs directly and three can send new messages. These figures exclude model name validation, triggering a user's queued message, permission checks and logging.

## Defaults and exceptions

- **Access and visibility.** Linux retains Code and Computer Use capability entries, browser discovery and the Wayland adapters. Approval cards and the visible control border stay on by default. Turning off approval expands access.

- **Desktop integration.** The integrated title bar remains selectable alongside the native frame. GNOME prefers upstream Quick write. Other compositors still need compatible key capture and text input. The gallery chord, attention suppression and Bluetooth override are now opt-in.
- **Upgrades.** Missing `customModels.directClaude` means on. Missing `announce` or per-model `agent` means off. Explicit values and agent objects are kept. See [custom models](custom-models.md).
- **Startup decisions.** Changes to themes, window appearance, indexing, history loading or model settings may not apply to existing windows, workers or sessions. Quick Entry, Quick write hold keys and custom shortcuts follow separate paths.
- **P1 changes.** Launch and second-instance logs omit argument values. The index and transcript workers get dedicated arguments without an extra copy of the main process's live environment. Maintenance adds manual checks and downloads. Virtual desktop adds a separate display, pause and handoff without new model instructions. After stopping, returning to the host requires an explicit choice. The virtual display cannot use the host's accessibility tree.
- **P2 changes.** The optional [KVM guest](kvm-desktop.md) starts offline and leaves Cowork tasks alone. Hidden viewers stop capturing. An unchanged image can be acknowledged by frame number. A handoff still requires a fresh model capture.
- **P3** adds [Data and storage](storage.md) for guest disks, snapshots, CLI versions and settings backups. Persistence and automatic cleanup start off. File transfers start in the local viewer. Computer Use tools and grants stay unchanged.
- **Per-session disks** restrict Computer Use to the owning local Code session. Next checks the internal session identity before dispatch. Other sessions, Chat and unidentified calls cannot use the guest. No new tools or prompt text are added.
- **Outside the patch count.** The [launcher](../../scripts/claude-desktop-launcher.sh) handles profiles, platform, graphics, keyrings and launch options. The [build script](../../scripts/build-patched-tarball.sh) handles localization, bridges and bundled modules. Disabling community features alone does not reproduce the official package.

## Preserving upstream behavior

These are maintenance guidelines. No new master switch is installed. Each feature should control its own intervention without globally intercepting messages.

1. **Off** should preserve the original model requests, tool list, permissions and network routes. Record platform exceptions explicitly. Avoid turning on external services silently.
2. **On** should make prompt changes, new subagents, routing and additional messages apparent to the user. Handle first use, existing preferences and live sessions separately. Do not silently reset existing choices.
3. **Environment descriptions** must match where execution takes place. Linux alone does not imply a shared filesystem.
4. **Verification** should compare the same version and task in isolated profiles. Use synthetic requests to compare messages, system instructions, tool schemas and destinations before and after toggling. Check when existing processes pick up the change. Retain categories and counts of differences without recording real requests or credentials.

## Inventory

Each row lists the primary effect. **Default** means installation or behavior without additional opt-in, **Opt-in** requires a preference, and **Conditional** depends on the environment, session or action. UI and IPC methods may be registered while the feature is inactive. The last column names settings, events or components to look up, not necessarily configuration keys.

### Community (27)

| Patch | Effect | Trigger | Behavior | Setting or entry |
|---|---|---|---|---|
| [`add_feature_allow_non_anthropic_models`](../../patches/community/add_feature_allow_non_anthropic_models.nim) | Model selection | Opt-in | Relaxes model-name checks in third-party mode. Organization and version rules still apply. Restart to refresh the list. | `allowNonAnthropicModels` |
| [`add_feature_allow_non_anthropic_models_ion`](../../patches/community/add_feature_allow_non_anthropic_models_ion.nim) | Model selection | Opt-in | The local setup wizard accepts the same names when validating a third-party configuration. | `allowNonAnthropicModels` |
| [`add_feature_allow_non_anthropic_models_schemas`](../../patches/community/add_feature_allow_non_anthropic_models_schemas.nim) | Model selection | Opt-in | Aligns managed schema and tier validation with the picker. Adds no proxy. | `allowNonAnthropicModels` |
| [`add_feature_auto_archive_grace`](../../patches/community/add_feature_auto_archive_grace.nim) | Session | Opt-in | Delays PR auto-archive only if the original feature is on and the delay is positive. Zero keeps upstream timing. | `autoArchiveMergeDelayMinutes` |
| [`add_feature_auto_archive_grace_ion`](../../patches/community/add_feature_auto_archive_grace_ion.nim) | UI | Opt-in | Shows a countdown and a keep-session action in the bundled web client for pending archives. | `autoArchiveMergeDelayMinutes` |
| [`add_feature_auto_archive_grace_web`](../../patches/community/add_feature_auto_archive_grace_web.nim) | UI | Opt-in | Shows the same notice in the signed-in web view. Depends on remote page markup. | `autoArchiveMergeDelayMinutes` |
| [`add_feature_autofix_author`](../../patches/community/add_feature_autofix_author.nim) | Permission | Opt-in | Extends PR ownership checks by host and login. Empty uses the signed-in gh user. A listed author alone does not start Auto-fix. | `autoFixTrustedAuthors` |
| [`add_feature_autofix_merge_ready`](../../patches/community/add_feature_autofix_merge_ready.nim) | Message | Opt-in | Sends a readiness message and wait instruction to the Auto-fix session. Also reports batched completions. Grants no merge authority. | `autoFixMergeReady` |
| [`add_feature_autofix_post_merge`](../../patches/community/add_feature_autofix_post_merge.nim) | Message | Opt-in | The same switch forwards eligible post-merge comments with handling instructions. Switching off cannot recall sent messages. | `autoFixMergeReady` |
| [`add_feature_code_session_instructions`](../../patches/community/add_feature_code_session_instructions.nim) | Model input | Opt-in | Appends nonblank text before organization instructions in new Code sessions. Existing sessions and read-only side chats skip this hook. | `codeSessionInstructions` |
| [`add_feature_cu_escape_abort`](../../patches/community/add_feature_cu_escape_abort.nim) | Desktop | Opt-in | Watches Esc to interrupt control on supported desktops. Off keeps the original stop behavior. niri uses a separate shortcut. | `computerUseEscapeAbort` |
| [`add_feature_custom_models`](../../patches/community/add_feature_custom_models.nim) | Model input | Opt-in | With configured models, can change the local Code picker, routing, subagents, system prompt and tool formats. Existing processes may retain their route. | `customModels.enabled` |
| [`add_feature_custom_shortcuts`](../../patches/community/add_feature_custom_shortcuts.nim) | Desktop | Opt-in | User bindings can trigger speech, dictation, queued message delivery or stop actions. Quick write hold keys have their own setting. | `customShortcuts` |
| [`add_feature_dev_tools_toggle`](../../patches/community/add_feature_dev_tools_toggle.nim) | Desktop | Opt-in | Writes the upstream developer setting. The shortcut updates live, the menu on restart. Organization policy applies. | `allowDevTools` |
| [`add_feature_files_quick_open`](../../patches/community/add_feature_files_quick_open.nim) | Session | Opt-in | Enables Ctrl+P. The page reads the preference. The shared launch hook supplies only the relevant worker argument, as described below. | `filesQuickOpen` |
| [`add_feature_files_quick_open_bridge`](../../patches/community/add_feature_files_quick_open_bridge.nim) | UI | Default | Preload registers fixed preference methods. Registration alone does not enable the shortcut. | `filesQuickOpen` |
| [`add_feature_files_quick_open_worker`](../../patches/community/add_feature_files_quick_open_worker.nim) | Session | Opt-in | The next index process splits search terms. Files and the @ picker share it. Off passes through the original query. | `filesQuickOpen` |
| [`add_feature_github_alerts`](../../patches/community/add_feature_github_alerts.nim) | UI | Opt-in | Renders certain quotes as callouts, with a separate icon switch. Preserves message text. | `githubAlerts` |
| [`add_feature_jira_tracker`](../../patches/community/add_feature_jira_tracker.nim) | Message | Opt-in | Connects to the configured Jira site. After confirmation, starts a Code session with a templated ticket as the first message. | `jiraTracker` |
| [`add_feature_session_start_always_allow`](../../patches/community/add_feature_session_start_always_allow.nim) | Permission | Opt-in | Offers a local dialog and remembered grants for start_session. Off clears those grants and restores the chat approval card. | `sessionStartAlwaysAllow` |
| [`add_feature_sidebar_sessions`](../../patches/community/add_feature_sidebar_sessions.nim) | UI | Opt-in | Adds a shortcut to the session list without rewriting history. | `sidebarSessions` |
| [`add_feature_system_info`](../../patches/community/add_feature_system_info.nim) | UI | Opt-in | Displays CPU, disk, memory and temperature in the local Code sidebar. The sampler rejects requests when off. | `systemInfo` |
| [`add_feature_theme_picker`](../../patches/community/add_feature_theme_picker.nim) | Desktop | Opt-in | Opt into the Ctrl+Shift+T theme gallery. Claude keeps the shortcut otherwise. | `themePicker` |
| [`add_feature_transcript_limits`](../../patches/community/add_feature_transcript_limits.nim) | Session | Opt-in | Raises history loading and cache limits on restart. Does not increase model context capacity. | `transcriptLimits` |
| [`add_feature_transcript_limits_worker`](../../patches/community/add_feature_transcript_limits_worker.nim) | Session | Opt-in | Only heavy-work receives the four byte counts. Missing, invalid or disabled settings keep the upstream defaults. | `transcriptLimits` |
| [`add_feature_window_controls`](../../patches/community/add_feature_window_controls.nim) | Desktop | Opt-in | Selects a native or frameless window on restart. Launch flags and environment can override preferences. Native title bar has priority. | `nativeTitlebar / noWindowControls` |
| [`add_feature_window_transparency`](../../patches/community/add_feature_window_transparency.nim) | UI | Opt-in | Uses translucent window backgrounds after restart. Adjusts opacity live for enabled windows. | `windowTransparency` |

### Core (12)

| Patch | Effect | Trigger | Behavior | Setting or entry |
|---|---|---|---|---|
| [`add_feature_about_extra`](../../patches/core/add_feature_about_extra.nim) | UI | Default | Adds Next identity and release links to About. Links open on request. | — |
| [`add_feature_custom_themes`](../../patches/core/add_feature_custom_themes.nim) | UI | Default | Registers themes, preference migration and file watching. Backdrops and composer options also work without an active theme. | `activeTheme / activeBackdrop` |
| [`add_feature_extra_settings`](../../patches/core/add_feature_extra_settings.nim) | Permission | Default | Adds settings and local actions. Organization instructions in third-party deployments use the original mechanism. P1 adds diagnostics, updates and display management. | — |
| [`add_feature_extra_settings_bridge`](../../patches/core/add_feature_extra_settings_bridge.nim) | Permission | Default | Exposes named settings methods in preload. Main checks the caller, inputs and actions needing confirmation. | — |
| [`add_growthbook_overrides`](../../patches/core/add_growthbook_overrides.nim) | Availability | Default | Merges local choices. Hardware Buddy keeps its server value unless explicitly enabled. | `growthbookOverrides`, `CLAUDE_ENABLE_HARDWARE_BUDDY` |
| [`add_tool_path_resolver`](../../patches/core/add_tool_path_resolver.nim) | Desktop | Default | Separates application lookup from trusted system tool lookup. Each caller chooses how to resolve a tool. | `PATH` |
| [`fix_profile_app_identity`](../../patches/core/fix_profile_app_identity.nim) | Desktop | Conditional | Assigns a separate window identity to named profiles with desktop entries, affecting taskbar grouping. | `CLAUDE_PROFILE` |
| [`fix_profile_os_entry_points`](../../patches/core/fix_profile_os_entry_points.nim) | Session | Conditional | Separates desktop integration account, organization and enablement state for named profiles. | `CLAUDE_PROFILE` |
| [`fix_profile_tray_identity`](../../patches/core/fix_profile_tray_identity.nim) | UI | Conditional | Identifies the profile in tray tooltips and menus. | `CLAUDE_PROFILE` |
| [`fix_profile_url_routing`](../../patches/core/fix_profile_url_routing.nim) | Session | Conditional | Marks the profile starting sign-in so the launcher routes the callback to it. | `claude://` |
| [`fix_profile_window_title`](../../patches/core/fix_profile_window_title.nim) | UI | Conditional | Suffixes the main and pop-out window titles of a named profile. Session names stay intact. | `CLAUDE_PROFILE` |
| [`fix_quick_entry_cli_toggle`](../../patches/core/fix_quick_entry_cli_toggle.nim) | Desktop | Conditional | Receives launcher commands for Quick Entry, theme reloads and shortcut actions. | `--toggle / --reload-theme / --trigger-shortcut` |

### Linux compatibility (41)

| Patch | Effect | Trigger | Behavior | Setting or entry |
|---|---|---|---|---|
| [`enable_local_agent_mode`](../../patches/linux/enable_local_agent_mode.nim) | Availability | Default | Overrides `louderPenguin`, `computerUse` and `computerUseRollout` and sets the Code preference default. Cowork, plugins and VM support keep the upstream checks. | — |
| [`fix_app_quit`](../../patches/linux/fix_app_quit.nim) | Desktop | Conditional | Forces process exit only if still alive three seconds after the quit event. | `quit` |
| [`fix_artifact_apps_linux`](../../patches/linux/fix_artifact_apps_linux.nim) | Desktop | Conditional | Uses the launcher and preserves the selected profile in Artifact App desktop entries. | `CLAUDE_LAUNCHER` |
| [`fix_browser_tools_linux`](../../patches/linux/fix_browser_tools_linux.nim) | Availability | Default | Extends native messaging and extension discovery to Chromium, Brave, Vivaldi and Opera. Adds the Linux DevTools opener. | `Claude in Chrome` |
| [`fix_builtin_mcp_browser_env`](../../patches/linux/fix_builtin_mcp_browser_env.nim) | Permission | Default | Adds desktop session variables to the shared launch environment of built-in and user stdio MCP servers, including outside sign-in. | `stdio MCP` |
| [`fix_builtin_mcp_open_url_handler`](../../patches/linux/fix_builtin_mcp_open_url_handler.nim) | Permission | Conditional | Main handles HTTPS browser-open requests from the built-in connector. | `Microsoft 365` |
| [`fix_computer_use_linux`](../../patches/linux/fix_computer_use_linux.nim) | Model input | Default | Adapts Linux approval, input and capture. Virtual desktop handoff uses the existing tools and preserves the model’s preview filters. | `computerUse*` |
| [`fix_cowork_device_icon_web`](../../patches/linux/fix_cowork_device_icon_web.nim) | UI | Conditional | Shows device status and a local details link in the signed-in web view. Does not register a device key. | `claude.ai` |
| [`fix_cowork_firmware_paths_linux`](../../patches/linux/fix_cowork_firmware_paths_linux.nim) | Availability | Conditional | Adds VM component search paths. Missing dependencies still result in an unavailable VM. | `QEMU / OVMF / virtiofsd` |
| [`fix_cowork_font`](../../patches/linux/fix_cowork_font.nim) | UI | Conditional | Applies the chosen chat font on Cowork page load. | `Cowork` |
| [`fix_cowork_install_hint_linux`](../../patches/linux/fix_cowork_install_hint_linux.nim) | UI | Conditional | Shows distro-specific installation instructions for missing dependencies without running them. | `Cowork` |
| [`fix_dictation_waveform_wayland`](../../patches/linux/fix_dictation_waveform_wayland.nim) | UI | Conditional | Fixes dictation waveform rendering on native Wayland. Leaves audio capture alone. | `Wayland` |
| [`fix_dock_bounce`](../../patches/linux/fix_dock_bounce.nim) | Desktop | Opt-in | Suppresses persistent taskbar flashing on request. Keeps upstream attention and focus behavior by default. | `CLAUDE_SUPPRESS_WINDOW_ATTENTION` |
| [`fix_host_tool_paths_linux`](../../patches/linux/fix_host_tool_paths_linux.nim) | Desktop | Conditional | Resolves busctl, secret-tool and kwallet-query via fallback paths when absent at their default locations. | `PATH` |
| [`fix_keep_awake_linux`](../../patches/linux/fix_keep_awake_linux.nim) | Desktop | Conditional | Adds a logind idle inhibitor for the lifetime of the original keep-awake request. | `Keep computer awake` |
| [`fix_marketplace_linux`](../../patches/linux/fix_marketplace_linux.nim) | UI | Conditional | Groups personal plugins registered at the home directory under the user scope in the plugin list. | `plugin scope` |
| [`fix_native_frame`](../../patches/linux/fix_native_frame.nim) | Desktop | Default | Uses an integrated title bar by default. Native and frameless modes remain available. | `nativeTitlebar / noWindowControls` |
| [`fix_office365_mcp_open_url`](../../patches/linux/fix_office365_mcp_open_url.nim) | Permission | Conditional | Delegates OAuth browser opening to the parent process. Standalone execution keeps its original path. | `Microsoft 365` |
| [`fix_open_external_tool_path`](../../patches/linux/fix_open_external_tool_path.nim) | Desktop | Conditional | Finds a system opener for links and SSO when the standard lookup misses xdg-open. | `xdg-open` |
| [`fix_open_in_editor_linux`](../../patches/linux/fix_open_in_editor_linux.nim) | Desktop | Conditional | Resolves Linux protocol handlers and tolerates missing icons when opening external editors. | `Open in editor` |
| [`fix_popout_menus_wayland`](../../patches/linux/fix_popout_menus_wayland.nim) | UI | Conditional | Keeps menus rendering in visible, unfocused Wayland pop-outs. | `Wayland` |
| [`fix_process_argv_renderer`](../../patches/linux/fix_process_argv_renderer.nim) | UI | Default | Provides an empty argv on the restricted renderer process object for Dispatch. Actual launch arguments stay private. | `mainView` |
| [`fix_quick_entry_app_id`](../../patches/linux/fix_quick_entry_app_id.nim) | Desktop | Conditional | Assigns Quick Entry a separate application ID for desktop window rules. | `Quick Entry` |
| [`fix_quick_entry_kde_portal_rebind`](../../patches/linux/fix_quick_entry_kde_portal_rebind.nim) | Desktop | Conditional | Rebinds Quick Entry in a new KDE portal session when the original binding is lost. | `KDE Plasma` |
| [`fix_quick_entry_position`](../../patches/linux/fix_quick_entry_position.nim) | Desktop | Conditional | Positions Quick Entry on the pointer display and changes show and focus ordering. | `Quick Entry` |
| [`fix_quick_entry_wayland_blur_guard`](../../patches/linux/fix_quick_entry_wayland_blur_guard.nim) | Desktop | Conditional | Ignores spurious blur before Quick Entry first gains focus. | `Wayland` |
| [`fix_quick_write_hud_host`](../../patches/linux/fix_quick_write_hud_host.nim) | Desktop | Conditional | Runs the package's Quick write bar in a separate process to preserve focus in the receiving app. | `GNOME Wayland` |
| [`fix_quick_write_settings_icon`](../../patches/linux/fix_quick_write_settings_icon.nim) | UI | Conditional | Adds a Quick write settings entry for key assignments, checks and implementation selection. | `Wayland` |
| [`fix_quick_write_wayland`](../../patches/linux/fix_quick_write_wayland.nim) | Desktop | Conditional | Adapts hold keys, clipboard and input on eligible Wayland desktops. Keeps upstream voice recognition and X11 behavior. | `quickWriteRoute` |
| [`fix_renderer_clean_exit_reload`](../../patches/linux/fix_renderer_clean_exit_reload.nim) | Desktop | Conditional | Adds a forced termination fallback if the normal unresponsive renderer handler fails. | `renderer hang` |
| [`fix_renderer_gone_suppressed_log`](../../patches/linux/fix_renderer_gone_suppressed_log.nim) | Logging | Conditional | Logs renderer exits the upstream handler suppresses. | `renderer exit` |
| [`fix_second_instance_diag`](../../patches/linux/fix_second_instance_diag.nim) | Logging | Conditional | Records window state and activation token presence on repeat launches. P1 omits raw arguments, working directory and event data. | `second-instance` |
| [`fix_sensitive_dirs_linux`](../../patches/linux/fix_sensitive_dirs_linux.nim) | Permission | Default | Extends protected mount paths to Linux keyrings, certificate stores and autostart entries. | `Cowork` |
| [`fix_startup_settings`](../../patches/linux/fix_startup_settings.nim) | Desktop | Conditional | Writes profile-specific autostart entries and consults startup preferences before hiding a restored window. | `--startup` |
| [`fix_tray_icon_theme`](../../patches/linux/fix_tray_icon_theme.nim) | UI | Default | Refreshes the tray with the theme. Always-white is a separate opt-in. | `trayIconAlwaysWhite` |
| [`fix_tray_left_click`](../../patches/linux/fix_tray_left_click.nim) | Desktop | Conditional | Toggles the main window according to focus on tray activation. | `tray` |
| [`fix_tray_less_desktops`](../../patches/linux/fix_tray_less_desktops.nim) | Desktop | Conditional | Keeps startup visible when a Wayland tray host is unavailable. | `Wayland` |
| [`fix_update_check_own_releases`](../../patches/linux/fix_update_check_own_releases.nim) | Network | Default | Checks the Next release and package revision at Desktop’s usual time. The automatic check can be disabled independently of manual checks. | `disableAutoUpdates`, `CLAUDE_NEXT_DISABLE_UPDATE_CHECK` |
| [`fix_updater_state_linux`](../../patches/linux/fix_updater_state_linux.nim) | UI | Default | Fills version fields in the idle updater state for the settings view. | `updater` |
| [`fix_utility_process_kill`](../../patches/linux/fix_utility_process_kill.nim) | Desktop | Conditional | Uses a forced signal if the utility process outlives the initial shutdown timeout. | `utilityProcess` |
| [`fix_window_bounds`](../../patches/linux/fix_window_bounds.nim) | Desktop | Conditional | Refits child content on resize and adjusts focus before Quick Entry hides. | `BrowserWindow` |
