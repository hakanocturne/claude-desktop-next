"""Manage shared and session KVM home disks without mounting them on the host."""
import ctypes
import errno
import fcntl
import json
import os
from pathlib import Path
import re
import secrets
import signal
import stat
import subprocess
import sys
import time

GIB = 1024 ** 3
SIZES = (1, 2, 4, 8, 16, 32, 64)
HOME = "home.img"
META = "volume.json"
OWNER = ".next-volume"
SNAP = re.compile(r"(manual|restore|reset|grow)-[0-9]{13}-[a-f0-9]{12}\.img")
READ = os.O_NOFOLLOW | os.O_NONBLOCK
DIR = os.O_DIRECTORY | os.O_NOFOLLOW
CREATE = os.O_RDWR | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW


def require(cond, code="unsafe"):
    if not cond:
        raise ValueError(code)


def directory(path, create=False):
    require(path.is_absolute() and path == path.resolve())
    if create:
        path.mkdir(mode=0o700, parents=True, exist_ok=True)
    fd = os.open(path, DIR)
    info = os.fstat(fd)
    require(info.st_uid == os.getuid() and not info.st_mode & 0o077)
    return fd


def regular(folder, name, write=False):
    info = os.stat(name, dir_fd=folder, follow_symlinks=False)
    require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and
            info.st_uid == os.getuid() and not info.st_mode & 0o077)
    fd = os.open(name, READ | (os.O_RDWR if write else os.O_RDONLY), dir_fd=folder)
    require(os.path.samestat(info, os.fstat(fd)))
    return fd


def text(folder, name):
    with os.fdopen(regular(folder, name), encoding="utf-8") as f:
        return f.read(8192)


def store(folder, name, data):
    tmp = ".writing-" + secrets.token_hex(10)
    try:
        with os.fdopen(os.open(tmp, CREATE, 0o600, dir_fd=folder), "w", encoding="utf-8") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, name, src_dir_fd=folder, dst_dir_fd=folder)
        os.fsync(folder)
    finally:
        try:
            os.unlink(tmp, dir_fd=folder)
        except FileNotFoundError:
            pass


def info(folder, name):
    fd = regular(folder, name)
    try:
        st = os.fstat(fd)
        require(st.st_size in (n * GIB for n in SIZES))
        return {"id": name, "size": st.st_size // GIB, "bytes": st.st_blocks * 512,
                "stamp": f"{st.st_dev}.{st.st_ino}.{st.st_mtime_ns}.{st.st_ctime_ns}"}
    finally:
        os.close(fd)


def ranges(fd, size):
    pos = 0
    while pos < size:
        try:
            pos = os.lseek(fd, pos, os.SEEK_DATA)
            end = min(os.lseek(fd, pos, os.SEEK_HOLE), size)
        except OSError as error:
            if error.errno == errno.ENXIO:
                break
            if error.errno not in (errno.EINVAL, errno.ENOTSUP):
                raise
            end = size
        require(end > pos, "io")
        yield pos, end
        pos = end


def copy_data(src, dst):
    # Keep holes on filesystems without reflinks, including cross-device moves.
    before = os.fstat(src)
    try:
        fcntl.ioctl(dst, 0x40049409, src)  # FICLONE
    except OSError as e:
        if e.errno not in (errno.EOPNOTSUPP, errno.EXDEV, errno.ENOTTY, errno.EINVAL, errno.ENOSYS):
            raise
        os.ftruncate(dst, before.st_size)
        for pos, end in ranges(src, before.st_size):
            while pos < end:
                data = os.pread(src, min(1024 * 1024, end - pos), pos)
                require(data, "changed")
                if data.count(0) != len(data):
                    require(os.pwrite(dst, data, pos) == len(data), "io")
                pos += len(data)
    os.fsync(dst)
    require(os.fstat(src).st_mtime_ns == before.st_mtime_ns and os.fstat(dst).st_size == before.st_size, "changed")


def verify_move(old, new, name):
    # Reopen the published copy. Compare every extent allocated on either
    # side, so a sparse disk never requires a full-capacity buffer.
    import heapq
    with os.fdopen(regular(old, name), "rb") as src, os.fdopen(regular(new, name), "rb") as dst:
        a, b = src.fileno(), dst.fileno()
        size = os.fstat(a).st_size
        require(size == os.fstat(b).st_size, "changed")
        pos = 0
        for start, end in heapq.merge(ranges(a, size), ranges(b, size)):
            pos = max(pos, start)
            while pos < end:
                n = min(1024 * 1024, end - pos)
                block = os.pread(a, n, pos)
                require(len(block) == n and block == os.pread(b, n, pos), "changed")
                pos += n


