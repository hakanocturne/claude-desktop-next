# Computer Use guest and Cowork on Linux

Reviewed on 2027-01-02 using the official 20.10192.1 amd64 package. The
desktop guest is optional. It has no dependency on a running Claude session
or the contents of the user's Cowork cache.

## What is reusable

| Component | Evidence | Decision |
|---|---|---|
| Host virtualization | The [Linux setup guide](https://code.claude.com/docs/en/desktop-linux) describes the QEMU/KVM backend. The packaged VM probe collects `qemuPath`, `firmwarePath`, `virtiofsdPath`, `helperBinaryPath`, `smolBinPath` and access to both device nodes. | Reuse the system QEMU binary and KVM device. The desktop guest boots a kernel directly and needs neither a shared directory nor a vsock connection. |
| Bootstrap volume | `smol-bin.x64.img` is a 32 MiB FAT volume in an MBR partition starting at sector 2048. Its five files are `sdk-daemon`, `sandbox-helper`, `cli-wrapper`, `claude-shim` and `srt-settings.json`. The ASAR separately describes `rootfs.img`, `vmlinuz`, `initrd` and `initrd-micro`. | Do not boot the helper volume as a standalone desktop or patch an official task disk. |
| Host service | The helper contains references to virtiofsd, a root disk, virtio serial, vhost-vsock and QMP. The main bundle includes per-task directory mounts. | A QMP string cannot establish a supported desktop API. No documented guest-display attach contract was found. Leave helper sockets, grants, task state and teardown under Desktop's control. |
| Display and input | The existing static wlroots bridge operates inside a Sway guest. Its doctor, display, window, masked capture and input semantics match the regular executor. | Use the same approval and hit-test logic. Exchange a bounded set of operations over one private virtio port. Keep the local viewer separate from the model's capture path. |

The amd64 SHA-256 prefixes are `974b8129f6b6` for the helper and
`b59f333a2654` for the bootstrap volume. To recheck a release, inspect a
freshly extracted signed package. Check the partition offset first.

```sh
resources=tmp/extract/usr/lib/claude-desktop/resources
file "$resources/smol-bin.x64.img"
mdir -i "$resources/smol-bin.x64.img@@1048576" ::
LC_ALL=C grep -alE 'cowork-linux-helper|smolBinPath|vmBundleWarmDownload|vhost-vsock' tmp/app.asar.contents/.vite/build/index*.js
```

Review again if an upstream release exposes an independent graphical guest
with explicit mount selection, separate lifecycle and documented input and
capture permissions. The static review made no requests to a live Cowork VM.

## Launch contract

- The main package contains the [controller](../js/virtual_desktop/controller.js),
  [transport](../js/virtual_desktop/kvm.js) and [guest app IDs](../js/virtual_desktop/guest_apps.json).
  The companion package installs only `resources/next-kvm/{guest.json,vmlinuz,initrd.gz,root.squashfs}`
  and license notices. ABI 2 adds a persistent-home handshake, orderly
  shutdown and viewer-only transfers. ABI 1 can still run in temporary
  mode without transfers. Rebuild the guest after a bridge update.
- `computerUseBackgroundDisplay` retains `kind: "managed"`. Missing
  `isolation` means the original Sway session. `"kvm"` requires a live,
  matching controller. Network consent exists only for the current manual
  launch. Never restore it from a configuration file.
- Only a fixed QEMU executable and adjacent guest assets are accepted.
  Launch with one vCPU, 1536 MiB, no preallocation or KSM, and
  [free-page reporting](https://docs.kernel.org/mm/free_page_reporting.html).
  The guest agent drops privileges before launching the compositor and apps.
  The system disk is a read-only raw SquashFS image. There is no host home mount,
  guest-controlled host command, VNC listener or exposed monitor. The
  hypervisor and the guest still need security updates. See
  [QEMU security](https://www.qemu.org/docs/master/system/security.html).
- The [guest service](../packaging/kvm/guest.py) opens the named channel
  `org.claude.next.desktop` by sysfs identity. Port numbers depend on the
  enumeration order. The host permits one request in flight, checks the ID
  and limits message sizes. A timeout, disconnect, protocol mismatch or
  failed mode rollback closes the transport. An orphaned QEMU process receives
  the Linux parent-death signal. A guest PID must never be resolved through
  the host's `/proc`.
- The model path reuses the compositor bridge's window grants and masks.
  The human viewer reads the whole guest. Only the viewer can acknowledge
  an unchanged JPEG to skip IPC and decoding. This cannot satisfy the model's
  post-handoff capture requirement.

## Optional home disk

[The host supervisor](../js/virtual_desktop/volume.py) maintains a per-profile
registry. It holds a directory lock across QEMU exec, checks the approved
generation again and passes an already opened raw file descriptor. No guest
filesystem is mounted on the host. Only the guest handles ext4 recovery and
[online growth](https://man7.org/linux/man-pages/man8/resize2fs.8.html).
The boot flag and ABI 2 greeting must agree on whether the disk is attached.
Missing storage never permits a silent fallback to a blank home. A user may
explicitly detach the disk for a temporary boot.

A stopped disk can be cloned with a reflink or copied by allocated ranges
using [SEEK_DATA and SEEK_HOLE](https://man7.org/linux/man-pages/man2/lseek.2.html).
A move reopens and compares the published images before changing the
registry. Unknown files block removal. The local window uses its own
WebContents IPC and accepts no network requests. The web settings bridge
can only select one of four tabs. See [storage](../docs/en/storage.md).

## Session disks

The previous shared disk registry stays in place. A profile can select
`temporary`, `shared` or `session`. A per-session marker contains a fresh
generation. Each local Code ID maps to a private `session-<digest>`
registration. A claim combines the mode generation and disk generation.
The supervisor compares both under the profile lock, which remains held for
the lifetime of QEMU. A missing disk or mismatched mode must fail closed.

The browser can request a mode. Only the main process determines the
session, using the allowed top-level local Code route or the immediately
preceding route when the same document opens Settings. Check it again
after native consent. No background activation on navigation. The first
confirmed use creates the guest disk. Switching requires a stopped desktop.

Viewer access is restricted by the owning route. Tool access is checked
separately against the internal server context (`sessionType === "ccd"` and
the exact `sessionId`). The regular Linux handler re-enters the dispatch
once in an AsyncLocalStorage scope that expires when the request settles.
The executor and guest reject calls without a live matching scope. Tests
in [the lock harness](../scripts/tests/linux/test-cu-code-tab-lock.mjs)
exercise the real patched dispatcher and lock. The local viewer and its
file picker use their own checked channels.

On an upstream update verify both route formats, the local session type
and the session object passed to `handleToolCall`. Confirm that the
side panel cannot be mounted from a different session, and that an
unrelated route clears the cached Settings context. Run the offline
A/B/A exercise below to verify disk identity and snapshot isolation.

## Rebuilding and checking the optional Arch package

For disk tests without a running VM, use `python3 -IB scripts/check-kvm-volume.py`
as a regular user with e2fsprogs installed. These checks cover a corrupted
destination, an interrupted move on a full filesystem, unrelated entries,
links and a cross-device copy in a temporary directory.

For the guest package, use a regular user. The host needs Python, curl, GNU tar, GnuPG, cpio, readelf,
glib-compile-schemas, update-mime-database, makepkg and the pinned static
wlroots-bridge for its architecture. The builder verifies the
[Alpine release](https://alpinelinux.org/downloads/) with a pinned digest and
signer and runs apk against signed main and community indexes. Installation
scripts are disabled. Neither mounting the image nor a host Alpine install
is required. Use a new output directory for each run.

```sh
python3 -I scripts/build-kvm-guest.py \
  --cache tmp/kvm-cache --output tmp/kvm-image \
  --bridge /usr/lib/claude-desktop/resources/wlroots-bridge
node scripts/check-kvm-guest.mjs tmp/kvm-image --storage
bash scripts/package-kvm-arch.sh tmp/kvm-image build
```

The first command refreshes the selected Alpine branch. Use `--offline`
to reuse previously verified inputs. The second command explicitly starts
a temporary offline KVM instance, checks the display, app launch, input,
clipboard, screenshot masks, resize and shutdown. With `--storage` it also
uses e2fsprogs and disposable disks to test transfer, restart, offline drive
handling, locking, capacity, snapshots, moves and reset. The third packages the
verified files and does not install dependencies. Inspect the package
manifest and licenses before any distribution. This ABI 2 Arch package
requires Next 20.10192.1-3 or newer. When building that exact Desktop
version locally, pass `--pkgrel 3` to `scripts/build-local.sh`.

The local amd64 exercise used QEMU 11.2.0 on CachyOS. The offline guest ran on
one CPU. The application-level tests used a simulated host display and real
guest operations. Closing the transport did not activate the host adapter.
The aarch64 boot path and online guest traffic were not exercised.
