"""Own one headless sway and its session bus while the Electron pipe is open."""

import json
import os
from pathlib import Path
import re
import select
import signal
import stat
import subprocess
import sys
import tempfile
import time


def private_parent(directory):
    # Both D-Bus addresses and sockaddr_un have restrictions on their paths.
    if re.fullmatch(r"/[A-Za-z0-9_./-]{1,60}", directory):
        try:
            info = os.lstat(directory)
            if stat.S_ISDIR(info.st_mode) and info.st_uid == os.getuid() and info.st_mode & 0o077 == 0:
                return directory
        except OSError:
            pass
    return '/tmp'


def start_session(root, sway, dbus, width, height, wake, children):
    def launch(name, command, env):
        children[name] = subprocess.Popen(
            command, env=env, cwd=root, start_new_session=True,
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )

    def wait(seconds=None):
        ready, _, _ = select.select([0, wake], [], [], seconds)
        if 0 in ready:  # Stop request or parent exit, including SIGKILL.
            return False
        if wake in ready:
            signals = os.read(wake, 4096)
            if any(s != signal.SIGCHLD for s in signals):
                return False
            for name, child in children.items():
                # Keep the leader unreaped until cleanup so its PID cannot be reused.
                if os.waitid(os.P_PID, child.pid, os.WEXITED | os.WNOHANG | os.WNOWAIT):
                    raise RuntimeError(name + ' exited')
        return True

    for directory in ['home', 'config', 'data', 'cache', 'state', 'tmp']:
        (root / directory).mkdir(mode=0o700)
    config = root / 'sway.conf'
    config.write_text(f'output * mode --custom {width}x{height}\n'
                      'xwayland disable\nswaybg_command -\ndefault_border pixel 1\n')
    ipc, bus = root / 'sway.sock', root / 'bus'
    session = dict(HOME=str(root / 'home'), TMPDIR=str(root / 'tmp'),
                   XDG_RUNTIME_DIR=str(root), XDG_CONFIG_HOME=str(root / 'config'),
                   XDG_DATA_HOME=str(root / 'data'), XDG_CACHE_HOME=str(root / 'cache'),
                   XDG_STATE_HOME=str(root / 'state'), XDG_SESSION_TYPE='wayland',
                   XDG_CURRENT_DESKTOP='sway', XDG_SESSION_DESKTOP='sway',
                   SWAYSOCK=str(ipc), DBUS_SESSION_BUS_ADDRESS='unix:path=' + str(bus))
    launch('sway', [sway, '-c', str(config)], dict(
        os.environ, **session, WLR_BACKENDS='headless', WLR_LIBINPUT_NO_DEVICES='1',
        WLR_HEADLESS_OUTPUTS='1', WLR_RENDERER='pixman'))

    # Discover the actual socket rather than assuming wayland-0 or wayland-1.
    while True:
        display = next((p for p in root.glob('wayland-*')
                        if re.fullmatch(r'wayland-\d+', p.name) and p.is_socket()), None)
        if display and ipc.is_socket():
            break
        if not wait(0.05):
            return
    session.update(WAYLAND_DISPLAY=str(display), GDK_BACKEND='wayland',
                   QT_QPA_PLATFORM='wayland', SDL_VIDEODRIVER='wayland',
                   ELECTRON_OZONE_PLATFORM_HINT='wayland', MOZ_ENABLE_WAYLAND='1',
                   MOZ_NO_REMOTE='1', CHROME_USER_DATA_DIR=str(root / 'chrome'))
    # Services activated by this bus must inherit the private Wayland display too.
    launch('dbus-daemon', [dbus, '--session', '--nofork', '--nopidfile',
                           '--address=' + session['DBUS_SESSION_BUS_ADDRESS']], dict(os.environ, **session))
    while not bus.is_socket():
        if not wait(0.05):
            return
    print(json.dumps(session), flush=True)
    while wait():
        pass


def supervise(sway, dbus, parent, width, height):
    os.umask(0o077)
    wake, notify = os.pipe2(os.O_NONBLOCK | os.O_CLOEXEC)
    signal.set_wakeup_fd(notify)
    for sig in (signal.SIGCHLD, signal.SIGTERM, signal.SIGHUP, signal.SIGINT):
        signal.signal(sig, lambda *_: None)
    children = {}
    with tempfile.TemporaryDirectory(prefix='next-vd-', dir=private_parent(parent)) as folder:
        try:
            start_session(Path(folder), sway, dbus, int(width), int(height), wake, children)
        finally:
            for sig in (signal.SIGTERM, signal.SIGKILL):
                for child in children.values():
                    try:
                        os.killpg(child.pid, sig)
                    except ProcessLookupError:
                        pass
                if sig == signal.SIGTERM:
                    time.sleep(0.25)
            for child in children.values():
                child.wait(timeout=1)


if __name__ == '__main__':
    try:
        supervise(*sys.argv[1:])
    except (RuntimeError, OSError) as error:
        sys.exit(str(error))