def publish(folder, name, source=None, gib=None, replace=False):
    stage = ".staging-" + secrets.token_hex(10)
    fd = os.open(stage, CREATE, 0o600, dir_fd=folder)
    try:
        if source:
            src = regular(*source)
            try:
                copy_data(src, fd)
            finally:
                os.close(src)
        if gib is not None:
            require(type(gib) is int and gib in SIZES and gib * GIB > os.fstat(fd).st_size, "size")
            os.ftruncate(fd, gib * GIB)
        if not source:
            # Only a new, exclusively created empty file is ever formatted.
            tool = next((p for p in ("/usr/bin/mkfs.ext4", "/usr/sbin/mkfs.ext4", "/sbin/mkfs.ext4",
                                     "/run/current-system/sw/bin/mkfs.ext4") if os.access(p, os.X_OK)), None)
            require(tool, "mkfs")
            subprocess.run([tool, "-q", "-F", "-m", "0", "-L", "next-home", "-E",
                            "root_owner=1000:1000", "/proc/self/fd/" + str(fd)], pass_fds=(fd,),
                           check=True, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, timeout=90)
        os.fsync(fd)
        if replace:
            info(folder, name)
            os.replace(stage, name, src_dir_fd=folder, dst_dir_fd=folder)
        else:
            os.link(stage, name, src_dir_fd=folder, dst_dir_fd=folder, follow_symlinks=False)
            os.unlink(stage, dir_fd=folder)
        os.fsync(folder)
    finally:
        os.close(fd)
        try:
            os.unlink(stage, dir_fd=folder)
        except FileNotFoundError:
            pass


def read_config(base):
    try:
        raw = text(base, META)
    except FileNotFoundError:
        return None
    config = json.loads(raw)
    require(isinstance(config, dict) and isinstance(config.get("path"), str) and
            isinstance(config.get("enabled"), bool) and re.fullmatch("[0-9a-f]{32}", config.get("id", "")) and
            re.fullmatch("[0-9a-f]{32}", config.get("generation", "")))
    return config


def open_volume(config):
    path = Path(config["path"])
    require(path.name == "kvm-" + config["id"])
    folder = directory(path)
    require(text(folder, OWNER) == config["id"])
    return folder


def snapshot(folder, reason):
    name = f"{reason}-{time.time_ns() // 1000000}-{secrets.token_hex(6)}.img"
    publish(folder, name, (folder, HOME))
    return name


def entries(folder):
    # A fresh directory description also refreshes btrfs's readdir cursor
    # after publishing a snapshot on the same directory.
    fd = os.open(".", DIR, dir_fd=folder)
    try:
        return os.listdir(fd)
    finally:
        os.close(fd)


def images(folder):
    names = entries(folder)
    return [n for n in names if n == HOME or SNAP.fullmatch(n)]


def status(config, folder):
    if not config:
        return {"enabled": False, "generation": "", "disk": None, "snapshots": []}
    disk = info(folder, HOME)
    snaps = [info(folder, name) for name in images(folder) if name != HOME]
    snaps.sort(key=lambda item: item["id"].split("-")[1], reverse=True)
    return {**config, "disk": disk, "snapshots": snaps}


def commit(base, config):
    config["generation"] = secrets.token_hex(16)
    store(base, META, json.dumps(config, ensure_ascii=False))


def sync_directory(path):
    fd = os.open(path, DIR)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def new_directory(parent, token):
    require(parent.is_absolute() and parent == parent.resolve() and parent.is_dir())
    path = parent / ("kvm-" + token)
    path.mkdir(mode=0o700)
    fd = directory(path)
    store(fd, OWNER, token)
    sync_directory(parent)
    return path, fd


def discard(path, folder, names):
    # Only the individual image files in the previously validated set.
    require(set(entries(folder)) == set(names) | {OWNER}, "extra")
    for name in names:
        info(folder, name)
    for name in names:
        os.unlink(name, dir_fd=folder)
    os.unlink(OWNER, dir_fd=folder)
    os.fsync(folder)
    path.rmdir()
    sync_directory(path.parent)


