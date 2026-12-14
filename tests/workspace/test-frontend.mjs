import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, symlinkSync, rmSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../../skills/forgeway/tooling/forgeway.mjs", import.meta.url));
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "frontend-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid",
    "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd });
  const put = (name, text) => {
    mkdirSync(dirname(join(cwd, name)), { recursive: true });
    writeFileSync(join(cwd, name), text);
  };
  const profile = apps => put("tests/forgeway.frontend.json", JSON.stringify({ sourceRoot: "..", apps }));
  git("init", "-q");
  put("src/card.vue", "<input/>");
  put("src/banner.js", "const autoplay = true");
  git("add", ".");
  git("commit", "-qm", "basis");
  function run(code, ...args) {
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT; // Exercise the standalone CLI, not a recursive test worker.
    const result = spawnSync(process.execPath, [cli, "frontend", ...args], { cwd, env, encoding: "utf8", timeout: 30000 });
    assert.equal(result.status, code, result.stderr + result.stdout.slice(0, 600));
    return JSON.parse(result.stdout || result.stderr);
  }
  return { cwd, git, put, profile, run };
}

test("generic catalog and clean scope, exact selection, invalid flags and read-only output", t => {
  const { run, cwd } = fixture(t);
  assert.equal(run(0, "plan").summary.templates, 0);
  const all = run(0, "plan", "--all");
  assert.equal(all.summary.counts["NOT RUN"], 145);
  assert.equal(run(0, "plan", "--id", "IOS-02,CAR-16").cases.length, 2);
  assert.ok(run(0, "plan", "--group", "KA").cases.every(c => c.id.startsWith("KA-")));
  for (const args of [["--group", "BAD"], ["--id", "CAR-1"], ["--all", "--changed"], ["--id", ""],
    ["--app", "missing"], ["--help", "--output", "leak"], ["--file", "../other"]]) run(2, "plan", ...args);
  assert.ok(!existsSync(join(cwd, "leak")));
  run(3, "test", "--all");
});

test("committed, staged, unstaged, removed and new files including spaces contribute to impact", t => {
  const { git, put, run, cwd } = fixture(t);
  put("src/session.js", "export const logout = 1");
  git("add", ".");
  git("commit", "-qm", "session");
  assert.ok(run(0, "plan", "--base", "HEAD^").cases.some(c => c.id === "AUTH-01"));
  renameSync(join(cwd, "src/banner.js"), join(cwd, "src/slides.js"));
  git("add", "-A");
  put("src/card.vue", "<label/>");
  put("src/my view.js", "const cache = 'keepAlive'");
  const plan = run(0, "plan", "--changed");
  assert.deepEqual(plan.basis.changed, ["src/banner.js", "src/card.vue", "src/my view.js", "src/slides.js"]);
  // An unmatched path conservatively expands coverage.
  put("unknown.xyz", "unclassified");
  assert.equal(run(0, "plan").selection[0].mode, "conservative");
  rmSync(join(cwd, "unknown.xyz"));
  for (const id of ["CAR-16", "KA-02", "IOS-03", "FORM-01"]) assert.ok(plan.cases.some(c => c.id === id));
  assert.ok(!run(0, "plan", "--file", "src/Form.vue").cases.some(c => c.id === "AUTH-01"));
  run(2, "plan", "--base", "bad-ref");
});

test("app-specific paths, common changes, notes and duplicate or escaping configuration", t => {
  const { profile, run } = fixture(t);
  const app = { paths: ["one/"], include: ["CAR-16"], notes: { "CAR-16": "passive" },
    always: ["LOCAL"], cases: [{ id: "LOCAL-01", title: "case", steps: "act", expect: "once", evidence: "态" }] };
  profile({ one: app, two: { paths: ["two/"] } });
  const single = run(0, "plan", "--file", "one/banner.js");
  assert.deepEqual(single.selection.map(s => s.app), ["one"]);
  assert.equal(single.cases.find(c => c.id === "CAR-16").note, "passive");
  assert.ok(single.cases.some(c => c.id === "LOCAL-01"));
  assert.ok(!single.cases.some(c => c.id === "FORM-01"));
  assert.equal(run(0, "plan", "--file", "shared/session.js").selection.length, 2);
  run(2, "plan", "--app", "two", "--id", "CAR-16");
  for (const bad of [{ include: ["INVALID"] }, { always: ["UNKNOWN"] }, { notes: { "ZZ-88": "unused" } },
    { cases: [single.cases[0]] }, { checks: [{ groups: ["COMP"], files: ["../outside.test.mjs"] }] }]) {
    profile({ one: bad });
    run(2, "plan", "--all");
  }
});

