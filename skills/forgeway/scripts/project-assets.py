#!/usr/bin/env python3
"""Project-owned build reuse and latest-only publication."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import struct
import subprocess
import sys
import tempfile
import zipfile
import zlib

KEY = re.compile(r"[a-z0-9][a-z0-9_-]{0,79}\Z")
MAX_SCREENSHOT = 32 * 1024 * 1024


def git(root, *args):
    return subprocess.check_output(["git", "-C", str(root), *args], timeout=10)


def inside(root, value):
    path = Path(value)
    if path.is_absolute() or not path.parts or ".." in path.parts:
        raise ValueError(f"Expected a relative project path: {value}")
    current = root
    for part in path.parts:
        current /= part
        if part.lower() == ".git" or current.is_symlink():
            raise ValueError(f"Unsafe managed path: {current}")
    return current


def regular(path):
    return stat.S_ISREG(path.lstat().st_mode)


def add_file(digest, path, name):
    if not regular(path):
        raise ValueError(f"Expected a regular file: {path}")
    digest.update(json.dumps([name, path.stat().st_size]).encode() + b"\0")
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)


def fail_walk(error):
    raise error


def tree_hash(root):
    if root.is_symlink() or not root.is_dir():
        raise ValueError(f"Missing output directory: {root}")
    digest = hashlib.sha256()
    for folder, dirs, files in os.walk(root, onerror=fail_walk):
        for name in dirs:
            if (Path(folder) / name).is_symlink():
                raise ValueError(f"Symlink in output: {name}")
        dirs.sort()
        digest.update(json.dumps([Path(folder).relative_to(root).as_posix(), dirs]).encode() + b"\0")
        for name in sorted(files):
            path = Path(folder) / name
            add_file(digest, path, path.relative_to(root).as_posix())
    return digest.hexdigest()


def fingerprint(root, config, spec):
    digest = hashlib.sha256()
    add_file(digest, Path(__file__), "guard")
    add_file(digest, config, "config")
    names = git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard",
                "--", *spec["inputs"]).split(b"\0")
    paths = {os.fsdecode(name) for name in names if name} | set(spec.get("extra_inputs", []))
    for name in sorted(paths):
        path = inside(root, name)
        if path.exists():
            add_file(digest, path, name)
        else:
            digest.update(json.dumps([name, "missing"]).encode())
    for command in spec["tools"]:
        binary = Path(shutil.which(command[0]) or command[0]).resolve()
        info = binary.stat()
        digest.update(json.dumps([str(binary), info.st_size, info.st_mtime_ns]).encode())
        digest.update(subprocess.check_output(command, cwd=root, timeout=10))
    env = {key: val for key, val in os.environ.items()
           if key in spec.get("environment", []) or
           any(key.startswith(prefix) for prefix in spec.get("environment_prefixes", []))}
    digest.update(json.dumps(env, sort_keys=True).encode())
    return digest.hexdigest()


def write_receipt(filename, value):
    with tempfile.TemporaryDirectory(dir=filename.parent) as stage:
        draft = Path(stage) / "receipt.json"
        draft.write_text(json.dumps(value) + "\n")
        os.replace(draft, filename)


def build(root, config, state, spec):
    target = inside(root, spec["output"])
    required = spec["required"]
    receipt = inside(state, "build.json")
    if not spec["inputs"] or not isinstance(spec["command"], list) or spec["command"].count("{output}") != 1:
        raise ValueError("Declare build inputs and exactly one {output} argument")
    saved = json.loads(receipt.read_text()) if receipt.exists() else {}
    existed = target.exists()

    def verify_target():
        if inside(root, spec["output"]).exists() != existed or (existed and (
                saved.get("path") != str(target) or saved.get("output") != tree_hash(target))):
            raise ValueError(f"Will not replace an unowned or altered build: {target}")

    verify_target()
    before = fingerprint(root, config, spec)
    if existed and saved.get("input") == before and inside(target, required).is_file():
        print(f"REUSED {target}")
        return
    pending = inside(state, "pending-build")
    # A previous process may have died between the two directory renames.
    if pending.exists():
        raise ValueError(f"Interrupted build requires recovery: {pending}")
    pending.mkdir()
    old = pending / "previous"
    result = pending / "candidate"
    committed = False
    try:
        command = [str(result) if token == "{output}" else token for token in spec["command"]]
        cwd = root if spec["cwd"] == "." else inside(root, spec["cwd"])
        subprocess.run(command, cwd=cwd, check=True)
        if not regular(inside(result, required)) or inside(result, required).stat().st_size == 0:
            raise ValueError(f"Build did not produce {required}")
        digest = tree_hash(result)
        if fingerprint(root, config, spec) != before:
            raise ValueError("Build inputs changed during execution")
        verify_target()
        if existed:
            os.replace(target, old)
        try:
            os.replace(result, target)
            write_receipt(receipt, {"path": str(target), "input": before, "output": digest})
            committed = True
        except Exception:
            if not result.exists():
                os.replace(target, result)
            if old.exists():
                os.replace(old, target)
            raise
        print(f"BUILT {target}")
    finally:
        if committed or not old.exists():
            shutil.rmtree(pending)


def verify_file(path, kind):
    if not regular(path) or not path.stat().st_size:
        raise ValueError("Expected a nonempty ordinary file")
    if kind == "zip":
        if path.stat().st_size > 512 * 1024**2:
            raise ValueError("ZIP exceeds the managed byte limit")
        with zipfile.ZipFile(path) as bundle:
            files = bundle.infolist()
            if len(files) > 10000 or sum(item.file_size for item in files) > 2 * 1024**3:
                raise ValueError("ZIP exceeds the managed entry or unpacked size limit")
            if not any(not item.is_dir() for item in files) or bundle.testzip() is not None:
                raise ValueError("ZIP content verification failed")
        return
    if path.stat().st_size > MAX_SCREENSHOT:
        raise ValueError("Screenshot exceeds the byte limit")
    data = path.read_bytes()
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("Expected a PNG screenshot")
    pos = 8
    seen_image = False
    while pos + 12 <= len(data):
        length = struct.unpack_from(">I", data, pos)[0]
        end = pos + 8 + length
        if end + 4 > len(data) or zlib.crc32(data[pos + 4:end]) != struct.unpack_from(">I", data, end)[0]:
            break
        tag = data[pos + 4:pos + 8]
        if pos == 8 and (tag != b"IHDR" or length != 13 or not all(struct.unpack_from(">II", data, pos + 8))):
            break
        if tag == b"IDAT" and length:
            seen_image = True
        if tag == b"IEND" and seen_image and length == 0 and end + 4 == len(data):
            return
        pos = end + 4
    raise ValueError("PNG structure or checksum verification failed")


def check_layout(state, root, spec, verify_build):
    if inside(state, "pending-build").exists():
        raise ValueError("Unfinished build in managed state")
    receipt = inside(state, "build.json")
    incoming = inside(state, "incoming")
    if verify_build and incoming.exists() and any(incoming.iterdir()):
        raise ValueError(f"Unpublished candidates remain: {incoming}")
    if verify_build and receipt.exists():
        saved = json.loads(receipt.read_text())
        target = inside(root, spec["build"]["output"])
        if saved.get("path") != str(target) or saved["output"] != tree_hash(target):
            raise ValueError(f"Managed build output differs from the last successful result: {target}")
    deliveries = inside(state, "deliveries")
    if verify_build and deliveries.exists():
        for record in deliveries.iterdir():
            if not regular(record) or not re.fullmatch(r"[0-9a-f]{64}\.json", record.name):
                raise ValueError(f"Unexpected delivery record: {record}")
            saved_delivery = json.loads(record.read_text())
            if "pending" in saved_delivery:
                raise ValueError(f"Interrupted package publication: {record}")
            file = Path(saved_delivery["path"])
            if (file.exists() or file.is_symlink()) and delivery_identity(file) != saved_delivery["digest"]:
                raise ValueError(f"Delivered ZIP changed: {file}")
    for kind in ("zip", "png"):
        directory = inside(state, kind)
        if not directory.exists():
            continue
        for item in directory.iterdir():
            if item.is_symlink() or not item.is_dir() or not KEY.fullmatch(item.name):
                raise ValueError(f"Unexpected managed series: {item}")
            current = inside(item, f"current.{kind}")
            if sorted(item.iterdir()) != [current] or not regular(current):
                raise ValueError(f"Expected one current artifact: {item}")


def publish(state, kind, key, source):
    if not KEY.fullmatch(key):
        raise ValueError("Use a stable series key for one delivery purpose or screenshot state")
    directory = inside(state, kind)
    directory.mkdir(exist_ok=True)
    series = inside(directory, key)
    target = inside(series, f"current.{kind}")
    incoming = inside(state, "incoming")
    relative = source.absolute().relative_to(incoming)
    if len(relative.parts) != 1:
        raise ValueError("Stage one candidate directly in the managed incoming directory")
    staged = inside(incoming, relative)
    verify_file(staged, kind)
    series.mkdir(exist_ok=True)
    if set(series.iterdir()) - {target}:
        raise ValueError(f"Unexpected files in managed series: {series}")
    os.replace(staged, target)
    print(f"PUBLISHED {target}")



def delivery_identity(path):
    digest = hashlib.sha256()
    add_file(digest, path, "delivery")
    return digest.hexdigest()


def pack(root, config, state, spec, destination):
    build_spec = spec["build"]
    target = inside(root, build_spec["output"])
    receipt = inside(state, "build.json")
    if not receipt.exists():
        raise ValueError("Run the managed build before packaging")
    saved = json.loads(receipt.read_text())
    if saved != {"path": str(target), "input": fingerprint(root, config, build_spec), "output": tree_hash(target)}:
        raise ValueError("The current output does not match the build inputs or recorded result")
    filename = spec["delivery_name"]
    if Path(filename).name != filename or Path(filename).suffix != ".zip":
        raise ValueError("Expected a stable ZIP filename for delivery")
    directory = destination.resolve(strict=True)
    if not directory.is_dir() or directory == target or target in directory.parents:
        raise ValueError("Delivery requires an existing directory outside the build output")
    current = inside(directory, filename)
    key = hashlib.sha256(os.fsencode(directory)).hexdigest()
    records = inside(state, "deliveries")
    records.mkdir(exist_ok=True)
    record = inside(records, key + ".json")
    before = delivery_identity(current) if current.exists() else None
    previous = json.loads(record.read_text()) if record.exists() else {}
    if "pending" in previous:
        pending = previous["pending"]
        if pending["path"] == str(current) and before == pending["digest"]:
            previous = pending
        elif previous["before"] == before:
            previous = previous["previous"]
        else:
            raise ValueError("Interrupted publication requires delivery owner review")
        if previous:
            write_receipt(record, previous)
        else:
            record.unlink()
    if before is not None:
        if previous.get("path") != str(current) or previous.get("digest") != before:
            raise ValueError(f"Will not replace an unowned or altered delivery: {current}")
        if previous["build"] == saved:
            print(f"REUSED {current}")
            return
    cli = Path(__file__).resolve().parent.parent / "tooling/forgeway.mjs"
    with tempfile.TemporaryDirectory(prefix=".project-pack-", dir=directory) as staging:
        result = subprocess.check_output(
            ["node", str(cli), "pack", "create", str(target), "--out", staging,
             "--project", "managed-delivery"], cwd=root, text=True)
        archive = json.loads(result)
        candidate = inside(Path(staging), Path(archive["archive"]).name)
        if not archive["verified"] or not regular(candidate):
            raise ValueError("The packaging tool did not verify the candidate")
        if tree_hash(target) != saved["output"] or fingerprint(root, config, build_spec) != saved["input"]:
            raise ValueError("Build identity changed during packaging")
        observed = delivery_identity(current) if current.exists() else None
        if observed != before:
            raise ValueError("The current delivery changed during packaging")
        digest = delivery_identity(candidate)
        verified = {"path": str(current), "digest": digest, "build": saved}
        write_receipt(record, {"pending": verified, "before": before, "previous": previous})
        if before is None:
            os.link(candidate, current)
        else:
            os.replace(candidate, current)
        write_receipt(record, verified)
    print(f"PACKED {current}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, required=True)
    sub = parser.add_subparsers(dest="action", required=True)
    sub.add_parser("build")
    sub.add_parser("check")
    sub.add_parser("preflight")
    package = sub.add_parser("pack")
    package.add_argument("destination", type=Path)
    publication = sub.add_parser("publish")
    publication.add_argument("kind", choices=("zip", "png"))
    publication.add_argument("key")
    publication.add_argument("source", type=Path)
    args = parser.parse_args()
    config = args.config.resolve(strict=True)
    git_root = Path(os.fsdecode(git(config.parent, "rev-parse", "--show-toplevel").rstrip(b"\n"))).resolve()
    spec = json.loads(config.read_text())
    root = inside(git_root, spec["root"]) if "root" in spec else git_root
    if root not in config.parents:
        raise ValueError("Configuration must be inside its declared project root")
    state = inside(root, spec["state"])
    if state in config.parents:
        raise ValueError("Keep configuration outside managed state")
    if "build" in spec:
        target = inside(root, spec["build"]["output"])
        if target == state or target in state.parents or state in target.parents or target in config.parents:
            raise ValueError("Keep build output, state and configuration separate")
        for path in (target, state):
            name = path.relative_to(root).as_posix()
            if git(root, "--literal-pathspecs", "ls-files", "--", name):
                raise ValueError(f"Tracked path cannot be managed: {path}")
            git(root, "check-ignore", "-q", "--", name + "/")
    checking = args.action in ("check", "preflight")
    if checking and not state.exists():
        print("CHECKED no managed outputs")
        return
    state.mkdir(exist_ok=True, parents=True)
    lock = inside(state, "lock")
    if checking and not lock.exists():
        check_layout(state, root, spec, args.action == "check")
        print("CHECKED managed outputs")
        return
    with lock.open("r" if checking else "a") as stream:
        fcntl.flock(stream, fcntl.LOCK_SH if checking else fcntl.LOCK_EX)
        if not checking:
            check_layout(state, root, spec, False)
        if args.action == "build":
            build(root, config, state, spec["build"])
        elif args.action == "pack":
            pack(root, config, state, spec, args.destination)
        elif args.action == "publish":
            publish(state, args.kind, args.key, args.source)
        else:
            check_layout(state, root, spec, args.action == "check")
            print("CHECKED managed outputs")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, KeyError, subprocess.SubprocessError, zipfile.BadZipFile) as error:
        sys.exit(f"project assets: {error}")