def change(base, root, config, folder, data):
    action = data["action"]
    state = status(config, folder)
    require(data.get("generation") == state["generation"], "changed")
    if action == "create":
        require(config is None)
        token = secrets.token_hex(16)
        path, folder = new_directory(Path(data.get("parent") or root), token)
        try:
            publish(folder, HOME, gib=data.get("size"))
        except Exception:
            discard(path, folder, [])
            raise
        config = {"id": token, "path": str(path), "enabled": True}
    else:
        require(config is not None)
        if action == "mode":
            require(isinstance(data.get("enabled"), bool))
            config["enabled"] = data["enabled"]
        elif action == "snapshot":
            snapshot(folder, "manual")
        elif action in ("reset", "grow"):
            gib = data.get("size") if action == "grow" else state["disk"]["size"]
            require(type(gib) is int and gib in SIZES and
                    (action == "reset" or gib > state["disk"]["size"]), "size")
            snapshot(folder, action)
            publish(folder, HOME, (folder, HOME) if action == "grow" else None, gib, replace=True)
        elif action in ("restore", "drop"):
            name = data.get("id")
            require(isinstance(name, str) and SNAP.fullmatch(name))
            require(info(folder, name)["stamp"] == data.get("stamp"), "changed")
            if action == "restore":
                snapshot(folder, "restore")
                publish(folder, HOME, (folder, name), replace=True)
            else:
                os.unlink(name, dir_fd=folder)
                os.fsync(folder)
        elif action == "move":
            parent = Path(data["parent"])
            old = Path(config["path"])
            require(not parent.is_relative_to(old) and parent != old.parent, "destination")
            names = images(folder)
            require(set(entries(folder)) == set(names) | {OWNER}, "extra")
            fingerprints = {name: info(folder, name)["stamp"] for name in names}
            target, new = new_directory(parent, config["id"])
            try:
                for name in names:
                    publish(new, name, (folder, name))
                    verify_move(folder, new, name)
                require(all(info(folder, name)["stamp"] == stamp for name, stamp in fingerprints.items()), "changed")
                require(os.path.samestat(os.fstat(new), target.lstat()), "destination")
                os.fsync(new)
            except Exception:
                discard(target, new, images(new))
                raise
            config["path"] = str(target)
            commit(base, config)
            try:
                discard(old, folder, names)
            except (ValueError, OSError):
                return {**status(config, new), "duplicate": True}
            return status(config, new)
        elif action == "delete":
            names = images(folder)
            require(set(entries(folder)) == set(names) | {OWNER}, "extra")
            # Detach first. A crash must not leave a profile pointing at a
            # partially removed disk or permit a partially restored boot.
            retired = ".retired-" + config["id"]
            os.rename(META, retired, src_dir_fd=base, dst_dir_fd=base)
            os.fsync(base)
            discard(Path(config["path"]), folder, names)
            os.unlink(retired, dir_fd=base)
            os.fsync(base)
            return status(None, None)
        else:
            raise ValueError("unknown")
    commit(base, config)
    return status(config, folder)


SCOPE_FILE = "per-session.json"
SLOT = re.compile("[0-9a-f]{64}")


def session_mode(profile):
    try:
        data = json.loads(text(profile, SCOPE_FILE))
    except FileNotFoundError:
        return ""
    require(isinstance(data, dict) and re.fullmatch("[0-9a-f]{32}", data.get("generation", "")))
    return data["generation"]


def slot_ids(profile):
    # Directory names are opaque digests. A detached disk stays listed.
    result = []
    for name in entries(profile):
        if not name.startswith("session-") or not SLOT.fullmatch(name[8:]):
            continue
        try:
            fd = os.open(name, DIR, dir_fd=profile)
            try:
                st = os.fstat(fd)
                if st.st_uid == os.getuid() and not st.st_mode & 0o077 and read_config(fd):
                    result.append(name[8:])
            finally:
                os.close(fd)
        except (OSError, ValueError, TypeError):
            continue
    return sorted(result)


def describe(state, policy):
    state["scope"] = "session" if policy else "shared" if state["enabled"] else "temporary"
    if policy:
        state["generation"] = policy + ":" + state["generation"]
    return state


