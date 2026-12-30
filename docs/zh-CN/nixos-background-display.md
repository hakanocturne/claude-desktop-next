# NixOS：为 Claude 配置后台显示器

[文档目录](../README.md) · [English](../en/nixos-background-display.md)

`nixosModules.default` 中的 `programs.claude-desktop-extra.backgroundDisplay` 会为指定用户启动一个 systemd 用户服务，运行无头 sway 显示器。Claude 在那里工作时，你可以继续使用自己的桌面：

- **电脑操控**将它作为[在后台显示器上使用电脑操控](computer-use.md#在后台显示器上使用电脑操控实验性)中所说的第二块显示器。
- **Claude in Chrome** 控制在后台显示器上运行的浏览器。该浏览器有独立的用户配置和登录状态，购物、邮件等网站只需在其中登录一次。

Claude Desktop 本身仍在你的桌面运行，此服务不会启动它。默认开启的 linger 功能让后台显示器在开机时就启动，即使无人登录也会持续运行。Claude Desktop 或 Claude Code 随时都能连接到已就绪的浏览器及其会话。

## 配置

```nix
{
  imports = [ claude-desktop-extra.nixosModules.default ];

  users.users.alice.isNormalUser = true;   # the user must be declared (lingering is set there)

  programs.claude-desktop-extra.backgroundDisplay = {
    enable = true;
    user = "alice";
    # Everything below is optional; these are the defaults.
    # resolution = "1920x1080";
    # browser.package = pkgs.chromium;   # any Chromium-family browser (google-chrome, brave, ...)
    # vnc.enable = false;                # wayvnc, no password - see Security
    # keyring.withKey = "host+tpm2";     # how the keyring password is sealed; "host" without a TPM
    # autostart = [ "foot" ];            # more programs, started once
  };
}
```

执行 `nixos-rebuild switch` 后，用户服务管理器中的单元名为 `claude-extra-display.service`。用 `systemctl --user status claude-extra-display` 即可查看状态。

启用 `linger`（默认开启）时，必须在 `users.users` 中声明 `user` 指定的用户，因为模块会设置 `users.users.<user>.linger`。设为 `linger = false` 时，模块不修改 `users.users`，显示器会在用户登录时启动。

### 首次运行

1. **打开显示器。** 为方便初次配置，先开启 VNC（`vnc.enable = true;`，参见[安全性](#安全性)）。在本机可使用任意 VNC 查看器连接 `localhost:5910`。从其他设备连接时，先运行 `ssh -L 5910:127.0.0.1:5910 <host>`，再使用你这边的查看器。设为 `vnc.unixSocket = true;` 后，wayvnc 改为监听 `$XDG_RUNTIME_DIR/claude-extra/vnc.sock`，只有你的用户能打开该套接字。请先运行 `ssh -L 5910:/run/user/<uid>/claude-extra/vnc.sock <host>`，再用查看器连接 `localhost:5910`。
2. **安装 Claude in Chrome** 并在后台显示器的浏览器中登录。模块已将原生消息清单链接到浏览器的用户配置目录，因此扩展可以找到原生宿主程序。
3. **登录网站。** 在该浏览器中登录需要 Claude 使用的网站。完成后若无需查看操作过程，可以再次关闭 VNC。
4. **将电脑操控指向后台显示器**（可选，Claude in Chrome 无需此步骤）。在 Claude Desktop 中，前往「设置 → 扩展 → 电脑操控 → **在后台显示器上使用电脑操控**」。配置页面会列出同一显示器的两个名称：**Wayland 显示器 wayland-claude-extra**（模块提供的固定名称）和 **Wayland 显示器 wayland-N**（sway 自身的套接字，编号可能随启动而变化）。请选择 `wayland-claude-extra`。如果希望 Claude 在后台显示器上打开的应用也使用该显示器的独立 D-Bus（模块的私有总线，详见下文），请改为手动在 `~/.config/Claude/claude-desktop-extra.jsonc` 中设置以下配置项，并将路径中的 UID 替换为自己的 UID：

   ```jsonc
   {
     "computerUseBackgroundDisplay": {
       "enabled": true,
       "kind": "wlroots",
       "display": "wayland-claude-extra",
       "env": { "DBUS_SESSION_BUS_ADDRESS": "unix:path=/run/user/1000/claude-extra/bus" }
     }
   }
   ```

Claude Desktop 会自动发现浏览器。浏览器启动的原生宿主程序在 `/tmp/claude-mcp-browser-bridge-<user>/` 下的套接字上监听，Claude Desktop 和 Claude Code 会监视该目录。如果你的桌面也运行着浏览器，Claude 会看到两个浏览器，并通过 `select_browser` 工具选择其中一个。你可以让它使用后台显示器上的浏览器。

## 运行的组件与文件位置

| 组件 | 说明 |
|---|---|
| sway | 设置 `WLR_BACKENDS=headless`，使用 `pixman` 渲染器（无需 GPU，`renderer` 选项还可设为 `gles2`/`vulkan`）。仅有一个输出，分辨率由 `resolution` 指定，默认关闭 XWayland（`xwayland` 选项）。 |
| Wayland 套接字 | `$XDG_RUNTIME_DIR/wayland-claude-extra`（`socketName`）是指向 sway 自身 `wayland-N` 的符号链接，在服务单元停止时移除。 |
| D-Bus | 私有会话总线位于 `$XDG_RUNTIME_DIR/claude-extra/bus`。后台显示器上的单实例应用、通知、门户和密钥环与你的桌面会话双向隔离。 |
| 密钥环 | gnome-keyring 运行在该总线上，数据保存在 `~/.claude-extra/keyring/`。首次启动时随机生成密码，用 `systemd-creds --user --with-key=host+tpm2` 封存在 `~/.claude-extra/keyring.cred` 中。此后每次启动均可自动解锁，无需登录，且只能在本机解锁。浏览器在此保存 Cookie 和密码的加密密钥（`--password-store=gnome-libsecret`）。设置 `keyring.enable = false` 会改用 `--password-store=basic`（使用公开已知的固定密钥）。 |
| 浏览器 | 使用 `browser.package` 指定的浏览器，启动参数为 `--user-data-dir=~/.claude-extra/chrome-data` 和 `--ozone-platform=wayland`，退出后自动重启。Claude 的原生消息清单会链接到 `chrome-data/NativeMessagingHosts/`，并指向 `claudePackage` 中的 `chrome-native-host`。 |
| VNC | 默认关闭。设置 `vnc.enable = true` 后，`wayvnc` 会监听 `vnc.address:vnc.port`（`127.0.0.1:5910`），若设有 `vnc.unixSocket = true`，则监听 `$XDG_RUNTIME_DIR/claude-extra/vnc.sock`。退出后会自动重启。此服务**不验证身份**。 |
| 剪贴板 | 在系统范围内安装 `wl-clipboard`，供电脑操控在此显示器上使用剪贴板。 |

所有组件都运行在此单元的 cgroup 中。运行 `systemctl --user stop claude-extra-display` 可全部停止。状态目录由 `dataDir` 指定（默认 `~/.claude-extra`），使用相对于用户主目录的路径，只能包含字母、数字和 `._+-`，不能有单独的 `.` 或 `..` 路径段。

## 安全性

- **会话始终处于解锁状态。** 从开机起，密钥环就已解锁，浏览器也保持已登录状态，无需用户登录系统。任何以 `user` 身份运行的程序都能向该显示器和浏览器发送输入、通过私有总线读取密钥环中的秘密信息，或使用浏览器现有的登录状态。请为后台显示器选择合适的账号，确保你信任该账号下的其他程序可以使用这些登录状态。
- **VNC 没有密码。** 若使用 TCP 地址，本机上的任何账号都可以连接并操控后台显示器，包括其他用户、系统服务和使用主机网络的容器。当 `vnc.address` 为非回环地址时，模块会在构建时发出警告。请仅在需要时开启 `vnc.enable`，在单用户设备上使用，或设置 `vnc.unixSocket = true` 将连接权限限定为 `user` 指定的用户。
- **`keyring.withKey = "host"`** 仅使用 `/var/lib/systemd/credential.secret` 封存密钥环密码。任何能读取根文件系统的人都可以解封，例如取得未加密磁盘的人或 root 用户。因此此时密钥环的保护强度取决于磁盘加密。`host+tpm2` 还需要本机的 TPM。

## 注意事项

- **Claude 软件包。** `claudePackage` 默认为此 flake 针对当前系统提供的 `claude-desktop` 软件包。清单指向其中的 `chrome-native-host`，因此该软件包会随系统一起构建或获取。如果实际运行的 Claude Desktop 来自其他软件包（例如它的 `.override` 版本或使用其他输入构建的版本），请将 `claudePackage` 设为实际使用的同一软件包，以确保原生宿主程序与应用匹配。
- **aarch64。** 此 flake 仅为 x86_64 构建 `claude-desktop`，因此 aarch64 上的 `claudePackage` 没有默认值，构建会因断言失败而停止。请设置 `browser.claudeNativeHost = false;`（浏览器运行时不加载 Claude 清单），或自行提供 `claudePackage`。
- **需要包装脚本的浏览器。** 可使用 `browser.executable` 覆盖启动命令，例如使用启动脚本对 Chromium 隐藏通过全局 `LD_PRELOAD` 加载的 malloc 实现：`browser.executable = "${myLauncher} ${pkgs.chromium}/bin/chromium";`。
- **没有 TPM。** 在默认设置 `keyring.withKey = "host+tpm2"` 下，首次启动时无法封存密码。服务单元会停止且不自动重启（退出码 78），系统日志会指出相关设置。请设置 `keyring.withKey = "host";`（参见[安全性](#安全性)）或 `keyring.enable = false;`，重新构建系统后运行 `systemctl --user restart claude-extra-display`。解密由 systemd 执行，因此用户无需访问 `/dev/tpmrm0`。
- **密钥环无法再解锁。** `keyring.cred` 与本机和当前用户绑定。machine-id、UID、主机密钥变更，或 TPM 被清除或更换后，该文件将无法解密。systemd-creds 无法区分这种情况与开机时凭据服务或 TPM 尚未就绪的情况，因此服务单元会反复重试，重试间隔逐渐延长，系统日志会在每次尝试时记录文件无法解密。如果密钥环仍存在但 `keyring.cred` 丢失，或密钥环拒绝其中的密码，服务单元就会停止且不自动重启（退出码 78）。请还原文件，或将 `~/.claude-extra/keyring.cred` 和 `~/.claude-extra/keyring` 移至其他位置以创建空密钥环（浏览器保存的密码及已加密的 Cookie 将丢失，需要重新登录），然后运行 `systemctl --user restart claude-extra-display`。
- **其他故障**（密钥环未及时响应、GPU 渲染节点尚未就绪或进程崩溃）会使服务单元在 5 秒后重启。重启间隔会随重启次数增加，在 10 次重启后达到 5 分钟。只要故障仍然存在，就会持续重试。上文所列退出码为 78 的情况则会保持停止状态，直到你解决问题并运行 `systemctl --user restart claude-extra-display`。
- **用户退出登录后运行 Claude Desktop** 不在本模块的功能范围内。Claude Desktop 需要自己的桌面会话或显示器。若要使用云端 Cowork 和 Dispatch，还需要不依赖当前活动 seat 的 TPM 访问权限，例如通过 `tss` 用户组获得权限。

## 故障排查

```bash
systemctl --user status claude-extra-display
journalctl --user -u claude-extra-display -b
# what the display shows (grim is not installed by the module: nix-shell -p grim)
WAYLAND_DISPLAY=wayland-claude-extra grim /tmp/display2.png
```
