# 构建时的覆盖检查

[文档目录](../README.md) · [English](../en/census-gates.md)

上游新增 Linux 或 Wayland 相关判断时，现有补丁可能没有覆盖。为此，本地构建和 CI 都在 `scripts/build-patched-tarball.sh` 应用补丁后执行两项检查。两者共用词法分析器 `scripts/census_lex.py`，基线由人工维护，检查对象必须是**已应用补丁**的目录。

```bash
python3 -I scripts/check-predicate-consumers.py <patched tree>   # baseline/predicate-consumers.json
python3 -I scripts/check-refusal-strings.py <patched tree>       # baseline/refusal-strings.json (--strict: warnings fail too)
```

`<patched tree>` 指 `apply_patches.py` 处理过的目录，里面应有 `.vite/build/index*.js`。两项检查通过时均返回 0。

## 谓词检查（`baseline/predicate-consumers.json`）

检查脚本会跟踪上游判断会话类型和电脑操控能力的谓词，包括导出别名、延迟加载的 require、解构成员和派生值。每个使用位置都必须匹配注入代码的结构，或列入经过审查的允许列表。直接判断会话类型的代码也要逐处跟踪、确认来自补丁或在基线中登记。

- `predicates[].definitionShape` 是从定义的函数体开始匹配的正则表达式，匹配注入的开头或 `||` 操作数。定义处匹配成功后，其所有别名都算已覆盖。这里只能填写实际注入的精确内容。
- `predicates[].transitiveIgnore` 列出在 Linux 上无法决定结果的被调用函数，按函数体结构匹配，每项都要写明理由。只有当谓词的函数体完全由已覆盖的跟踪调用和这里列出的函数通过布尔运算连接时，才算间接覆盖。
- `coveredSites` 记录使用位置周围注入的精确代码，以 `@@` 标记引用位置，同时固定 `consumers` 数量并写明理由。`decides: "opt-in"` 表示注入条件只在用户打开开关时决定结果，报告中标为 `opt-in-site`。
- `allowlist` 记录有意沿用上游逻辑的位置。每项包含稳定的定位依据（字符串字面量、日志标签或未压缩的命名空间名称，匹配 `[\w$]+` 这类结构时用 `anchorRegex`）、`scope`（默认 `function`，也可用 `statement`）、固定的 `consumers` 数量、结论（`intentional`、`upstream-ok` 或 `open`，其中 `open` 必须关联 `issue`）和理由。省略 `via` 时匹配根谓词本身的使用位置，`"derived"` 匹配任意派生值，`"<NAME>"` 仅匹配以该未压缩名称导出的派生值。
- `envSites` 记录上游在跟踪的定义及注入代码以外使用 `XDG_SESSION_TYPE`、`WAYLAND_DISPLAY`、`XDG_CURRENT_DESKTOP` 或 `ozone-platform` 的位置，包含词元、定位依据或 `anchorRegex`、范围、数量和理由。检查直接判断会话类型的代码时，只有词元两侧都与注入源码吻合才算补丁代码，交界处需登记在 `envSites` 中。

## 拒绝提示检查（`baseline/refusal-strings.json`）

基线逐条记录上游涉及 Linux、Wayland、Xorg 或平台限制的拒绝提示及其状态。`scripts/check-refusal-strings.py` 根据变化类型决定是否中止构建。

以下情况返回 1。新增提示明确提及 Linux、Wayland、Xorg/X11/X server/display server、门户、会话类型、「this platform」「unsupported platform」或电脑操控。状态为 `neutralised` 的记录，其 `verify` 不再匹配注入代码，说明对应补丁发生回归。状态为 `neutralised` 或 `unreachable` 的提示出现次数改变。基线缺失或格式错误时返回 2。

以下情况只输出 `[WARN]` 并返回 0。新提示只提到 this device / computer / system、macOS、「only available on」或「not supported on」。上游删除了已登记的提示。状态为 `accepted` 的提示出现次数改变。汇总行会统计警告数，结尾提示更新基线。/update 技能使用 `--strict`，会将所有警告视为失败。谓词检查没有警告级别，发现问题即失败。

- `id` 取 `text` 的 SHA-1 哈希值的前 12 个十六进制字符。
- `text`、`sites`（出现位置数）和 `reason` 分别记录文本、次数及理由。
- `status` 可选 `neutralised`（补丁让此提示无法触发或改写了它，需要 `verify {regex, count}` 在已打补丁的目录中验证）、`unreachable` 或 `accepted`。

## 放宽检查条件

按上游约定，放宽条件的提交需要注明 `@patrickjaja`。这包括新增或扩大 `allowlist`、`coveredSites`、`envSites`、`transitiveIgnore` 条目或 `definitionShape`，增加固定计数，改为 `decides: "opt-in"` 或 `via: "derived"`，新增 `accepted` 拒绝提示或调高 `sites`。删除过期条目属于收紧检查条件。

## 检查范围之外

设置单页应用（`ion-dist.asar`）、远程 claude.ai 代码、动态计算的属性名、作为参数传递的值，以及运行时拼接的文本。

## 更新上游版本后检查失败

- 发现新的使用位置或提示时，先读对应的执行路径，优先在定义处修补，或经审查后加入基线。
- 定位依据或代码结构过期时，按修正补丁定位条件的方式重新匹配。
