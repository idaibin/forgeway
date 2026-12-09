import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "../../skills/forgeway/tooling/delivery/utils.mjs";

const posix = { skip: process.platform === "win32" ? "requires POSIX FIFO and symlink fixtures" : false };
const manifestModule = new URL("../../skills/forgeway/tooling/delivery/package-manifest.mjs", import.meta.url).href;
function temp(t) {
  const root = mkdtempSync(join(tmpdir(), "forgeway-package-manifest-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
function fifo(filename) {
  const result = spawnSync("mkfifo", [filename], { encoding: "utf8", timeout: 2000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
}

// Child deadlines bound blocking reads; synthetic Git plumbing avoids real repository mutations.
function snapshotChild(root, { readOnly = false, git = false, swap, include = ["asset"] } = {}) {
  const script = `
    import fs from "node:fs";
    import childProcess from "node:child_process";
    import { syncBuiltinESMExports } from "node:module";
    const root = fs.realpathSync(${JSON.stringify(root)});
    const execute = childProcess.execFileSync;
    if (${git}) childProcess.execFileSync = (command, args) => {
      if (command !== "git") throw new Error("unexpected command");
      const operation = args.slice(4).join(" ");
      if (operation === "rev-parse --show-toplevel") return root + "\\n";
      if (operation === "rev-parse HEAD") return "1".repeat(40) + "\\n";
      if (operation === "rev-parse --show-object-format") return "sha1\\n";
      if (operation === "ls-tree -r -z HEAD -- .") return "100644 blob " + "2".repeat(40) + "\\tasset\\0";
      if (operation === "ls-files -s -z") return "100644 " + "2".repeat(40) + " 0\\tasset\\0";
      if (operation === "ls-files -z") return "asset\\0";
      if (operation === "ls-files --others --exclude-standard -z" || operation === "config --get remote.origin.url") return "";
      throw new Error("unexpected Git operation: " + operation);
    };
    const swap = ${JSON.stringify(swap ?? null)};
    if (swap) {
      const lstat = fs.lstatSync;
      let calls = 0;
      fs.lstatSync = (filename, ...args) => {
        const stat = lstat(filename, ...args);
        if (filename === root + "/asset" && ++calls === ${git || readOnly ? 2 : 1}) {
          fs.unlinkSync(filename);
          if (swap === "fifo") execute("mkfifo", [filename]);
          else if (swap === "file") fs.renameSync(root + "/link-target", filename);
          else fs.symlinkSync("link-target", filename);
        }
        return stat;
      };
    }
    syncBuiltinESMExports();
    const { buildPackageManifest } = await import(${JSON.stringify(manifestModule)});
    try {
      const manifest = buildPackageManifest({ root, repository_id: "fixture:files", include: ${JSON.stringify(include)}, read_only: ${readOnly} });
      process.stdout.write(JSON.stringify(manifest));
    } catch (error) {
      process.stdout.write(error.code ?? error.message);
      process.exitCode = 2;
    }
  `;
  const child = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", timeout: 3000 });
  assert.ifError(child.error);
  assert.equal(child.signal, null, child.stderr);
  return child;
}

for (const options of [{ readOnly: false }, { readOnly: true }, { readOnly: true, git: true }]) {
  const label = JSON.stringify(options);
  test(`package snapshot rejects FIFO without blocking ${label}`, posix, t => {
    const root = temp(t);
    fifo(join(root, "asset"));
    const child = snapshotChild(root, options);
    assert.equal(child.status, 2, child.stderr);
    assert.equal(child.stdout, "PACKAGE_FILE_TYPE_UNSUPPORTED");
  });

  if (!options.git) test(`non-Git discovery rejects a FIFO without explicit includes ${label}`, posix, t => {
    const root = temp(t);
    fifo(join(root, "asset"));
    const child = snapshotChild(root, { ...options, include: [] });
    assert.equal(child.status, 2, child.stderr);
    assert.equal(child.stdout, "PACKAGE_FILE_TYPE_UNSUPPORTED");
  });

  test(`package snapshot hashes regular bytes and symlink text ${label}`, posix, t => {
    const root = temp(t);
    writeFileSync(join(root, "asset"), "synthetic content");
    let child = snapshotChild(root, options);
    assert.equal(child.status, 0, child.stderr);
    let record = JSON.parse(child.stdout).files.find(file => file.path === "asset");
    assert.equal(record.sha256, sha256("synthetic content"));
    assert.equal(record.mode, "100644");
    assert.equal(record.bytes, Buffer.byteLength("synthetic content"));
    rmSync(join(root, "asset"));
    mkdirSync(join(root, ".codex"));
    fifo(join(root, ".codex", "pipe-target"));
    // Following the excluded FIFO target would hang; only the symlink text belongs in the hash.
    symlinkSync(".codex/pipe-target", join(root, "asset"));
    child = snapshotChild(root, options);
    assert.equal(child.status, 0, child.stderr);
    record = JSON.parse(child.stdout).files.find(file => file.path === "asset");
    assert.equal(record.sha256, sha256(".codex/pipe-target"));
    assert.equal(record.mode, "120000");
    assert.equal(record.bytes, Buffer.byteLength(".codex/pipe-target"));
  });

  for (const swap of ["fifo", "symlink", "file"]) test(`package snapshot rejects lstat/open ${swap} replacement ${label}`, posix, t => {
    const root = temp(t);
    writeFileSync(join(root, "asset"), "synthetic content");
    writeFileSync(join(root, "link-target"), "must not be followed");
    const child = snapshotChild(root, { ...options, swap });
    assert.equal(child.status, 2, child.stderr);
    assert.match(child.stdout, /PACKAGE_FILE_(TYPE_UNSUPPORTED|CHANGED)|ELOOP/);
  });
}
