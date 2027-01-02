# 自定义主题

[文档目录](../README.md) · [English](../en/themes.md)

从选择内置配色到根据壁纸调整应用色彩，本指南按所需工作量从少到多介绍各种方法。简要说明见 [README 中的自定义主题](../../README.md#custom-themes)。

| 步骤 | 效果 |
|------|--------------|
| [1. 选择主题](#1-选择主题) | 按快捷键再选主题即可换肤，无需编辑文件 |
| [2. 在配置文件中设置](#2-在配置文件中设置) | 一行配置，重装应用后仍然有效 |
| [3. 随应用提供的主题](#3-随应用提供的主题) | 可选 141 套配色和 50 个动态 SVG 背景 |
| [4. 使用 `extends` 微调主题](#4-使用-extends-微调主题) | 为内置主题加入自选强调色 |
| [5. 编写自己的主题](#5-编写自己的主题) | 完全控制每种颜色 |
| [6. 根据壁纸动态调整主题](#6-根据壁纸动态调整主题matugenpywalwallust) | 将壁纸的强调色实时应用到任意主题 |
| [7. 配置示例](#7-配置示例) | 所有示例汇总 |
| [参考资料](#参考资料) | 配置格式、设计变量和配色 |

所有主题都**同时支持浅色和深色**。每个主题都提供 `light` 和 `dark` 两套配色，应用会根据设置 → 外观中的选择实时切换。主题通过 CSS 变量为所有应用窗口着色，包括聊天、侧边栏、Code/Cowork、弹出窗口、对话框和快捷输入。浏览器面板中的第三方网页不受影响。所有内置主题均通过了 WCAG AA 对比度检查。

启用动态背景时，聊天消息输入区的底层背景和底部控件栏
均保持透明。毛玻璃效果沿着圆角输入框的轮廓显示，
不再铺满整个直角外框。关闭背景后会恢复原来的纯色底层。
授权卡片和焦点环保留各自的外观。

## 1. 选择主题

默认可在「设置 → 扩展 → 主题」直接选择主题。要使用下文的快捷键，请先开启「扩展 → 社区功能 → 主题选择器」，或设置 `"themePicker": true`。未开启时，快捷键仍由 Claude 处理。

在应用内任意位置按 <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>T</kbd>，即可打开可搜索的主题选择器。这里列出所有可用主题，每张卡片分别展示一行深色色样和一行浅色色样。单击一张卡片，所有打开的窗口都会立即应用该主题，无需重启或编辑配置文件。选择会写入 `claude-desktop-extra.jsonc`，并保留已有注释。在应用设置的**扩展 → 主题**页面中也能看到同一份列表。旁边的**扩展 → Anthropic 功能**面板将[功能标志](feature-flags.md)显示为开关。通过 [`themeOverlay`](#6-根据壁纸动态调整主题matugenpywalwallust) 叠加配色后，这两个主题选择界面都会显示**主题叠加**栏，列出叠加主题的名称，为当前主题卡片加上 `overlay` 标记，并提供**关闭**按钮。未启用叠加时，可以在这里直接选择并应用你自己的主题作为叠加层，无需编辑配置文件。

![设置 → 扩展 → 主题，依次显示主题叠加栏、你的主题，以及 Linux、场景、游戏和通用分类](../images/extra/themes.png)

## 2. 在配置文件中设置

只需一行，无需添加 `themes` 配置块。配置文件位于 `~/.config/Claude/claude-desktop-extra.jsonc`，允许添加注释。本指南后面的配置都写入这个文件。
```bash
echo '{"activeTheme": "mario"}' > ~/.config/Claude/claude-desktop-extra.jsonc
# applies within a moment (live reload), toggle Settings → Appearance for light/dark
```

## 3. 随应用提供的主题

Mario 主题有两种样式，浅色为「**地上世界**」，深色为「**地下世界**」。加载时会显示跳动的蘑菇。

| 浅色（地上世界） | 深色（地下世界） |
|-------------------|--------------------|
| ![Mario 主题浅色版](../../themes/mario/2026-06-26_14-46-chat-light.png) | ![Mario 主题深色版](../../themes/mario/2026-06-26_14-46-chat-dark.png) |

**内置主题**均配有浅色和深色两套配色，以及专属加载动画。

| 主题 | 浅色样式 | 深色样式 | 加载动画 |
|-------|---------------|--------------|---------|
| `mario` | 天蓝色的地上世界 | 暖砖色的地下世界 | 蘑菇 |
| `sweet` | 淡粉色和薰衣草紫 | 深紫色和亮粉色（[Sweet](https://github.com/EliverLara/Sweet)） | 花朵 |
| `nord`（别名 `nordic`） | Snow Storm | Polar Night（[nordtheme.com](https://nordtheme.com)） | 雪花 |
| `catppuccin-mocha` | Latte | Mocha（[catppuccin.com](https://catppuccin.com)） | 猫 |
| `catppuccin-macchiato` | Latte | Macchiato | 猫 |
| `catppuccin-frappe` | Latte | Frappe | 猫 |
| `catppuccin-latte` | Latte | Mocha | 咖啡杯 |
| `ink-seal` | 宣纸白，朱砂点缀 | 炭墨色，朱砂点缀 | 圆相 |

**15 套 Linux 发行版配色**位于主题选择器及设置 → 扩展 → 主题的 **Linux** 分区，紧排在你自己的主题之后。它们分别是 `arch-linux`、`cachyos`、`ubuntu`、`linux-mint`、`fedora`、`debian`、`nixos`、`opensuse`、`pop-os`、`manjaro`、`endeavouros`、`kali-linux`、`gentoo`、`zorin-os`、`linux-from-scratch`。每套配色都将相应发行版的官方标志作为加载动画，配以简洁低调的建筑风格 SVG 背景。

**13 套游戏配色**与 Mario 一同组成**游戏**分区（共 14 套，每套都配有专门设计的深浅双模式动态 SVG 背景）。其中有 `gta-i`（俯视视角的霓虹寻呼机网格）、`gta-ii`（暮色中的 Zaibatsu 声望条）、`gta-iii`（自由城寻呼机和雷达雨）、`gta-iv`（雾中的 Broker 大桥与保龄球瓶）、`gta-v`（洛圣都日落、棕榈树和 HUD 轮盘）、`gta-vi`（罪城夕阳、天际线和棕榈树）、`ark-hangar`（罗德岛终端 HUD 和警示条纹）、`playstation`（PS1 主机灰与炭灰，按键符号对应的状态色和漂浮的 △○✕□ 符号）、`gameboy`（DMG 外壳与豌豆绿液晶屏、十字键）、`final-fantasy`（羊皮纸色与菜单蓝、旋转水晶和生命之流微粒）、`zelda`（森林绿与金色、三角力量和迷失森林的精灵）、`warcraft`（羊皮纸金与深棕色、奥术符文和熔炉余烬）和 `dragonball`（天蓝、白色与深蓝，筋斗云、神龙和七颗龙珠）。这些主题按内置主题的优先级解析，直接设置 `"activeTheme": "cachyos"` 或 `"activeTheme": "gta-vi"` 即可使用。

![GTA I 主题，带有警车追逐出租车的实时动画、寻呼机和通缉状态 HUD](../images/extra/themes-gta-i.gif)

*`gta-i` 深色模式包含黄色寻呼机、右上角警察头像通缉栏和 `$` 现金 HUD、警车加载动画、毛玻璃消息输入区，以及循环播放的警车追逐出租车动画。*

**21 套动态场景配色**组成**场景**分区，改编自 Anthropic 的 [Claude Code 界面模组示例](https://code.claude.com/docs/en/plugins/mods/interface#put-a-backdrop-behind-the-conversation)，另加 `neon-rain`。完整列表为 `honu-lagoon`、`koi-mosaic`、`halftone-dawn`、`halftone-dusk`、`plotter-tide`、`plotter-tide-night`、`dither-dunes`、`dither-dunes-night`、`paper-garden`、`paper-garden-kraft`、`night-reef`、`snow-pines`、`braille-stars`、`teletext-clouds`、`vector-range`、`departure-board`、`blueprint`、`deep-water`、`aurora`、`ember`、`neon-rain`。每套配有专属单色加载动画，无需安装插件即可在聊天、Cowork 和 Code 中使用。在 <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>T</kbd> 选择器或设置 → 扩展 → 主题的**背景**选项中，可以把任意场景固定到任意主题上，也可通过 `"activeBackdrop": "off"` 关闭背景。动态背景可与**透明窗口**同时使用。

随包提供的 **84 套社区配色**来自 [Noctalia 社区配色集](https://github.com/noctalia-dev/community-palettes)，包括 Rose Pine、Gruvbox、Everforest、Kanagawa、Solarized、Tokyo Night 和各种 Catppuccin 强调色变体等。每套均包含完整的浅色与深色方案，只需设置 `"activeTheme": "<slug>"` 即可使用。每套还附带加载动画图标和默认动态背景。可在 **[themes/PALETTES.md](../../themes/PALETTES.md)** 中浏览全部配色。

## 4. 使用 `extends` 微调主题

在主题内设置 `"extends": "<theme>"`，可继承基础主题的全部设计变量及 `chatFont`、`spinner`、`customCss`。显示名称和 `category` 不会继承，你的主题仍归入“你的主题”。基础主题可以是内置、社区或用户主题。支持链式继承，遇到循环时会忽略。每种模式仅覆盖你明确指定的键。未使用 `extends` 时，缺省变量会回退到 claude.ai 相应模式的默认值。颜色变量以 `"H S% L%"` 形式填写 HSL 三元组（色相用角度，饱和度和亮度用百分比，数值之间无需逗号）。窗口界面的 `--claude-*` 变量直接使用十六进制颜色。下面以 Mario 为例，给两种模式都加上蓝绿色强调色。

```jsonc
{
  "activeTheme": "mario-teal",
  "themes": {
    "mario-teal": {
      "extends": "mario",
      "light": { "--accent-brand": "190 70% 38%", "--accent-000": "190 70% 42%" },
      "dark":  { "--accent-brand": "190 80% 60%", "--accent-000": "190 80% 65%" }
    }
  }
}
```

## 5. 编写自己的主题

在你自定的主题名称下，分别创建 `light` 和 `dark` 两组设计变量。只需列出希望修改的变量。使用前面提到的同一份配置文件。

```jsonc
{
  "activeTheme": "my-theme",
  "themes": {
    "my-theme": {
      "light": { "--bg-000": "0 0% 100%", "--bg-100": "30 30% 97%", "--text-000": "30 10% 12%", "--accent-brand": "15 63% 50%" },
      "dark":  { "--bg-000": "30 6% 16%",  "--bg-100": "30 6% 12%",  "--text-000": "40 30% 96%", "--accent-brand": "15 70% 62%" }
    }
  }
}
```

完整的配置格式（`chatFont`、`spinner`、`customCss`、`category`）、设计变量参考、深浅模式下的明暗方向建议、对比度检查和自定义 SVG 加载动画说明见 **[themes/README.md](../../themes/README.md)**。

## 6. 根据壁纸动态调整主题（matugen、pywal、wallust）

![使用 [matugen](https://github.com/InioX/matugen) 和 themeOverlay 根据壁纸为 PlayStation 主题的背景着色](../../themes/matugen-2026-09-08_01-54.png)

*内置 PlayStation 主题配合 `"themeOverlay": "wallpaper-bg"`。背景颜色和深浅模式跟随壁纸，强调色和图标沿用当前主题。*

主题支持实时重新加载。编辑 `claude-desktop-extra.json`、`.jsonc` 或 `~/.config/Claude/themes.d/` 下的任意文件后，所有已打开的窗口都会在约 300 毫秒内重新应用当前主题，无需重启。支持 matugen、[pywal](https://github.com/dylanaraps/pywal) 和 [wallust](https://codeberg.org/explosion-mental/wallust) 等先写临时文件再原子重命名的工具。重新加载有三种触发方式。

- **文件监视器（默认）**。默认开启，可在 `.jsonc` 中设置 `"themeWatch": false` 关闭。
- **命令行**。`claude-desktop --reload-theme` 通过快捷输入套接字让正在运行的实例重新读取主题文件，并输出一行 JSON 格式的 `{ok, changed, name, windows}`。没有正在运行的实例时，会显示 `Claude Desktop is not running` 并以状态码 1 退出。
- **应用内调用**。在应用内运行的脚本可以调用 `globalThis.__cdbThemes.reload(reason)`（注册表版本 2）。

各份配置相互独立。文件路径以相应的 userData 目录为准，套接字带有 `-<profile>` 后缀，第三方推理模式使用 `-3p` 目录。

**`themes.d/` 配置目录**。`<userData>/themes.d/` 目录（默认配置下为 `~/.config/Claude/themes.d/`）中的每个 `*.json` 或 `*.jsonc` 文件都代表一个主题，取文件主名作为主题名。例如，`matugen.json` 对应主题 `matugen`。单个文件也可通过 `{"themes": {...}}` 提供多个主题。名称冲突时优先采用 `.jsonc` 中的主题，接下来依次为 `.json`、`themes.d`、内置主题和社区配色。该目录专供配色生成器独立管理文件，应用的其他部分不会向这里写入内容。扩展设置页会重写 `claude-desktop-extra.json`，因此请勿让生成器把内容写入该文件。

### matugen（官方配置示例）

这套方案于 2026 年 9 月 8 日在 Arch、XFCE 4 / X11 下使用 Variety 壁纸切换器和 matugen 4.2 测试过。推荐保留你喜欢的主题，在其上叠加壁纸的强调色，并让深浅模式跟随壁纸。

1. 将 [`claude-desktop-overlay.json`](../../contrib/matugen/claude-desktop-overlay.json) 和 [`set-mode-from-wallpaper.sh`](../../contrib/matugen/set-mode-from-wallpaper.sh) 从 [`contrib/matugen/`](../../contrib/matugen/) 复制到 `~/.config/matugen/`，模板放入 `templates/`，然后在 `~/.config/matugen/config.toml` 中注册模板。
   ```toml
   [templates.claude-desktop]
   input_path = '~/.config/matugen/templates/claude-desktop-overlay.json'
   output_path = '~/.config/Claude/themes.d/wallpaper-accent.json'
   ```
2. 将壁纸工具的切换后命令（Variety 的 `set_wallpaper` 脚本或任意钩子）指向 `~/.config/matugen/set-mode-from-wallpaper.sh "$WALLPAPER"`。脚本会测量图像平均亮度，超过 0.6 时选择浅色模式。可以用 `CDB_MODE_THRESHOLD` 调整阈值，也可以用 `CDB_MODE=dark` 或 `light` 固定模式并跳过测量，例如保留壁纸配色但始终使用深色模式。脚本会在选定模式下以 `-t scheme-fidelity` 运行 matugen，保留壁纸本身的彩度。默认的 tonal-spot 方案会把灰色壁纸变成饱和蓝色。深色模式遇到极浅的壁纸时，fidelity 方案会得到浅色的主色容器和纯白强调色，此时会自动改用 `scheme-tonal-spot`。切换阈值由 `CDB_PASTEL_LIMIT` 控制，默认为 0.75。脚本还会设置整个桌面的深浅偏好，包括 GNOME 和 xapp 门户中的 `color-scheme` 键（Electron 通过 xdg-desktop-portal 读取这些键），以及 XFCE 上的 adw-gtk3 变体。若希望保留当前桌面偏好，可改用固定模式命令 `matugen image "$WALLPAPER" -m dark`。
3. 在 `claude-desktop-extra.jsonc` 中的 `activeTheme` 旁添加 `"themeOverlay": "wallpaper-accent"`。
4. 将 Claude Desktop 的设置 → 外观设为**跟随系统**，然后在 Ctrl+Shift+T 选择器中任选一个主题。应用显示哪套配色由 Anthropic 自带的“外观”设置决定，主题配置文件无法控制它。只有“跟随系统”会跟随桌面偏好。若要固定模式，可选深色或浅色，此时无需使用脚本，参见第 2 步的替代方案。

此后每次更换壁纸，都将为当前主题更新强调色、品牌色和状态色，并让应用在浅色与深色配色间切换。`"themeOverlay": "<theme>"` 会将指定主题的深浅设计变量按模式分别叠加到当前主题上，无论当前主题在选择器、设置还是 `activeTheme` 中选定。叠加主题的加载动画、`chatFont`、`customCss`、名称和分类会被忽略。叠加主题与普通主题的解析方式相同，可以来自 `themes.d/` 文件或内置主题，也支持 `extends`。将其设为 `""` 或省略此项即可关闭。没有启用任何主题时不会叠加。叠加模板含有 `"hidden": true`，让该主题在选择器和设置中隐藏，同时仍可用于 `themeOverlay`、`activeTheme` 或作为 `extends` 的基础主题，避免误选为主主题。监视器启用时无需 `post_hook`。关闭监视器后，可以使用 `post_hook = 'claude-desktop --reload-theme'`。选择器（<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>T</kbd>）和**扩展 → 主题**均会在**主题叠加**栏中显示正在使用的叠加主题，并提供**关闭**按钮。你也可以从自己的主题（包括隐藏主题）中选择一个启用。两个入口都会将 `themeOverlay` 写入同一份配置文件。

**替代方案**可以直接替换整个主题。沿用上面的 `config.toml` 格式，改用 `output_path = '~/.config/Claude/themes.d/matugen.json'`，然后设置 `"activeTheme": "matugen"`，或在选择器中选择 **Matugen**。

- [`claude-desktop.json`](../../contrib/matugen/claude-desktop.json) 提供完整主题。界面背景、文字、强调色、边框、状态色和渲染器界面配色均来自 Material You 方案。按照 Material You 的设计，深色模式下的背景接近黑色。
- [`claude-desktop-tinted.json`](../../contrib/matugen/claude-desktop-tinted.json) 在上一个方案的基础上，按固定的亮度梯度，从主色容器色中取出壁纸的色相和彩度作为背景色。灰色壁纸会得到灰蓝色背景，色彩丰富的壁纸则会得到丰富的背景色。可在 matugen 命令中加上 `-t scheme-vibrant` 或 `-t scheme-expressive`，让整个界面的颜色更鲜明。
- [`claude-desktop-overlay-full.json`](../../contrib/matugen/claude-desktop-overlay-full.json) 将整套着色后的配色作为叠加层。所有颜色都随壁纸变化，所选主题只提供加载动画、图标和聊天字体。设置为 `"themeOverlay": "wallpaper-full"`。
- [`claude-desktop-overlay-bg.json`](../../contrib/matugen/claude-desktop-overlay-bg.json) 与推荐的叠加方案相反，仅背景跟随壁纸（使用染色的主色调），当前主题保留自身的强调色和图标。设置为 `"themeOverlay": "wallpaper-bg"`。
- [`claude-desktop-extends.json`](../../contrib/matugen/claude-desktop-extends.json) 使用 `"extends": "mario"`，仅提供强调色、品牌色和状态色的色阶。可以将 `mario` 替换成你喜欢的任意主题。

模板的值为 HSL 三元组，使用 matugen 的 `.hue`、`.saturation` 和 `.lightness` 格式生成。详情见 [contrib/matugen/README.md](../../contrib/matugen/README.md)。

**窗口外观**。设置 → 扩展 → 社区功能下有两个控制主窗口外观的开关。

- **隐藏窗口控件**会移除最小化、最大化和关闭按钮。此时可通过窗口管理器关闭或最小化窗口，弹出窗口使用窗口管理器的边框。窗口边缘仍然可以正常拖动来调整大小。也可以使用 `claude-desktop --no-window-controls` 仅对本次启动生效。
- **原生标题栏**让窗口使用系统边框，替代集成标题栏，弹出窗口同样生效。也可以使用 `claude-desktop --native-titlebar`。

两个开关都在创建主窗口时读取，因此下次启动时才会生效。当已保存的设置与当前窗口状态不一致时，对应行会出现“立即重启”按钮。在这两种模式下，标题栏图标都会移到窗口边缘，释放原本留给按钮的空间。

### pywal、wallust 和其他工具

将相同格式的 JSON 写入 `themes.d/<name>.json`，文件监视器会自动检测。也可以在工具的钩子中调用 `claude-desktop --reload-theme`。最简实用的生成结果是包含少量设计变量的 `extends` 文件，例如 `~/.config/Claude/themes.d/wal.json`（主题名称为 `wal`）。

```json
{
  "extends": "nord",
  "light": { "--accent-brand": "210 60% 45%", "--accent-000": "210 60% 50%", "--claude-accent-clay": "#3b6ea8" },
  "dark":  { "--accent-brand": "210 70% 65%", "--accent-000": "210 70% 70%", "--claude-accent-clay": "#7fb2e6" }
}
```

## 7. 配置示例

- **最简 `activeTheme` 配置**。用一行配置选用内置主题，见[第 2 步](#2-在配置文件中设置)。
- **使用 `extends` 微调**。在 Mario 的深浅两种模式中使用蓝绿色强调色，见[第 4 步](#4-使用-extends-微调主题)。
- **完整自定义主题**。编写自己的 `light` 和 `dark` 设计变量块，见[第 5 步](#5-编写自己的主题)。[themes/README.md](../../themes/README.md#json-schema) 中有更完整的示例，包括窗口界面变量。
- **`themes.d/` 生成器文件**。手写 `wal.json`，采用 `extends` 和三个设计变量，见 [pywal / wallust](#pywalwallust-和其他工具)。
- **matugen 工作流程**。使用叠加模板、模式切换脚本和 `themeOverlay`，并将外观设为跟随系统。参见 [matugen（官方配置示例）](#matugen官方配置示例)。
- **[contrib/matugen/claude-desktop-overlay.json](../../contrib/matugen/claude-desktop-overlay.json)** 用于 `themeOverlay` 的 matugen 模板，仅叠加强调色（推荐）。
- **[contrib/matugen/claude-desktop-overlay-bg.json](../../contrib/matugen/claude-desktop-overlay-bg.json)** 仅叠加背景。所选主题保留自身的强调色和图标，界面背景随壁纸变化。
- **[contrib/matugen/claude-desktop-overlay-full.json](../../contrib/matugen/claude-desktop-overlay-full.json)** 叠加全部配色。所有颜色来自壁纸，所选主题只保留加载动画、图标和聊天字体。
- **[contrib/matugen/claude-desktop.json](../../contrib/matugen/claude-desktop.json)** 根据壁纸生成完整主题的 matugen 模板。
- **[contrib/matugen/claude-desktop-tinted.json](../../contrib/matugen/claude-desktop-tinted.json)** 使用壁纸色调为背景着色的完整模板。
- **[contrib/matugen/claude-desktop-extends.json](../../contrib/matugen/claude-desktop-extends.json)** 精简版 matugen 模板，将壁纸的强调色叠加到 `mario` 上。
- **[contrib/matugen/set-mode-from-wallpaper.sh](../../contrib/matugen/set-mode-from-wallpaper.sh)** 在壁纸切换后执行的命令。根据图片亮度选择模式运行 matugen，并切换桌面的深浅偏好。

测试时使用的整套桌面配置（matugen 配置、GTK 配色模板、用于实时重新加载的包装主题、Variety 钩子）见 [`contrib/matugen/example-xfce-variety/`](../../contrib/matugen/example-xfce-variety/)。其中 GTK 部分针对 XFCE，Claude Desktop 部分可用于其他桌面。

## 参考资料

- [themes/README.md](../../themes/README.md) 介绍 JSON 格式、`extends`、重新加载、设计变量、加载动画、`chatFont`、`customCss`（包括未启用主题时独立生效的顶层规则）和对比度建议。
- [themes/PALETTES.md](../../themes/PALETTES.md) 展示 120 张自动生成的配色色卡。加上 21 套场景配色，随包提供的配色共 141 套。
- [contrib/matugen/README.md](../../contrib/matugen/README.md) 介绍四个 matugen 模板、模式切换脚本和配置方法。
- [feature-flags.md](feature-flags.md) 介绍主题列表旁边的扩展 → Anthropic 功能面板。

## 消息输入区外观

设置 → 扩展 → 主题 → 消息输入区外观 → **毛玻璃消息输入区**（也可以在
社区 → 应用和窗口中找到）可将聊天输入区的不透明底层换成半透明的
毛玻璃外面板。面板沿用原生输入框的圆角半径，
顶部两角贴合圆角输入框。启用后会清除底部横跨窗口的渐变、两侧不透明色条
和底部控件栏的阴影。编辑器的行为、授权卡片和布局均与原来一致。
滚动时，你可能会透过周围的控件看到后面的文字。
此功能默认关闭，保留当前消息输入区外观。

**仅对输入框应用毛玻璃效果**提供更紧凑的样式。外层面板变为透明，
毛玻璃效果移至内部的圆角输入框。此开关默认关闭，
即在外层面板应用毛玻璃效果。使用此开关需要先开启**毛玻璃消息输入区**。
两个开关都立即生效，无论是否启用主题都能使用。

布尔值 `transparentChatComposer` 和 `frostedReplyField` 保存在
`claude-desktop-extra.json` 中。手动写入 `.jsonc` 的值优先级更高，还会锁定
界面上对应的开关。只有字面值 `true` 才能启用相应设置。
现有的主题引擎负责插入或移除可选样式表。当前的聊天页面结构
已在 5.11492.5 版本中运行验证。`data-cds=ChatComposer` 是
外层容器，内部的 `.rounded-composer` 包含 `ChatComposerEditor`。
上游更改聊天输入区时，请重新核对这些定位点。
