# Data and storage

[简体中文](../zh-CN/storage.md) · [Documentation](../README.md) · [KVM desktop](kvm-desktop.md) · [Privacy](privacy.md)

Open **Settings → Extra → Maintenance → Data and storage** and choose **Manage**. You can also choose KVM in Computer Use and click **Manage** next to **Keep guest data**.

The local window handles the data. The settings page can open that window without receiving disk paths, file lists or preference values. For web cache, Cowork working files and worktrees, use the official **Settings → Desktop app → Storage** section when available in your client and session.

## Keep the guest home folder

In **Settings → Extra → Computer Use**, click **Set up** next to the background display and select **Isolated VM (KVM)**. Stop the desktop to change **Keep guest data**. Switching scope keeps existing disks and snapshots separate.

| Option | Access | After stopping |
|---|---|---|
| Until exit | Sessions in the current profile can use the desktop for this run. | **Stopping the VM discards the guest files.** Closing a viewer, pausing or switching tabs leaves the VM running. |
| Shared | Sessions in this profile use the same guest home, including browser sign-ins. | The next launch reuses the shared disk. If none exists, confirmation creates a 4 GiB sparse disk. |
| Per session | Only the local Code session that started the desktop can use that disk. | Launch again from that session to reconnect. Other sessions start with a separate blank disk. |

New profiles default to **Until exit**. An upgrade keeps an enabled persistent disk in **Shared** mode. Disabled disks remain available. **Export files before stopping a temporary desktop. An existing temporary home cannot be converted in place.**

### Keeping separate session disks

1. Open a local Code session and enter Settings from that window. Select **Per session**.
2. Choose **Start and view** and check the session disk and network setting in the native prompt. First use creates a 4 GiB sparse disk. Automatic startup is disabled in this mode.
3. To use another session, save files, stop the desktop and start it from that session. Only one VM runs per profile. Switching chats leaves the previous task running and does not transfer control.
4. Under **Manage**, select the shared disk or an individual disk by its short identifier. Snapshots, growth, moves, resets and deletion apply to the selected disk alone. **Deleting a conversation does not delete its disk.** Remove unused disks here.

If the session cannot be identified, startup is disabled. Return to the local Code conversation and reopen Settings. Chat, remote sessions and official Cowork cannot use a per-session disk. This choice affects the Next KVM desktop only. Built-in browser cookies, official Cowork and Code working folders retain their own settings.

### Capacity and privacy

- The available sizes are 1, 2, 4, 8, 16, 32 and 64 GiB. The initial selection is 4 GiB. The image allocates space as the guest writes to it. Filesystem metadata takes some of the capacity. The limit covers the guest home alone. Snapshots take extra space.
- The persistent disk holds `/home/desktop`, including saved files, app preferences and browser sign-ins. The system disk stays read-only. Unsaved documents, running processes and network approval do not carry over.
- Disks and snapshots have no separate encryption. Use a private directory and avoid shared sync locations. The local user can manage all disks in their profile.
- **Until exit** keeps existing disks and snapshots detached. If a drive is disconnected, reconnect it and refresh, or explicitly select a temporary desktop.

### Locations

| Item | Default location |
|---|---|
| Profile disk registration | `~/.local/share/claude-desktop-next/Claude/volume.json` |
| Per-session mode marker | `per-session.json` in the same directory |
| Session disk | `session-<digest>/volume.json` and `session-<digest>/kvm-<id>/home.img` beneath that directory. The name uses a digest of the session ID. |
| Guest home disk | `kvm-<id>/home.img` under that directory |
| Snapshots | Next to `home.img`. Each filename contains the reason, timestamp and a random identifier. |
| Guest system and boot files | `/usr/lib/claude-desktop/resources/next-kvm/` in the Arch package |

A custom parent receives a private `kvm-<id>` subfolder. The registration stays in the original profile directory. Named profiles use their own directories, such as `Claude-work`. Other user data paths are identified by a digest of their path. Where configured, XDG paths replace the defaults `~/.local/share`, `~/.config` and `~/.cache` in this guide.

