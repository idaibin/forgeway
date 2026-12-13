import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest
import zipfile
import zlib

GUARD = Path(__file__).resolve().parents[2] / "skills/forgeway/scripts/project-assets.py"


class ProjectAssetsTests(unittest.TestCase):
    def setUp(self):
        workspace = tempfile.TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.root = Path(workspace.name).resolve()
        self.state = self.root / ".local/assets"
        self.incoming = self.state / "incoming"
        self.incoming.mkdir(parents=True)
        self.config = self.root / "assets.json"
        self.git("init", "-q")
        (self.root / ".gitignore").write_text(".local/\ndist/\n")
        (self.root / "input.txt").write_text("initial")
        self.config.write_text(json.dumps({
            "state": ".local/assets",
            "build": {
                "cwd": ".",
                "output": "dist",
                "required": "index.html",
                "command": [sys.executable, "-B", "build.py", "{output}"],
                "tools": [[sys.executable, "--version"]],
                "inputs": ["input.txt", "build.py"],
            },
        }))
        (self.root / "build.py").write_text("""
from pathlib import Path
import sys
output = Path(sys.argv[1])
output.mkdir()
data = Path("input.txt").read_text()
(output / "index.html").write_text(data)
with Path(".local/build-count").open("a") as f:
    f.write("run\\n")
sys.exit(9 if data == "fail" else 0)
""")
        self.git("add", "--", ".")

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.root, check=True)

    def guard(self, *args, succeeds=True):
        result = subprocess.run([sys.executable, "-B", str(GUARD), "--config",
                                 str(self.config), *map(str, args)], cwd=self.root,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode == 0, succeeds, result.stderr)
        return result

    def test_build_reuses_unchanged_bytes_and_preserves_previous_on_failure(self):
        self.assertIn("BUILT", self.guard("build").stdout)
        self.assertIn("REUSED", self.guard("build").stdout)
        self.assertEqual((self.root / ".local/build-count").read_text(), "run\n")
        (self.root / "input.txt").write_text("fail")
        self.guard("build", succeeds=False)
        self.assertEqual((self.root / "dist/index.html").read_text(), "initial")
        self.assertFalse((self.state / "pending-build").exists())
        (self.root / "input.txt").write_text("changed")
        self.assertIn("BUILT", self.guard("build").stdout)
        (self.root / "dist/index.html").write_text("manually changed")
        self.guard("check", succeeds=False)
        self.guard("build", succeeds=False)
        self.assertEqual((self.root / "dist/index.html").read_text(), "manually changed")

    def test_unowned_output_is_preserved(self):
        target = self.root / "dist"
        target.mkdir()
        (target / "keep").write_text("owned")
        self.guard("build", succeeds=False)
        self.assertEqual((target / "keep").read_text(), "owned")

    def test_invalid_build_paths_and_commands_do_not_start_builder(self):
        spec = json.loads(self.config.read_text())
        for name in (".local", ".local/assets/sub", ".git", "src"):
            spec["build"]["output"] = name
            self.config.write_text(json.dumps(spec))
            self.guard("build", succeeds=False)
        spec["build"]["output"] = "dist"
        spec["build"]["command"].append("{output}")
        self.config.write_text(json.dumps(spec))
        self.guard("build", succeeds=False)
        self.assertFalse((self.root / ".local/build-count").exists())

    def test_receipt_failure_rolls_back_previous_build(self):
        import runpy
        from unittest.mock import patch
        self.guard("build")
        (self.root / "input.txt").write_text("next")
        build = runpy.run_path(str(GUARD))["build"]
        with patch.dict(build.__globals__, write_receipt=unittest.mock.Mock(side_effect=OSError("full"))):
            with self.assertRaisesRegex(OSError, "full"):
                build(self.root, self.config, self.state, json.loads(self.config.read_text())["build"])
        self.assertEqual((self.root / "dist/index.html").read_text(), "initial")
        self.guard("check")

    def test_delivery_reuses_package_and_refuses_unowned_replacement(self):
        config = json.loads(self.config.read_text())
        config["delivery_name"] = "fixture.zip"
        self.config.write_text(json.dumps(config))
        destination = self.root / "handoff"
        destination.mkdir()
        current = destination / "fixture.zip"
        self.guard("build")
        current.write_bytes(b"user-owned")
        self.guard("pack", destination, succeeds=False)
        self.assertEqual(current.read_bytes(), b"user-owned")
        current.unlink()

        self.assertIn("PACKED", self.guard("pack", destination).stdout)
        first = current.stat().st_ino
        self.assertIn("REUSED", self.guard("pack", destination).stdout)
        self.assertEqual(current.stat().st_ino, first)

        (self.root / "input.txt").write_text("next build")
        self.guard("pack", destination, succeeds=False)
        self.guard("build")
        self.assertIn("PACKED", self.guard("pack", destination).stdout)
        with zipfile.ZipFile(current) as archive:
            self.assertEqual(archive.read("dist/index.html"), b"next build")
        self.assertEqual(list(destination.iterdir()), [current])
        self.guard("check")

    def test_zip_and_png_replace_only_their_matching_series(self):
        bundle = self.incoming / "release.zip"
        capture = self.incoming / "capture.png"

        def emit_zip(content):
            with zipfile.ZipFile(bundle, "w") as archive:
                archive.writestr("dist/index.html", content)

        def emit_png(red):
            def chunk(tag, data):
                return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))
            capture.write_bytes(b"\x89PNG\r\n\x1a\n" +
                                chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)) +
                                chunk(b"IDAT", zlib.compress(bytes([0, red, 0, 0]))) + chunk(b"IEND", b""))

        zip_target = self.state / "zip/portal-prod/current.zip"
        screenshot = self.state / "png/home-desktop-light/current.png"
        different_theme = self.state / "png/home-desktop-dark/current.png"
        for content, red in [("old", 10), ("new", 20)]:
            emit_zip(content)
            self.guard("publish", "zip", "portal-prod", bundle)
            emit_png(red)
            self.guard("publish", "png", "home-desktop-light", capture)
            if content == "old":
                emit_png(red)
                self.guard("publish", "png", "home-desktop-dark", capture)
        self.assertNotEqual(screenshot.read_bytes(), different_theme.read_bytes())
        with zipfile.ZipFile(zip_target) as archive:
            self.assertEqual(archive.read("dist/index.html"), b"new")
        self.assertEqual(list(self.incoming.iterdir()), [])
        self.guard("check")

        for kind, source, target, key in [
            ("zip", bundle, zip_target, "portal-prod"),
            ("png", capture, screenshot, "home-desktop-light"),
        ]:
            previous = target.read_bytes()
            source.write_bytes(b"corrupt")
            self.guard("publish", kind, key, source, succeeds=False)
            self.assertEqual(target.read_bytes(), previous)
            self.guard("check", succeeds=False)
            source.unlink()
        (screenshot.parent / "extra.png").write_bytes(screenshot.read_bytes())
        self.guard("check", succeeds=False)
        self.guard("build", succeeds=False)
        self.assertTrue(different_theme.exists())


if __name__ == "__main__":
    unittest.main()
