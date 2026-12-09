import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRepositoryGraph, preflightGraphImportJsonl } from "../../skills/forgeway/tooling/repo-graph/index.mjs";

const cli = fileURLToPath(new URL("../../skills/forgeway/tooling/forgeway.mjs", import.meta.url));
const invoke = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", timeout: 15000 });

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), "forgeway-graph-boundaries-"));
  const stores = [];
  t.after(() => {
    for (const store of stores) store.close();
    rmSync(root, { recursive: true, force: true });
  });
  return {
    root,
    store() {
      const store = createRepositoryGraph();
      stores.push(store);
      return store;
    },
    write(relative, contents) {
      const filename = path.join(root, relative);
      mkdirSync(path.dirname(filename), { recursive: true });
      writeFileSync(filename, contents);
    },
    rename(from, to) {
      mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
      renameSync(path.join(root, from), path.join(root, to));
    }
  };
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  return value;
}
const json = (value) => JSON.stringify(canonical(value));
const hash = (value) => createHash("sha256").update(json(value)).digest("hex");
const decode = (contents) => contents.trim().split("\n").map((line) => JSON.parse(line).payload);

// Re-sign digests and references so malformed records fail semantic validation, not hashing.
function rewriteSnapshot(contents, mutate) {
  const records = decode(contents);
  mutate(records);
  const values = Object.fromEntries(["asset", "edge", "issue", "tombstone", "authority_claim", "authority_approval"].map((type) => [type, records.filter((record) => record.record_type === type).map((record) => record.value)]));
  const manifest = records.find((record) => record.record_type === "snapshot_manifest").value;
  manifest.snapshot_sha256 = hash({
    assets: values.asset.map(({ first_seen_scan_id, last_seen_scan_id, ...value }) => value),
    edges: values.edge.map(({ first_seen_scan_id, last_seen_scan_id, ...value }) => value),
    issues: values.issue.map(({ issue_id, scan_id, ...value }) => value),
    tombstones: values.tombstone.map(({ deleted_scan_id, ...value }) => value),
    authority_claims: values.authority_claim.map(({ scan_id, ...value }) => value),
    authority_approvals: values.authority_approval
  });
  manifest.refs = {
    scan_ids: [...new Set([
      ...values.asset.flatMap((value) => [value.first_seen_scan_id, value.last_seen_scan_id]),
      ...values.edge.flatMap((value) => [value.first_seen_scan_id, value.last_seen_scan_id]),
      ...values.issue.map((value) => value.scan_id),
      ...values.tombstone.map((value) => value.deleted_scan_id),
      ...values.authority_claim.map((value) => value.scan_id)
    ].filter(Boolean))].sort(),
    assets: values.asset.map((value) => value.asset_id).sort(),
    edges: values.edge.map((value) => value.edge_id).sort(),
    issues: values.issue.map((value) => value.issue_id).sort(),
    tombstones: values.tombstone.map((value) => value.asset_id).sort(),
    authority_claims: values.authority_claim.map((value) => value.claim_id).sort(),
    authority_approvals: values.authority_approval.map((value) => value.approval_id).sort()
  };
  manifest.record_counts = Object.fromEntries(Object.entries(values).map(([type, rows]) => [`${type}s`, rows.length]));
  const scan = records.find((record) => record.record_type === "scan" && record.value.scan_id === manifest.scan_id);
  scan.value.snapshot_sha256 = manifest.snapshot_sha256;
  return records.map((payload) => json({ schema_version: "repo-graph/1", payload, payload_sha256: hash(payload) })).join("\n") + "\n";
}

function sourceSnapshot(f) {
  f.write("a.ts", 'import "./b";\n');
  f.write("b.ts", "export const value = 1;\n");
  const source = f.store();
  const scan = source.scan({ root: f.root, repository_id: "source" });
  return { source, scan, contents: source.exportJsonl({ scan_id: scan.scan_id }) };
}

function databaseRows(store) {
  return Object.fromEntries(["scans", "scan_snapshots", "assets", "edges", "issues", "tombstones", "authority_claims", "authority_approvals"].map((table) => [table, store.db.prepare(`SELECT * FROM ${table} ORDER BY 1`).all()]));
}

test("static import edges ignore Markdown examples and fixture strings", (t) => {
  const f = fixture(t);
  f.write("README.md", ['```js', 'import "./doc-only.js";', '```'].join("\n"));
  f.write("src/present.ts", "export const value = 1;\n");
  f.write("src/side-effect.ts", "export {};\n");
  f.write("src/routes.ts", [
    'import {',
    '  value /* keep named binding */',
    '} from "./present";',
    'import "./side-effect";',
    'import type { Missing } from "./missing-type";',
  ].join("\n"));
  f.write("tests/fixture.test.mjs", [
    'import { value } from "../src/present.ts";',
    'const fixture = \'import "./fixture-only";\\n\';',
    'const escaped = "import \\"./escaped-only\\";";',
    'const template = \`import "./template-only";\`;',
    '// import "./line-comment-only";',
    '/* import "./block-comment-only"; */',
    'import /* import trivia */ "./missing-fixture-dependency";',
    'const late = import("./dynamic-only");',
  ].join("\n"));
  f.write("src/pages/home.astro", [
    '---', 'import { value } from "../present";', '---',
    '<p>Example: import "./markup-only";</p>',
    '<!-- <script>import "./commented-script-only";</script> -->',
    '<script>import "../side-effect";</script>',
  ].join("\n"));
  f.write("src/page.mdx", [
    'import { value } from "./present";',
    '```js', 'import "./mdx-example-only";', '```',
  ].join("\n"));
  const store = f.store();
  const scan = store.scan({ root: f.root, repository_id: "static-imports" });
  const rows = decode(store.exportJsonl({ scan_id: scan.scan_id }));
  const edges = rows.filter(({ record_type, value }) => record_type === "edge" && value.relation === "imports")
    .map(({ value }) => [value.source_path, value.qualifier.source, value.evidence_status]);
  assert.deepEqual(edges.sort(), [
    ["src/page.mdx", "./present", "source-resolved"],
    ["src/pages/home.astro", "../present", "source-resolved"],
    ["src/pages/home.astro", "../side-effect", "source-resolved"],
    ["src/routes.ts", "./missing-type", "unresolved"],
    ["src/routes.ts", "./present", "source-resolved"],
    ["src/routes.ts", "./side-effect", "source-resolved"],
    ["tests/fixture.test.mjs", "../src/present.ts", "source-resolved"],
    ["tests/fixture.test.mjs", "./missing-fixture-dependency", "unresolved"],
  ]);
  const issues = rows.filter(({ record_type, value }) => record_type === "issue" && value.issue_type === "UNRESOLVED_EDGE");
  assert.deepEqual(issues.map(({ value }) => value.detail.qualifier.source).sort(), ["./missing-fixture-dependency", "./missing-type"]);
  assert.ok(rows.some(({ record_type, value }) => record_type === "issue" && value.issue_type === "DYNAMIC_IMPORT_COVERAGE_UNKNOWN"));
});

