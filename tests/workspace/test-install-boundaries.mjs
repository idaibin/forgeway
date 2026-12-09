import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmod, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { applyInstall, distributionFiles, installSkill, prepareInstall, recoverInstall } from "../../skills/forgeway/scripts/install-skill.mjs";

const installer = new URL("../../skills/forgeway/scripts/install-skill.mjs", import.meta.url).href;
const local = new URL("../../skills/forgeway/tooling/maintenance/local.mjs", import.meta.url).href;
const cli = new URL("../../skills/forgeway/tooling/forgeway.mjs", import.meta.url);
const posix = { skip: process.platform === "win32" };
async function fixture(t) {
  const root = await mkdtemp(path.join(await realpath(tmpdir()), "fwib-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = path.join(root, "source"), target = path.join(root, "target");
  await mkdir(path.join(source, "product"), { recursive: true });
  const manifest = { name: "forgeway", version: "1.0.0", files: ["SKILL.md", "product/foundation.md"] };
  await writeFile(path.join(source, "package.json"), JSON.stringify(manifest));
  await writeFile(path.join(source, "SKILL.md"), "managed entry\n");
  await writeFile(path.join(source, "product/foundation.md"), "foundation\n");
  await chmod(path.join(source, "SKILL.md"), 0o600);
  await installSkill(source, target);
  const ledger = await readFile(path.join(target, ".forgeway-install.json"));
  const unchanged = async () => {
    assert.equal(await readFile(path.join(target, "SKILL.md"), "utf8"), "managed entry\n");
    assert.equal(await readFile(path.join(target, "product/foundation.md"), "utf8"), "foundation\n");
    assert.deepEqual(await readFile(path.join(target, ".forgeway-install.json")), ledger);
    assert.ok(!(await readdir(target)).some(name => /journal|\.lock$/u.test(name)));
  };
  return { root, source, target, manifest, unchanged };
}

// Explicit NODE_PATH fallback changes only this fixture process, never installed dependencies.
const loader = `
  import { createRequire, registerHooks, syncBuiltinESMExports } from 'node:module';
  import { pathToFileURL } from 'node:url';
  import path from 'node:path';
  const require = createRequire(${JSON.stringify(import.meta.url)});
  registerHooks({ resolve(specifier, context, nextResolve) {
    try { return nextResolve(specifier, context); }
    catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || !process.env.NODE_PATH || specifier.startsWith('.') || specifier.startsWith('/') || specifier.includes(':')) throw error;
      return { url: pathToFileURL(require.resolve(specifier, { paths: process.env.NODE_PATH.split(path.delimiter) })).href, shortCircuit: true };
    }
  } });
`;
function child(code) {
  const result = spawnSync(process.execPath, ["--input-type=module", "--eval", loader + code], { encoding: "utf8", timeout: 6000, killSignal: "SIGKILL", maxBuffer: 2 * 1024 * 1024 });
  assert.ifError(result.error); // A blocking FIFO must fail this deadline assertion.
  assert.equal(result.signal, null, result.stderr);
  return result;
}
function passed(result) { assert.equal(result.status, 0, result.stderr || result.stdout); }

// Keep ordinary files and intentional retirement working, including private modes.
test("ordinary distribution installs and only genuinely retired managed files are removed", async t => {
  const f = await fixture(t);
  assert.deepEqual(await distributionFiles(f.source), ["SKILL.md", "package.json", "product/foundation.md"]);
  assert.equal((await lstat(path.join(f.target, "SKILL.md"))).mode & 0o777, 0o600);
  f.manifest.files = ["SKILL.md"];
  await writeFile(path.join(f.source, "package.json"), JSON.stringify(f.manifest));
  const plan = await prepareInstall(f.source, f.target);
  assert.equal(plan.retired, 1);
  const result = await applyInstall(plan);
  assert.equal(result.removed, 1);
  await assert.rejects(lstat(path.join(f.target, "product/foundation.md")), { code: "ENOENT" });
  assert.equal(await readFile(path.join(f.target, "SKILL.md"), "utf8"), "managed entry\n");
});

for (const destination of ["outside", "inside"]) test(`explicit file entry rejects ${destination} ancestor symlink before preparing deletions`, posix, async t => {
  const f = await fixture(t);
  const moved = path.join(destination === "inside" ? f.source : f.root, "real-product");
  await rename(path.join(f.source, "product"), moved);
  await symlink(moved, path.join(f.source, "product"));
  await assert.rejects(distributionFiles(f.source), /Distribution symlink/);
  await assert.rejects(installSkill(f.source, f.target, { check: true }), /Distribution symlink/);
  await assert.rejects(installSkill(f.source, f.target), /Distribution symlink/);
  await f.unchanged();
});

for (const filename of ["SKILL.md", "package.json"]) test(`rejects symlink ${filename} including implicit manifest reads`, posix, async t => {
  const f = await fixture(t), moved = path.join(f.root, "external");
  await rename(path.join(f.source, filename), moved);
  await symlink(moved, path.join(f.source, filename));
  await assert.rejects(prepareInstall(f.source, f.target), /Distribution symlink/);
  await f.unchanged();
});

test("rejects escaped distribution paths", async t => {
  const f = await fixture(t);
  f.manifest.files = ["../outside.md"];
  await writeFile(path.join(f.root, "outside.md"), "outside\n");
  await writeFile(path.join(f.source, "package.json"), JSON.stringify(f.manifest));
  await assert.rejects(prepareInstall(f.source, f.target), /Invalid source path|Path leaves package/);
  await f.unchanged();
});

for (const filename of ["SKILL.md", "package.json", "product/foundation.md"]) test(`FIFO ${filename} fails preflight without retirement or blocking`, posix, async t => {
  const f = await fixture(t);
  await rm(path.join(f.source, filename));
  execFileSync("mkfifo", [path.join(f.source, filename)]);
  passed(child(`
    import assert from 'node:assert/strict';
    const { distributionFiles, installSkill } = await import(${JSON.stringify(installer)});
    await assert.rejects(distributionFiles(${JSON.stringify(f.source)}), /not an ordinary file/);
    for (const check of [true, false]) await assert.rejects(installSkill(${JSON.stringify(f.source)}, ${JSON.stringify(f.target)}, { check }), /not an ordinary file/);
  `));
  await f.unchanged();
});

test("directory enumeration rejects a Unix socket rather than silently dropping it", posix, async t => {
  const f = await fixture(t);
  f.manifest.files = ["SKILL.md", "product/"];
  await writeFile(path.join(f.source, "package.json"), JSON.stringify(f.manifest));
  const server = createServer();
  try {
    await new Promise((resolve, reject) => { server.once("error", reject); server.listen(path.join(f.source, "product/socket"), resolve); });
    await assert.rejects(prepareInstall(f.source, f.target), /not an ordinary file/);
    await f.unchanged();
  } finally { await new Promise(resolve => server.close(resolve)); }
});

for (const kind of ["ancestor", "leaf", "fifo"]) test(`capture rejects ${kind} replacement between path check and open`, posix, async t => {
  const f = await fixture(t);
  const selected = path.join(f.source, "product/foundation.md");
  passed(child(`
    import assert from 'node:assert/strict';
    import fs from 'node:fs/promises';
    import { execFileSync } from 'node:child_process';
    const selected = ${JSON.stringify(selected)}, parent = path.dirname(selected);
    const originalOpen = fs.open;
    let swapped = false, reads = 0;
    fs.open = async (filename, ...args) => {
      if (filename !== selected) return originalOpen(filename, ...args);
      if (!swapped) {
        swapped = true;
        if (${JSON.stringify(kind)} === 'ancestor') {
          await fs.rename(parent, parent + '-old');
          const outside = ${JSON.stringify(path.join(f.root, "outside"))};
          await fs.mkdir(outside); await fs.writeFile(path.join(outside, 'foundation.md'), 'external secret');
          await fs.symlink(outside, parent);
        } else {
          await fs.rename(selected, selected + '-old');
          if (${JSON.stringify(kind)} === 'fifo') execFileSync('mkfifo', [selected]);
          else await fs.symlink(selected + '-old', selected);
        }
      }
      const handle = await originalOpen(filename, ...args), read = handle.readFile.bind(handle);
      handle.readFile = (...args) => { reads++; return read(...args); };
      return handle;
    };
    syncBuiltinESMExports();
    const { prepareInstall } = await import(${JSON.stringify(installer)});
    await assert.rejects(prepareInstall(${JSON.stringify(f.source)}, ${JSON.stringify(f.target)}), /Distribution|ELOOP/);
    assert.equal(swapped, true); assert.equal(reads, 0);
  `));
  await f.unchanged();
});

test("source invalidation before locking preserves the target; partial atomic writes remain recoverable", async t => {
  const f = await fixture(t);
  await writeFile(path.join(f.source, "SKILL.md"), "new entry\n");
  const stale = await prepareInstall(f.source, f.target);
  await assert.rejects(applyInstall(stale, { checkpoint: async phase => {
    if (phase === "before-lock") await writeFile(path.join(f.source, "SKILL.md"), "changed again\n");
  } }), /Source snapshot changed/);
  await f.unchanged();
  const plan = await prepareInstall(f.source, f.target);
  await assert.rejects(applyInstall(plan, { checkpoint: async phase => {
    if (phase === "after-file") throw new Error("synthetic interruption");
  } }), { code: "FORGEWAY_INSTALL_PARTIAL" });
  assert.equal((await recoverInstall(f.target, { authorize: async () => true })).status, "restored");
  await f.unchanged();
});

test("normal maintenance doctor reads a synthetic managed installation without claiming host activation", async t => {
  const f = await fixture(t);
  const result = child(`
    process.argv = [process.execPath, ${JSON.stringify(cli.pathname)}, 'maintenance', 'doctor', '--source-root', ${JSON.stringify(f.source)}, '--installed-root', ${JSON.stringify(f.target)}];
    await import(${JSON.stringify(cli.href)});
  `);
  assert.ok([0, 3].includes(result.status), result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.local_readback.source.status, "observed");
  assert.equal(report.local_readback.installed.status, "observed-matching-ledger");
  assert.equal(report.local_readback.loaded.status, "Not verified");
  assert.equal(report.execution.status, "blocked");
  await f.unchanged();
});

for (const filename of ["SKILL.md", "package.json"]) test(`maintenance doctor rejects FIFO ${filename} within a subprocess deadline`, posix, async t => {
  const f = await fixture(t);
  await rm(path.join(f.source, filename));
  execFileSync("mkfifo", [path.join(f.source, filename)]);
  const result = child(`
    process.argv = [process.execPath, ${JSON.stringify(cli.pathname)}, 'maintenance', 'doctor', '--source-root', ${JSON.stringify(f.source)}];
    await import(${JSON.stringify(cli.href)});
  `);
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /MAINTENANCE_LOCAL_FILE_REQUIRED/);
  await f.unchanged();
});

for (const kind of ["fifo", "symlink"]) test(`maintenance read rejects ${kind} swapped in during open without blocking`, posix, async t => {
  const f = await fixture(t), selected = path.join(f.source, "SKILL.md");
  passed(child(`
    import assert from 'node:assert/strict';
    import fs from 'node:fs/promises';
    import { execFileSync } from 'node:child_process';
    const originalOpen = fs.open, selected = ${JSON.stringify(selected)};
    let swapped = false;
    fs.open = async (filename, ...args) => {
      if (filename === selected && !swapped) {
        swapped = true;
        await fs.rename(selected, selected + '-old');
        if (${JSON.stringify(kind)} === 'fifo') execFileSync('mkfifo', [selected]);
        else await fs.symlink(selected + '-old', selected);
      }
      return originalOpen(filename, ...args);
    };
    syncBuiltinESMExports();
    const { inspectLocalForgeway } = await import(${JSON.stringify(local)});
    await assert.rejects(inspectLocalForgeway({ sourceRoot: ${JSON.stringify(f.source)} }), /MAINTENANCE_LOCAL_LIMIT|ELOOP/);
    assert.equal(swapped, true);
  `));
  await f.unchanged();
});
