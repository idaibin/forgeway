import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { installSkill, updateSkillFromGit, normalizeGitUrl } from "../../skills/forgeway/scripts/install-skill.mjs";
import { checkRemoteMain, FORGEWAY_REPOSITORY, inspectGitSource } from "../../skills/forgeway/tooling/maintenance/git-source.mjs";
import { inspectLocalForgeway, maintenanceCommand } from "../../skills/forgeway/tooling/maintenance/index.mjs";
import { createHash } from "node:crypto";

// Synthetic local remotes only; do not inherit user hooks, signing or Git overrides.
const inheritedGit = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.startsWith("GIT_")));
for (const key of Object.keys(inheritedGit)) delete process.env[key];
Object.assign(process.env, { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0" });

const root = await mkdtemp(path.join(await realpath(tmpdir()), "forgeway-installer-head-"));
try {
  const repository = path.join(root, "repo");
  const source = path.join(repository, "skills", "forgeway");
  const installed = path.join(root, "installed");
  await mkdir(source, { recursive: true });
  await mkdir(installed);
  const git = (...args) => execFileSync("git", ["-C", repository, ...args], { stdio: "pipe" });
  const manifest = JSON.stringify({ files: ["SKILL.md"] });
  const original = "old installed skill\n";
  const candidate = "updated skill\n";
  const fixtureFiles = async (dir, skill) => {
    await writeFile(path.join(dir, "package.json"), manifest);
    await writeFile(path.join(dir, "SKILL.md"), skill);
  };
  await fixtureFiles(source, original);
  await fixtureFiles(installed, original);
  git("init", "-q");
  git("add", "--", "skills/forgeway/package.json", "skills/forgeway/SKILL.md");
  git("-c", "user.name=Forgeway fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Record nested skill baseline");
  const installedSkill = path.join(installed, "SKILL.md");
  await writeFile(path.join(source, "SKILL.md"), candidate);
  await assert.rejects(installSkill(source, installed, { check: true }), /Installed file differs: SKILL\.md/);
  const preview = await installSkill(source, installed, { check: true, updateFromHead: true });
  assert.equal(preview.replacements, 1);
  assert.equal(preview.updated, 0);
  assert.deepEqual((await readdir(installed)).sort(), ["SKILL.md", "package.json"]);
  assert.equal(await readFile(installedSkill, "utf8"), original);
  const applied = await installSkill(source, installed, { updateFromHead: true });
  assert.equal(applied.updated, 1);
  assert.equal(await readFile(installedSkill, "utf8"), candidate);
  assert.equal(JSON.parse(await readFile(path.join(installed, ".forgeway-install.json"), "utf8")).schema_version, "forgeway-install/2");
  await writeFile(installedSkill, "local edits\n");
  await assert.rejects(installSkill(source, installed, { check: true, updateFromHead: true }), /Installed file differs: SKILL\.md/);
  assert.equal(await readFile(installedSkill, "utf8"), "local edits\n");
  console.log("verified nested Git HEAD preview, managed update, and local-edit preservation");

  const installerBytes = await readFile(new URL("../../skills/forgeway/scripts/install-skill.mjs", import.meta.url));
  const runGit = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: "pipe" }).trim();
  const commit = cwd => {
    runGit(cwd, "add", "--all");
    runGit(cwd, "-c", "user.name=Forgeway fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Synthetic source update");
    return runGit(cwd, "rev-parse", "HEAD");
  };
  async function fixture(name, { nested = true, next = async () => {} } = {}) {
    const dir = path.join(root, name), remote = path.join(dir, "remote"), checkout = path.join(dir, "checkout");
    const prefix = nested ? "skills/forgeway" : ".";
    const remotePackage = path.join(remote, prefix), source = path.join(checkout, prefix);
    const target = path.join(dir, "installed"), backupDirectory = path.join(dir, "backup");
    await mkdir(path.join(remotePackage, "scripts"), { recursive: true });
    if (nested) await writeFile(path.join(remote, "package.json"), JSON.stringify({ name: "forgeway-maintenance" }));
    const manifest = { name: "forgeway", version: "1.0.0", repository: { url: remote }, files: ["SKILL.md", "obsolete.md", "package-lock.json", "scripts/"] };
    const writeLock = () => writeFile(path.join(remotePackage, "package-lock.json"), JSON.stringify({ name: manifest.name, version: manifest.version, lockfileVersion: 3, packages: { "": { name: manifest.name, version: manifest.version } } }));
    await writeLock();
    await writeFile(path.join(remotePackage, "package.json"), JSON.stringify(manifest));
    await writeFile(path.join(remotePackage, "SKILL.md"), "baseline\n");
    await writeFile(path.join(remotePackage, "obsolete.md"), "retired managed file\n");
    await writeFile(path.join(remotePackage, "scripts/install-skill.mjs"), installerBytes);
    await writeFile(path.join(remote, "repository-note.txt"), "repository-wide baseline\n");
    await writeFile(path.join(remote, ".gitignore"), "ignored.txt\n");
    runGit(remote, "init", "-q", "--initial-branch=main");
    const before = commit(remote);
    runGit(dir, "clone", "--quiet", "--", remote, checkout);
    await installSkill(source, target);
    const ledger = await readFile(path.join(target, ".forgeway-install.json"));
    manifest.version = "1.0.1";
    manifest.files = manifest.files.filter(file => file !== "obsolete.md");
    await writeFile(path.join(remotePackage, "SKILL.md"), "pinned update\n");
    await rm(path.join(remotePackage, "obsolete.md"));
    await writeLock();
    await next({ remote, remotePackage, manifest });
    await writeFile(path.join(remotePackage, "package.json"), JSON.stringify(manifest));
    const fixed = commit(remote);
    return { dir, remote, checkout, source, target, backupDirectory, before, fixed, ledger, prefix };
  }
  const sync = (f, source = f.source) => updateSkillFromGit(source, f.target, { backupDirectory: f.backupDirectory });
  {
    const ssh = "ssh://git@ssh.github.com:443/idaibin/forgeway.git";
    for (const url of [ssh, FORGEWAY_REPOSITORY, "git+" + FORGEWAY_REPOSITORY, "git@github.com:idaibin/forgeway"])
      assert.equal(normalizeGitUrl(url), FORGEWAY_REPOSITORY);
    const enterprise = "https://git.example.invalid:8443/team/forgeway.git";
    assert.equal(normalizeGitUrl("git+" + enterprise), enterprise);
    assert.notEqual(normalizeGitUrl(enterprise), normalizeGitUrl(enterprise.replace(":8443", "")));
    for (const url of [enterprise.replace(":8443", ":65536"), enterprise.replace(":8443", ":0"),
      enterprise.replace(":8443", ":8443@github.com"), enterprise + "?query",
      ssh + "#main", ssh + "?a", ssh + "\n", ssh.replace(":443", ":22"),
      ssh.replace("ssh.github.com", "github.com"), ssh.replace("git@", "git:secret@"),
      ssh.replace("idaibin", "other/../idaibin"), ssh.replace("idaibin", "%69daibin"),
      "https://user@github.com/idaibin/forgeway", "https://github.com:443/idaibin/forgeway",
      "https://github.com/other/../idaibin/forgeway", "git@github.com:owner/repo/extra"])
      assert.equal(normalizeGitUrl(url), "");
    const f = await fixture("offline", { next: async ({ manifest }) => { manifest.repository.url = "git+" + FORGEWAY_REPOSITORY; } });
    runGit(f.checkout, "fetch", "origin", "main");
    runGit(f.checkout, "merge", "--ff-only", "FETCH_HEAD");
    runGit(f.checkout, "remote", "set-url", "origin", ssh);
    const claim = { repository: FORGEWAY_REPOSITORY, commit_sha: f.fixed, package_path: f.prefix };
    const target = path.join(f.dir, "copy");
    await installSkill(f.source, target, { sourceIdentity: claim });
    const ledger = JSON.parse(await readFile(path.join(target, ".forgeway-install.json")));
    const distribution = async root => {
      const files = {};
      for (const name of Object.keys(ledger.files)) {
        const file = path.join(root, name);
        files[name] = { mode: (await stat(file)).mode & 0o777, sha256: createHash("sha256").update(await readFile(file)).digest("hex") };
      }
      return { root, files, manifest: JSON.parse(await readFile(path.join(root, "package.json"))) };
    };
    const dist = await distribution(f.source), copy = await distribution(target);
    const inspect = () => inspectGitSource(dist, copy, ledger);
    const local = inspect();
    assert.equal(local.status, "observed");
    assert.equal(local.tracking_status, "observed");
    assert.equal(local.installation_status, "observed");
    const sourceOnly = { sourceRoot: f.source };
    const evidence = { verified: true, identity: FORGEWAY_REPOSITORY, revision: f.fixed,
      snapshot_sha256: ledger.source.snapshot_sha256, evidence_ref: "fixture:verified" };
    const verifySource = (binding, { signal }) => {
      assert.ok(Object.isFrozen(binding));
      assert.equal(signal.aborted, false);
      assert.deepEqual(binding, { source: f.source, snapshot_sha256: evidence.snapshot_sha256 });
      return evidence;
    };
    let writes = 0;
    const neverInvoke = () => { writes++; throw new Error("diagnosis must not execute"); };
    const host = { verifySource, acquireLease: neverInvoke, authorize: neverInvoke };
    const flags = { "source-root": [f.source], "installed-root": [target] };
    const doctor = (host, extra = {}) => maintenanceCommand("doctor", { ...flags, ...extra }, ["maintenance", "doctor"], { host });
    const trusted = await doctor(host);
    assert.equal(trusted.assessment.publisher, "verified");
    assert.equal(trusted.assessment.owner_binding, "not-requested");
    assert.equal(trusted.assessment.github_delivery, "not-requested");
    assert.equal(trusted.local_readback.maintenance.install.artifact_sha256, dist.files["scripts/install-skill.mjs"].sha256);
    assert.equal(trusted.subjects[0].source.status, "observed");
    assert.equal(trusted.subjects[0].source.evidence_ref, evidence.evidence_ref);
    assert.equal(trusted.local_readback.source.authentication, "observed");
    assert.equal(trusted.local_readback.maintenance.install.host_ports_present, true);
    assert.equal(trusted.local_readback.maintenance.install.entry, "installer-present");
    assert.equal(trusted.local_readback.maintenance.activate.host_ports_present, false);
    assert.equal(trusted.local_readback.maintenance["source-write"].entry, "git-checkout");
    assert.ok(!trusted.subjects[0].gaps.includes("source-unverified"));
    for (const gap of ["owner-unavailable", "loaded-unverified"]) assert.ok(trusted.subjects[0].gaps.includes(gap));
    assert.equal(trusted.execution.status, "blocked");
    assert.equal(trusted.authorizes_execution, false);
    assert.equal(trusted.subjects[0].installed.source_revision, f.fixed);
    assert.equal(trusted.local_readback.maintenance.owner_binding, undefined);
    const requests = new Set();
    const answer = binding => ({ ...binding, owners: [{ id: "fixture", binding: "fixture:owner", evidence_ref: "fixture:receipt", effects: [binding.effect] }] });
    const observeOwner = (binding, { signal }) => {
      assert.ok(Object.isFrozen(binding) && !signal.aborted);
      assert.match(binding.request_id, /^[a-f0-9-]{36}$/u);
      assert.ok(!requests.has(binding.request_id));
      requests.add(binding.request_id);
      assert.deepEqual(binding, { request_id: binding.request_id, effect: binding.effect, source: f.source, target,
        repository: FORGEWAY_REPOSITORY, revision: f.fixed, snapshot_sha256: evidence.snapshot_sha256 });
      return answer(binding);
    };
    const selected = { ...host, execute: neverInvoke, activateOnce: neverInvoke, ownerEffect: "install", observeOwner };
    for (const effect of ["source-write", "install", "activate"]) {
      const sdk = { ...selected, ownerEffect: effect };
      const report = effect === "install" ? await doctor(sdk) : await inspectLocalForgeway({ ...sourceOnly, installedRoot: target }, { host: sdk });
      assert.deepEqual(report.subjects[0].owners, answer({ effect }).owners);
      assert.equal(report.assessment.owner_binding, "verified");
      assert.deepEqual(report.local_readback.maintenance.owner_binding, { action: effect, status: "observed", owner: "fixture", evidence_ref: "fixture:receipt" });
      assert.equal(report.local_readback.maintenance.authorization, "not-requested");
      assert.deepEqual(report.execution, { status: "blocked", reason: "read-only-diagnosis" });
      assert.ok(!report.subjects[0].gaps.includes("owner-unavailable"));
      assert.equal(report.authorizes_execution, false);
    }
    assert.equal(requests.size, 3);
    const rejected = async overrides => {
      const report = await doctor({ ...selected, ...overrides });
      assert.deepEqual(report.subjects[0].owners, []);
      assert.equal(report.assessment.owner_binding, "unverified");
      assert.equal(report.local_readback.maintenance.owner_binding.status, "Not verified");
      assert.ok(report.subjects[0].gaps.includes(report.local_readback.maintenance.owner_binding.reason === "owner-ambiguous" ? "owner-ambiguous" : "owner-unavailable"));
      return report.local_readback.maintenance.owner_binding.reason;
    };
    for (const key of ["request_id", "effect", "source", "target", "repository", "revision", "snapshot_sha256"])
      assert.equal(await rejected({ observeOwner: b => ({ ...answer(b), [key]: "wrong" }) }), "owner-binding-mismatch");
    await rejected({ observeOwner: undefined });
    await rejected({ ownerEffect: ["install"], observeOwner: neverInvoke });
    await rejected({ verifySource: () => null, observeOwner: neverInvoke });
    await rejected({ observeOwner: b => ({ ...b, owners: [] }) });
    assert.equal(await rejected({ observeOwner: b => ({ ...b, owners: answer(b).owners.concat(answer(b).owners) }) }), "owner-ambiguous");
    await rejected({ observeOwner: b => { const reply = answer(b); reply.owners[0].effects.push("activate"); return reply; } });
    await rejected({ observeOwner(b) { this.observeOwner = neverInvoke; return answer(b); } });
    await rejected({ observeOwner(b) { this.ownerEffect = "activate"; return answer(b); } });
    await rejected({ observeOwner(b) { this.verifySource = neverInvoke; return answer(b); } });
    assert.equal(await rejected({ observeOwner: () => new Promise(() => {}) }), "owner-reader-timeout");
    const receipt = path.join(target, ".forgeway-install.json");
    await assert.rejects(doctor({ ...selected, async observeOwner(b) {
      await writeFile(receipt, JSON.stringify(ledger) + " ");
      return answer(b);
    } }), /MAINTENANCE_LOCAL_DRIFT/);
    const old = structuredClone(ledger);
    old.source.declared_identity.commit_sha = f.before;
    await writeFile(receipt, JSON.stringify(old));
    await rejected({ observeOwner: neverInvoke });
    assert.equal(writes, 0);
    const stale = await doctor(host);
    assert.equal(stale.verification.installation.source_match, true);
    assert.equal(stale.local_readback.provenance.git.installation_status, "Not verified");
    assert.equal(stale.local_readback.maintenance.install.artifact_sha256, undefined);
    assert.equal(stale.subjects[0].installed.source_revision, undefined);
    assert.ok(stale.subjects[0].gaps.includes("installed-source-binding-unverified"));
    await writeFile(receipt, JSON.stringify(ledger));
    const declared = await inspectLocalForgeway({ ...sourceOnly, host });
    assert.equal(declared.subjects[0].source.status, "Declared");
    const inspectSource = verifySource => inspectLocalForgeway(sourceOnly, { host: { verifySource } });
    assert.equal((await inspectSource(verifySource)).subjects[0].source.status, "observed");
    await assert.rejects(inspectSource(() => {
      runGit(f.checkout, "update-ref", "refs/remotes/origin/main", f.before);
      return evidence;
    }), /MAINTENANCE_LOCAL_DRIFT/);
    runGit(f.checkout, "update-ref", "refs/remotes/origin/main", f.fixed);
    for (const bad of [{ verified: false }, { identity: "other" }, { revision: f.before },
      { snapshot_sha256: "0".repeat(64) }, { evidence_ref: " " }]) {
      const report = await inspectSource(() => ({ ...evidence, ...bad }));
      assert.equal(report.subjects[0].source.status, "Declared");
      assert.ok(report.subjects[0].gaps.includes("source-unverified"));
    }
    const switched = { verifySource() { this.verifySource = neverInvoke; return evidence; } };
    const changed = await inspectLocalForgeway(sourceOnly, { host: switched });
    assert.equal(changed.local_readback.provenance.publisher.reason, "source-verifier-changed");
    const failure = await inspectSource(() => { throw new Error("private details"); });
    assert.equal(failure.assessment.publisher, "unverified");
    assert.equal(failure.assessment.native_load, "not-requested");
    assert.equal(failure.local_readback.provenance.publisher.reason, "source-verifier-failed");
    assert.ok(!JSON.stringify(failure).includes("private details"));
    assert.equal(inspectGitSource(dist).installation_status, "Not verified");
    assert.equal(inspectGitSource(dist, copy, { ...ledger, schema_version: "forgeway-install/1" }).installation_status, "Not verified");
    runGit(f.checkout, "remote", "set-url", "origin", ssh.replace("idaibin", "other"));
    assert.equal(inspect().status, "Not verified");
    runGit(f.checkout, "remote", "set-url", "origin", ssh);
    ledger.source.declared_identity = { ...claim, package_path: "." };
    assert.equal(inspect().installation_status, "Not verified");
    ledger.source.declared_identity = { identity: ssh, revision: f.fixed, evidence_ref: "fixture" };
    assert.equal(inspect().installation_status, "observed");
    ledger.source.declared_identity = { ...claim, commit_sha: f.before };
    assert.equal(inspect().installation_status, "Not verified");
    ledger.source.declared_identity = claim;
    ledger.source.snapshot_sha256 = "0".repeat(64);
    assert.equal(inspect().installation_status, "Not verified");
    ledger.source.snapshot_sha256 = evidence.snapshot_sha256;
    runGit(f.checkout, "update-ref", "refs/remotes/origin/main", f.before);
    assert.equal(inspect().tracking_status, "Not verified");
    runGit(f.checkout, "update-ref", "refs/remotes/origin/main", f.fixed);
    const name = "scripts/install-skill.mjs";
    dist.files[name].mode ^= 0o100;
    assert.equal(inspect().status, "Not verified");
    dist.files[name].mode ^= 0o100;
    dist.files[name].sha256 = "0".repeat(64);
    assert.equal(inspect().status, "Not verified");
    delete dist.files[name];
    assert.equal(inspect().status, "Not verified");
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = async (url, options) => {
        assert.equal(url, "https://api.github.com/repos/idaibin/forgeway/git/ref/heads/main");
        assert.equal(options.redirect, "error");
        return Response.json({ ref: "refs/heads/main", object: { type: "commit", sha: f.fixed } });
      };
      assert.equal((await checkRemoteMain(local)).status, "observed");
      assert.equal(runGit(f.checkout, "tag", "--list"), "");
      const online = await doctor(null, { "check-remote": true, summary: true });
      assert.deepEqual(online.assessment, { github_delivery: "matched", publisher: "not-requested",
        owner_binding: "not-requested", native_load: "observer-absent" });
      assert.equal(online.status, "partial");
      assert.equal(online.execution.status, "blocked");
      assert.ok(online.gaps.includes("owner-unavailable") && online.gaps.includes("loaded-unverified"));
      // Even a distribution match cannot rescue a failed check or call a writer.
      const check = async host => (await doctor(host, { "check-remote": true })).assessment;
      for (const invalid of [{ verifySource: null }, { get verifySource() { throw new Error("private"); } },
        { verifySource: () => ({ ...evidence, revision: f.before }) }]) {
        const result = await check(Object.assign(invalid, { ownerEffect: "install", observeOwner: neverInvoke }));
        assert.deepEqual(result, { ...online.assessment, publisher: "unverified", owner_binding: "unverified" });
      }
      assert.equal(writes, 0);
      runGit(f.checkout, "update-ref", "refs/remotes/origin/main", f.before);
      assert.equal((await check()).github_delivery, "unverified");
      runGit(f.checkout, "update-ref", "refs/remotes/origin/main", f.fixed);
      await writeFile(receipt, JSON.stringify(old));
      assert.equal((await check()).github_delivery, "unverified");
      await writeFile(receipt, JSON.stringify(ledger));
      assert.equal((await check()).github_delivery, "matched");
      assert.equal(online.provenance.git.tracking_status, "observed");
      assert.equal(online.provenance.git.installation_status, "observed");
      assert.equal(online.provenance.remote.status, "observed");
      assert.equal(online.verification.installation.source_match, true);
      assert.equal(online.provenance.publisher.status, "Not verified");
      assert.equal(online.authorizes_execution, false);
      assert.ok(online.gaps.includes("source-unverified"));
      assert.equal((await checkRemoteMain({ ...local, revision: f.before })).reason, "remote-main-mismatch");
      globalThis.fetch = async () => Response.json({ ref: "refs/heads/main", object: { type: "commit", sha: f.before } });
      assert.equal((await check()).github_delivery, "unverified");
      globalThis.fetch = async () => { throw new Error("offline"); };
      assert.equal((await check()).github_delivery, "unverified");
      assert.equal((await checkRemoteMain(local)).status, "Not verified");
    } finally { globalThis.fetch = originalFetch; }
    await assert.rejects(inspectSource(async () => {
      await writeFile(path.join(f.source, "SKILL.md"), "changed during read");
      return evidence;
    }), /MAINTENANCE_LOCAL_DRIFT/);
  }
  async function unchanged(f, head = f.before) {
    assert.equal(runGit(f.checkout, "rev-parse", "HEAD"), head);
    assert.equal(await readFile(path.join(f.target, "SKILL.md"), "utf8"), "baseline\n");
    assert.equal(await readFile(path.join(f.target, "obsolete.md"), "utf8"), "retired managed file\n");
    assert.deepEqual(await readFile(path.join(f.target, ".forgeway-install.json")), f.ledger);
    assert.ok(!(await readdir(f.target)).some(name => /journal|\.lock$/u.test(name)));
  }
  async function updated(f, result) {
    assert.equal(result.status, "prepared");
    assert.equal(result.source_after, f.fixed);
    assert.equal(result.install.removed, 1);
    assert.equal(runGit(f.checkout, "rev-parse", "HEAD"), f.fixed);
    assert.equal(await readFile(path.join(f.target, "SKILL.md"), "utf8"), "pinned update\n");
    const lock = JSON.parse(await readFile(path.join(f.target, "package-lock.json")));
    assert.equal(lock.packages[""].name, "forgeway");
    assert.equal(lock.packages[""].version, "1.0.1");
    assert.ok(!(await readdir(f.target)).includes("obsolete.md"));
    const ledger = JSON.parse(await readFile(path.join(f.target, ".forgeway-install.json")));
    assert.equal(ledger.source.authentication, "host-verification-required");
    assert.equal(ledger.source.declared_identity.commit_sha, f.fixed);
    assert.equal(ledger.source.declared_identity.package_path, f.prefix);
    const receipt = JSON.parse(await readFile(path.join(f.backupDirectory, "receipt.json")));
    assert.equal(receipt.repository_root, f.checkout);
    assert.equal(receipt.source, f.source);
    assert.equal(receipt.package_path, f.prefix);
    assert.equal(receipt.phase, "verified-files");
    assert.equal(await readFile(path.join(f.backupDirectory, "source/repository-note.txt"), "utf8"), "repository-wide baseline\n");
    assert.equal(await readFile(path.join(f.backupDirectory, "installed/SKILL.md"), "utf8"), "baseline\n");
    runGit(f.checkout, "bundle", "verify", path.join(f.backupDirectory, "source.bundle"));
    assert.ok(!(await readdir(f.target)).some(name => /journal|\.lock$/u.test(name)));
  }
  for (const [name, nested, selectRoot] of [["nested-api", true, false], ["nested-repo-root", true, true], ["standalone-api", false, false]]) {
    const f = await fixture(name, { nested });
    await updated(f, await sync(f, selectRoot ? f.checkout : f.source));
  }
  const cliFixture = await fixture("nested-default-cli");
  // A remote tag must neither be fetched by branch sync nor become publisher proof.
  const releaseRef = "forgeway-" + cliFixture.fixed;
  runGit(cliFixture.remote, "tag", releaseRef, cliFixture.fixed);
  const cli = spawnSync(process.execPath, [path.join(cliFixture.source, "scripts/install-skill.mjs"), "--sync", "--target", cliFixture.target, "--backup-dir", cliFixture.backupDirectory], { encoding: "utf8", timeout: 20000 });
  assert.ifError(cli.error);
  assert.equal(cli.status, 0, cli.stderr);
  await updated(cliFixture, JSON.parse(cli.stdout));
  assert.equal(runGit(cliFixture.checkout, "tag", "--list", releaseRef), "");

  const dirty = await fixture("dirty-outside-package");
  await writeFile(path.join(dirty.checkout, "repository-note.txt"), "preserve local change\n");
  await assert.rejects(sync(dirty), /Source has local changes/);
  await unchanged(dirty);
  assert.equal(await readFile(path.join(dirty.backupDirectory, "source/repository-note.txt"), "utf8"), "preserve local change\n");

  const diverged = await fixture("diverged");
  await writeFile(path.join(diverged.checkout, "repository-note.txt"), "unique local commit\n");
  const localHead = commit(diverged.checkout);
  await assert.rejects(sync(diverged), /not a fast-forward/);
  await unchanged(diverged, localHead);

  const foreign = await fixture("foreign-remote");
  runGit(foreign.checkout, "remote", "set-url", "origin", root);
  await assert.rejects(sync(foreign), /remote does not match/);
  await unchanged(foreign);
  assert.ok(!(await readdir(foreign.dir)).includes("backup"));

  const wrongPackage = await fixture("wrong-package");
  const arbitrary = path.join(wrongPackage.checkout, "unrelated");
  await mkdir(arbitrary);
  await writeFile(path.join(arbitrary, "package.json"), JSON.stringify({ name: "forgeway", repository: wrongPackage.remote }));
  await assert.rejects(sync(wrongPackage, arbitrary), /Git root or its skills\/forgeway package/);
  await unchanged(wrongPackage);

  for (const [name, next, message] of [
    ["changed-name", async ({ manifest }) => { manifest.name = "other"; }, /Updated source ownership differs/],
    ["changed-repository", async ({ manifest }) => { manifest.repository.url = root; }, /Updated source ownership differs/],
    ["runtime-lock", async ({ remotePackage, manifest }) => {
      manifest.dependencies = { fixture: "1.0.0" }; manifest.files.push("package-lock.json");
      await writeFile(path.join(remotePackage, "package-lock.json"), JSON.stringify({ lockfileVersion: 3, packages: {} }));
    }, /Runtime dependencies require separate preparation/],
    ["outside-filter", async ({ remote }) => { await writeFile(path.join(remote, ".gitattributes"), "repository-note.txt filter=unreviewed\n"); }, /Git filter attributes require separate review/],
  ]) {
    const f = await fixture(name, { next });
    await assert.rejects(sync(f), message);
    await unchanged(f);
  }

  const environment = await fixture("environment");
  process.env.GIT_WORK_TREE = environment.checkout;
  try { await assert.rejects(sync(environment), /Git environment overrides/); }
  finally { delete process.env.GIT_WORK_TREE; }
  await unchanged(environment);
  const inside = await fixture("backup-in-repository");
  await assert.rejects(updateSkillFromGit(inside.source, inside.target, { backupDirectory: path.join(inside.checkout, "backup") }), /outside the source repository/);
  await unchanged(inside);
  await assert.rejects(updateSkillFromGit(inside.source, path.join(inside.checkout, "candidate"), { backupDirectory: inside.backupDirectory }), /Source and target overlap/);

  const untracked = await fixture("untracked-distribution", { next: async ({ manifest }) => { manifest.files.push("ignored.txt"); } });
  await writeFile(path.join(untracked.source, "ignored.txt"), "not in the pinned Git tree\n");
  await assert.rejects(sync(untracked), /Distribution differs from fixed Git source/);
  await unchanged(untracked, untracked.fixed);
  console.log("verified local nested/default --sync and standalone updates, pinned distribution, whole-repository backup, retirement, and dirty/diverged/identity/filter/runtime/env/overlap boundaries");
} finally {
  for (const key of Object.keys(process.env)) if (key.startsWith("GIT_")) delete process.env[key];
  Object.assign(process.env, inheritedGit);
  await rm(root, { recursive: true, force: true });
}
