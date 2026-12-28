import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmod, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { applyInstall, distributionFiles, installSkill, prepareInstall, recoverInstall } from "../../skills/forgeway/scripts/install-skill.mjs";

const installer = new URL("../../skills/forgeway/scripts/install-skill.mjs", import.meta.url).href;
const local = new URL("../../skills/forgeway/tooling/maintenance/local.mjs", import.meta.url).href;
const cli = new URL("../../skills/forgeway/tooling/forgeway.mjs", import.meta.url);
const posix = { skip: process.platform === "win32" };
async function fixture(t, { validator = false } = {}) {
  const root = await mkdtemp(path.join(await realpath(tmpdir()), "fwib-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = path.join(root, "source"), target = path.join(root, "target");
  await mkdir(path.join(source, "product"), { recursive: true });
  const manifest = { name: "forgeway", version: "1.0.0", files: ["SKILL.md", "product/foundation.md"] };
  if (validator) {
    manifest.files.push("tooling/validate.mjs");
    await mkdir(path.join(source, "tooling"));
    await writeFile(path.join(source, "tooling/validate.mjs"), "fixture only");
  }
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

test("an incompatible umask stops before replacing managed files or writing a journal", posix, async t => {
  const f = await fixture(t);
  const entry = path.join(f.source, "SKILL.md");
  await writeFile(entry, "updated\n");
  await chmod(entry, 0o644);
  const result = child(`
    import { installSkill } from ${JSON.stringify(installer)};
    process.umask(0o077);
    await installSkill(${JSON.stringify(f.source)}, ${JSON.stringify(f.target)});
  `);
  assert.notEqual(result.status, 0);
  await f.unchanged();
  assert.match(result.stderr, /umask/);
  await chmod(entry, 0o600);
  await installSkill(f.source, f.target);
  assert.equal(await readFile(path.join(f.target, "SKILL.md"), "utf8"), "updated\n");
});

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

test("recovery preserves the journal and every after-state if umask prevents restoring old modes", posix, async t => {
  const f = await fixture(t);
  const name = "product/foundation.md", target = path.join(f.target, name);
  await chmod(target, 0o644);
  await writeFile(path.join(f.source, name), "updated foundation\n");
  await chmod(path.join(f.source, name), 0o600);
  await writeFile(path.join(f.source, "SKILL.md"), "new entry\n");
  const plan = await prepareInstall(f.source, f.target);
  await assert.rejects(applyInstall(plan, { checkpoint: async phase => {
    if (phase === "before-state") throw new Error("interrupted after managed file updates");
  } }), { code: "FORGEWAY_INSTALL_PARTIAL" });
  const journal = path.join(f.target, ".forgeway-install-journal.json");
  const original = await readFile(journal);
  const attempt = mask => child(`
    import { recoverInstall } from ${JSON.stringify(installer)};
    process.umask(${mask});
    await recoverInstall(${JSON.stringify(f.target)}, { authorize: async () => true });
  `);
  const blocked = attempt(0o077);
  assert.notEqual(blocked.status, 0, "a masked restore cannot report success");
  assert.match(blocked.stderr, /umask/);
  assert.deepEqual(await readFile(journal), original);
  assert.equal(await readFile(target, "utf8"), "updated foundation\n");
  assert.equal(await readFile(path.join(f.target, "SKILL.md"), "utf8"), "new entry\n");
  passed(attempt(0o022));
  assert.equal((await lstat(target)).mode & 0o777, 0o644);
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

// Synthetic host. Capture the selected bytes before calling doctor, independently
// of its inventory, its output and the installer's content-only ledger.
async function loadFixture(t) {
  const f = await fixture(t);
  const { createHash } = await import("node:crypto");
  const { maintenanceCommand, inspectLocalForgeway } = await import("../../skills/forgeway/tooling/maintenance/index.mjs");
  const sha = data => createHash("sha256").update(data).digest("hex");
  const entries = [];
  for (const file of ["package.json", ...f.manifest.files].sort((a, b) => a.localeCompare(b))) {
    const filename = path.join(f.target, file);
    entries.push([file, { mode: (await lstat(filename)).mode & 0o777, sha256: sha(await readFile(filename)) }]);
  }
  const captured = { collector: "fixture-host", session_id: "current", subject_id: "forgeway", target: f.target,
    snapshot_sha256: sha(JSON.stringify(entries)), evidence_ref: "fixture:load-1" };
  const observer = observeLoaded => ({ id: captured.collector, session_id: captured.session_id, observeLoaded });
  const flags = { "installed-root": [f.target] };
  const doctor = (loadObserver, selected = flags) => maintenanceCommand("doctor", selected, ["maintenance", "doctor"], { loadObserver });
  return { ...f, doctor, observer, captured, flags, inspectLocalForgeway };
}

function unverified(report, reason) {
  assert.deepEqual(report.local_readback.loaded, { status: "Not verified", reason });
  assert.deepEqual(report.verification.native_load, report.local_readback.loaded);
  assert.equal(report.subjects[0].loaded.status, "Not verified");
  assert.ok(report.subjects[0].gaps.includes("loaded-unverified"));
  assert.equal(report.authorizes_execution, false);
  assert.equal(report.execution.status, "blocked");
}

test("local doctor separates installation, session evidence and native load in both views", async t => {
  const f = await loadFixture(t);
  const flags = { ...f.flags, "source-root": [f.source] };
  const report = await f.doctor(null, flags);
  const summary = await f.doctor(null, { ...flags, summary: true });
  assert.deepEqual(summary.verification, report.verification);
  assert.deepEqual(summary.assessment, report.assessment);
  assert.equal(summary.assessment.native_load, "observer-absent");
  assert.deepEqual(summary.provenance, report.local_readback.provenance);
  assert.equal(summary.provenance.remote.reason, "not-requested");
  assert.equal(summary.provenance.git.status, "Not verified");
  assert.equal(summary.provenance.publisher.status, "Not verified");
  assert.equal(summary.maintenance.authorization, "not-requested");
  for (const effect of ["source-write", "install", "activate"])
    assert.equal(summary.maintenance[effect].host_ports_present, false);
  await assert.rejects(f.doctor(null, { ...flags, host: ["yes"] }), /MAINTENANCE_INPUT_INVALID/);
  await assert.rejects(f.doctor(null, { ...flags, verifySource: ["yes"] }), /MAINTENANCE_INPUT_INVALID/);
  assert.equal((await f.doctor(null, { ...flags, "check-remote": true })).local_readback.provenance.remote.status, "Not verified");
  await assert.rejects(f.doctor(null, { ...flags, "check-remote": ["true"] }), /MAINTENANCE_INPUT_INVALID/);
  await assert.rejects(f.doctor(null, { ...f.flags, "check-remote": true }), /MAINTENANCE_INPUT_INVALID/);
  assert.equal(summary.output_view, "summary");
  assert.equal(summary.local_readback, undefined);
  assert.equal(summary.status, "partial");
  assert.equal(summary.authorizes_execution, false);
  assert.deepEqual(summary.gaps, report.subjects[0].gaps);
  assert.equal(summary.verification.installation.source_match, true);
  assert.equal(summary.verification.installation.files, 3);
  for (const layer of ["discovery", "entry_read", "capability", "native_load"])
    assert.equal(summary.verification[layer].status, "Not verified");
  await writeFile(path.join(f.source, "SKILL.md"), "different source");
  assert.equal((await f.doctor(null, flags)).verification.installation.source_match, false);
  await assert.rejects(f.doctor(null, { "source-root": [f.source], summary: true }), /MAINTENANCE_INPUT_INVALID/);
  await assert.rejects(f.doctor(null, { ...flags, summary: ["yes"] }), /MAINTENANCE_INPUT_INVALID/);
  await f.unchanged();
});

async function sessionFixture(t) {
  const f = await fixture(t, { validator: true });
  const id = "11111111-1111-1111-1111-111111111111", turn = "22222222-2222-2222-2222-222222222222";
  const filename = path.join(f.root, "rollout-fixture-" + id + ".jsonl");
  const entry = path.join(f.target, "SKILL.md"), validator = path.join(f.target, "tooling/validate.mjs");
  const key = JSON.stringify(["host", "host", entry]);
  // The host timestamps have millisecond precision. Start after the installer's final write.
  await new Promise(resolve => setTimeout(resolve, 10));
  const now = Date.now(), timestamp = new Date(now).toISOString();
  const event = payload => ({ type: "event_msg", payload });
  const command = (cmd, output) => event({ type: "item_completed", thread_id: id, turn_id: turn,
    started_at_ms: now, completed_at_ms: now, item: { type: "CommandExecution", command: ["/bin/zsh", "-lc", cmd],
      status: "completed", exit_code: 0, aggregated_output: output } });
  const records = [
    { type: "session_meta", payload: { id, session_id: id, originator: "Codex Desktop", source: "vscode", timestamp } },
    event({ type: "task_started", turn_id: turn }),
    { type: "world_state", payload: { full: true, state: { host_skills: { version: 1, instructionsSent: true,
      entries: { [key]: { shown: true, fingerprint: "catalog-only" } } } } } },
    { type: "turn_context", payload: { turn_id: turn } },
    { type: "response_item", payload: { text: "private fixture body" } },
    command('cat "' + entry + '"', "managed entry\n"),
    command('node "' + validator + '" --all', JSON.stringify({ ok: true, schemas: 2, validated_cases: 3, errors: [] }))
  ];
  async function check(edit = () => {}, { file = filename, thread = id, tail = "" } = {}) {
    const rows = structuredClone(records);
    edit(rows);
    const data = rows.map(row => JSON.stringify(row)).join("\n") + "\n" + tail;
    await writeFile(filename, data);
    const run = spawnSync(process.execPath, [fileURLToPath(cli), "maintenance", "doctor", "--installed-root", f.target,
      "--session-log", file, "--summary"], { env: { ...process.env, CODEX_THREAD_ID: thread }, encoding: "utf8", timeout: 8000 });
    assert.equal(run.status, 3, run.stderr || run.stdout);
    assert.equal(run.stderr, "");
    assert.doesNotMatch(run.stdout, /private fixture body|catalog-only|managed entry|rollout-fixture/);
    assert.ok(!run.stdout.includes(id));
    const report = JSON.parse(run.stdout);
    assert.equal(report.authorizes_execution, false);
    assert.ok(report.gaps.includes("loaded-unverified"));
    assert.equal(report.maintenance.native_observer, "absent");
    assert.equal(report.verification.native_load.status, "Not verified");
    assert.equal(await readFile(filename, "utf8"), data);
    return report.verification;
  }
  return { ...f, check, event, key, filename, turn };
}

test("desktop session records independent observations, never a native receipt", posix, async t => {
  const { check, unchanged, key, turn, event } = await sessionFixture(t);
  const verified = await check();
  assert.equal(verified.installation.status, "observed-matching-ledger");
  assert.equal(verified.discovery.status, "recorded");
  assert.equal(verified.entry_read.status, "recorded");
  assert.deepEqual(verified.capability, { status: "recorded", schemas: 2, validated_cases: 3 });
  assert.match(verified.session_ref, /^[a-f0-9]{64}$/u);
  assert.equal(verified.native_load.reason, "loaded-reader-unavailable");
  const hidden = await check(rows => { rows[2].payload.state.host_skills.entries[key].shown = false; });
  assert.equal(hidden.discovery.status, "Not verified");
  assert.equal(hidden.entry_read.status, "recorded");
  const split = await check(rows => {
    rows[5].payload.item.aggregated_output = "managed entry";
    rows[6].payload.item.exit_code = 1;
  });
  assert.equal(split.discovery.status, "recorded");
  assert.equal(split.entry_read.status, "Not verified");
  assert.equal(split.capability.status, "Not verified");
  for (const change of [
    rows => { rows[5].payload.turn_id = "other"; rows[6].payload.thread_id = "other"; },
    rows => { rows[5].payload.item.command[2] += " | cat"; rows[6].payload.item.aggregated_output = '{"ok":true}'; },
    rows => { rows[5].payload.item.command[2] = "cat /other/SKILL.md"; rows[6].payload.item.status = "failed"; },
    rows => { rows[5].payload.started_at_ms = 0; rows[6].payload.item.command[2] += " --extra"; },
    rows => { rows.push(event({ type: "task_complete", turn_id: turn })); },
    rows => { rows.push(event({ type: "task_started", turn_id: turn }), rows[3]); }
  ]) {
    const result = await check(change);
    assert.equal(result.entry_read.status, "Not verified");
    assert.equal(result.capability.status, "Not verified");
  }
  await unchanged();
});

test("identical catalog fingerprints cannot bind two different installed snapshots", posix, async t => {
  const { check, source, target, key } = await sessionFixture(t);
  const sameCatalog = rows => { rows[2].payload.state.host_skills.entries[key].fingerprint = "a".repeat(64); };
  const first = await check(sameCatalog);
  await writeFile(path.join(source, "product/foundation.md"), "different distribution, identical entry\n");
  await installSkill(source, target);
  await new Promise(resolve => setTimeout(resolve, 10));
  const second = await check(rows => {
    sameCatalog(rows);
    const now = Date.now();
    rows[0].payload.timestamp = new Date(now).toISOString();
    for (const { payload } of rows.slice(5)) payload.started_at_ms = payload.completed_at_ms = now;
  });
  assert.notEqual(first.installation.snapshot_sha256, second.installation.snapshot_sha256);
  for (const result of [first, second]) {
    assert.equal(result.discovery.status, "recorded");
    assert.equal(result.entry_read.status, "recorded");
    assert.equal(result.native_load.reason, "loaded-reader-unavailable");
  }
});

test("desktop session fails closed on stale, unrelated, partial and redirected inputs", posix, async t => {
  const { check, filename, root, target, unchanged } = await sessionFixture(t);
  const link = path.join(root, path.basename(filename).replace("fixture", "linked"));
  await symlink(filename, link);
  for (const result of [
    await check(rows => { rows[0].payload.timestamp = "2000-01-01T00:00:00Z"; }),
    await check(rows => { rows[0].payload.session_id = "other"; }),
    await check(rows => { rows[3].payload.turn_id = "other"; }),
    await check(rows => { rows[0].payload.originator = "Other"; }),
    await check(undefined, { thread: "" }), await check(undefined, { file: link }),
    await check(undefined, { tail: '{"private fixture body"' })
  ]) {
    for (const key of ["discovery", "entry_read", "capability"]) assert.equal(result[key].status, "Not verified");
  }
  const { maintenanceCommand } = await import("../../skills/forgeway/tooling/maintenance/index.mjs");
  for (const flags of [{ "source-root": [root], "session-log": [filename] },
    { "installed-root": [target], "session-log": ["relative.jsonl"] },
    { "installed-root": [target], "session-log": [filename, filename] }])
    await assert.rejects(maintenanceCommand("doctor", flags, ["maintenance", "doctor"]), /MAINTENANCE_INPUT_INVALID/);
  await unchanged();
  await writeFile(path.join(target, "SKILL.md"), "changed");
  assert.equal((await check()).discovery.reason, "session-ledger-unverified");
});

test("doctor binds a fresh host observation without granting activation, ownership or source trust", async t => {
  const f = await loadFixture(t);
  let response, request;
  const host = f.observer(binding => {
    request = binding;
    response = { ...f.captured, request_id: binding.request_id };
    return response;
  });
  const report = await f.doctor(host), subject = report.subjects[0];
  assert.ok(Object.isFrozen(request));
  assert.deepEqual(Object.keys(request).sort(), ["request_id", "subject_id", "target"]);
  assert.equal(request.target, f.target);
  assert.equal(request.subject_id, "forgeway");
  assert.ok(request.request_id);
  response.evidence_ref = "later-edit";
  assert.equal(report.local_readback.loaded.status, "observed");
  assert.equal(report.local_readback.maintenance.native_observer, "connected");
  assert.equal(report.assessment.native_load, "verified");
  assert.deepEqual(report.verification.native_load, report.local_readback.loaded);
  assert.equal(report.verification.capability.status, "Not verified");
  assert.equal(report.local_readback.loaded.collector, f.captured.collector);
  assert.equal(subject.loaded.status, "observed");
  assert.equal(subject.loaded.session_id, f.captured.session_id);
  assert.equal(subject.loaded.installed_identity, subject.installed.identity);
  assert.equal(subject.loaded.sha256, f.captured.snapshot_sha256);
  assert.equal(subject.loaded.evidence_ref, f.captured.evidence_ref);
  assert.deepEqual(subject.loaded.scope, ["forgeway"]);
  assert.ok(!subject.gaps.some(gap => gap.startsWith("loaded-")));
  for (const gap of ["source-unverified", "owner-unavailable", "invocation-unverified"]) assert.ok(subject.gaps.includes(gap));
  assert.equal(report.status, "partial");
  assert.equal(report.authorizes_execution, false);
  assert.equal(report.execution.status, "blocked");
  unverified(await f.doctor(f.observer(() => response)), "loaded-evidence-binding-mismatch");
  await f.unchanged();
});

test("doctor rejects unrelated or malformed host observations and contains reader failures", async t => {
  const f = await loadFixture(t);
  for (const [changes, reason] of [
    [{ session_id: "another" }, "loaded-session-mismatch"],
    [{ collector: "other" }, "loaded-evidence-binding-mismatch"],
    [{ subject_id: "other" }, "loaded-evidence-binding-mismatch"],
    [{ target: f.source }, "loaded-installation-identity-mismatch"],
    [{ snapshot_sha256: "0".repeat(64) }, "loaded-version-drift"],
    [{ snapshot_sha256: [f.captured.snapshot_sha256] }, "loaded-evidence-invalid"],
    [{ evidence_ref: " " }, "loaded-evidence-invalid"],
    [{ trusted: true }, "loaded-evidence-invalid"]
  ]) unverified(await f.doctor(f.observer(({ request_id }) => ({ ...f.captured, request_id, ...changes }))), reason);
  const failed = await f.doctor(f.observer(async () => { throw new Error("private callback details"); }));
  unverified(failed, "loaded-reader-failed");
  assert.equal(failed.local_readback.maintenance.native_observer, "connected");
  assert.equal(failed.assessment.native_load, "unverified");
  assert.ok(!JSON.stringify(failed).includes("private callback details"));
  await f.unchanged();
});

test("doctor accepts no self-attestation, source-only observer or mismatched ledger", async t => {
  const f = await loadFixture(t);
  let calls = 0;
  const host = f.observer(({ request_id }) => { calls++; return { ...f.captured, request_id }; });
  const incomplete = await f.doctor(f.captured);
  unverified(incomplete, "loaded-reader-unavailable");
  assert.equal(incomplete.local_readback.maintenance.native_observer, "unavailable");
  assert.equal(incomplete.assessment.native_load, "unverified");
  unverified(await f.inspectLocalForgeway({ installedRoot: f.target, loadObserver: host }), "loaded-reader-unavailable");
  await assert.rejects(f.doctor(host, { ...f.flags, loaded: [JSON.stringify(f.captured)] }), /MAINTENANCE_INPUT_INVALID/);
  unverified(await f.doctor(host, { "source-root": [f.source] }), "loaded-installation-required");
  await f.unchanged();
  await writeFile(path.join(f.target, "SKILL.md"), "edited");
  unverified(await f.doctor(host), "loaded-ledger-unverified");
  assert.equal(calls, 0);
});

test("doctor rechecks distribution and ledger after asynchronous host readback", async t => {
  const sourceCase = await loadFixture(t);
  await assert.rejects(sourceCase.doctor(sourceCase.observer(async ({ request_id }) => {
    await writeFile(path.join(sourceCase.source, "SKILL.md"), "edited");
    return { ...sourceCase.captured, request_id };
  }), { ...sourceCase.flags, "source-root": [sourceCase.source] }), /MAINTENANCE_LOCAL_DRIFT/);
  for (const name of ["SKILL.md", ".forgeway-install.json"]) {
    const f = await loadFixture(t);
    await assert.rejects(f.doctor(f.observer(async ({ request_id }) => {
      await writeFile(path.join(f.target, name), "edited");
      return { ...f.captured, request_id };
    })), /MAINTENANCE_LOCAL_DRIFT/);
  }
});

test("doctor cannot qualify a late observation returned on cancellation", async t => {
  const f = await loadFixture(t);
  const host = f.observer(({ request_id }, { signal }) => new Promise(resolve => {
    signal.addEventListener("abort", () => resolve({ ...f.captured, request_id }), { once: true });
  }));
  unverified(await f.doctor(host), "loaded-reader-timeout");
  await f.unchanged();
});

test("doctor fixes the selected installation before awaiting configuration", async t => {
  const f = await loadFixture(t), other = await fixture(t);
  const host = f.observer(({ request_id, target }) => ({ ...f.captured, request_id, target }));
  const pending = f.doctor(host);
  f.flags["installed-root"][0] = other.target;
  const report = await pending;
  assert.equal(report.local_readback.installed.root, f.target);
  assert.equal(report.local_readback.loaded.target, f.target);
  await f.unchanged();
  await other.unchanged();
});

for (const entry of ["command", "local"]) test(`${entry} binds the observer before awaiting local reads`, async t => {
  const f = await loadFixture(t);
  for (const [key, reason] of [["session_id", "loaded-session-mismatch"], ["id", "loaded-evidence-binding-mismatch"], ["observeLoaded", "loaded-evidence-binding-mismatch"]]) {
    let calls = 0;
    const read = ({ request_id }) => {
      calls++;
      return { ...f.captured, request_id, collector: host.id, session_id: host.session_id };
    };
    const host = f.observer(read);
    const pending = entry === "command" ? f.doctor(host)
      : f.inspectLocalForgeway({ installedRoot: f.target }, { loadObserver: host });
    host[key] = key === "observeLoaded" ? read.bind(null) : "other";
    const report = await pending;
    unverified(report, reason);
    assert.equal(report.local_readback.maintenance.native_observer, "unavailable");
    assert.equal(calls, 0, "never request evidence from the replacement host");
  }
  await f.unchanged();
});

test("doctor detects a host or session switch while collecting a previously valid result", async t => {
  const f = await loadFixture(t);
  for (const [key, reason] of [["session_id", "loaded-session-mismatch"], ["id", "loaded-evidence-binding-mismatch"]]) {
    const host = f.observer(async ({ request_id }) => {
      host[key] = "switched";
      return { ...f.captured, request_id };
    });
    unverified(await f.doctor(host), reason);
  }
  await f.unchanged();
});

test("doctor checks elapsed time even when the event loop cannot deliver the timeout first", async t => {
  const f = await loadFixture(t);
  const now = performance.now.bind(performance);
  let elapsed = 0;
  t.mock.method(performance, "now", () => now() + elapsed);
  const host = f.observer(({ request_id }) => {
    elapsed += 2001;
    return { ...f.captured, request_id };
  });
  unverified(await f.doctor(host), "loaded-reader-timeout");
  await f.unchanged();
});

test("a matching content ledger cannot qualify a loaded snapshot with different permissions", posix, async t => {
  const f = await loadFixture(t);
  const host = f.observer(({ request_id }) => ({ ...f.captured, request_id }));
  await chmod(path.join(f.target, "SKILL.md"), 0o644);
  const result = await f.doctor(host);
  assert.equal(result.local_readback.installed.status, "observed-matching-ledger");
  unverified(result, "loaded-version-drift");
  await f.unchanged();
});
