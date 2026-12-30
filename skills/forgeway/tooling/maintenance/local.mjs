import { lstat, readdir, realpath, open } from "node:fs/promises";
import { constants } from "node:fs";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { validateUserConfig, emptyUserConfig } from "./config.mjs";
import { typedArtifactValidation } from "../artifact-validation.mjs";
import { buildPackageManifest } from "../delivery/package-manifest.mjs";
import { artifactRepositoryMap, artifactTaskScope } from "../context/index.mjs";
import { repositoryIdentity } from "../repository-identity.mjs";
import { inspectMaintenance } from "./inspect.mjs";
import { noSession, readCodexSession, validateSessionLog } from "./codex-session.mjs";
import { assert, digest, exactKeys, fail, hash, hasHostPorts, relative, text, VERSION } from "./common.mjs";
import { checkRemoteMain, inspectGitSource } from "./git-source.mjs";
import { verifiedSourceEvidence } from "./distribution.mjs";
import { distributionSnapshot, inspectRuntimeDependencies, normalizeGitUrl } from "../../scripts/install-skill.mjs";

const COLLECTOR = "forgeway-local-readback/1";
const MAX_FILES = 2048, MAX_BYTES = 32 * 1024 * 1024;
async function safePath(filename) {
  assert(!filename.split(/[\\/]/u).includes(".."), "MAINTENANCE_LOCAL_PATH_INVALID");
  const resolved = path.resolve(filename);
  for (let current = resolved;; current = path.dirname(current)) {
    const stat = await lstat(current);
    assert(!stat.isSymbolicLink(), "MAINTENANCE_LOCAL_SYMLINK");
    if (path.dirname(current) === current) break;
  }
  return resolved;
}
async function bytes(root, filename, budget) {
  assert(relative(filename), "MAINTENANCE_LOCAL_PATH_INVALID");
  const selected = await safePath(path.join(root, filename)), before = await lstat(selected);
  assert(before.isFile(), "MAINTENANCE_LOCAL_FILE_REQUIRED");
  // A FIFO swapped in after lstat must not block before fstat can reject it.
  const handle = await open(selected, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await handle.stat();
    assert(stat.isFile() && stat.size <= MAX_BYTES && budget.count++ < MAX_FILES && (budget.bytes += stat.size) <= MAX_BYTES, "MAINTENANCE_LOCAL_LIMIT");
    const same = (a, b) => a.dev === b.dev && a.ino === b.ino && a.mode === b.mode && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
    assert(same(before, stat) && await realpath(selected) === selected, "MAINTENANCE_LOCAL_DRIFT");
    const data = await handle.readFile();
    const after = await lstat(await safePath(selected));
    assert(data.length === stat.size && same(stat, await handle.stat()) && same(stat, after) && await realpath(selected) === selected, "MAINTENANCE_LOCAL_DRIFT");
    const changed = Math.max(stat.mtimeMs, stat.ctimeMs);
    budget.latest = Math.max(budget.latest ?? 0, changed);
    return { data, mode: stat.mode & 0o777, changed };
  } finally { await handle.close(); }
}
function excluded(root, filename, rules) {
  return rules.some(rule => {
    const bounded = rule.replace(/\/\*\*$/u, "").replace(/\/$/u, "");
    const candidate = path.isAbsolute(bounded) ? path.join(root, filename) : filename;
    return candidate === bounded || candidate.startsWith(bounded + path.sep);
  });
}
async function distribution(root, exclude = []) {
  root = await safePath(root);
  const permitted = filename => assert(!excluded(root, filename, exclude), "MAINTENANCE_LOCAL_EXCLUDED");
  permitted("package.json");
  const budget = { count: 0, bytes: 0 }, packageFile = await bytes(root, "package.json", budget);
  const manifest = JSON.parse(packageFile.data);
  assert(manifest.name === "forgeway" && Array.isArray(manifest.files), "MAINTENANCE_LOCAL_NOT_FORGEWAY");
  const files = new Map([["package.json", { sha256: digest(packageFile.data), mode: packageFile.mode }]]);
  const visit = async filename => {
    filename = filename.replace(/\/$/u, "");
    permitted(filename);
    assert(relative(filename) && !filename.split("/").some(part => part.startsWith(".")), "MAINTENANCE_LOCAL_PATH_INVALID");
    if (files.has(filename)) return;
    const selected = await safePath(path.join(root, filename)), stat = await lstat(selected);
    if (stat.isDirectory()) {
      assert(budget.count++ < MAX_FILES, "MAINTENANCE_LOCAL_LIMIT");
      for (const name of await readdir(selected)) await visit(`${filename}/${name}`);
    } else {
      const read = await bytes(root, filename, budget); files.set(filename, { sha256: digest(read.data), mode: read.mode });
    }
  };
  for (const name of manifest.files) await visit(name);
  for (const name of ["LICENSE", "LICENSE.md"]) {
    try { await lstat(path.join(root, name)); await visit(name); } catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  const entries = [...files].sort(([a], [b]) => a.localeCompare(b));
  return { root, manifest, files: Object.fromEntries(entries), sha256: hash(entries), bytes_read: budget.bytes, latest: budget.latest };
}
function revision(root, version) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
  try { return execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { env: { ...env, GIT_OPTIONAL_LOCKS: "0" }, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim(); }
  catch { return `package:${version ?? "unknown"}`; }
}

const READ_TIMEOUT_MS = 2000;
const unverifiedLoad = reason => ({ status: "Not verified", reason });
const identifier = value => text(value) && value.trim() === value;

// Display only. No local usage signal feeds the native collector or its gaps.
function verification({ installed, source, loaded }, usage) {
  return {
    installation: installed ? {
      status: installed.status, files: Object.keys(installed.files).length,
      snapshot_sha256: installed.snapshot_sha256,
      source_match: source ? source.snapshot_sha256 === installed.snapshot_sha256 : null
    } : { status: "Not verified", reason: "installation-not-selected" },
    ...usage,
    native_load: loaded
  };
}

// Display only. Keep the strict diagnosis, five evidence layers and grants intact.
function assessment({ provenance, maintenance, installed, loaded }, verifier, bound) {
  const { git, remote, publisher } = provenance;
  const matched = bound && git.tracking_status === "observed" &&
    remote.status === "observed" && remote.revision === git.revision;
  const optional = fact => !fact ? "not-requested" : fact.status === "observed" ? "verified" : "unverified";
  return {
    github_delivery: !installed || remote.reason === "not-requested" ? "not-requested"
      : matched ? "matched" : "unverified",
    publisher: optional(verifier && publisher),
    owner_binding: optional(maintenance.owner_binding),
    native_load: !installed ? "not-requested"
      : maintenance.native_observer === "absent" && loaded.reason === "loaded-reader-unavailable"
        ? "observer-absent" : optional(loaded)
  };
}

function maintenanceRoutes(host, git, source, installed) {
  const route = (effect, owner, entry) => {
    let connected = false;
    try { connected = hasHostPorts(host, effect) && typeof host.authorize === "function"; }
    catch { /* An unreadable port cannot indicate availability. */ }
    return { owner, entry, host_ports_present: connected };
  };
  return {
    "source-write": route("source-write", "repository", git.status === "observed" ? "git-checkout" : "Not verified"),
    install: route("install", "forgeway-installer", (source ?? installed)?.files["scripts/install-skill.mjs"] ? "installer-present" : "Not verified"),
    activate: route("activate", "native-host", "host-required"),
    authorization: "not-requested"
  };
}

// Bound both host reads. A synchronous callback can outlast the timer.
async function hostRead(read) {
  const controller = new AbortController();
  const deadline = performance.now() + READ_TIMEOUT_MS;
  let timer, reply;
  try {
    const expired = new Promise(resolve => { timer = setTimeout(() => { controller.abort(); resolve(); }, READ_TIMEOUT_MS); });
    reply = await Promise.race([read({ signal: controller.signal }), expired]);
    if (controller.signal.aborted || performance.now() >= deadline) {
      controller.abort();
      return { error: "timeout" };
    }
  } catch { return { error: controller.signal.aborted ? "timeout" : "failed" }; }
  finally { clearTimeout(timer); }
  try {
    const fact = structuredClone(reply);
    return performance.now() >= deadline ? { error: "timeout" } : { fact };
  } catch { return { error: "invalid" }; }
}

// The host authenticates the publisher independently, using installer digests.
async function publisherEvidence(verifier, git, source) {
  const unknown = reason => ({ status: "Not verified", reason });
  if (!verifier) return unknown("source-verifier-unavailable");
  if (verifier.error) return unknown(verifier.error);
  if (git.status !== "observed") return unknown("source-binding-unverified");
  const { host, verifySource } = verifier;
  const snapshot = distributionSnapshot(source.files);
  try {
    if (verifySource !== host.verifySource) return unknown("source-verifier-changed");
    const binding = Object.freeze({ source: source.root, snapshot_sha256: snapshot });
    const { fact, error } = await hostRead(options => verifySource.call(host, binding, options));
    if (error) return unknown("source-verifier-" + error);
    if (!verifiedSourceEvidence(fact, snapshot) || normalizeGitUrl(fact.identity) !== git.repository ||
        fact.revision !== git.revision) return unknown("source-evidence-mismatch");
    return { status: "observed", evidence_ref: fact.evidence_ref, snapshot_sha256: snapshot };
  } catch { return unknown("source-verifier-failed"); }
}

function bindOwnerReader(host) {
  let effect;
  try {
    effect = host?.ownerEffect;
    if (effect === undefined) return;
    if (!["source-write", "install", "activate"].includes(effect)) return { effect: null, error: "owner-effect-invalid" };
    const observeOwner = host.observeOwner;
    return typeof observeOwner === "function" ? { host, effect, observeOwner } : { effect, error: "owner-reader-unavailable" };
  } catch { return { effect: effect ?? null, error: "owner-reader-failed" }; }
}

function ownerReaderStable({ host, effect, observeOwner }) {
  try { return host.ownerEffect === effect && host.observeOwner === observeOwner; }
  catch { return false; }
}

async function ownerEvidence(reader, git, publisher, source, installed) {
  if (reader.error) return { error: reader.error };
  if (publisher.status !== "observed" || git.installation_status !== "observed" || source.sha256 !== installed.sha256)
    return { error: "owner-source-binding-unverified" };
  if (!ownerReaderStable(reader)) return { error: "owner-reader-changed" };
  const { host, effect, observeOwner } = reader;
  const binding = Object.freeze({ request_id: randomUUID(), effect, source: source.root, target: installed.root,
    repository: git.repository, revision: git.revision, snapshot_sha256: publisher.snapshot_sha256 });
  const { fact, error } = await hostRead(options => observeOwner.call(host, binding, options));
  if (error) return { error: "owner-reader-" + error };
  try {
    exactKeys(fact, [...Object.keys(binding), "owners"]);
    if (!Object.entries(binding).every(([key, value]) => fact[key] === value)) return { error: "owner-binding-mismatch" };
    if (!Array.isArray(fact.owners) || !fact.owners.length) return { error: "owner-unavailable" };
    if (fact.owners.length !== 1) return { error: "owner-ambiguous" };
    const [owner] = fact.owners;
    exactKeys(owner, ["id", "binding", "effects", "evidence_ref"]);
    if (![owner.id, owner.binding, owner.evidence_ref].every(identifier) ||
        !Array.isArray(owner.effects) || owner.effects.length !== 1 || owner.effects[0] !== effect)
      return { error: "owner-evidence-invalid" };
    return { owner };
  } catch { return { error: "owner-evidence-invalid" }; }
}

// Both SDK entry points bind the ports before their first asynchronous read.
// Keep live identity checks separate from the captured call target.
export function bindLocalInspector(observer, host) {
  const sessionId = process.env.CODEX_THREAD_ID;
  const reader = bindOwnerReader(host);
  let port, verifier;
  try {
    const verifySource = host?.verifySource;
    if (typeof verifySource === "function") verifier = { host, verifySource };
    else if (verifySource !== undefined) verifier = { error: "source-verifier-invalid" };
  } catch { verifier = { error: "source-verifier-failed" }; }
  if (observer) {
    try {
      const { id, session_id, observeLoaded } = observer;
      if (identifier(id) && identifier(session_id) && typeof observeLoaded === "function")
        port = { observer, id, session_id, observeLoaded };
      else port = { error: "loaded-reader-unavailable" };
    } catch { port = { error: "loaded-reader-failed" }; }
  }
  return options => inspectBoundInstallation(options, { port, sessionId, host, verifier, reader });
}

function portError(port) {
  if (port.error) return port.error;
  try {
    if (port.observer.id !== port.id || port.observer.observeLoaded !== port.observeLoaded) return "loaded-evidence-binding-mismatch";
    if (port.observer.session_id !== port.session_id) return "loaded-session-mismatch";
  } catch { return "loaded-reader-failed"; }
}

// Only the native host can supply the current session and independently read
// its loaded bytes. Never give the observer the digest we expect it to report.
async function readLoaded({ observer, id, session_id, observeLoaded }, installed, subjectId) {
  const binding = Object.freeze({ request_id: randomUUID(), subject_id: subjectId, target: installed.root });
  const { fact, error } = await hostRead(options => observeLoaded.call(observer, binding, options));
  if (error) return unverifiedLoad(error === "invalid" ? "loaded-evidence-invalid" : "loaded-reader-" + error);
  try {
    exactKeys(fact, ["request_id", "subject_id", "target", "collector", "session_id", "snapshot_sha256", "evidence_ref"]);
    if (!identifier(fact.evidence_ref) || typeof fact.snapshot_sha256 !== "string" || !/^[a-f0-9]{64}$/u.test(fact.snapshot_sha256)) return unverifiedLoad("loaded-evidence-invalid");
    if (fact.request_id !== binding.request_id || fact.subject_id !== subjectId || fact.collector !== id) return unverifiedLoad("loaded-evidence-binding-mismatch");
    if (fact.session_id !== session_id) return unverifiedLoad("loaded-session-mismatch");
    if (fact.target !== installed.root) return unverifiedLoad("loaded-installation-identity-mismatch");
    if (fact.snapshot_sha256 !== installed.sha256) return unverifiedLoad("loaded-version-drift");
    return { status: "observed", collector: id, session_id, target: fact.target, snapshot_sha256: fact.snapshot_sha256, evidence_ref: fact.evidence_ref };
  } catch { return unverifiedLoad("loaded-evidence-invalid"); }
}

async function recheckInstallation(installed, ledger, exclude) {
  const current = await distribution(installed.root, exclude);
  const raw = await bytes(installed.root, ".forgeway-install.json", { count: 0, bytes: 0 });
  assert(current.sha256 === installed.sha256 && digest(raw.data) === ledger.ledger_sha256, "MAINTENANCE_LOCAL_DRIFT");
  return Math.max(current.latest, raw.changed);
}

async function installationLoad(port, installed, ledger, subjectId) {
  if (!installed) return unverifiedLoad("loaded-installation-required");
  if (ledger.status !== "observed-matching-ledger") return unverifiedLoad("loaded-ledger-unverified");
  if (!port) return unverifiedLoad("loaded-reader-unavailable");
  const changed = portError(port);
  if (changed) return unverifiedLoad(changed);
  return readLoaded(port, installed, subjectId);
}

// Roots select read scope only. No CLI option or package JSON authenticates the
// publisher, registers a writer, or grants install/activation authority.
export async function inspectLocalForgeway(options = {}, { loadObserver, host } = {}) {
  return bindLocalInspector(options.installedRoot ? loadObserver : null, host)(options);
}

async function inspectBoundInstallation({ sourceRoot, installedRoot, entryPath, config, configSha256, sessionLog, checkRemote }, { port, sessionId, host, verifier, reader }) {
  assert(sourceRoot || installedRoot, "MAINTENANCE_LOCAL_ROOT_REQUIRED");
  assert(checkRemote === undefined || (checkRemote === true && sourceRoot), "MAINTENANCE_INPUT_INVALID");
  if (sessionLog !== undefined) validateSessionLog(sessionLog, installedRoot);
  config = validateUserConfig(config ?? emptyUserConfig());
  const source = sourceRoot ? await distribution(sourceRoot, config.exclude) : null;
  const installed = installedRoot ? await distribution(installedRoot, config.exclude) : null;
  const readback = { source: source ? { status: "observed", root: source.root, files: source.files, snapshot_sha256: source.sha256, authentication: "Not verified" } : null, installed: null, dependencies: { status: "Not verified" }, invocation: { status: "Not verified" } };
  let ledgerMatches = false, ledger, since;
  let usage = noSession("session-not-selected");
  if (installed) {
    try {
      assert(!excluded(installed.root, ".forgeway-install.json", config.exclude), "MAINTENANCE_LOCAL_EXCLUDED");
      const raw = await bytes(installed.root, ".forgeway-install.json", { count: 0, bytes: 0 });
      since = Math.max(installed.latest, raw.changed);
      ledger = JSON.parse(raw.data);
      assert(["forgeway-install/1", "forgeway-install/2"].includes(ledger.schema_version) && ledger.files && typeof ledger.files === "object", "MAINTENANCE_LOCAL_LEDGER_INVALID");
      ledgerMatches = Object.keys(installed.files).every(filename => ledger.files[filename] === installed.files[filename].sha256) && Object.keys(ledger.files).every(filename => installed.files[filename] && ledger.files[filename] === installed.files[filename].sha256);
      readback.installed = { status: ledgerMatches ? "observed-matching-ledger" : "observed-drift", root: installed.root, snapshot_sha256: installed.sha256, ledger_sha256: digest(raw.data), files: installed.files };
    } catch { readback.installed = { status: "observed-ledger-unverified", root: installed.root, snapshot_sha256: installed.sha256, files: installed.files }; }
    if (sessionLog) {
      if (!ledgerMatches) usage = noSession("session-ledger-unverified");
      else if (config.exclude.length) usage = noSession("session-exclusions-present");
      else {
        usage = await readCodexSession(sessionLog, sessionId, installed, since, bytes);
        assert(await recheckInstallation(installed, readback.installed, config.exclude) === since, "MAINTENANCE_LOCAL_DRIFT");
      }
    }
    // Never inspect private dependency subtrees indirectly through npm.
    if (!config.exclude.length && Object.hasOwn(installed.files, "package-lock.json")) {
      readback.dependencies = await inspectRuntimeDependencies(installed.root);
    }
    if (entryPath) {
      try {
        const actual = await realpath(entryPath);
        if (actual === path.join(installed.root, "tooling/forgeway.mjs")) readback.invocation = { status: "observed", entry: actual, sha256: installed.files["tooling/forgeway.mjs"].sha256 };
      } catch { /* No guessed invocation binding. */ }
    }
  }
  const git = config.exclude.length ? { status: "Not verified", reasons: ["exclusions-present"] }
    : inspectGitSource(source, installed, ledgerMatches ? ledger : null);
  const bound = git.installation_status === "observed" && source.sha256 === installed.sha256;
  const remote = checkRemote ? await checkRemoteMain(git) : { status: "Not verified", reason: "not-requested" };
  let publisher = await publisherEvidence(verifier, git, source);
  readback.maintenance = maintenanceRoutes(host, git, source, installed);
  const collector = { id: COLLECTOR, collect: async subject => {
    const observed = (identity, sha256) => ({ identity, sha256, collector: COLLECTOR, scope: [subject.id], evidence_ref: `local-readback:${sha256}` });
    const installedIdentity = installed && `local-install:${hash(installed.root)}`;
    let loaded = await installationLoad(port, installed, readback.installed, subject.id);
    const result = reader && await ownerEvidence(reader, git, publisher, source, installed);
    // A late reply must still describe the selected distribution and session.
    const checkSource = source && (checkRemote || verifier || port);
    if (checkSource) {
      const current = await distribution(source.root, config.exclude);
      assert(current.sha256 === source.sha256, "MAINTENANCE_LOCAL_DRIFT");
      if (!config.exclude.length) {
        const after = inspectGitSource(current, installed, ledgerMatches ? ledger : null);
        assert(hash(after) === hash(git), "MAINTENANCE_LOCAL_DRIFT");
      }
    }
    if (ledgerMatches && (checkSource || port)) await recheckInstallation(installed, readback.installed, config.exclude);
    if (publisher.status === "observed") {
      let stable = false;
      try { stable = verifier.verifySource === host.verifySource; } catch { /* Host was disconnected. */ }
      if (!stable) publisher = { status: "Not verified", reason: "source-verifier-changed" };
    }
    const stale = port && portError(port);
    if (stale && loaded.status === "observed") loaded = unverifiedLoad(stale);
    // The observer is independent of the activation writer and of its receipt.
    readback.maintenance.native_observer = !port ? "absent" : stale ? "unavailable" : "connected";
    readback.provenance = { git, remote, publisher };
    if (source) readback.source.authentication = publisher.status;
    readback.loaded = loaded;
    const trusted = publisher.status === "observed";
    const owners = [];
    if (reader) {
      const action = reader.effect;
      const reason = result.error || (!trusted ? "owner-source-binding-unverified" : !ownerReaderStable(reader) && "owner-reader-changed");
      if (reason) readback.maintenance.owner_binding = { action, status: "Not verified", reason };
      else {
        owners.push(result.owner);
        readback.maintenance.owner_binding = { action, status: "observed", owner: result.owner.id, evidence_ref: result.owner.evidence_ref };
      }
    }
    const sourceFact = source ? {
      ...observed(trusted ? git.repository : `local-source:${hash(source.root)}`, source.sha256),
      revision: git.revision ?? revision(source.root, source.manifest.version), trusted,
      ...(trusted ? { evidence_ref: publisher.evidence_ref } : { limitations: ["Publisher/source authority has not been authenticated"] })
    } : undefined;
    const installer = bound && installed.files["scripts/install-skill.mjs"];
    if (installer) readback.maintenance.install.artifact_sha256 = installer.sha256;
    return {
      ...(sourceFact ? { source: sourceFact } : {}),
      ...(installed ? { installed: { ...observed(installedIdentity, installed.sha256), ...(bound ? { source_identity: sourceFact.identity, source_revision: sourceFact.revision, source_sha256: sourceFact.sha256 } : {}), limitations: [ledgerMatches ? "Actual bytes match local ledger; ledger is not publisher proof" : "Local install ledger differs or is unavailable"] } } : {}),
      ...(readback.dependencies.status === "observed-lock-inventory-match" ? { dependencies: observed(`local-lock:${hash(installed.root)}`, installed.files["package-lock.json"].sha256) } : {}),
      ...(readback.invocation.status === "observed" ? { invocation: { ...observed(readback.invocation.entry, installed.sha256), installed_identity: installedIdentity } } : {}),
      ...(loaded.status === "observed" ? { loaded: {
        ...observed(`host-load:${hash([loaded.collector, loaded.session_id, installedIdentity])}`, loaded.snapshot_sha256),
        installed_identity: installedIdentity, session_id: loaded.session_id, evidence_ref: loaded.evidence_ref
      } } : {}),
      owners, ...(result?.error === "owner-ambiguous" ? { owner_ambiguous: true } : {}),
      limitations: ["Read-only collector. No execution grant.", readback.maintenance.owner_binding?.reason, publisher.reason, loaded.reason].filter(Boolean)
    };
  } };
  const diagnosis = await inspectMaintenance({ schema_version: VERSION, operation: "diagnose", problem: "Inspect explicitly selected local Forgeway source/installation", scope: ["explicit-local-distribution"], subjects: [{ id: "forgeway", kind: "component", profile: "forgeway-distribution", name: "Forgeway" }] }, { collector, config, configSha256 });
  const reason = readback.maintenance.owner_binding?.status === "observed" ? "read-only-diagnosis" : "trusted-writer-not-connected";
  return { ...diagnosis, local_readback: readback, assessment: assessment(readback, verifier, bound),
    verification: verification(readback, usage), execution: { status: "blocked", reason } };
}

function captureHandoffInput(kind, value, code) {
  const validate = input => {
    const checked = typedArtifactValidation(kind, input);
    assert(!checked.schema_errors.length && !checked.semantic_errors.length, code);
  };
  validate(value); // Preserve original rejection before copying non-JSON input.
  let captured;
  try { captured = structuredClone(value); } catch { fail(code); }
  validate(captured); // Validation and later hashes must describe the same copy.
  return captured;
}

// Read-only handoff projection of an existing Task, not executable authority.
export async function previewLocalMaintenance({ task, project, sourceId, ...options }) {
  task = captureHandoffInput("task", task, "MAINTENANCE_TASK_INVALID");
  if (project !== undefined) {
    project = captureHandoffInput("project", project, "MAINTENANCE_PROJECT_INVALID");
    assert(["1.1", "1.2"].includes(project.schema_version), "MAINTENANCE_PROJECT_INVALID");
    assert(task.schema_version === project.schema_version, "MAINTENANCE_PROJECT_TASK_VERSION_REQUIRED");
  }
  if (["1.1", "1.2"].includes(task.schema_version) && project === undefined) fail("MAINTENANCE_PROJECT_REQUIRED", `Task ${task.schema_version} requires an explicit current Project ${task.schema_version} repository/component mapping; no mapping is inferred from the source path`);
  assert(sourceId || options.sourceRoot, "MAINTENANCE_LOCAL_ROOT_REQUIRED");
  // The existing Package builder snapshots the full selected checkout. Do not
  // silently bypass a private exclusion while constructing that input.
  assert(!(options.config?.exclude?.length), "MAINTENANCE_LOCAL_PLAN_EXCLUSIONS_REQUIRE_HOST");
  let diagnosis, root, skill = null;
  if (sourceId) {
    const config = validateUserConfig(options.config ?? emptyUserConfig());
    const source = config.sources.find(item => item.id === sourceId);
    assert(source?.profile === "skills-package" && ["self-owned", "adopted"].includes(source.ownership), "MAINTENANCE_SKILL_PLAN_SOURCE_REQUIRED");
    assert(!options.sourceRoot && !options.installedRoot && source.metadata_path === "SKILL.md", "MAINTENANCE_SKILL_PLAN_ROOT_REQUIRED");
    const { createMetadataCollector } = await import("./profiles.mjs");
    diagnosis = await inspectMaintenance({ schema_version: VERSION, operation: "inspect", problem: "Preview explicitly selected Skill Task", scope: [sourceId], subjects: [{ id: sourceId, name: sourceId, kind: "component", profile: "skills-package", source_id: sourceId }] }, { collector: createMetadataCollector(config), config, configSha256: options.configSha256 });
    skill = diagnosis.subjects[0].metadata;
    assert(skill.status === "observed", "MAINTENANCE_SKILL_METADATA_UNVERIFIED");
    root = skill.root;
  } else {
    diagnosis = await inspectLocalForgeway(options);
    root = diagnosis.local_readback.source.root;
  }
  const input = buildPackageManifest({ root, read_only: true });
  if (skill) {
    assert(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(input.basis.head_sha ?? ""), "MAINTENANCE_SKILL_PLAN_GIT_REQUIRED");
    assert(Object.entries(skill.files).every(([filename, sha256]) => input.files.find(file => file.path === filename)?.sha256 === sha256), "MAINTENANCE_LOCAL_DRIFT");
  } else assert(diagnosis.subjects[0].source.revision === input.basis.head_sha && Object.entries(diagnosis.local_readback.source.files).every(([filename, observed]) => {
    const captured = input.files.find(file => file.path === filename);
    return captured?.sha256 === observed.sha256 && captured.mode === ((observed.mode & 0o111) ? "100755" : "100644");
  }), "MAINTENANCE_LOCAL_DRIFT");
  const basis = Array.isArray(task.basis) ? task.basis : [{ repository_id: input.repository_id, commit_sha: task.basis.commit_sha }];
  if (project) assert(basis.length === 1, "MAINTENANCE_ONE_REPOSITORY_REQUIRED");
  assert(basis.length === 1 && basis[0].commit_sha === input.basis.head_sha, "MAINTENANCE_BASIS_MISMATCH");
  let projectScope = null, packagePath = null;
  if (project) {
    const artifacts = [{ kind: "project", value: project }, { kind: "task", value: task }];
    const repositories = artifactRepositoryMap(artifacts);
    const matches = project.repositories.filter(row => repositories.get(row.id) === input.repository_id || repositoryIdentity({ remote: repositories.get(row.id) }) === input.repository_id);
    assert(matches.length <= 1, "MAINTENANCE_PROJECT_REPOSITORY_AMBIGUOUS");
    const repository = matches[0];
    assert(repository?.id === basis[0].repository_id, "MAINTENANCE_PROJECT_REPOSITORY_MISMATCH");
    assert(repository.basis.commit_sha === input.basis.head_sha, "MAINTENANCE_PROJECT_BASIS_MISMATCH");
    const refs = [...task.scope.include, ...task.scope.exclude, ...task.outputs, ...task.commands];
    const components = refs.map(ref => project.components.find(component => component.id === ref.component_id));
    assert(components.every(Boolean), "MAINTENANCE_PROJECT_COMPONENT_UNRESOLVED");
    assert(components.every(component => component.repository_id === repository.id), "MAINTENANCE_ONE_REPOSITORY_REQUIRED");
    if (task.schema_version === "1.2") {
      assert(new Set(components.map(component => component.id)).size === 1, "MAINTENANCE_ONE_COMPONENT_REQUIRED");
      const prefix = input.basis.source_root;
      assert(components[0].path === prefix, "MAINTENANCE_PROJECT_PACKAGE_ROOT_MISMATCH");
      packagePath = value => {
        assert(prefix === "." || value === prefix || value.startsWith(prefix + "/"), "MAINTENANCE_PROJECT_SCOPE_COORDINATES_REQUIRED");
        return prefix === "." ? value : value === prefix ? "." : value.slice(prefix.length + 1);
      };
    } else if (input.basis.source_root !== "." || !components.every(component => component.path === ".")) fail("MAINTENANCE_PROJECT_ROOT_COORDINATES_REQUIRED", "This read-only route requires repository-root Package and component paths '.'; nested coordinates need an owner-accepted path contract and affected-consumer validation");
    projectScope = artifactTaskScope(artifacts, repository.repository);
    for (const field of ["include", "exclude"]) assert(hash([...new Set(task.scope[field].map(ref => ref.path))].sort()) === hash(projectScope[field]), "MAINTENANCE_PROJECT_SCOPE_COORDINATES_REQUIRED");
  } else if (Array.isArray(task.basis)) assert(basis[0].repository_id === input.repository_id, "MAINTENANCE_TASK_REPOSITORY_MISMATCH");
  const paths = items => items.map(item => {
    if (typeof item === "string") return item;
    if (packagePath) return packagePath(item.path);
    if (projectScope) return item.path;
    assert(item.repository_id === basis[0].repository_id, "MAINTENANCE_ONE_REPOSITORY_REQUIRED");
    return item.path;
  });
  const include = paths(task.scope.include), exclude = paths(task.scope.exclude);
  const matches = (file, rule) => packagePath
    ? ["*", "**"].includes(rule) || (rule.endsWith("/**") ? file === rule.slice(0, -3) || file.startsWith(rule.slice(0, -3) + "/") : file === rule)
    : ["*", "**", "**/*"].includes(rule) ? true : file === rule || file.startsWith(rule.replace(/\/\*\*$/u, "") + "/");
  const selected = input.files.filter(file => include.some(rule => matches(file.path, rule)) && !exclude.some(rule => matches(file.path, rule)));
  if (skill || projectScope) assert(include.every(rule => selected.some(file => file.exists && matches(file.path, rule))), "MAINTENANCE_LOCAL_PLAN_SCOPE_UNOBSERVED");
  const body = { schema_version: VERSION, status: "proposed-host-handoff", authorizes_execution: false, task_id: task.id, selected_source_root: root, requested_effect: "source-write", task_sha256: hash(task), declared_owner: task.owner, declared_task_basis: task.basis, repository_binding: Array.isArray(task.basis) ? "observed-local-id" : "Not verified: legacy repository locator requires host resolution", source_authentication: "Not verified", diagnosis_sha256: diagnosis.snapshot_sha256, input_package_id: input.package_id, input_basis: input.basis, include, exclude, before: selected.map(file => ({ path: file.path, sha256: file.sha256, mode: file.mode })), expected_outputs: task.outputs, stop_conditions: task.stop_conditions, validation_commands: task.commands, dependencies: task.dependencies, required_host_steps: ["Authenticate this source and resolve its actual owner", "Recollect exact source/input/guidance before native Task continuation; SDK integrations create a fresh trusted planMaintenance", "Confirm current user/host permissions and sole writer; SDK integrations acquire a durable exclusive owner fence", "Execute through the actual source owner; record independent Result observations"], unavailable: ["Production source-owner bridge", "Native installation activation/loaded-session bridge"] };
  if (skill) {
    Object.assign(body, { source_profile: "skills-package", source_id: sourceId, installed: "Not verified", loaded: "Not verified" });
    body.required_host_steps[1] = "Recollect exact source/input/guidance before native Task continuation; this profile has no executable SDK plan";
    body.required_host_steps[2] = "Confirm current user/host permissions and sole writer";
    body.unavailable.push("Executable skills-package SDK profile");
  }
  if (projectScope) {
    Object.assign(body, { project_id: project.project_id, project_sha256: hash(project), repository_binding: "observed-project-mapping" });
    body.required_host_steps[1] = "Recollect exact Task/Project/source/guidance before native continuation; this read-only mapping does not enable an executable SDK plan";
    body.required_host_steps[2] = "Confirm current user/host permissions and sole writer";
    body.unavailable.push(`Executable Project/Task ${task.schema_version} mapping`);
  }
  if (packagePath) {
    body.expected_outputs = task.outputs.map(output => ({ ...output, path: packagePath(output.path) }));
    body.validation_commands = task.commands.map(command => ({ ...command, cwd: packagePath(command.cwd) }));
  }
  return { ...body, handoff_sha256: hash(body) };
}
