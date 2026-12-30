# 在侧面板显示系统信息

[文档目录](../README.md) · [English](../en/system-info.md)

在「设置 → 扩展 → 社区功能 → Code」打开「**在侧面板显示系统信息**」。开关默认关闭，切换后立即生效。本地 Code 会话侧面板的「**更改**」下方会出现「**系统**」一栏，用条形图显示 CPU、内存和磁盘使用率。

对应补丁为 [`add_feature_system_info.nim`](../../patches/community/add_feature_system_info.nim)，页面定位依据见 [baseline/SYSTEM_INFO_ANCHORS.md](../../baseline/SYSTEM_INFO_ANCHORS.md)。

## 界面行为

- **显示范围**仅限路由中带 `local_` 的本地 Code 会话。云端会话及其他页面不显示。
- **位置**在「**更改**」下方。会话文件夹没有版本库时，官方界面会隐藏「更改」，此时显示在「**环境**」下方。官方的排序功能无法识别新增栏目，因此这里没有拖动手柄。
- **概览**显示 CPU（`load <1 min>` 和使用率）、内存（`used / total GiB` 和使用率）以及会话文件夹所在文件系统的磁盘空间（`<free> GiB free` 和使用率）。
- **显示更多**的操作与「连接器」相同，展开后按钮变为「**收起**」。详情包括每个 CPU 线程的使用率、CPU 型号与线程数、平均负载、CPU 温度、可用内存与缓存、交换空间、磁盘已用空间和总容量。
- **温度**以带度数符号的数字显示，默认单位是华氏度（`136°F`）。在开关下方的「**温度单位**」可改为摄氏度。没有 CPU 传感器时隐藏此行，这在虚拟机中很常见。
- **折叠**。和其他栏目一样，点击标题即可折叠。折叠后显示 `CPU 3% · Mem 52% · Disk 81%`。每份配置通过页面的 `localStorage` 分别记住折叠状态和是否显示更多。
- **颜色**。使用率低于 85% 时使用中性色，85% 至 94% 为琥珀色，达到 95% 时改用主题的危险提示色。
- **刷新**。窗口可见时每 2 秒采样一次，隐藏时暂停。一次请求超过 8 秒没有响应，就允许发出下一次请求。
- **关闭开关**后，所有已打开的窗口都会立即移除该栏目、定时器和观察器。

## 数据来源

主进程（`js/system_info_main.js`）读取数据，通过 `cdbExtra` 桥（`cdb-system-info:sample`）返回给页面。

| 指标 | 来源 |
|---|---|
| CPU 使用率 | 从 `/proc/stat` 读取每个 CPU 的时间计数，计算两次采样之间忙碌时间的占比。与 top 一样，iowait 计入空闲时间。必要时回退到 `os.cpus()`。首次采样等待 250 毫秒。平均负载单独计算 |
| 负载、型号、线程数 | `os.loadavg()` 和 `os.cpus()`，后者的数组长度即线程数 |
| 温度 | 先在 `/sys/class/hwmon` 下找 coretemp 的 `Package id 0`，其次找 k10temp / zenpower 的 `Tctl` 或 `Tdie`，最后查找热区 `x86_pkg_temp`、`cpu-thermal` 或 `soc-thermal` |
| 已用内存 | `os.totalmem() - os.freemem()`。Linux 下 `os.freemem()` 对应 `MemAvailable`，缓存不计入已用内存 |
| 缓存、交换空间 | `/proc/meminfo` 中的 `Buffers + Cached + SReclaimable` 和 `SwapTotal - SwapFree` |
| 磁盘 | 对会话文件夹调用 `fs.statfs()`。已用空间为 `blocks - bfree`，可用空间为 `bavail`，使用率为已用空间除以两者之和，与 `df` 一致 |

会话文件夹取自「环境」的文件夹一行（例如 `~/Documents` 加 `briohr`）。目录不存在时，向上查找最近的现有父目录，最多查找 64 层，最后回退到主目录。返回给页面的数据不包含目录名。

磁盘、温度和 `/proc/meminfo` 都异步读取。每种探测同一时间只运行一次，所有窗口共享结果。磁盘超时为 3 秒，传感器为 2 秒。如果网络挂载失去响应，面板会显示 `Disk —`，5 分钟内跳过该文件夹，避免主进程积压请求。每次启动应用只查找一次传感器，配置文件中的开关最多每秒读取一次。容量单位和 `free -h`、`df -h` 一样，使用 GiB。

## 配置

设置界面写入 `claude-desktop-extra.json`。手动在 `claude-desktop-extra.jsonc` 中设置同名项时，应用优先读取后者并锁定对应设置。

```jsonc
{ "systemInfo": true, "systemInfoTempUnit": "C" }
```

`systemInfoTempUnit` 设为 `"C"` 表示摄氏度，省略时使用华氏度。

## 日志

- `claude-patches.log` 记录 `[system-info] installed (main); systemInfo=<bool> unit=<F|C>`、`[system-info] refresh: ...`、`[system-info] temperature sensor: <path|none>`、`[system-info] disk probe did not answer in 3 s; that folder is skipped for 5 minutes` 和 `[system-info] two disk probes are still waiting on their file systems; ...`。同时最多有两个磁盘探测等待无响应的挂载点。达到上限后，所有文件夹都暂停显示磁盘使用情况，直到其中一次探测返回或应用重启。
- `claude.ai-web.log` 为每个未匹配的定位条件记录一次 `[cdb-system-info] anchor:<key>: ...`。采样失败时记录 `[cdb-system-info] sample: ...`。