test("development, review and testing select and run the same changed checks across Git states", t => {
  const { git, profile, put, run } = fixture(t);
  const web = { paths: ["src/"], include: ["CAR-16", "IOS-03"], checks: [
    { groups: ["CAR"], files: ["slider.test.mjs"] },
    { groups: ["AUTH"], files: ["other.test.mjs"] }
  ] };
  profile({ web, admin: { paths: ["admin/"] } });
  put("tests/slider.test.mjs", 'import test from "node:test"; test("slide", () => {})');
  git("add", "tests");
  git("commit", "-qm", "register");
  assert.equal(run(3, "test").summary.templates, 0);
  put("src/banner.js", "const autoplay = false");
  const plan = run(0, "plan", "--changed");
  assert.deepEqual(plan.selection.map(s => s.app), ["web"]);
  for (const g of ["CAR", "COMP", "SPACE", "KA", "NAV", "IOS"]) assert.ok(plan.selection[0].groups.includes(g), g);
  assert.equal(plan.checks[0].status, "NOT RUN");
  git("add", "src/banner.js");
  const staged = run(0, "test");
  git("commit", "-qm", "slide");
  const review = run(0, "review", "--base", "HEAD^");
  for (const executed of [staged, review]) {
    assert.deepEqual(executed.cases, plan.cases);
    assert.deepEqual(executed.summary.native, { PASS: 1 });
    assert.equal(executed.summary.counts.PASS, 0);
  }
  profile({ web, admin: { paths: ["admin/"], always: ["FORM"] } });
  assert.deepEqual(run(0, "plan", "--base", "HEAD^").selection.map(s => s.app), ["web", "admin"]);
});

test("trusted native tests run only for matching groups, browser is gated and skips never pass", t => {
  const { put, cwd, profile, run } = fixture(t);
  const file = "local.test.mjs";
  profile({ web: { checks: [{ groups: ["FORM"], files: [file] }, { groups: ["COMP"], files: ["ui.test.mjs"], browser: true }] } });
  const body = 'import test from "node:test"; import fs from "node:fs"; test("check",()=>fs.writeFileSync("ran","yes"))';
  put("tests/" + file, body);
  put("tests/ui.test.mjs", body);
  run(0, "plan", "--group", "FORM");
  assert.equal(run(3, "review", "--group", "COMP").summary.native.BLOCKED, 1);
  assert.ok(!existsSync(join(cwd, "tests/ran")));
  const passed = run(0, "test", "--group", "FORM");
  assert.equal(passed.summary.native.PASS, 1);
  assert.equal(passed.summary.counts.PASS, 0);
  assert.ok(existsSync(join(cwd, "tests/ran")));
  assert.equal(run(0, "review", "--group", "COMP", "--browser").summary.native.PASS, 1);
  put("tests/" + file, body.replace('test("check"', 'test.skip("check"'));
  run(3, "test", "--group", "FORM");
  put("tests/" + file, 'throw Error("fixture failure")');
  assert.equal(run(1, "test", "--group", "FORM").summary.native.FAIL, 1);
  rmSync(join(cwd, "tests/" + file));
  run(3, "test", "--group", "FORM");
  symlinkSync(join(cwd, "src/banner.js"), join(cwd, "tests/" + file));
  run(3, "test", "--group", "FORM");
});

test("reports preserve the selected denominator, split variants and require evidence", t => {
  const { put, run } = fixture(t);
  const input = run(0, "plan", "--id", "CAR-16");
  const report = (code, results) => {
    put("run.json", JSON.stringify({ ...input, results }));
    return run(code, "report", "--input", "run.json");
  };
  const [row] = input.results;
  report(2, []);
  report(2, [row, row]);
  report(2, [{ ...row, status: "PASS" }]);
  report(2, [{ ...row, status: "BLOCKED" }]);
  const pass = { ...row, status: "PASS", actual: "once", evidence: ["fixture"] };
  report(0, [pass]);
  const result = report(3, [pass, { ...row, variant: "no action" }]);
  assert.equal(result.summary.instances, 2);
  assert.equal(result.summary.counts.PASS, 1);
  report(1, [{ ...pass, status: "FAIL" }]);
  report(3, [{ ...row, status: "BLOCKED", reason: "device missing" }]);
  input.cases.length = 0;
  report(2, []);
});