### Snapshots, growth and moves

Save your work, stop the desktop and refresh the window. Pausing or closing the viewer leaves the VM running.

| Operation | Result |
|---|---|
| Create snapshot | Copies the stopped home disk. Filesystems with reflink support can share blocks. Allocated space may count shared blocks more than once. |
| Restore | Saves the current disk before restoring the files and capacity from the selected snapshot. Restoring a snapshot taken before growth brings back the smaller capacity. |
| Grow | Saves a snapshot and extends the image. The guest grows its filesystem on the next persistent boot. Direct shrinking is unavailable. |
| Reset | Saves a snapshot and creates an empty disk of the same size. |
| Move | Copies the disk and snapshots, verifies their contents, updates the registration and then removes the original copies. Keep both drives connected during the move. |
| Delete | Removes one snapshot, or the disk and all its snapshots, permanently after confirmation. Export important files first. |

Snapshots live with the disk and can be lost in the same drive failure. Leave the registration file and filenames intact. Avoid mounting the images or placing unrelated files in the disk folder. Unrecognized files block moves and whole-disk deletion.

### Transfer files

With the matching KVM package installed, open **Files** in the side pane or separate viewer. If Claude is in control, the viewer requests a pause first. After closing the file window, resume or return control explicitly.

- **Import file** opens a native picker. The selected file appears in `~/Transfer` inside the guest.
- To export, put a file in the guest’s `~/Transfer` folder, refresh and choose **Save as**. Choose a new name if the destination exists.
- The limit is 128 MiB per file, one file at a time. Only regular files directly in the folder are accepted. Directories, hidden files and links are excluded. The list shows up to 200 entries. Save the file and finish writing before transferring it.
- The guest gets no access to the host folder or clipboard. Other guest apps can read imported files. Check the source before opening an exported file.

## Logs and cache

| Category | Scope |
|---|---|
| Current logs | `claude-patches.log` and `custom-models.log` in `~/.config/Claude/logs/`, plus `launcher.log` and `stdout.log` in `~/.cache/claude-desktop/`. Manual cleanup truncates the selected files. |
| Previous logs | The corresponding `.old` copies. |
| Private font cache | Recognized cache files in `~/.cache/claude-desktop/fontconfig/cache/`. The launcher recreates them as needed. |

Automatic cleanup starts off. Save a retention period, a combined size limit or both. Next checks about one minute after startup or saving the rule, then once every 24 hours while running. Expired files go first. The oldest remaining files are removed until the total fits. Only previous logs and private font caches count. Profiles share launcher logs and font caches.

Automatic cleanup leaves current logs, CLI versions, VM disks, snapshots, sessions and sign-ins alone. The policy lives in `next-cleanup.json` in the active profile. Set both options to **Off** to disable it.

## CLI versions

Next recognizes versioned copies in the current Desktop profile’s `claude-code` and `claude-code-vm` folders and the standalone `~/.local/share/claude/versions` directory. It protects the newest recognized version in each location, running executables, versions selected through launcher paths and the executable specified by `CLAUDE_CODE_LOCAL_BINARY`. Removal is unavailable if process use cannot be checked.

Review any versions pinned in your own scripts. After confirmation the selected version goes to the system trash. Space is released when trash is emptied. A later task may download the version again. The operation leaves `~/.claude/projects` and Cowork disks alone.

## Settings backup

**Export settings** writes supported appearance, shortcut and desktop preferences from `claude-desktop-extra.json` to a new JSON file. It excludes accounts, keys, providers, prompts, grants, theme files, cleanup policies, conversations and VM images.

Choose **Restore settings** and review the proposed changes. Next merges supported keys, respecting manual overrides in `claude-desktop-extra.jsonc`. It saves the previous values in the profile’s `next-preferences-undo.json` before applying the update. **Restore previous settings** reverses the latest change. Restart Desktop after your current tasks finish to apply all preferences.