test("static re-exports connect consumers to the original module through a barrel", (t) => {
  const f = fixture(t);
  f.write("implementation.mjs", "export const value = 1;\n");
  f.write("extra.mjs", "export const extra = 2;\n");
  f.write("barrel.mjs", [
    'import { value } from "./implementation.mjs";',
    'export { value as publicValue } from "./implementation.mjs";',
    'export * from "./extra.mjs";',
    'export * as unavailable from "./missing.mjs";',
    'export const example = \'export * from "./text-only.mjs";\';',
  ].join("\n"));
  f.write("consumer.mjs", 'import { publicValue } from "./barrel.mjs";\n');
  const store = f.store();
  const scan = store.scan({ root: f.root, repository_id: "re-exports" });
  assert.equal(scan.coverage.edges_resolved, 3);
  assert.equal(scan.coverage.edges_unresolved, 1);
  const { asset_id } = store.query({ scan_id: scan.scan_id, path: "implementation.mjs" })[0];
  const impact = store.impact(asset_id, { scan_id: scan.scan_id, direction: "inbound", depth: 2 });
  assert.deepEqual(impact.assets.map(({ path }) => path).sort(), ["barrel.mjs", "consumer.mjs", "implementation.mjs"]);
  const rows = decode(store.exportJsonl({ scan_id: scan.scan_id }));
  const imports = rows.filter(({ record_type, value }) => record_type === "edge" && value.relation === "imports");
  assert.deepEqual(imports.map(({ value }) => value.qualifier.source).sort(), ["./barrel.mjs", "./extra.mjs", "./implementation.mjs", "./missing.mjs"]);
  const warnings = rows.filter(({ record_type, value }) => record_type === "issue" && value.issue_type === "UNRESOLVED_EDGE");
  assert.deepEqual(warnings.map(({ value }) => value.detail.qualifier.source), ["./missing.mjs"]);
});

test("Vue Router retains literal routes after regular expressions and division", (t) => {
  const f = fixture(t);
  f.write("src/router.ts", [
    'import { createRouter } from "vue-router";',
    'const pattern = /["\']/; const escaped = /[\\/"\']+/gi;',
    'const rate = 24 / 3 / 2;',
    'const router = createRouter({ routes: [',
    '  { path: "/one", meta: { pattern: /[\'"/]/ }, children: [{ path: "detail" }] },',
    '  { path: "/two" },',
    '] });',
  ].join("\n"));
  const store = f.store();
  const { scan_id } = store.scan({ root: f.root, repository_id: "vue-regexp" });
  assert.deepEqual(store.query({ scan_id, kinds: ["route"] }).map(({ symbol }) => symbol).sort(), ["/one", "/one/detail", "/two"]);
});

test("Vue single-file components expose script dependencies and template renders", (t) => {
  const f = fixture(t);
  f.write("src/Shared.vue", "<template><div>Shared</div></template>");
  f.write("src/value.ts", "export const value = 1;");
  f.write("src/unused.vue", "<template><div>Unused</div></template>");
  f.write("src/External.vue", '<script src=./value.ts lang="ts"></script><template><span /></template>');
  f.write("src/views/Home.vue", [
    '<script lang="ts">import { value } from "../value";</script>',
    '<script setup lang="ts">',
    'import { default as SharedCard } from "../Shared.vue";',
    'import Unused from "../unused.vue";',
    'import "../missing";',
    'const lazy = () => import("../Shared.vue");',
    '</script>',
    '<template>',
    '  <template v-if="value"><shared-card /></template>',
    '  <!-- <Unused /> -->',
    '  <pre>import "../example-only";</pre>',
    '</template>',
  ].join("\n"));
  const store = f.store();
  const { scan_id } = store.scan({ root: f.root, repository_id: "vue-sfc" });
  const { assets, edges, issues } = store.snapshot({ scan_id });
  const home = assets.find((asset) => asset.path === "src/views/Home.vue" && asset.kind === "ui-component");
  assert.ok(home);
  const byId = new Map(assets.map((asset) => [asset.asset_id, asset]));
  assert.deepEqual(edges.filter((edge) => edge.source_path === home.path && edge.relation === "imports")
    .map((edge) => edge.qualifier.source).sort(), ["../Shared.vue", "../missing", "../unused.vue", "../value"]);
  assert.deepEqual(edges.filter((edge) => edge.from_asset_id === home.asset_id && edge.relation === "renders")
    .map((edge) => [byId.get(edge.to_asset_id).path, byId.get(edge.to_asset_id).kind]), [["src/Shared.vue", "ui-component"]]);
  const external = edges.find((edge) => edge.source_path === "src/External.vue" && edge.relation === "imports");
  assert.equal(byId.get(external?.to_asset_id)?.path, "src/value.ts");
  assert.deepEqual(issues.filter((issue) => issue.issue_type === "UNRESOLVED_EDGE").map((issue) => issue.detail.qualifier.source), ["../missing"]);
  assert.equal(issues.find((issue) => issue.path === home.path && issue.issue_type === "DYNAMIC_IMPORT_COVERAGE_UNKNOWN")?.detail.candidate_count, 1);
  assert.equal(store.validateGraph({ scan_id }).valid, true);
});

test("workflow queries retain manifests and exclude similarly named source files", (t) => {
  const f = fixture(t);
  for (const file of ["tooling/workflow-stage.mjs", "src/pipeline.ts", ".github/workflows/helper.js", "docs/workflow-guide.md"]) f.write(file, "export {};\n");
  f.write(".github/workflows/check.yml", "name: Check\n");
  f.write(".github/workflows/schema-check.yml", "name: Schema\n");
  f.write("ci/pipeline.yaml", "jobs: {}\n");
  f.write("ci/workflow-state.schema.json", "{}");
  for (const file of [".gitlab-ci.yml", ".gitlab-ci.yaml", "Jenkinsfile", "ci/Jenkinsfile"]) f.write(file, "pipeline: {}\n");
  f.write("docs/Jenkinsfile-notes.md", "# notes\n");
  const store = f.store();
  const { scan_id } = store.scan({ root: f.root, repository_id: "workflow-kinds" });
  assert.deepEqual(store.query({ scan_id, kinds: ["workflow"] }).map(({ path }) => path).sort(),
    [".github/workflows/check.yml", ".github/workflows/schema-check.yml", ".gitlab-ci.yaml", ".gitlab-ci.yml",
      "Jenkinsfile", "ci/Jenkinsfile", "ci/pipeline.yaml"]);
  assert.equal(store.query({ scan_id, path: "docs/Jenkinsfile-notes.md" })[0].kind, "artifact");
  assert.equal(store.query({ scan_id, path: "tooling/workflow-stage.mjs" })[0].kind, "artifact");
  assert.equal(store.query({ scan_id, path: "docs/workflow-guide.md" })[0].kind, "artifact");
  assert.equal(store.query({ scan_id, path: "ci/workflow-state.schema.json" })[0].kind, "contract");
});

