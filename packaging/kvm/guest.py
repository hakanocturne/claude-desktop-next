"""Session service inside the guest. The host has no shared folders or shell RPC."""

import json
import os
from pathlib import Path
import select
import signal
import subprocess
import sys
import time

HERE = Path("/run/next")
HOME = Path("/home/desktop")
RUNTIME = Path("/run/user/1000")
APPS = {entry["id"]: entry for entry in json.loads((HERE / "apps.json").read_text())}
BRIDGE = {
    "doctor", "screens", "windows", "cursor-position", "app-under-point",
    "frontmost-app", "activate-window", "screenshot", "zoom",
    "pointer-move", "pointer-click", "pointer-scroll", "pointer-drag",
    "left-mouse-down", "left-mouse-up", "key-sequence", "type", "hold-key",
}
SIZES = {"1280x800", "1600x900", "1920x1080"}
APPLICATIONS = set()


def control_port():
    # The controller number depends on device discovery order.
    deadline = time.monotonic() + 4
    while time.monotonic() < deadline:
        for p in Path("/sys/class/virtio-ports").glob("vport*p*"):
            if (p / "name").read_text().strip() == "org.claude.next.desktop":
                device = Path("/dev") / p.name
                if device.is_char_device():
                    return device
        time.sleep(.04)
    raise RuntimeError("Desktop channel missing")


def launch(argv, env=None):
    return subprocess.Popen(
        argv, env=env, cwd=HOME, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
        stderr=sys.stderr, start_new_session=True,
    )


def execute(argv, payload=b"", timeout=12):
    return subprocess.run(argv, input=payload, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, timeout=timeout, check=True).stdout


def open_app(key):
    app = APPS[key]
    APPLICATIONS.difference_update([p for p in APPLICATIONS if p.poll() is not None])
    APPLICATIONS.add(launch(["/usr/bin/" + app["command"]]))
    return {"action": "launch_attempted", "app": app["name"]}


def panel():
    lang = os.environ.get("NEXT_LANG", "en")
    names = {
        "en": ("Terminal", "Files", "Editor", "Firefox"),
        "zh-Hans": ("终端", "文件", "编辑器", "Firefox"),
        "zh-Hant": ("終端機", "檔案", "編輯器", "Firefox"),
    }[lang]
    online = Path("/sys/class/net/eth0").exists()
    badge = ("Online" if online else "Offline") if lang == "en" else (
        ("已联网" if online else "离线") if lang == "zh-Hans" else ("已連線" if online else "離線")
    )
    buttons = [{"name": key, "full_text": "  " + label + "  ", "separator_block_width": 10}
               for key, label in zip(APPS, names)]
    buttons.insert(0, {"full_text": "KVM · " + badge + "    ", "color": "#6c6962"})
    # swaybar chooses the protocol from its first read, before it sees EOF.
    header = '{"version":1,"click_events":true}\n[\n'
    os.write(1, (header + json.dumps(buttons, ensure_ascii=False) + "\n").encode())
    for line in sys.stdin:
        line = line.strip().lstrip(",")
        if not line.startswith("{"):
            continue
        event = json.loads(line)
        key = event.get("name")
        if event.get("button") == 1 and key in APPS:
            open_app(key)


def resize(value):
    if value not in SIZES:
        raise ValueError()
    reply = json.loads(execute(["swaymsg", "-r", "-t", "command", "output * mode --custom " + value]))
    if len(reply) != 1 or not reply[0].get("success"):
        raise RuntimeError()
    return True


def request(args):
    if not isinstance(args, list) or not args or len(args) > 1024 or not all(isinstance(v, str) and "\0" not in v for v in args):
        raise ValueError()
    op = args[0]
    if op in BRIDGE:
        argv = [str(HERE / "wlroots-bridge"), *args]
        if op in ("doctor", "screens", "windows", "cursor-position", "frontmost-app",
                  "app-under-point", "screenshot", "zoom"):
            data = execute(argv, timeout=15)
            return json.loads(data)
        # The mouse holder forks and retains stdout until mouse-up. Wait for
        # the command itself, never for the holder to close a captured pipe.
        # Input replies (including the characters just typed) stay in the VM.
        subprocess.run(argv, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=15, check=True)
        if op == "left-mouse-down" and not (RUNTIME / "wlroots-bridge-lmb.pid").is_file():
            raise RuntimeError()
        return True
    if op == "resize" and len(args) == 2:
        return resize(args[1])
    if op == "open" and len(args) == 2:
        return open_app(args[1])
    if args == ["read-clipboard"]:
        try:
            data = execute(["wl-paste", "--no-newline", "--type", "text"], timeout=3)
        except subprocess.CalledProcessError:
            return ""
        if len(data) > 512 * 1024:
            raise ValueError()
        return data.decode("utf-8")
    if op == "write-clipboard" and len(args) == 2:
        execute(["wl-copy"], args[1].encode("utf-8"), timeout=3)
        return True
    raise ValueError()