def select_scope(base, root, config, folder, data, policy):
    choice = data.get("scope")
    require(choice in ("session", "shared", "temporary"))
    if choice == "session":
        if not policy:
            # Disarm the shared disk first. Even an older launcher must not
            # silently attach shared files after per-session mode was chosen.
            if config and config["enabled"]:
                config["enabled"] = False
                commit(base, config)
            policy = secrets.token_hex(16)
            store(base, SCOPE_FILE, json.dumps({"generation": policy}))
    else:
        if choice == "shared" and not config:
            state = change(base, root, None, None, {"action": "create", "size": 4, "generation": ""})
            if policy:
                os.unlink(SCOPE_FILE, dir_fd=base)
                os.fsync(base)
            return describe(state, "")
        if config:
            if choice == "shared":
                require(folder is not None, "destination")
                info(folder, HOME)
            config["enabled"] = choice == "shared"
            commit(base, config)
        if policy:
            os.unlink(SCOPE_FILE, dir_fd=base)
            os.fsync(base)
            policy = ""
    return describe(status(config, folder) if not config or folder is not None else
                    {**config, "unavailable": True, "disk": None, "snapshots": []}, policy)


def main():
    os.umask(0o077)
    root = Path(sys.argv[1])
    op = sys.argv[2]
    slot = sys.argv[3]
    require(not slot or SLOT.fullmatch(slot))
    profile = directory(root, create=True)
    if op not in ("status", "list"):
        fcntl.flock(profile, fcntl.LOCK_EX | fcntl.LOCK_NB)
    policy = session_mode(profile)
    if op == "list":
        print(json.dumps({"slots": slot_ids(profile)}))
        return
    data = json.load(sys.stdin) if op == "change" else None
    if slot:
        root = root / ("session-" + slot)
        if op == "status" and not root.exists():
            print(json.dumps(describe(status(None, None), policy)))
            return
        create = op == "change" and data.get("action") == "create"
        if create:
            require(policy, "changed")
        base = directory(root, create=create)
    else:
        base = profile
    config = read_config(base)
    if slot and config:
        require(config["enabled"])
    expected = config["generation"] if config else ""
    token = policy + ":" + expected if policy else expected
    if op == "change":
        require(data.get("generation") == token, "changed")
        data["generation"] = expected
        if slot:
            require(data["action"] not in ("mode", "scope"))
        elif data["action"] == "mode":
            require(isinstance(data.get("enabled"), bool) and config)
            data.update(action="scope", scope="shared" if data["enabled"] else "temporary")
        elif data["action"] == "create":
            require(not policy, "changed")
    try:
        folder = open_volume(config) if config and (op != "launch" or config["enabled"]) else None
    except FileNotFoundError:
        # An unplugged drive must never turn into a new empty disk.
        if op == "status":
            print(json.dumps(describe({**config, "unavailable": True, "disk": None, "snapshots": []}, policy)))
            return
        require(op == "change" and data["action"] == "scope", "destination")
        folder = None
    if folder is not None and op != "status":
        fcntl.flock(folder, fcntl.LOCK_EX | fcntl.LOCK_NB)
    if op == "launch":
        parent, approved, program, *args = sys.argv[4:]
        if ctypes.CDLL(None).prctl(1, signal.SIGKILL, 0, 0, 0) or os.getppid() != int(parent):
            sys.exit(1)
        require(approved == token and bool(policy) == bool(slot), "changed")
        require(not slot or (config and config["enabled"]), "changed")
        os.set_inheritable(profile, True)
        if config and config["enabled"]:
            info(folder, HOME)
            os.set_inheritable(folder, True)
            fd = regular(folder, HOME, write=True)
            os.set_inheritable(fd, True)
            block = {"driver": "raw", "node-name": "home",
                     "file": {"driver": "file", "filename": "/proc/self/fd/" + str(fd)}}
            args[args.index("-append") + 1] += " next.home=1"
            args += ["-blockdev", json.dumps(block), "-device", "virtio-blk-pci,drive=home"]
        os.nice(10)
        os.execv(program, [program, *args])
    elif op == "status":
        print(json.dumps(describe(status(config, folder), policy)))
    elif op == "change":
        if data["action"] == "scope":
            result = select_scope(base, root, config, folder, data, policy)
        else:
            result = describe(change(base, root, config, folder, data), policy)
            if slot and data["action"] == "delete" and not entries(base):
                root.rmdir()
                os.fsync(profile)
        print(json.dumps(result))
    else:
        raise ValueError("unknown")


if __name__ == "__main__":
    try:
        main()
    except BlockingIOError:
        print('{"error":"busy"}')
        sys.exit(1)
    except (OSError, ValueError, TypeError, subprocess.SubprocessError) as error:
        code = str(error) if isinstance(error, ValueError) and str(error) in {
            "unsafe", "changed", "size", "extra", "destination", "mkfs"} else "io"
        if isinstance(error, OSError) and error.errno in (errno.ENOSPC, errno.EDQUOT):
            code = "space"
        print(json.dumps({"error": code}))
        sys.exit(1)