test("static imports after quoted regular expressions resolve alias and extensionless targets", (t) => {
  const f = fixture(t);
  f.write("package.json", JSON.stringify({ imports: {
    "#ui": "./src/ui/index.ts", "#ui/*": "./src/ui/*", "#legacy/*": ["./src/missing/*", "./src/fallback/*"] } }));
  f.write("src/ui/index.ts", "export {};\n");
  f.write("src/ui/Chip.vue", "<template><div /></template>\n");
  f.write("src/fallback/Legacy.ts", "export {};\n");
  f.write("packages/app/package.json", JSON.stringify({ imports: { "#ui/*": "./local/*" } }));
  f.write("packages/app/local/Chip.ts", "export {};\n");
  f.write("packages/lib/package.json", JSON.stringify({ imports: { "#other": "./other.ts" } }));
  f.write("packages/isolated/package.json", JSON.stringify({ type: "module" }));
  f.write("card.ts", "export {};\n");
  f.write("packages/app/main.ts", 'import { chip } from "#ui/Chip";\n');
  f.write("packages/lib/main.ts", 'import { chip } from "#ui/Chip";\n');
  f.write("packages/isolated/main.ts", 'import { chip } from "#ui/Chip";\n');
  f.write("src/h.ts", 'import { card } from "~/card";\nimport { ui } from "#ui";\nimport { old } from "#legacy/Legacy";\nimport { chip } from "#ui/Chip";\nimport { gone } from "~/gone";\n');
  f.write("i.ts", 'import { card } from "~/card";\n');
  f.write("b.ts", "export const value = 1;\n");
  f.write("lib.mjs", "export const value = 1;\n");
  f.write("src/lib.ts", "export const value = 1;\n");
  f.write("a.ts", 'const quoted = /["\']/;\nimport { value } from "./b";\nexport { value } from "./b";\nclass UserDto {}\n');
  f.write("c.ts", 'const escaped = /[\\/"\']+/gi;\nimport { value } from "./b";\n');
  f.write("d.ts", "const rate = 24 / 3 / 2;\nimport { value } from \"./b\";\n");
  f.write("src/e.ts", 'import { value } from "@/lib";\n');
  f.write("src/f.ts", 'import { value } from "../lib";\n');
  f.write("g.ts", 'import { value } from "@/absent";\nimport { value } from "./absent.vue";\nimport { value } from "package-only";\n');
  const store = f.store();
  const { scan_id } = store.scan({ root: f.root, repository_id: "quoted-regex-imports", tilde_root: "." });
  const { assets, edges, issues } = store.snapshot({ scan_id });
  const imports = edges.filter((edge) => edge.relation === "imports")
    .map((edge) => [edge.source_path, edge.qualifier.source, edge.evidence_status]).sort();
  assert.deepEqual(imports, [
    ["a.ts", "./b", "source-resolved"],
    ["c.ts", "./b", "source-resolved"],
    ["d.ts", "./b", "source-resolved"],
    ["src/e.ts", "@/lib", "source-resolved"],
    ["src/f.ts", "../lib", "source-resolved"],
    ["i.ts", "~/card", "source-resolved"],
    ["packages/app/main.ts", "#ui/Chip", "source-resolved"],
    ["src/h.ts", "#legacy/Legacy", "source-resolved"],
    ["src/h.ts", "#ui", "source-resolved"],
    ["src/h.ts", "#ui/Chip", "source-resolved"],
    ["src/h.ts", "~/card", "source-resolved"],
    ["g.ts", "@/absent", "unresolved"],
    ["g.ts", "./absent.vue", "unresolved"],
    ["packages/lib/main.ts", "#ui/Chip", "unresolved"],
    ["packages/isolated/main.ts", "#ui/Chip", "unresolved"],
    ["src/h.ts", "~/gone", "unresolved"],
  ].sort());
  assert.deepEqual(issues.filter((issue) => issue.issue_type === "UNRESOLVED_EDGE").map((issue) => issue.detail.qualifier.source).sort(),
    ["./absent.vue", "@/absent", "#ui/Chip", "#ui/Chip", "~/gone"].sort());
  const importer = (name) => assets.find((asset) => asset.logical_key === `file:${name}`).asset_id;
  for (const [source, target] of [["packages/app/main.ts", "packages/app/local/Chip.ts"], ["src/h.ts", "src/ui/Chip.vue"],
    ["src/h.ts", "src/ui/index.ts"], ["src/h.ts", "src/fallback/Legacy.ts"], ["src/h.ts", "card.ts"], ["i.ts", "card.ts"]]) {
    assert.ok(edges.some((edge) => edge.relation === "imports" && edge.source_path === source &&
      edge.from_asset_id === importer(source) && edge.to_asset_id === importer(target) && edge.evidence_status === "source-resolved"), `${source} -> ${target}`);
  }
  assert.ok(assets.some((asset) => asset.path === "a.ts" && asset.kind === "dto" && asset.symbol === "UserDto"));
  const target = assets.find((asset) => asset.path === "b.ts" && asset.logical_key === "file:b.ts");
  assert.deepEqual(store.impact(target.asset_id, { scan_id, direction: "inbound", depth: 1 }).assets.map(({ path }) => path).sort(),
    ["a.ts", "b.ts", "c.ts", "d.ts"]);
  assert.equal(store.validateGraph({ scan_id }).valid, true);
});

