import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const source = readFileSync(new URL("../../skills/forgeway/tooling/maintenance/release.mjs", import.meta.url));
const { verifySignedRelease } = await import("data:text/javascript;base64," + source.toString("base64"));

test("release requires a pinned SSH signer and exact repository, snapshot, tag and HEAD", t => {
  const root = mkdtempSync(join(tmpdir(), "forgeway-release-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
  const sshKeygen = execFileSync("which", ["ssh-keygen"], { encoding: "utf8" }).trim();
  const env = { HOME: root, PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" };
  const run = (...args) => execFileSync(git, args, { cwd: root, env, encoding: "utf8" }).trim();
  function signer(name) {
    const file = join(root, name);
    const key = name === "publisher" ? ["-t", "rsa", "-b", "3072"] : ["-t", "ed25519"];
    execFileSync(sshKeygen, ["-q", ...key, "-C", name, "-N", "", "-f", file], { env });
    writeFileSync(file + ".allowed", 'fixture namespaces="git" ' + readFileSync(file + ".pub", "utf8"));
    return file + ".allowed";
  }
  const allowedSigners = signer("publisher");
  const wrong = signer("other");
  run("init", "-q", "--template=");
  run("config", "user.name", "Fixture");
  run("config", "user.email", "fixture@example.invalid");
  run("config", "gpg.format", "ssh");
  run("config", "user.signingkey", join(root, "publisher"));
  run("config", "gpg.ssh.allowedSignersFile", allowedSigners);
  run("commit", "--allow-empty", "-qm", "fixture");
  const revision = run("rev-parse", "HEAD");
  const repository = "https://example.invalid/project.git";
  const snapshot_sha256 = "a".repeat(64);
  const input = { root, repository, revision, snapshot_sha256, git, sshKeygen, allowedSigners };
  const verify = overrides => verifySignedRelease({ ...input, ...overrides });
  const name = "forgeway-" + revision;
  const ref = "refs/tags/" + name;
  const body = `Forgeway release v1\nrepository ${repository}\nsnapshot-sha256 ${snapshot_sha256}\n`;
  assert.throws(() => verify());
  run("tag", "-a", name, "-m", body);
  assert.throws(() => verify());
  run("tag", "-fs", name, "-m", body);
  const oid = run("rev-parse", ref);
  run("config", "gpg.ssh.program", "/usr/bin/false");
  assert.deepEqual(verify(), { verified: true, identity: repository, revision, snapshot_sha256, evidence_ref: "git-tag:" + oid });
  assert.throws(() => verify({ allowedSigners: wrong }));
  assert.throws(() => verify({ snapshot_sha256: "b".repeat(64) }));
  assert.throws(() => verify({ repository: repository + "/other" }));
  const broken = run("cat-file", "tag", oid).replace(/([A-Za-z0-9+/])([A-Za-z0-9+/]{6}={0,2}\n-----END SSH SIGNATURE-----)$/u,
    (_, ch, tail) => (ch === "A" ? "B" : "A") + tail);
  const brokenOid = execFileSync(git, ["hash-object", "-w", "-t", "tag", "--stdin"],
    { cwd: root, env, input: broken + "\n", encoding: "utf8" }).trim();
  run("update-ref", ref, brokenOid);
  assert.throws(() => verify());
  run("config", "--unset", "gpg.ssh.program");
  run("tag", "-s", "other", "-m", body);
  run("update-ref", ref, run("rev-parse", "refs/tags/other"));
  assert.throws(() => verify());
  run("tag", "-fs", name, "-m", body + "extra");
  assert.throws(() => verify());
  run("update-ref", ref, revision);
  assert.throws(() => verify());
  run("update-ref", ref, oid);
  run("commit", "--allow-empty", "-qm", "next");
  assert.throws(() => verify());
  run("tag", "-fs", name, "-m", body);
  run("checkout", "--detach", "-q", revision);
  assert.throws(() => verify());
});
