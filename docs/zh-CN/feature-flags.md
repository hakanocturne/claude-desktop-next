# 覆盖功能开关（高级）

[文档目录](../README.md) · [English](../en/feature-flags.md)

本文介绍如何在本地覆盖 Claude Desktop 的服务端 GrowthBook 功能开关。简要说明见 [README 中的功能开关覆盖](../../README.md#feature-flag-overrides-advanced)。

Claude Desktop 用服务端的 GrowthBook 开关控制许多功能，官方客户端没有提供本地覆盖选项。此软件包支持通过 **`~/.config/Claude/claude-desktop-extra.jsonc`** 覆盖开关。每个配置都有独立的文件，位于相应的 userData 目录中，首次启动时会自动创建带注释的模板。[自定义主题](themes.md)也使用这份文件。首次启动会自动识别旧包名下的配置文件（`claude-desktop-bin.jsonc` 和更早的 `claude-desktop-bin.json`）并迁移到新文件名，无需手动操作。文件允许使用注释，取消某项前的注释即可启用它。

```jsonc
{
  "growthbookOverrides": {
    "1129419822": true   // ENABLE_TOOL_SEARCH - tool search in local agent sessions
  }
}
```

每次加载功能开关时（启动时和定期刷新时），应用都会重新读取此文件。本地覆盖优先于服务端的灰度发布设置，生效的覆盖项会记录到 `logs/claude-patches.log`。布尔开关使用 `true` 或 `false`，带值的标志使用数字、字符串或对象。大多数受这些开关控制的功能在应用启动时初始化，修改后请重启应用。

**完整的功能开关目录**。自动创建的模板列出了应用从功能存储中读取的*所有* GrowthBook 开关，每一项都默认注释掉，并附有简短说明。可在 **[docs/en/claude-desktop-extra.jsonc](../en/claude-desktop-extra.jsonc)** 中查看。模板对应文件头注明的版本，CI 会检查它与软件包内的模板是否一致。

**在应用中调整**。设置 → **扩展** → **Anthropic 功能** 将同一份目录显示为一组开关，初始状态反映你的账号实际可用的功能。更改会写入 `claude-desktop-extra.json` 的 `growthbookOverrides` 字段。考虑到部分功能需要重启，面板提供了“立即重启”按钮。带值的标志在此处只读。在 `.jsonc` 中手动设置的开关由该文件管理。每个开关 ID 都优先采用手动设置，面板不会覆盖它。

![设置 → 扩展 → Anthropic，显示每项功能的 ID、说明以及你的账号是否已启用该功能](../images/extra/anthropic-features.png)

**适用范围和注意事项**。开关 ID 由 Anthropic 在内部使用，任何版本都可能移除某个 ID 或改变其含义。此类高级设置没有官方支持，应用出现异常时请先清空该文件。电脑操控补丁直接强制开启自己的启用开关，不读取此文件。服务端的账号权限也无法在本地覆盖。默认由官方决定是否提供 Hardware Buddy（`2358734848`）。如需启用，在启动时设置 `CLAUDE_ENABLE_HARDWARE_BUDDY=1`，启动器会同时启用 Web Bluetooth。手动填写的开关值优先。