test("Vue template tags follow hyphenated, aliased and aliased-path component imports", (t) => {
  const f = fixture(t);
  f.write("package.json", JSON.stringify({ imports: { "#ui/*": "./src/components/*" } }));
  for (const name of ["Button", "Option", "Row", "MyCard", "Card", "Chip"]) f.write(`src/components/${name}.vue`, "<template><div /></template>");
  f.write("src/views/Native.vue", [
    '<script setup>',
    'import Button from "../components/Button.vue";',
    'import Option from "../components/Option.vue";',
    "</script>",
    '<template><select><option value="a" /></select><button type="submit">Go</button></template>',
  ].join("\n"));
  f.write("src/views/Alias.vue", [
    '<script setup>',
    'import { default as TableLine } from "../components/Row";',
    'import MyCard from "@/components/MyCard";',
    'import Card from "~/components/Card";',
    'import StatusBadge from "#ui/Chip";',
    'import Chip from "#ui/Chip";',
    'import Badge from "@acme/ui";',
    "</script>",
    "<template><TableLine /><table-line /><my-card /><Card /><card /><StatusBadge /><status-badge /><chip /><Badge /><a href=\"#\">x</a></template>",
  ].join("\n"));
  f.write("src/views/InvalidSyntax.vue", [
    '<script setup>import Row as InvalidRow from "../components/Row";</script>',
    '<template><InvalidRow /></template>',
  ].join("\n"));
  const store = f.store();
  const { scan_id } = store.scan({ root: f.root, repository_id: "vue-tag-spellings", tilde_root: "src" });
  const { assets, edges, issues } = store.snapshot({ scan_id });
  const byId = new Map(assets.map((asset) => [asset.asset_id, asset]));
  const renders = edges.filter((edge) => edge.relation === "renders")
    .map((edge) => [byId.get(edge.from_asset_id).path, byId.get(edge.to_asset_id).path, edge.qualifier.symbol]).sort();
  assert.deepEqual(renders, [
    ["src/views/Alias.vue", "src/components/Card.vue", "Card"],
    ["src/views/Alias.vue", "src/components/Card.vue", "card"],
    ["src/views/Alias.vue", "src/components/Chip.vue", "StatusBadge"],
    ["src/views/Alias.vue", "src/components/Chip.vue", "chip"],
    ["src/views/Alias.vue", "src/components/Chip.vue", "status-badge"],
    ["src/views/Alias.vue", "src/components/MyCard.vue", "my-card"],
    ["src/views/Alias.vue", "src/components/Row.vue", "TableLine"],
    ["src/views/Alias.vue", "src/components/Row.vue", "table-line"],
  ]);
  assert.deepEqual(edges.filter((edge) => edge.relation === "imports" && edge.source_path === "src/views/Alias.vue")
    .map((edge) => [edge.qualifier.source, edge.evidence_status]).sort(),
    [["@/components/MyCard", "source-resolved"], ["../components/Row", "source-resolved"],
      ["#ui/Chip", "source-resolved"], ["~/components/Card", "source-resolved"]].sort());
  assert.deepEqual(issues.filter((issue) => issue.issue_type === "VUE_COMPONENT_IMPORT_UNRESOLVED")
    .map((issue) => [issue.path, issue.detail.symbol, issue.detail.source]).sort(),
    [["src/views/Alias.vue", "Badge", "@acme/ui"]].sort());
  assert.ok(!edges.some((edge) => edge.source_path === "src/views/InvalidSyntax.vue"));
  assert.equal(store.validateGraph({ scan_id }).valid, true);
});

test("Vue Router lazy imports resolve src aliases and respect the nearest package boundary", (t) => {
  const f = fixture(t);
  f.write("package.json", JSON.stringify({ imports: { "#root": "./src/Root.vue" } }));
  f.write("packages/app/package.json", JSON.stringify({ imports: { "#views/*": "./src/views/*.vue" } }));
  f.write("packages/app/sub/package.json", JSON.stringify({ type: "module" }));
  for (const file of ["src/Root.vue", "RootFallback.vue", "packages/app/src/views/Home.vue"]) {
    f.write(file, "<template><div /></template>");
  }
  function writeRoutes(file, entries) {
    const routes = entries.map(([route, source]) =>
      `{ path: ${JSON.stringify(route)}, component: () => import(${JSON.stringify(source)}) }`).join(",\n");
    f.write(file, `import { createRouter } from "vue-router";\ncreateRouter({ routes: [${routes}] });`);
  }
  writeRoutes("packages/app/src/router.ts", [["/at", "@/views/Home"], ["/home", "~/packages/app/src/views/Home"],
    ["/fallback", "~/RootFallback"], ["/hash", "#views/Home"], ["/missing", "#views/Missing"], ["/shadow", "#root"]]);
  writeRoutes("packages/app/sub/router.ts", [["/empty-scope", "#views/Home"]]);
  writeRoutes("src/router.ts", [["/root", "#root"], ["/absent", "~/Absent"]]);
  f.write("src/computed.ts", 'import { createRouter } from "vue-router";\ncreateRouter({ routes: [{ path: "/computed", component: () => import("~/" + name) }] });');
  const store = f.store();
  const scope = ["package.json", "packages/app/package.json", "packages/app/src/**", "packages/app/sub/router.ts", "src/**", "RootFallback.vue"];
  const { scan_id } = store.scan({ root: f.root, repository_id: "vue-lazy-aliases", scope, tilde_root: "." });
  const { assets, edges, issues } = store.snapshot({ scan_id });
  const byId = new Map(assets.map((asset) => [asset.asset_id, asset]));
  assert.ok(assets.some((asset) => asset.kind === "route" && asset.symbol === "/computed"));
  assert.deepEqual(edges.filter((edge) => edge.relation === "imports").map((edge) =>
    [byId.get(edge.from_asset_id).symbol, edge.qualifier.source, byId.get(edge.to_asset_id)?.path ?? null]).sort(), [
    ["/absent", "~/Absent", null],
    ["/at", "@/views/Home", "packages/app/src/views/Home.vue"],
    ["/empty-scope", "#views/Home", null],
    ["/fallback", "~/RootFallback", "RootFallback.vue"],
    ["/hash", "#views/Home", "packages/app/src/views/Home.vue"],
    ["/home", "~/packages/app/src/views/Home", "packages/app/src/views/Home.vue"],
    ["/missing", "#views/Missing", null],
    ["/root", "#root", "src/Root.vue"],
    ["/shadow", "#root", null],
  ]);
  assert.deepEqual(issues.filter((issue) => issue.issue_type === "UNRESOLVED_EDGE")
    .map((issue) => issue.detail.qualifier.source).sort(), ["#root", "#views/Home", "#views/Missing", "~/Absent"]);
  assert.equal(store.validateGraph({ scan_id }).valid, true);
});

