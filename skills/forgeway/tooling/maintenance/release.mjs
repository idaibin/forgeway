import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { isAbsolute } from "node:path";

// The host pins this module, both tools, the expected identity and the single-key trust file.
export function verifySignedRelease({ root, repository, revision, snapshot_sha256, allowedSigners, git, sshKeygen }) {
  const requireMatch = ok => { if (!ok) throw new Error("Forgeway release verification failed"); };
  requireMatch([root, git, sshKeygen, allowedSigners].every(isAbsolute) &&
    typeof repository === "string" && /^[!-~]+$/u.test(repository) &&
    typeof revision === "string" && /^[a-f0-9]{40}$/u.test(revision) &&
    typeof snapshot_sha256 === "string" && /^[a-f0-9]{64}$/u.test(snapshot_sha256));
  const env = {
    PATH: "/usr/bin:/bin", LC_ALL: "C", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1",
    GIT_OPTIONAL_LOCKS: "0", GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "",
    GIT_NO_REPLACE_OBJECTS: "1", GIT_TERMINAL_PROMPT: "0"
  };
  const run = (...args) => execFileSync(git, ["--no-pager", "-C", root,
    "-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "gpg.format=ssh",
    "-c", "gpg.ssh.program=" + sshKeygen, "-c", "gpg.ssh.allowedSignersFile=" + allowedSigners,
    "-c", "gpg.ssh.revocationFile=/dev/null", "-c", "gpg.minTrustLevel=fully", ...args],
  { env, timeout: 5000, killSignal: "SIGKILL", maxBuffer: 65536, stdio: ["ignore", "pipe", "ignore"] });

  const name = "forgeway-" + revision;
  function readBinding() {
    requireMatch(run("rev-parse", "--show-toplevel").toString() === realpathSync(root) + "\n");
    requireMatch(run("rev-parse", "--verify", "HEAD").toString() === revision + "\n");
    const oid = run("show-ref", "--verify", "--hash", "refs/tags/" + name).toString();
    requireMatch(/^[a-f0-9]{40}\n$/u.test(oid));
    return oid.slice(0, -1);
  }
  const oid = readBinding();
  requireMatch(run("cat-file", "-t", revision).toString() === "commit\n");
  const raw = run("cat-file", "tag", oid);
  requireMatch(createHash("sha1").update("tag " + raw.length + "\0").update(raw).digest("hex") === oid);
  const tag = raw.toString("latin1");
  const header = "object " + revision + "\ntype commit\ntag " + name + "\n";
  const body = "Forgeway release v1\nrepository " + repository + "\nsnapshot-sha256 " + snapshot_sha256 + "\n";
  const parts = tag.split("\n\n");
  requireMatch(parts.length === 2 && parts[0].startsWith(header) &&
    /^tagger [^\r\n\0]+ <[^<>\r\n\0]*> [0-9]+ [+-][0-9]{4}$/u.test(parts[0].slice(header.length)) &&
    parts[1].startsWith(body) &&
    /^-----BEGIN SSH SIGNATURE-----\n(?:[A-Za-z0-9+/=]+\n)+-----END SSH SIGNATURE-----\n$/u.test(parts[1].slice(body.length)));
  run("verify-tag", oid);
  requireMatch(readBinding() === oid);
  return { verified: true, identity: repository, revision, snapshot_sha256, evidence_ref: "git-tag:" + oid };
}
