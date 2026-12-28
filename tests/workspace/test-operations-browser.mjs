import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const scripts = fileURLToPath(new URL("../../skills/forgeway/tooling/operations/browser/scripts/", import.meta.url));

function check(script, expectedExit, ...inputs) {
  const dir = mkdtempSync(join(tmpdir(), "forgeway-browser-"));
  try {
    const paths = inputs.map((input, index) => {
      const file = join(dir, index + ".json");
      writeFileSync(file, JSON.stringify(input));
      return file;
    });
    const result = spawnSync("python3", ["-B", join(scripts, script + ".py"), ...paths],
      { encoding: "utf8", timeout: 10000 });
    assert.ifError(result.error);
    assert.doesNotMatch(result.stderr, /Traceback/);
    assert.equal(result.status, expectedExit, result.stderr || result.stdout);
    return script.startsWith("validate-") ? result.stderr : JSON.parse(result.stdout);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("browser origin rules preserve IPv6 brackets and normalize only default ports", () => {
  const route = { surface: "codex-in-app-browser", target_match_order: ["exact-conversation", "exact-url"],
    skip_default_surface_probe: true, reuse_existing: true };
  const rule = { id: "local", priority: 1, route, match: { any: [{ origins: ["http://[::1]:5173", "https://[::1]:443", "http://localhost"] }] } };
  const config = { schema_version: "ops-browser-routes/v1", rules: [rule], fallback: "defaults" };
  const resolve = (url, exit = 0) => check("resolve-local-browser-route", exit, config,
    { schema_version: "ops-browser-route-request/v1", url });
  for (const url of ["http://[::1]:5173/home", "https://[::1]/", "http://localhost:80/path"]) {
    assert.equal(resolve(url).state, "matched", url);
  }
  assert.equal(resolve("http://[::1]:5174/home").state, "no-match");
  route.surface = [];
  assert.equal(resolve("http://localhost", 2).state, "invalid");
});

function workspace() {
  const browser = { browser_id: "current" };
  const profile = { ...browser, profile_id: "profile" };
  const account = { ...profile, account_session_id: "account" };
  const target = { ...account, target_fingerprint: "page" };
  return {
    schema_version: "local-browser-workspace-preflight/v1", browser_surface: "user-local-browser",
    selected_browser_id: browser.browser_id, browser_instances: [{ ...browser, available: true }],
    extension_connector: { ...browser, connector_id: "connector", connected: true },
    browser_profile: { ...profile, existing_user_profile: true }, account_session: { ...account, verified: true },
    target: { ...target, target_kind: "page", target_id_or_url: "https://example.test/" },
    tab: { ...target, tab_id: "t", native_group_id: "g" }, target_tab_state: "present",
    policy: { control_session: { enabled: false }, tab_grouping: { enabled: false } },
    capabilities: { stable_tab_identity: "available", tab_enumeration: "available", background_safe: "available" },
    observations: { target_tabs: ["t"] }
  };
}

test("workspace preflight accepts ID-only observations but stops on conflicting current tab metadata", () => {
  const record = workspace();
  const preflight = exit => check("preflight-local-browser-workspace", exit, record);
  for (const value of ["t", { tab_id: "t" }, record.tab]) {
    record.observations.target_tabs = [value];
    assert.equal(preflight(0).permitted_actions.claim_verified_tab, true);
  }
  for (const key of ["browser_id", "profile_id", "account_session_id", "target_fingerprint", "native_group_id"]) {
    record.observations.target_tabs = ["t", { ...record.tab, [key]: "other" }];
    const result = preflight(20);
    assert.equal(result.state, "capability-unavailable");
    assert.ok(!Object.values(result.permitted_actions).some(Boolean), key);
  }
  record.observations.target_tabs = [];
  assert.equal(preflight(20).permitted_actions.claim_verified_tab, false);
  for (const key of ["target_tab_state", "screen_session"]) {
    assert.equal(check("preflight-local-browser-workspace", 2, { ...workspace(), [key]: [] }).state, "invalid-input");
  }
});

function visualReview() {
  const viewport = { height: 720, width: 1280, zoom: 1 };
  const target = { state: "loaded", viewport };
  const fingerprint = "sha256:" + createHash("sha256").update(JSON.stringify(target)).digest("hex");
  const capture = { ...target, scroll: "top", captured_at: "now" };
  const base = { ...target, claim: "heading", limitation: "" };
  const source = { value: "heading", evidence_level: "source-extracted", evidence_ids: ["source"] };
  const finding = { severity: "P2", acceptance_id: "A", evidence_ids: ["runtime"], status: "open", summary: "misaligned" };
  return {
    schema_version: "frontend-visual-evidence/v1", task_id: "fixture", stage: "pass-1",
    selected_source: { ...target, identity: "spec", revision: "1",
      approval: { status: "approved", approved_by: "owner", approved_at: "now" },
      rights: { allowed_use: "test", redistribution: "not-allowed" }, use: ["heading"], ignore: ["body"], limitations: [] },
    required_runtime_matrix: [{ ...target, id: "desktop", target_fingerprint: fingerprint }],
    evidence: [
      { ...base, id: "source", level: "source-extracted", source: "spec" },
      { ...base, id: "runtime", level: "browser-computed", source: "page", categories: ["section_alignment"], review_pass: 1 }
    ],
    delta_table: [{ acceptance_id: "A", area: "heading", selected_source: source, target_contract: source,
      current_runtime: { value: "offset", evidence_level: "browser-computed", evidence_ids: ["runtime"] },
      priority: "P2", owner: "component", validation: "geometry" }],
    readiness: { status: "Ready", blockers: [] },
    implementation_mapping: [{ acceptance_id: "A", owner_file: "main", component: "heading", decision: "reuse",
      asset_or_data_owner: "component", rationale: "existing", verification_methods: ["geometry"] }],
    visual_reviews: [{ pass: 1, design_capture: { ...capture, artifact: "design" }, runtime_capture: { ...capture, artifact: "render" },
      same_viewport: true, same_state: true, comparison: { mode: "overlay", artifact: "overlay" },
      computed_checks: [{ category: "section_alignment", evidence_ids: ["runtime"] }], findings: [finding], verdict: "fail" }]
  };
}

test("visual findings with or without an ID must reference an actual delta", () => {
  const payload = visualReview();
  const finding = payload.visual_reviews[0].findings[0];
  for (const id of [undefined, "finding"]) {
    finding.id = id;
    finding.acceptance_id = "A";
    check("validate-frontend-visual-evidence", 0, payload);
    finding.acceptance_id = "missing";
    assert.match(check("validate-frontend-visual-evidence", 1, payload), /unknown acceptance_id/);
  }
});