test("tilde aliases use the supplied project root without guessing another directory", (t) => {
  const f = fixture(t);
  f.write("src/views/Login.vue", "<template><div /></template>");
  f.write("src/login.ts", 'import Login from "~/views/Login.vue";\n');
  f.write("src/router.ts", [
    'import { createRouter } from "vue-router";',
    'createRouter({ routes: [',
    '  { path: "/short", component: () => import("~/views/Login.vue") },',
    '  { path: "/explicit", component: () => import("~/src/views/Login.vue") },',
    '] });',
  ].join("\n"));
  const store = f.store();
  function scan(tilde_root) {
    const result = store.scan({ root: f.root, repository_id: "tilde-config", tilde_root });
    assert.equal(store.validateGraph({ scan_id: result.scan_id }).valid, true);
    const { assets, edges, issues } = store.snapshot({ scan_id: result.scan_id });
    const keys = new Map(assets.map((asset) => [asset.asset_id, asset.symbol ?? asset.path]));
    const imports = Object.fromEntries(edges.filter((edge) => edge.state === "active" && edge.relation === "imports")
      .map((edge) => [keys.get(edge.from_asset_id), edge.evidence_status]));
    const warnings = issues.filter((issue) => issue.issue_type === "UNRESOLVED_EDGE");
    return { result, imports, warnings };
  }
  const unconfigured = scan();
  assert.deepEqual(unconfigured.imports, { "src/login.ts": "unresolved", "/short": "unresolved", "/explicit": "unresolved" });
  assert.equal(unconfigured.warnings.length, 3);
  assert.ok(unconfigured.warnings.every((issue) => issue.detail.reason === "TILDE_ROOT_NOT_CONFIGURED"));
  assert.deepEqual(unconfigured.result.basis, { ...unconfigured.result.basis, tilde_root: null });
  const root = scan(".");
  assert.deepEqual(root.imports, { "src/login.ts": "unresolved", "/short": "unresolved", "/explicit": "source-resolved" });
  assert.equal(root.warnings.length, 2);
  assert.ok(root.warnings.every((issue) => !("reason" in issue.detail)));
  assert.equal(root.result.basis.tilde_root, ".");
  const src = scan("src");
  assert.deepEqual(src.imports, { "src/login.ts": "source-resolved", "/short": "source-resolved", "/explicit": "unresolved" });
  assert.equal(src.warnings.length, 1);
  assert.equal(src.result.basis.tilde_root, "src");
  assert.notEqual(root.result.basis.package_identity, src.result.basis.package_identity);
  assert.throws(() => scan("../outside"), { code: "GRAPH_TILDE_ROOT_INVALID" });
  for (const missing of ["srcc", "src/views/Login.vue", "empty"]) {
    assert.throws(() => scan(missing), { code: "GRAPH_TILDE_ROOT_INVALID", message: `tilde_root is not a scanned directory: ${missing}` });
  }
});

test("impact selects one latest snapshot before traversing incremental edges", t => {
  const f = fixture(t);
  const root = f.root;
  f.write("base.ts", "export const base = 1;\n");
  f.write("use.ts", "export const use = 2;\n");
  const filename = path.join(root, "graph.sqlite");
  const graph = createRepositoryGraph({ filename, now: () => Date.parse("2026-12-09T00:00:00Z") });
  let first, second, base;
  try {
    first = graph.scan({ root, repository_id: "fixture:impact" });
    base = graph.query({ repository_id: first.repository_id, path: "base.ts" }).find(asset => asset.path === "base.ts");
    assert.ok(base);
    writeFileSync(path.join(root, "use.ts"), "import { base } from './base';\nexport const use = base;\n");
    second = graph.scan({ root, repository_id: first.repository_id, mode: "incremental", scope: ["use.ts"] });
    assert.equal(graph.query({ repository_id: first.repository_id, path: "base.ts" })[0].last_seen_scan_id, first.scan_id);
    const other = graph.scan({ root, repository_id: "fixture:other" });
    assert.notEqual(other.repository_id, first.repository_id);
    // A newer registry entry can exist without a completed snapshot in this database.
    graph.db.prepare(`INSERT INTO scans (
      scan_id, repository_id, root, mode, basis_json, scope_json, exclusions_json,
      extractor_versions_json, status, started_at, completed_at
    ) SELECT 'scan:unavailable', repository_id, root, mode, basis_json, scope_json, exclusions_json,
        extractor_versions_json, 'completed', '2026-12-10T00:00:00.000Z', '2026-12-10T00:00:00.000Z'
      FROM scans WHERE scan_id = ?`).run(second.scan_id);
  } finally { graph.close(); }
  const args = ["graph", "impact", "--db", filename, "--asset-id", base.asset_id];
  const current = invoke(...args);
  assert.equal(current.status, 0, current.stderr);
  const value = JSON.parse(current.stdout);
  assert.equal(value.scan_id, second.scan_id);
  assert.equal(value.portable_result.snapshot_ref, second.scan_id);
  assert.ok(value.assets.some(asset => asset.path === "use.ts"));
  assert.ok(value.edges.length > 0);
  const replay = invoke(...args, "--scan-id", value.scan_id);
  assert.equal(replay.status, 0, replay.stderr);
  assert.deepEqual(JSON.parse(replay.stdout), value);
  const historical = invoke(...args, "--scan-id", first.scan_id);
  assert.equal(historical.status, 0, historical.stderr);
  assert.deepEqual(JSON.parse(historical.stdout).assets.map(asset => asset.path), ["base.ts"]);
  const summary = invoke(...args, "--scan-id", second.scan_id, "--summary");
  assert.equal(summary.status, 0, summary.stderr);
  assert.equal(JSON.parse(summary.stdout).scan_id, second.scan_id);
  const missing = invoke("graph", "impact", "--db", filename, "--asset-id", "asset:missing");
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /GRAPH_ASSET_NOT_FOUND/);
});

test("graph scan --tilde-root accepts one scanned directory and records it in the basis", (t) => {
  const f = fixture(t);
  f.write("src/a.ts", 'import { b } from "~/b";\n');
  f.write("src/b.ts", "export const b = 1;\n");
  const scan = (...args) => invoke("graph", "scan", "--db", path.join(f.root, "graph.sqlite"), "--root", f.root, ...args);
  const rejected = (result, message) => {
    assert.equal(result.status, 2);
    assert.match(result.stderr, /GRAPH_TILDE_ROOT_INVALID/);
    assert.match(result.stderr, message);
  };
  rejected(scan("--tilde-root"), /exactly one directory/);
  rejected(scan("--tilde-root", "src", "--tilde-root", "."), /exactly one directory/);
  rejected(scan("--tilde-root", f.root), /repository-relative directory/);
  rejected(scan("--tilde-root", "srcc"), /not a scanned directory: srcc/);
  assert.equal(JSON.parse(scan().stdout).basis.tilde_root, null);
  const result = scan("--tilde-root", "src");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).basis.tilde_root, "src");
  rejected(invoke("graph", "status", "--db", path.join(f.root, "graph.sqlite"), "--tilde-root", "src"), /exactly one directory/);
});

for (const oldPaths of [["a.ts"], ["a.ts", "b.ts"]]) {
  test(`F13 duplicate content ${oldPaths.length}-to-2 never merges or invents asset identities`, (t) => {
    const f = fixture(t);
    const store = f.store();
    const contents = "export interface SharedDto {}\n";
    for (const relative of oldPaths) f.write(relative, contents);
    const before = store.scan({ root: f.root, repository_id: "rename" });
    const original = store.query({ scan_id: before.scan_id });
    f.rename("a.ts", "c.ts");
    if (oldPaths.length === 2) f.rename("b.ts", "d.ts");
    else f.write("d.ts", contents);
    const after = store.scan({ root: f.root, repository_id: "rename" });
    const current = store.query();
    assert.equal(current.length, 4, "both files and both DTOs must survive the upserts");
    assert.equal(new Set(current.map((asset) => asset.asset_id)).size, 4);
    assert.ok(current.every((asset) => !original.some((old) => old.asset_id === asset.asset_id)), "ambiguous content is not rename proof");
    assert.equal(after.coverage.assets_seen, current.length);
    assert.deepEqual(store.query({ scan_id: before.scan_id }), original);
    assert.deepEqual(store.query({ scan_id: after.scan_id }), current);
    assert.equal(store.validateGraph({ scan_id: after.scan_id }).valid, true);
    const replay = f.store();
    replay.importJsonl(store.exportJsonl({ scan_id: after.scan_id }));
    assert.deepEqual(replay.query({ scan_id: after.scan_id }), current);
  });
}

