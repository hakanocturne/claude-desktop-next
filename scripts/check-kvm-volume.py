#!/usr/bin/env python3
"""Exercise migration failures in disposable image files. Requires e2fsprogs."""

import errno
import importlib.util
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

SOURCE = Path(__file__).resolve().parents[1] / "js/virtual_desktop/volume.py"
spec = importlib.util.spec_from_file_location("volume", SOURCE)
volume = importlib.util.module_from_spec(spec)
spec.loader.exec_module(volume)


class VolumeTest(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory(prefix="next-volume-")
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name).resolve()
        self.registry = self.root / "profile"
        self.target = self.root / "destination"
        self.target.mkdir()
        self.base = volume.directory(self.registry, True)
        self.addCleanup(os.close, self.base)
        state = volume.change(self.base, self.registry, None, None,
                              {"generation": "", "action": "create", "size": 1})
        self.source = Path(state["path"])
        self.original = volume.read_config(self.base)
        self.folder = volume.open_volume(self.original)
        self.addCleanup(os.close, self.folder)
        self.snapshot = volume.snapshot(self.folder, "manual")

    def change(self, action, **values):
        config = volume.read_config(self.base)
        return volume.change(self.base, self.registry, config, self.folder,
                             {"action": action, "generation": config["generation"], **values})

    def check_original(self):
        self.assertEqual(volume.read_config(self.base), self.original)
        self.assertTrue((self.source / volume.HOME).is_file())
        self.assertTrue((self.source / self.snapshot).is_file())
        self.assertFalse(list(self.target.iterdir()))

    def test_unrelated_files_and_links(self):
        foreign = self.source / "keep.txt"
        foreign.write_text("keep")
        with self.assertRaisesRegex(ValueError, "extra"):
            self.change("move", parent=str(self.target))
        with self.assertRaisesRegex(ValueError, "extra"):
            self.change("delete")
        self.assertEqual(foreign.read_text(), "keep")
        other = self.root / "personal.txt"
        foreign.rename(other)
        fake = self.source / "manual-1798666666000-abcdef123456.img"
        fake.symlink_to(other)
        with self.assertRaisesRegex(ValueError, "unsafe"):
            self.change("delete")
        fake.unlink()
        os.link(other, fake)
        with self.assertRaisesRegex(ValueError, "unsafe"):
            self.change("delete")
        self.assertEqual(other.read_text(), "keep")
        self.check_original()

    def test_corrupt_destination(self):
        publish = volume.publish

        def corrupt(folder, name, *args, **kwargs):
            publish(folder, name, *args, **kwargs)
            self.assertFalse(os.path.samestat(os.fstat(folder), os.fstat(self.folder)))
            with os.fdopen(volume.regular(folder, name, write=True), "r+b") as copy:
                # Corrupt a previously empty extent in the new image.
                os.pwrite(copy.fileno(), b"bad", volume.GIB - 262144)

        with patch.object(volume, "publish", corrupt), self.assertRaisesRegex(ValueError, "changed"):
            self.change("move", parent=str(self.target))
        self.check_original()

    def test_full_destination(self):
        publish = volume.publish

        def fail_after_one(folder, name, *args, **kwargs):
            if volume.images(folder):
                raise OSError(errno.ENOSPC, "test filesystem full")
            publish(folder, name, *args, **kwargs)

        with patch.object(volume, "publish", fail_after_one), self.assertRaises(OSError) as error:
            self.change("move", parent=str(self.target))
        self.assertEqual(error.exception.errno, errno.ENOSPC)
        self.check_original()

    def test_cross_device_sparse_copy(self):
        error = OSError(errno.EXDEV, "simulate crossing filesystems")
        with patch.object(volume.fcntl, "ioctl", side_effect=error):
            moved = self.change("move", parent=str(self.target))
        self.assertFalse(self.source.exists())
        self.assertEqual(len(moved["snapshots"]), 1)
        self.assertTrue((Path(moved["path"]) / self.snapshot).is_file())
        self.assertEqual(moved["disk"]["size"], 1)
        self.assertLess(moved["disk"]["bytes"], volume.GIB // 2)


if __name__ == "__main__":
    os.umask(0o077)
    unittest.main()