def send(port, value):
    buf = memoryview(json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8") + b"\n")
    while buf:
        count = port.write(buf)
        if not count:
            raise EOFError()
        buf = buf[count:]


def serve(port):
    os.setgroups([])
    os.setgid(1000)
    os.setuid(1000)
    os.umask(0o077)
    os.chdir(HOME)
    os.environ.clear()
    os.environ.update(
        PATH="/usr/local/bin:/usr/bin:/bin", LANG="C.UTF-8", HOME=str(HOME), USER="desktop",
        LOGNAME="desktop", SHELL="/bin/sh", XDG_RUNTIME_DIR=str(RUNTIME), XDG_SESSION_TYPE="wayland",
        XDG_CURRENT_DESKTOP="sway", SWAYSOCK=str(RUNTIME / "sway.sock"),
        GDK_BACKEND="wayland", QT_QPA_PLATFORM="wayland", MOZ_ENABLE_WAYLAND="1",
        MOZ_NO_REMOTE="1", NO_AT_BRIDGE="1", LIBGL_ALWAYS_SOFTWARE="1",
        DBUS_SESSION_BUS_ADDRESS="unix:path=" + str(RUNTIME / "bus"),
    )
    for name in ("Documents", "Downloads", "Pictures", ".config", ".cache"):
        (HOME / name).mkdir(exist_ok=True)
    sys.path.insert(0, str(HERE))
    from transfer import Transfer
    transfer = Transfer(HOME)
    (HOME / "Transfer").mkdir(exist_ok=True)
    # Avoid a session bus retry loop for the optional thumbnail service.
    xfconf = HOME / ".config/xfce4/xfconf/xfce-perchannel-xml"
    xfconf.mkdir(parents=True, exist_ok=True)
    if not (xfconf / "thunar.xml").exists():
        (xfconf / "thunar.xml").write_text(
            '<channel name="thunar" version="1.0">'
            '<property name="misc-thumbnail-mode" type="string" value="THUNAR_THUMBNAIL_MODE_NEVER"/>'
            '</channel>')
    for code in Path("/proc/cmdline").read_text().split():
        if code in ("next.lang=zh-Hans", "next.lang=zh-Hant"):
            os.environ["NEXT_LANG"] = code.split("=")[1]
            locale = "zh_CN" if code.endswith("Hans") else "zh_TW"
            os.environ.update(LANG=locale + ".UTF-8", LANGUAGE=locale + ":zh")
    sway = launch(["sway", "-c", str(HERE / "sway.conf")], dict(
        os.environ, WLR_BACKENDS="headless", WLR_LIBINPUT_NO_DEVICES="1",
        WLR_HEADLESS_OUTPUTS="1", WLR_RENDERER="pixman"))
    deadline = time.monotonic() + 8
    while True:
        display = next((p for p in RUNTIME.glob("wayland-[0-9]*") if p.is_socket()), None)
        if display and Path(os.environ["SWAYSOCK"]).is_socket():
            break
        if sway.poll() is not None or time.monotonic() > deadline:
            raise RuntimeError("compositor unavailable")
        time.sleep(.04)
    os.environ["WAYLAND_DISPLAY"] = display.name
    bus = launch(["dbus-daemon", "--session", "--nofork", "--nopidfile",
                  "--address=" + os.environ["DBUS_SESSION_BUS_ADDRESS"]])
    # Wake immediately if a child exits, even on a fully idle display.
    rd, wr = os.pipe2(os.O_NONBLOCK | os.O_CLOEXEC)
    signal.set_wakeup_fd(wr)
    signal.signal(signal.SIGCHLD, lambda *_: None)
    if bus.poll() is not None or sway.poll() is not None:
        raise RuntimeError("desktop services unavailable")
    send(port, {"ready": 2, "persistent": Path("/run/persistent").is_file()})
    pending = bytearray()
    while True:
        ready, _, _ = select.select([rd, port], [], [])
        if rd in ready:
            os.read(rd, 4096)
            if sway.poll() is not None or bus.poll() is not None:
                return
            APPLICATIONS.difference_update([p for p in APPLICATIONS if p.poll() is not None])
        if port not in ready:
            continue
        data = port.read(65536)
        if not data:
            return
        pending.extend(data)
        if len(pending) > 1024 * 1024:
            raise ValueError()
        while b"\n" in pending:
            raw, _, rest = pending.partition(b"\n")
            pending = rest
            packet = json.loads(raw)
            try:
                args = packet["args"]
                if args == ["shutdown"]:
                    transfer.close()
                    send(port, {"id": packet["id"], "result": True})
                    sway.terminate()
                    bus.terminate()
                    return
                value = transfer.request(args) if args[0].startswith("file-") else request(args)
                answer = {"id": packet["id"], "result": value}
            except (KeyError, ValueError, RuntimeError, OSError, subprocess.SubprocessError):
                answer = {"id": packet["id"], "error": "command failed"}
            send(port, answer)


def init():
    child = os.fork()
    if child == 0:
        with control_port().open("r+b", buffering=0) as port:
            serve(port)
        os._exit(0)
    while os.wait()[0] != child:
        pass
    if Path("/run/persistent").is_file():
        # PID 1 runs only inside this guest. Reap remaining desktop processes
        # and flush the filesystem before QEMU releases the disk lock.
        time.sleep(.25)
        for entry in Path("/proc").iterdir():
            if not entry.name.isdecimal() or int(entry.name) < 2:
                continue
            try:
                if entry.stat().st_uid == 1000:
                    os.kill(int(entry.name), signal.SIGKILL)
            except ProcessLookupError:
                pass
        os.sync()
        subprocess.run(["/bin/busybox", "umount", "/home/desktop"], check=False)
    os.execl("/bin/busybox", "poweroff", "-f")


if __name__ == "__main__":
    if sys.argv[1:] == ["panel"]:
        panel()
    elif os.getpid() == 1:
        init()