test("F13 unambiguous rename retains identities, first-seen lineage and historical paths", (t) => {
  const f = fixture(t);
  const store = f.store();
  f.write("src/pages/a.tsx", "export interface FirstDto {}\nexport interface SecondDto {}\n");
  const before = store.scan({ root: f.root, repository_id: "rename" });
  const original = store.query({ scan_id: before.scan_id });
  f.rename("src/pages/a.tsx", "src/pages/b.tsx");
  const after = store.scan({ root: f.root, repository_id: "rename" });
  const current = store.query({ scan_id: after.scan_id });
  assert.equal(current.length, 5);
  for (const asset of current) {
    const old = original.find((candidate) => candidate.kind === asset.kind && (asset.kind !== "dto" || candidate.symbol === asset.symbol));
    assert.equal(asset.asset_id, old.asset_id);
    assert.equal(asset.first_seen_scan_id, before.scan_id);
    assert.equal(asset.last_seen_scan_id, after.scan_id);
    assert.equal(asset.path, "src/pages/b.tsx");
  }
  assert.deepEqual(store.query({ scan_id: before.scan_id }), original);
  assert.deepEqual(store.diff({ from_scan_id: before.scan_id, to_scan_id: after.scan_id }).assets.added, []);
});

test("F13 unchanged equal-content assets keep their identities during a unique rename", (t) => {
  const f = fixture(t);
  const store = f.store();
  f.write("a.ts", "export const value = 1;\n");
  f.write("kept.ts", "export const value = 1;\n");
  const before = store.scan({ root: f.root, repository_id: "rename" });
  const original = store.query({ scan_id: before.scan_id });
  f.rename("a.ts", "b.ts");
  const after = store.scan({ root: f.root, repository_id: "rename", mode: "incremental", scope: ["a.ts", "b.ts"] });
  const current = store.query({ scan_id: after.scan_id });
  assert.equal(current.length, 2);
  assert.equal(current.find((asset) => asset.path === "b.ts").asset_id, original.find((asset) => asset.path === "a.ts").asset_id);
  assert.equal(current.find((asset) => asset.path === "kept.ts").asset_id, original.find((asset) => asset.path === "kept.ts").asset_id);
});

test("F13 a symbol match consumes the old identity before content-only fallback", (t) => {
  const f = fixture(t);
  const store = f.store();
  const contents = "export default () => null;\n";
  f.write("src/components/A.tsx", contents);
  const before = store.scan({ root: f.root, repository_id: "rename" });
  const original = store.query({ scan_id: before.scan_id, kinds: ["ui-component"] })[0];
  f.rename("src/components/A.tsx", "src/components/moved/A.tsx");
  f.write("src/components/moved/B.tsx", contents);
  const after = store.scan({ root: f.root, repository_id: "rename" });
  const components = store.query({ scan_id: after.scan_id, kinds: ["ui-component"] });
  assert.equal(components.length, 2);
  assert.equal(components.find((asset) => asset.symbol === "A").asset_id, original.asset_id);
  assert.notEqual(components.find((asset) => asset.symbol === "B").asset_id, original.asset_id);
  assert.equal(store.query().length, 4);
  const repeated = store.scan({ root: f.root, repository_id: "rename" });
  assert.deepEqual(store.query({ scan_id: repeated.scan_id }).map((asset) => asset.asset_id), store.query({ scan_id: after.scan_id }).map((asset) => asset.asset_id));
});

const invalidRecords = [
  ["asset", "asset_id", 1, "GRAPH_IMPORT_IDENTITY_INVALID"],
  ["asset", "logical_key", 1, "GRAPH_IMPORT_IDENTITY_INVALID"],
  ["asset", "asset_id", "", "GRAPH_IMPORT_IDENTITY_INVALID"],
  ["asset", "logical_key", null, "GRAPH_IMPORT_IDENTITY_INVALID"],
  ["asset", "repository_id", 1, "GRAPH_IMPORT_IDENTITY_INVALID"],
  ["edge", "edge_id", 1, "GRAPH_IMPORT_IDENTITY_INVALID"],
  ["asset", "kind", "invalid-kind", "GRAPH_IMPORT_ASSET_INVALID"],
  ["asset", "path", "../outside.ts", "GRAPH_IMPORT_PATH_ESCAPE"],
  ["asset", "content_sha256", "not-a-hash", "GRAPH_IMPORT_ASSET_INVALID"],
  ["asset", "basis_package_identity", "not-a-hash", "GRAPH_IMPORT_ASSET_INVALID"],
  ["asset", "confidence", 9, "GRAPH_IMPORT_ASSET_INVALID"],
  ["asset", "state", "invented", "GRAPH_IMPORT_ASSET_INVALID"],
  ["asset", "first_seen_scan_id", "scan:missing", "GRAPH_IMPORT_REF_MISSING"],
  ["asset", "repository_id", "other-repository", "GRAPH_IMPORT_REF_MISSING"],
  ["edge", "relation", "invalid-kind", "GRAPH_IMPORT_EDGE_INVALID"],
  ["edge", "source_path", "../outside.ts", "GRAPH_IMPORT_PATH_ESCAPE"],
  ["edge", "confidence", -1, "GRAPH_IMPORT_EDGE_INVALID"],
  ["edge", "state", "invented", "GRAPH_IMPORT_EDGE_INVALID"],
  ["edge", "from_asset_id", "asset:missing", "GRAPH_IMPORT_REF_MISSING"],
  ["edge", "to_asset_id", "asset:missing", "GRAPH_IMPORT_REF_MISSING"],
  ["edge", "to_asset_id", "", "GRAPH_IMPORT_REF_MISSING"],
  ["edge", "to_asset_id", 0, "GRAPH_IMPORT_REF_MISSING"],
  ["edge", "to_asset_id", false, "GRAPH_IMPORT_REF_MISSING"],
  ["edge", "to_asset_id", undefined, "GRAPH_IMPORT_REF_MISSING"],
  ["edge", "last_seen_scan_id", "scan:missing", "GRAPH_IMPORT_REF_MISSING"],
  ["edge", "repository_id", "other-repository", "GRAPH_IMPORT_REPOSITORY_MISMATCH"]
];

