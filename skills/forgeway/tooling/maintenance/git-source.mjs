import { execFileSync } from "node:child_process";
import { distributionSnapshot, normalizeGitUrl } from "../../scripts/install-skill.mjs";
import { digest } from "./common.mjs";

export const FORGEWAY_REPOSITORY = "https://github.com/idaibin/forgeway.git";
const PACKAGE = "skills/forgeway";
const commit = value => typeof value === "string" && /^[a-f0-9]{40}$/u.test(value);
const unverified = "Not verified";

function localReader(root) {
  const env = {
    PATH: process.env.PATH, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1",
    GIT_OPTIONAL_LOCKS: "0", GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "",
    GIT_NO_REPLACE_OBJECTS: "1", GIT_TERMINAL_PROMPT: "0"
  };
  return (args, input) => execFileSync("git", ["--no-pager", "-C", root,
    "-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", ...args], {
    env, input, stdio: ["pipe", "pipe", "ignore"], timeout: 5000, maxBuffer: 34 * 1024 * 1024
  });
}

// Compare snapshots with raw Git blobs, never checkout filters or a worktree diff.
// Enumerate the committed selection too, so a deleted member cannot disappear silently.
function matchesTree(git, revision, { files, manifest }) {
  const roots = ["package.json", "LICENSE", "LICENSE.md", ...manifest.files.map(name => name.replace(/\/$/u, ""))];
  const tree = git(["ls-tree", "--full-tree", "-rz", revision + ":" + PACKAGE]);
  const records = new TextDecoder("utf8", { fatal: true }).decode(tree).split("\0").filter(Boolean);
  const selected = [];
  for (const line of records) {
    const name = line.slice(line.indexOf("\t") + 1);
    if (!roots.some(root => name === root || name.startsWith(root + "/"))) continue;
    const [mode, type, oid] = line.slice(0, line.indexOf("\t")).split(" ");
    if (!Object.hasOwn(files, name) || type !== "blob" || !commit(oid) ||
        mode !== (files[name].mode & 0o100 ? "100755" : "100644")) return false;
    selected.push({ oid, name });
  }
  if (!Object.hasOwn(files, "package.json") || selected.length !== Object.keys(files).length) return false;
  const blobs = git(["cat-file", "--batch"], selected.map(entry => entry.oid + "\n").join(""));
  let offset = 0;
  for (const { oid, name } of selected) {
    const newline = blobs.indexOf(10, offset);
    if (newline < 0) return false;
    const [id, type, size] = blobs.toString("ascii", offset, newline).split(" ");
    const end = newline + 1 + Number(size);
    if (id !== oid || type !== "blob" || blobs[end] !== 10 ||
        digest(blobs.subarray(newline + 1, end)) !== files[name].sha256) return false;
    offset = end + 1;
  }
  return offset === blobs.length;
}

function matchesInstallation(source, installed, ledger, revision) {
  if (!installed || ledger?.schema_version !== "forgeway-install/2" || !ledger.files) return false;
  const claim = ledger.source?.declared_identity;
  if (!claim) return false;
  const declared = Object.hasOwn(claim, "repository")
    ? normalizeGitUrl(claim.repository) === FORGEWAY_REPOSITORY && claim.commit_sha === revision &&
      claim.package_path === PACKAGE && !("identity" in claim || "revision" in claim)
    : normalizeGitUrl(claim.identity) === FORGEWAY_REPOSITORY && claim.revision === revision &&
      typeof claim.evidence_ref === "string" && claim.evidence_ref.trim() &&
      !("commit_sha" in claim || "package_path" in claim);
  const snapshot = distributionSnapshot(source.files);
  return declared && snapshot === ledger.source.snapshot_sha256 && snapshot === distributionSnapshot(installed.files) &&
    Object.keys(source.files).length === Object.keys(ledger.files).length &&
    Object.entries(source.files).every(([name, file]) => ledger.files[name] === file.sha256);
}

export function inspectGitSource(source, installed, ledger) {
  const result = { status: unverified, revision: null, repository: null, package_path: null,
    tracking_revision: null, tracking_status: unverified, installation_status: unverified, reasons: [] };
  const gap = reason => { result.reasons.push(reason); return result; };
  if (!source) return gap("source-unavailable");
  const git = localReader(source.root);
  const value = args => git(args).toString().replace(/\n$/u, "");
  try {
    if (value(["rev-parse", "--show-prefix"]) !== PACKAGE + "/") return gap("package-path-mismatch");
    result.package_path = PACKAGE;
    const repo = source.manifest.repository;
    if (normalizeGitUrl(typeof repo === "string" ? repo : repo?.url) !== FORGEWAY_REPOSITORY ||
        normalizeGitUrl(value(["config", "--local", "--no-includes", "--get-all", "remote.origin.url"])) !== FORGEWAY_REPOSITORY ||
        normalizeGitUrl(value(["remote", "get-url", "--all", "origin"])) !== FORGEWAY_REPOSITORY) return gap("repository-mismatch");
    result.repository = FORGEWAY_REPOSITORY;
    const head = () => value(["rev-parse", "--verify", "HEAD^{commit}"]);
    const revision = head();
    if (!commit(revision) || !matchesTree(git, revision, source) || head() !== revision) return gap("source-tree-mismatch");
    result.revision = revision;
    result.status = "observed";
    try {
      const cached = value(["rev-parse", "--verify", "refs/remotes/origin/main^{commit}"]);
      if (commit(cached)) result.tracking_revision = cached;
      if (cached === revision) result.tracking_status = "observed";
      else gap("tracking-main-mismatch");
    } catch { gap("tracking-main-unavailable"); }
    if (matchesInstallation(source, installed, ledger, revision)) result.installation_status = "observed";
    else gap("installation-binding-unverified");
  } catch { gap("git-readback-unavailable"); }
  return result;
}

// Only explicitly requested online checks reach this function. No origin, git
// settings, credentials or local evidence are passed to the remote service.
export async function checkRemoteMain(gitSource) {
  const missing = reason => ({ status: unverified, revision: null, reason });
  if (gitSource?.status !== "observed" || gitSource.repository !== FORGEWAY_REPOSITORY ||
      !commit(gitSource.revision)) return missing("local-source-unverified");
  try {
    const response = await fetch("https://api.github.com/repos/idaibin/forgeway/git/ref/heads/main",
      { redirect: "error", signal: AbortSignal.timeout(8000), credentials: "omit" });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return missing("remote-main-unavailable");
    }
    const bytes = Buffer.alloc(16 * 1024);
    let length = 0;
    // Exiting a ReadableStream async iterator early cancels the response body.
    for await (const chunk of response.body) {
      if (length + chunk.length > bytes.length) return missing("remote-main-invalid");
      bytes.set(chunk, length);
      length += chunk.length;
    }
    const { ref, object } = JSON.parse(bytes.toString("utf8", 0, length));
    if (ref !== "refs/heads/main" || object?.type !== "commit" || !commit(object.sha)) return missing("remote-main-invalid");
    return object.sha === gitSource.revision ? { status: "observed", revision: object.sha }
      : { status: unverified, revision: object.sha, reason: "remote-main-mismatch" };
  } catch { return missing("remote-main-unavailable"); }
}
