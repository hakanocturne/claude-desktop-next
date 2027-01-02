"""Guest end of the explicit viewer transfer, limited to direct children of ~/Transfer."""

import base64
import os
import stat
import unicodedata
from pathlib import Path
from secrets import token_hex

LIMIT = 128 * 1024 * 1024
CHUNK = 192 * 1024


def valid(name):
    return (isinstance(name, str) and name and not name.startswith(".") and
            not any(c in "/\\" or unicodedata.category(c).startswith("C") for c in name) and
            len(name.encode()) <= 220)


def regular(info):
    return stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_uid == os.getuid()


class Transfer:
    def __init__(self, home):
        self.folder = Path(home) / "Transfer"
        self.fd = self.dir = None
        self.temp = None

    def close(self):
        if self.fd is not None:
            os.close(self.fd)
            self.fd = None
        if self.dir is not None:
            if self.temp:
                try:
                    os.unlink(self.temp, dir_fd=self.dir)
                except FileNotFoundError:
                    pass
            os.close(self.dir)
            self.dir = None
        self.temp = None

    def folder_fd(self):
        self.folder.mkdir(mode=0o700, exist_ok=True)
        return os.open(self.folder, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)

    def files(self):
        rows = []
        root = self.folder_fd()
        try:
            with os.scandir(root) as entries:
                for entry in entries:
                    if not valid(entry.name):
                        continue
                    info = entry.stat(follow_symlinks=False)
                    if regular(info):
                        rows.append({"name": entry.name, "size": info.st_size})
                        if len(rows) == 200:
                            break
        finally:
            os.close(root)
        return sorted(rows, key=lambda row: row["name"])

    def request(self, args):
        op = args[0]
        if op == "file-list":
            return self.files()
        if op == "file-abort":
            self.close()
            return True
        try:
            if op in ("file-send", "file-receive"):
                self.close()
                _, self.name, count = args
                self.size = int(count)
                if not valid(self.name) or not 0 <= self.size <= LIMIT:
                    raise ValueError()
                self.dir = self.folder_fd()
                self.pos = 0
                if op == "file-send":
                    if self.name in os.listdir(self.dir):
                        raise FileExistsError()
                    self.temp = ".next-" + token_hex(12) + ".part"
                    self.fd = os.open(self.temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW,
                                      0o600, dir_fd=self.dir)
                else:
                    self.fd = os.open(self.name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=self.dir)
                    info = os.fstat(self.fd)
                    if not regular(info) or info.st_size != self.size:
                        raise ValueError()
                    self.mtime = info.st_mtime_ns
                return True
            if self.fd is None:
                raise ValueError()
            if op == "file-write" and self.temp:
                data = memoryview(base64.b64decode(args[1], validate=True))
                if not 0 < len(data) <= min(self.size - self.pos, CHUNK):
                    raise ValueError()
                while data:
                    length = os.write(self.fd, data)
                    if not length:
                        raise OSError()
                    self.pos += length
                    data = data[length:]
                return self.pos
            if op == "file-read" and not self.temp:
                data = os.read(self.fd, min(CHUNK, self.size - self.pos))
                if not data:
                    raise ValueError()
                self.pos += len(data)
                return base64.b64encode(data).decode("ascii")
            if op == "file-finish" and self.pos == self.size:
                info = os.fstat(self.fd)
                if not regular(info) or info.st_size != self.size:
                    raise ValueError()
                if self.temp:
                    os.fsync(self.fd)
                    if not os.path.samestat(info, os.stat(self.temp, dir_fd=self.dir, follow_symlinks=False)):
                        raise ValueError()
                    os.link(self.temp, self.name, src_dir_fd=self.dir, dst_dir_fd=self.dir, follow_symlinks=False)
                    os.fsync(self.dir)
                elif info.st_mtime_ns != self.mtime:
                    raise ValueError()
                self.close()
                return True
            raise ValueError()
        except Exception:
            self.close()
            raise