for (const [type, field, value, code] of invalidRecords) {
  test(`F15 rejects rehashed historical ${type}.${field} in preflight and atomic import`, (t) => {
    const f = fixture(t);
    const { contents } = sourceSnapshot(f);
    const target = f.store();
    target.scan({ root: f.root, repository_id: "destination" });
    const before = databaseRows(target);
    const malformed = rewriteSnapshot(contents, (records) => {
      records.find((record) => record.record_type === type).value[field] = value;
    });
    assert.throws(() => preflightGraphImportJsonl(malformed), { code });
    assert.throws(() => target.importJsonl(malformed), { code });
    assert.deepEqual(databaseRows(target), before, "including scans and snapshot packages, failed import must roll back");
  });
}

for (const [type, mode] of [["asset", "same-id"], ["asset", "same-logical-key"], ["asset", "identical"], ["edge", "same-id"], ["scan", "same-id"]]) {
  test(`F15 rejects rehashed historical ${type} ${mode} duplicates`, (t) => {
    const f = fixture(t);
    const { source, scan, contents } = sourceSnapshot(f);
    const target = f.store();
    target.scan({ root: f.root, repository_id: "destination" });
    const before = databaseRows(target);
    const malformed = rewriteSnapshot(contents, (records) => {
      const duplicate = structuredClone(records.find((record) => record.record_type === type));
      if (mode === "same-logical-key") duplicate.value.asset_id = "asset:duplicate-logical-key";
      else if (mode === "same-id") {
        if (type === "scan") duplicate.value.root += "/other";
        else duplicate.value.confidence = 0.5;
      }
      records.push(duplicate);
    });
    assert.throws(() => preflightGraphImportJsonl(malformed), { code: "GRAPH_IMPORT_CONFLICT" });
    assert.throws(() => target.importJsonl(malformed), { code: "GRAPH_IMPORT_CONFLICT" });
    assert.deepEqual(databaseRows(target), before);
    if (type !== "scan") {
      const records = decode(malformed);
      const stored = JSON.parse(source.db.prepare("SELECT package_json FROM scan_snapshots WHERE scan_id = ?").get(scan.scan_id).package_json);
      const manifest = records.find((record) => record.record_type === "snapshot_manifest").value;
      stored.snapshot_sha256 = manifest.snapshot_sha256;
      stored.refs = manifest.refs;
      stored.scan = records.find((record) => record.record_type === "scan" && record.value.scan_id === scan.scan_id).value;
      stored.records[`${type}s`] = records.filter((record) => record.record_type === type).map((record) => record.value);
      source.db.prepare("UPDATE scan_snapshots SET snapshot_sha256 = ?, refs_json = ?, package_json = ? WHERE scan_id = ?").run(stored.snapshot_sha256, json(stored.refs), json(stored), scan.scan_id);
      const validation = source.validateGraph({ scan_id: scan.scan_id });
      assert.equal(validation.valid, false);
      assert.ok(validation.issues.some((issue) => issue.code === "GRAPH_IMPORT_CONFLICT"));
    }
  });
}

for (const field of ["asset_id", "logical_key"]) {
  test(`F15 rejects mixed numeric/text ${field} identities before SQLite coercion`, (t) => {
    const f = fixture(t);
    const { source, scan, contents } = sourceSnapshot(f);
    const malformed = rewriteSnapshot(contents, (records) => {
      const assets = records.filter((record) => record.record_type === "asset");
      assets[0].value[field] = 1;
      assets[1].value[field] = "1.0";
      for (let index = records.length - 1; index >= 0; index--) if (records[index].record_type === "edge") records.splice(index, 1);
    });
    const target = f.store(), before = databaseRows(target);
    assert.throws(() => preflightGraphImportJsonl(malformed), { code: "GRAPH_IMPORT_IDENTITY_INVALID" });
    assert.throws(() => target.importJsonl(malformed), { code: "GRAPH_IMPORT_IDENTITY_INVALID" });
    assert.throws(() => target.importJsonl(malformed.trim().split("\n").filter((line) => JSON.parse(line).payload.record_type !== "snapshot_manifest").join("\n")), { code: "GRAPH_IMPORT_IDENTITY_INVALID" });
    assert.deepEqual(databaseRows(target), before);
    const records = decode(malformed), manifest = records.find((record) => record.record_type === "snapshot_manifest").value;
    const stored = JSON.parse(source.db.prepare("SELECT package_json FROM scan_snapshots WHERE scan_id = ?").get(scan.scan_id).package_json);
    stored.snapshot_sha256 = manifest.snapshot_sha256;
    stored.refs = manifest.refs;
    stored.scan = records.find((record) => record.record_type === "scan" && record.value.scan_id === scan.scan_id).value;
    stored.records.assets = records.filter((record) => record.record_type === "asset").map((record) => record.value);
    stored.records.edges = [];
    source.db.prepare("UPDATE scan_snapshots SET snapshot_sha256 = ?, refs_json = ?, package_json = ? WHERE scan_id = ?").run(stored.snapshot_sha256, json(stored.refs), json(stored), scan.scan_id);
    assert.ok(source.validateGraph({ scan_id: scan.scan_id }).issues.some((issue) => issue.code === "GRAPH_IMPORT_IDENTITY_INVALID"));
  });
}

test("F15 nullable edge targets remain valid but empty targets are not nullable", (t) => {
  const f = fixture(t);
  const { source, scan, contents } = sourceSnapshot(f);
  const nullable = rewriteSnapshot(contents, (records) => { records.find((record) => record.record_type === "edge").value.to_asset_id = null; });
  preflightGraphImportJsonl(nullable);
  const target = f.store();
  target.importJsonl(nullable);
  assert.equal(target.validateGraph({ scan_id: scan.scan_id }).valid, true);
  const stored = JSON.parse(source.db.prepare("SELECT package_json FROM scan_snapshots WHERE scan_id = ?").get(scan.scan_id).package_json);
  const malformed = decode(rewriteSnapshot(contents, (records) => { records.find((record) => record.record_type === "edge").value.to_asset_id = ""; }));
  stored.snapshot_sha256 = malformed.find((record) => record.record_type === "snapshot_manifest").value.snapshot_sha256;
  stored.scan = malformed.find((record) => record.record_type === "scan" && record.value.scan_id === scan.scan_id).value;
  stored.records.edges = malformed.filter((record) => record.record_type === "edge").map((record) => record.value);
  source.db.prepare("UPDATE scan_snapshots SET snapshot_sha256 = ?, package_json = ? WHERE scan_id = ?").run(stored.snapshot_sha256, json(stored), scan.scan_id);
  assert.ok(source.validateGraph({ scan_id: scan.scan_id }).issues.some((issue) => issue.code === "GRAPH_IMPORT_REF_MISSING"));
});

