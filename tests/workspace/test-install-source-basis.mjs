import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { installSkill } from "../../skills/forgeway/scripts/install-skill.mjs";

const root = mkdtempSync(path.join(realpathSync(tmpdir()), "forgeway-nested-source-"));
try {
  const repo = path.join(root, "repo");
  const source = path.join(repo, "skills", "forgeway");
  const installed = path.join(root, "installed");
  const live = path.join(installed, "SKILL.md");
  const previous = "# Package baseline\n";
  const decoy = "# Unrelated repository-root file\n";
  const candidate = "# Updated package\n";
  const git = (...args) => execFileSync("git", ["-C", repo, ...args], { stdio: "ignore" });
  mkdirSync(source, { recursive: true });
  mkdirSync(installed);
  writeFileSync(path.join(source, "package.json"), JSON.stringify({ name: "fixture-skill", files: ["SKILL.md"] }));
  writeFileSync(path.join(repo, "SKILL.md"), decoy);
  writeFileSync(path.join(source, "SKILL.md"), previous);
  git("init", "-q");
  git("add", ".");
  git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false", "commit", "-qm", "fixture baseline");
  writeFileSync(path.join(source, "SKILL.md"), candidate);
  writeFileSync(live, decoy);
  await assert.rejects(installSkill(source, installed, { updateFromHead: true, check: true }), /Installed file differs: SKILL.md/);
  assert.equal(readFileSync(live, "utf8"), decoy);
  writeFileSync(live, previous);
  await assert.rejects(installSkill(source, installed, { check: true }), /Installed file differs: SKILL.md/);
  assert.equal((await installSkill(source, installed, { updateFromHead: true, check: true })).replacements, 1);
  assert.equal(readFileSync(live, "utf8"), previous);
  assert.equal((await installSkill(source, installed, { updateFromHead: true })).updated, 1);
  assert.equal(readFileSync(live, "utf8"), candidate);
  assert.equal((await installSkill(source, installed, { check: true })).replacements, 0);
  console.log("verified package-relative legacy install adoption and refusal of an unrelated root blob");
} finally {
  rmSync(root, { recursive: true, force: true });
}