test("F15 live imports retain the same semantic and reference rejection with atomic rollback", (t) => {
  const f = fixture(t);
  const { contents } = sourceSnapshot(f);
  for (const [type, field, value, code] of invalidRecords) {
    const target = f.store();
    const before = databaseRows(target);
    const malformed = rewriteSnapshot(contents, (records) => {
      records.find((record) => record.record_type === type).value[field] = value;
    }).trim().split("\n").filter((line) => JSON.parse(line).payload.record_type !== "snapshot_manifest").join("\n");
    assert.throws(() => target.importJsonl(malformed), { code }, `${type}.${field}`);
    assert.deepEqual(databaseRows(target), before);
  }
});

test("F15 historical references must close inside the package, not borrow live assets", (t) => {
  const f = fixture(t);
  const { scan, contents } = sourceSnapshot(f);
  const target = f.store();
  target.scan({ root: f.root, repository_id: "source" });
  const before = databaseRows(target);
  const malformed = rewriteSnapshot(contents, (records) => {
    const edge = records.find((record) => record.record_type === "edge").value;
    records.splice(records.findIndex((record) => record.record_type === "asset" && record.value.asset_id === edge.to_asset_id), 1);
  });
  assert.throws(() => preflightGraphImportJsonl(malformed), { code: "GRAPH_IMPORT_REF_MISSING" });
  assert.throws(() => target.importJsonl(malformed), { code: "GRAPH_IMPORT_REF_MISSING" });
  assert.deepEqual(databaseRows(target), before);
  assert.equal(target.scans(scan.repository_id).length, 1);
});

test("F15 historical import and replay preserve live records and immutable old queries", (t) => {
  const f = fixture(t);
  const { source, scan, contents } = sourceSnapshot(f);
  f.write("b.ts", "export const value = 2;\n");
  const latest = source.scan({ root: f.root, repository_id: "source" });
  const target = f.store();
  target.importJsonl(source.exportJsonl());
  const live = target.snapshot();
  preflightGraphImportJsonl(contents);
  target.importJsonl(contents);
  assert.deepEqual(target.snapshot(), live, "historical asset versions must not overwrite live records");
  assert.deepEqual(target.query({ scan_id: scan.scan_id }), source.query({ scan_id: scan.scan_id }));
  assert.notDeepEqual(target.query({ scan_id: scan.scan_id }), target.query());
  assert.equal(target.validateGraph({ scan_id: scan.scan_id }).valid, true);
  const beforeReplay = databaseRows(target);
  target.importJsonl(contents);
  assert.deepEqual(databaseRows(target), beforeReplay);
  target.importJsonl(source.exportJsonl({ scan_id: latest.scan_id }));
  assert.deepEqual(target.impact(source.query({ path: "a.ts" })[0].asset_id, { scan_id: latest.scan_id }), source.impact(source.query({ path: "a.ts" })[0].asset_id, { scan_id: latest.scan_id }));
});

test("F15 validate finds existing rehashed historical semantic corruption", (t) => {
  const f = fixture(t);
  const { source, scan, contents } = sourceSnapshot(f);
  const malformed = decode(rewriteSnapshot(contents, (records) => {
    records.find((record) => record.record_type === "asset").value.path = "../outside.ts";
    records.find((record) => record.record_type === "edge").value.confidence = 9;
  }));
  const stored = JSON.parse(source.db.prepare("SELECT package_json FROM scan_snapshots WHERE scan_id = ?").get(scan.scan_id).package_json);
  const manifest = malformed.find((record) => record.record_type === "snapshot_manifest").value;
  stored.snapshot_sha256 = manifest.snapshot_sha256;
  stored.refs = manifest.refs;
  stored.scan = malformed.find((record) => record.record_type === "scan" && record.value.scan_id === scan.scan_id).value;
  for (const type of ["asset", "edge"]) stored.records[`${type}s`] = malformed.filter((record) => record.record_type === type).map((record) => record.value);
  source.db.prepare("UPDATE scan_snapshots SET snapshot_sha256 = ?, refs_json = ?, package_json = ? WHERE scan_id = ?").run(stored.snapshot_sha256, json(stored.refs), json(stored), scan.scan_id);
  const validation = source.validateGraph({ scan_id: scan.scan_id });
  assert.equal(validation.valid, false);
  assert.ok(validation.issues.some((issue) => issue.code === "GRAPH_IMPORT_PATH_ESCAPE"));
  assert.ok(validation.issues.some((issue) => issue.code === "GRAPH_IMPORT_EDGE_INVALID"));
});

test("F15 validate also detects existing live semantic corruption", (t) => {
  const f = fixture(t);
  const { source } = sourceSnapshot(f);
  source.db.exec("UPDATE assets SET content_sha256 = 'not-a-hash'; UPDATE edges SET relation = 'invalid-kind'");
  const result = source.validateGraph();
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.code === "GRAPH_IMPORT_ASSET_INVALID"));
  assert.ok(result.issues.some((issue) => issue.code === "GRAPH_IMPORT_EDGE_INVALID"));
});

for (const empty of [true, false]) {
  test(`F16 ${empty ? "empty directory" : "unmatched scope"} snapshot carries its scan through export and replay`, (t) => {
    const f = fixture(t);
    const source = f.store();
    if (!empty) f.write("outside.ts", "export const value = 1;\n");
    const scan = source.scan({ root: f.root, repository_id: "empty", scope: empty ? ["**"] : ["missing/**"] });
    assert.equal(source.query({ scan_id: scan.scan_id }).length, 0);
    assert.deepEqual(source.snapshot({ scan_id: scan.scan_id }).scans.map((value) => value.scan_id), [scan.scan_id]);
    const contents = source.exportJsonl({ scan_id: scan.scan_id });
    preflightGraphImportJsonl(contents);
    const target = f.store();
    target.importJsonl(contents);
    target.importJsonl(contents);
    assert.equal(target.exportJsonl({ scan_id: scan.scan_id }), contents);
    assert.equal(target.validateGraph({ scan_id: scan.scan_id }).valid, true);
  });
}

test("F16 a no-match incremental scan retains both its own scan and earlier asset lineage", (t) => {
  const f = fixture(t);
  const { source, scan: original } = sourceSnapshot(f);
  const latest = source.scan({ root: f.root, repository_id: "source", mode: "incremental", scope: ["missing/**"] });
  const snapshot = source.snapshot({ scan_id: latest.scan_id });
  assert.deepEqual(snapshot.scans.map((value) => value.scan_id).sort(), [original.scan_id, latest.scan_id].sort());
  assert.ok(snapshot.assets.every((asset) => asset.last_seen_scan_id === original.scan_id));
  const contents = source.exportJsonl({ scan_id: latest.scan_id });
  preflightGraphImportJsonl(contents);
  const target = f.store();
  target.importJsonl(contents);
  assert.equal(target.exportJsonl({ scan_id: latest.scan_id }), contents);
  assert.deepEqual(target.query({ scan_id: latest.scan_id }), source.query({ scan_id: latest.scan_id }));
  assert.equal(target.validateGraph({ scan_id: latest.scan_id }).valid, true);
});
