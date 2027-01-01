import { parseArgs } from "node:util";
import { spawnSync } from "node:child_process";
import { closeSync, constants, openSync, readFileSync, readSync } from "node:fs";
import { resolve, relative } from "node:path";
import { createHash } from "node:crypto";
import { changes, affected, filesOnly, group, requireInput } from "./frontend-catalog.mjs";
import { frontendCheck, inspectNativeFile, missingRequired, missingTest, nativeInputs, prepareFrontend, projectCheck } from "./frontend-check.mjs";

const schema = "forgeway-frontend/1";
const digest = data => createHash("sha256").update(data).digest("hex");
const statuses = ["PASS", "FAIL", "BLOCKED", "NOT RUN", "N/A"];
const list = str => str === undefined ? [] : str.split(",").map(x => x.trim());
const key = c => c.app + "/" + c.id;
const suiteIdentity = (browser, files) => JSON.stringify([!!browser, [...new Set(files)].sort()]);
// Empty input cannot be the JSON encoding of an explicitly supplied scope.
const scopeDigest = scope => digest(scope === undefined ? "" : JSON.stringify(scope));
const checksDigest = checks => digest(JSON.stringify(checks.map(({ app, browser, files, groups }) =>
  [app, browser, files, groups])));
const resultDigest = ({ action, basis, checks }) => digest(JSON.stringify([action, basis, checks]));

// Restated acceptance for the few cases whose outcome is easy to read past. Only ids a plan actually
// selected are stated, so an unrelated selection stays silent.
const acceptanceOf = new Map([
  ["SPACE-02", "普通同级按钮组由共享组容器负责同行、同高、等间距，按当前可见按钮数等分可用空间；核实际组几何和动作结果，不以单按钮截图代证。已确认工具栏、独立控件及不同角色用公开变体。N/A 仅限确实无适用组影响且有实际排除观察和可回读证据；旧有效结果用 PASS 及原回执。报告只校验结构，证据真实性由审查人回读。"],
  ["COMP-02", "按同角色公共行为合同核真实消费者及合法变体，App 主导航默认整个有效行／卡可点，从实际命中、事件及绑定业务回调到合同规定的最终可见状态、路由或数据；只正确 emit 不算通过。N/A 仅限确实无适用同角色合同影响且有实际排除观察和可回读证据；旧有效结果用 PASS 和原回执。报告只校验结构，语义和证据真实性由审查人回读。"],
  ["COMP-08", "对每个受影响同角色入口核命中、事件、实际业务回调和最终结果，复用未受影响的有效原回执。N/A 仅限确实无适用同角色影响且有实际排除观察和可回读证据，不能以静态通过或公共壳代替。报告只校验结构，语义和证据真实性由审查人回读。"],
  ["COMP-15", "核对完整受影响页面及可达状态的文案必要性，保留必要业务信息、风险、反馈与可访问名称。实际有可见影响不得 N/A；确实无影响须记录实际排除观察和可回读证据。有效旧结果用 PASS 及原回执。报告只校验结构，语义和证据真实性由审查人回读。"],
  ["COMP-17", "仅合并重复自有层，保留组件库和必要功能节点。测试、审查各自独立验证，源码只读也须在浏览器内存隔离副本移除重复层，不写源码。逐项对照改造前后的内容、图标、尺寸、配置、点击、长按、排序和焦点。只测重合不得判通过。"],
  ["QUALITY-02", "点击或触摸松开后不残留键盘焦点框、高亮或自定义按键效果；普通 Web 与移动端不额外测键盘，缺少自定义键盘支持不判缺陷；保留输入框正常聚焦输入、原生键盘焦点、按压反馈与业务选中态。"]
]);

// Only explicit test paths constrain native execution. A changed test in a Git
// diff is still a change to the product's regression coverage.
function nativeTargets(workspace, options, paths, apps) {
  const files = [...paths.keys()];
  const targeted = filesOnly(options) &&
    files.every(f => /\.test\.(?:[mc]?js|ts)$/.test(f));
  requireInput(!options.related || targeted, "--related requires explicit native test files");
  if (!targeted) return;
  const names = new Map(files.map(f => [relative(workspace.dir, resolve(workspace.root, f)), f]));
  const registered = new Set(workspace.apps.filter(a => !apps.length || apps.includes(a.app))
    .flatMap(a => a.checks.flatMap(c => c.files)));
  for (const [name, path] of names) {
    requireInput(registered.has(name), "No registered native test for " + path);
  }
  return names;
}

function select(workspace, options, paths) {
  const groups = list(options.group);
  const ids = list(options.id);
  const apps = list(options.app);
  const explicit = options.all || groups.length || ids.length;
  const cases = [], checks = [], selection = [], missing = [], copyReview = [];
  const requested = id => ids.length ? ids.includes(id) : !groups.length || groups.includes(group(id));
  const targets = nativeTargets(workspace, options, paths, apps);
  const excludedRelatedFiles = new Set();
  // A profile can change shared checks and callers even alongside an app-only diff.
  const productPaths = [...paths].filter(([file]) => !/(^|\/)AGENTS(?:\.override)?\.md$/.test(file));
  const inputs = productPaths.length ? productPaths : [...paths];
  const changedNative = file => paths.has(relative(workspace.root, resolve(workspace.dir, file)));
  for (const app of workspace.apps) {
    if (apps.length && !apps.includes(app.app)) continue;
    const mapped = targets ? app.checks.filter(c => c.files.some(f => targets.has(f))) : app.checks;
    const relevant = targets
      ? mapped.flatMap(c => c.files.filter(f => targets.has(f)).map(f => [targets.get(f), ""]))
      : inputs.filter(([p]) => app.paths.some(dir => p.startsWith(dir)) ||
        !workspace.apps.some(a => a.paths.some(dir => p.startsWith(dir))));
    // Registration is direct evidence of impact even if a test name, its diff
    // or the source directory prefix suggests a different group or application.
    const registered = mapped.filter(check => nativeInputs(workspace, check).some(changedNative));
    if (!explicit && !relevant.length && !registered.length) continue;
    const impact = !explicit && productPaths.length &&
      affected(relevant, [...app.always, ...registered.flatMap(check => check.groups)]);
    const picked = app.rows.filter(c => explicit
      ? options.all || groups.includes(group(c.id)) || ids.includes(c.id)
      : !impact || impact.groups.has(group(c.id)) || impact.cases.has(c.id));
    const selected = new Set(picked.map(c => group(c.id)));
    // A group can be selected solely by its manual copy review. Only run
    // explicitly required checks for that exact case, not other COMP suites.
    const copyOnly = impact && impact.cases.has("COMP-15") && !impact.groups.has("COMP");
    const copyFiles = app.requiredChecks?.["COMP-15"] ?? [];
    if (impact && !picked.some(c => c.id === "COMP-15") && relevant.some(([file]) =>
      /(?:^|\/)(?:pages?|views?)\/.*\.[cm]?[jt]s$/i.test(file)))
      copyReview.push(app.app + ": page/view script impact is not a copy classifier; trace visible consumers and add frontend plan --id COMP-15 when copy is affected");
    const suites = new Map();
    for (const check of mapped) {
      const match = check.groups.filter(g => selected.has(g) &&
        (!copyOnly || g !== "COMP" || check.files.some(file => copyFiles.includes(file))));
      if (!match.length) continue;
      const browser = !!check.browser;
      const files = [...new Set(check.files)].filter(file => {
        if (!targets || options.related || targets.has(file)) return true;
        excludedRelatedFiles.add(file);
        return false;
      });
      // Equivalent executions share their evidence. Partially overlapping
      // suites stay intact: a file-level union would change their scope.
      const identity = suiteIdentity(browser, files);
      const prior = suites.get(identity);
      if (prior) prior.groups = [...new Set([...prior.groups, ...match])];
      else suites.set(identity, { app: app.app, files, groups: match, browser });
    }
    // A requested case can be absent here even if another app has the same ID.
    // File targets only claim the named files or their registered suites.
    if (!targets) missing.push(...missingRequired(app, picked, [...suites.values()], requested));
    if (!picked.length) continue;
    const entry = { app: app.app, mode: explicit ? "requested" : impact ? "changed" : "conservative",
      groups: [...selected], count: picked.length };
    selection.push(entry);
    cases.push(...picked);
    // Direct changes are determined by file path, even when impact is unknown.
    if (!options.all && suites.size > 1 &&
      app.checks.every(check => suites.has(suiteIdentity(check.browser, check.files))) &&
      !app.checks.every(check => check.files.every(changedNative)))
      entry.native_scope = options["confirm-full-native"] ? "confirmed-full" : "full";
    checks.push(...suites.values());
  }
  for (const app of apps) requireInput(workspace.apps.some(a => a.app === app), "Unknown app: " + app);
  for (const id of ids) requireInput(cases.some(c => c.id === id), "Unavailable case: " + id);
  for (const g of groups) requireInput(cases.some(c => group(c.id) === g), "Unavailable group: " + g);
  const scope = targets && (options.related ? { mode: "related" }
    : { mode: "test-files", excludedRelatedFiles: [...excludedRelatedFiles], forRelatedRegression: "--related" });
  return { cases, checks, selection, scope, missing, copyReview };
}

// Explicit selectors can skip Git diff entirely. Fingerprint the selected
// native files (including shared setup) once each, without importing them.
function nativeBasis(workspace, checks) {
  const files = [...new Set(checks.flatMap(check => nativeInputs(workspace, check)))].sort();
  if (!files.length) return {};
  const buffer = Buffer.allocUnsafe(64 * 1024);
  function hashFile(file) {
    const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const hash = createHash("sha256");
      for (let n; (n = readSync(fd, buffer, 0, buffer.length, null));) hash.update(buffer.subarray(0, n));
      return hash.digest("hex");
    } finally { closeSync(fd); }
  }
  const inputs = files.map(name => [name, inspectNativeFile(workspace, name, hashFile) ?? null]);
  const unavailable = inputs.filter(([, hash]) => hash === null).map(([name]) => name);
  return { native_inputs_sha256: digest(JSON.stringify(inputs)),
    ...(unavailable.length ? { unavailable_native_inputs: unavailable } : {}) };
}

function passedNative({ exit, metrics, output_sha256 }) {
  return exit === 0 && typeof output_sha256 === "string" && /^[a-f0-9]{64}$/.test(output_sha256) &&
    Number.isSafeInteger(metrics?.tests) && metrics.tests > 0 && metrics.pass === metrics.tests &&
    [metrics.fail, metrics.cancelled, metrics.skipped, metrics.todo].every(n => n === 0);
}

function execute(workspace, check, unavailable) {
  const cwd = workspace.runFromRoot ? workspace.root : workspace.dir;
  const paths = check.files.map(f => resolve(workspace.dir, f));
  const setup = check.browser && workspace.browserSetup && resolve(workspace.dir, workspace.browserSetup);
  const absent = missingTest(workspace, check) ?? nativeInputs(workspace, check).find(name => unavailable?.includes(name));
  if (absent) return { status: "BLOCKED", reason: "Missing, unreadable or non-local test: " + absent };
  const env = { ...process.env };
  if (workspace.sourceRootEnv) env[workspace.sourceRootEnv] = workspace.root;
  const args = ["--test", "--test-concurrency=1", "--test-reporter=tap"];
  if (setup) args.push("--import", "./" + relative(cwd, setup));
  args.push(...paths.map(f => "./" + relative(cwd, f)));
  const run = spawnSync("node", args, { cwd, env, encoding: "utf8", timeout: check.browser ? 600000 : 120000,
    killSignal: "SIGKILL", maxBuffer: 8 * 1024 * 1024 });
  const output = run.stdout ?? "";
  const metrics = Object.fromEntries([...output.matchAll(/^# (tests|pass|fail|cancelled|skipped|todo) (\d+)$/gm)]
    .map(m => [m[1], Number(m[2])]));
  const result = { exit: run.status, metrics, output_sha256: digest(output + (run.stderr ?? "")) };
  if (run.status) {
    // Emit only mapped test locations. Assertions and application logs may contain private values.
    result.locations = paths.flatMap(file => {
      const match = output.split(file + ":").slice(1).map(s => s.match(/^\d+:\d+/)?.[0]).filter(Boolean);
      return [...new Set(match)].map(pos => relative(cwd, file) + ":" + pos);
    }).slice(0, 20);
  }
  if (run.error || run.signal) return { ...result, status: "BLOCKED", reason: run.error?.code ?? run.signal };
  const missing = [...output.matchAll(/^\s+code: '(?:ERR_)?MODULE_NOT_FOUND'$/gm)].length;
  if (missing && missing === metrics.fail)
    return { ...result, status: "BLOCKED", reason: "Missing runtime module, verify native dependencies" };
  if (run.status || metrics.fail) return { ...result, status: "FAIL", reason: "Native suite failed, inspect the named test files" };
  if (!passedNative(result))
    return { ...result, status: "BLOCKED", reason: "Incomplete native assertions" };
  return { ...result, status: "PASS" };
}

// Only manual product rows are editable. A v1 run predating the checks digest
// still has the original native counters, not a recoverable suite fingerprint.
function validateNativeReport(report, native) {
  const { action, checks, basis, summary, native_result_sha256 } = report;
  requireInput(["plan", "test", "review"].includes(action), "Expected a frontend plan or execution");
  const recorded = summary?.native;
  requireInput(recorded && typeof recorded === "object" && !Array.isArray(recorded) &&
    Object.keys(recorded).length === Object.keys(native).length &&
    Object.entries(native).every(([status, count]) => recorded[status] === count), "Native counts changed");
  if (basis.checks_sha256 !== undefined || native_result_sha256 !== undefined) {
    if (basis.scope_sha256 !== undefined)
      requireInput(scopeDigest(report.scope) === basis.scope_sha256, "Native file scope changed");
    requireInput(basis.checks_sha256 === checksDigest(checks), "Native selection changed");
    requireInput(native_result_sha256 === resultDigest(report), "Native result does not match this run");
  }
  const seen = new Set();
  const names = values => Array.isArray(values) && values.every(v => typeof v === "string" && v.trim());
  for (const check of checks) {
    const { app, browser, files, groups, status } = check;
    requireInput(typeof app === "string" && app.trim() && typeof browser === "boolean" &&
      names(files) && files.length && names(groups), "Invalid native suite");
    const suite = JSON.stringify([app, browser, files.toSorted(), groups.toSorted()]);
    requireInput(!seen.has(suite), "Duplicate native suite");
    seen.add(suite);
    if (action === "plan") requireInput(status === "NOT RUN", "Plan cannot claim native execution");
    else if (status === "PASS") requireInput(passedNative(check), "Inconsistent native pass");
    else if (status === "FAIL") requireInput(check.exit > 0 || check.metrics?.fail > 0, "Inconsistent native failure");
    else requireInput(status === "BLOCKED" && typeof check.reason === "string" && check.reason.trim(),
      "Missing native result or blocker");
  }
}

// A target supplied by the caller is independent of the recorded run. A separate
// test repository's HEAD is never the application's source binding.
const fullHead = value => typeof value === "string" && [40, 64].includes(value.length) &&
  !/[^a-f0-9]/i.test(value) && !/^0+$/.test(value);

function sourceHeadBinding(report, expected) {
  const revisions = report.basis.revisions;
  const roots = Array.isArray(revisions) ? revisions.filter(r => r?.path === ".") : [];
  if (report.native_result_sha256 === undefined || roots.length !== 1 || !fullHead(roots[0].head))
    return { status: "unbound", expected };
  const actual = roots[0].head.toLowerCase();
  return { status: actual === expected ? "match" : "mismatch", expected, actual };
}

function summarize(report) {
  requireInput(report.schema_version === schema && Array.isArray(report.cases) && Array.isArray(report.results) &&
    Array.isArray(report.checks), "Expected a frontend plan or execution JSON");
  requireInput(report.basis?.cases_sha256 === digest(JSON.stringify(report.cases)), "Plan changed since selection");
  const ids = new Set(report.cases.map(key));
  requireInput(ids.size === report.cases.length, "Duplicate planned case");
  const seen = new Set(), covered = new Set();
  const counts = Object.fromEntries(statuses.map(s => [s, 0]));
  for (const row of report.results) {
    const instance = JSON.stringify([row.app, row.id, row.variant]);
    requireInput(ids.has(key(row)) && statuses.includes(row.status) && typeof row.variant === "string" &&
      row.variant.trim() && !seen.has(instance), "Unknown or duplicate instance: " + key(row));
    // These semantic UI cases require traceable impact exclusion for N/A,
    // not merely the assertion that a review is unnecessary.
    if (["PASS", "FAIL"].includes(row.status) ||
      (row.status === "N/A" && ["COMP-02", "COMP-08", "COMP-15", "SPACE-02"].includes(row.id))) {
      requireInput(typeof row.actual === "string" && row.actual.trim() && Array.isArray(row.evidence) &&
        row.evidence.length && row.evidence.every(e => typeof e === "string" && e.trim()), "Missing observation/evidence: " + key(row));
    }
    if (["BLOCKED", "N/A"].includes(row.status))
      requireInput(typeof row.reason === "string" && row.reason.trim(), "Missing reason: " + key(row));
    covered.add(key(row));
    seen.add(instance);
    counts[row.status]++;
  }
  requireInput(ids.size === covered.size, "Missing planned case");
  const native = {};
  for (const check of report.checks) {
    requireInput(statuses.includes(check?.status), "Invalid check status");
    native[check.status] = (native[check.status] || 0) + 1;
  }
  const acceptance = [...new Set(report.cases.map(c => c.id))]
    .filter(id => acceptanceOf.has(id))
    .map(id => ({ id, requirement: acceptanceOf.get(id) }));
  return { templates: ids.size, instances: seen.size, counts, native,
    ...(acceptance.length ? { key_acceptance: acceptance } : {}) };
}

export function frontendCommand(action, args) {
  const flag = { type: "boolean" }, value = { type: "string" };
  if (action === "check") {
    const { values } = parseArgs({ args, options: { compact: flag, summary: flag } });
    const check = frontendCheck(process.cwd());
    if (!check.valid) process.exitCode = 3;
    if (values.summary && check.projects) {
      check.projects = check.projects.map(({ project, valid, issues }) => ({ project, valid, issues }));
    }
    return { schema_version: schema, action, ...check };
  }
  requireInput(["plan", "test", "review", "report"].includes(action), "Expected frontend check|plan|test|review|report");
  const { values: options } = parseArgs({ args, options: {
    ...action === "report" ? { input: value, "expect-source-head": { ...value, multiple: true } } : {
      changed: flag, all: flag, group: value, id: value, app: value, base: value,
      profile: value, file: { ...value, multiple: true }, related: flag, browser: flag, "confirm-full-native": flag
    }, compact: flag, summary: flag
  } });
  if (action === "report") {
    const heads = options["expect-source-head"];
    if (heads) requireInput(heads.length === 1 && fullHead(heads[0]), "Provide exactly one full nonzero Git commit ID for --expect-source-head");
    requireInput(options.input || !process.stdin.isTTY, "Provide --input or pipe a complete frontend JSON report");
    const input = JSON.parse(readFileSync(options.input ?? 0, "utf8"));
    const summary = summarize(input);
    validateNativeReport(input, summary.native);
    // Keep each status independently addressable, even if a blocked variant
    // comes first. Recompute from the existing rows, never from a saved hint.
    for (const { app, id, variant, status } of input.results) {
      if (["NOT RUN", "FAIL", "BLOCKED"].includes(status))
        (summary.first_outstanding ??= {})[status] ??= { app, id, variant };
    }
    if (input.basis.checks_sha256 === undefined) summary.native_plan = "legacy-unbound";
    if (heads) summary.source_head = sourceHeadBinding(input, heads[0].toLowerCase());
    if (summary.source_head && summary.source_head.status !== "match") process.exitCode = 3;
    else if (summary.counts.FAIL || summary.native.FAIL) process.exitCode = 1;
    else if (!summary.templates || (input.action !== "plan" && (!input.checks.length || summary.native_plan)) ||
      summary.counts.BLOCKED || summary.counts["NOT RUN"] ||
      summary.native.BLOCKED || summary.native["NOT RUN"] || input.basis.missing_required_checks?.length) process.exitCode = 3;
    return { schema_version: schema, scope: input.scope, parent: input.parent, basis: input.basis, summary };
  }
  const filters = [options.all, options.group !== undefined, options.id !== undefined].filter(Boolean);
  requireInput(filters.length <= 1 && !(filters.length && (options.changed || options.base || options.file)),
    "Choose one of --all, --group, --id or change detection");
  requireInput(!options["confirm-full-native"] || options.id || options.group || options.related,
    "--confirm-full-native requires --id, --group or --related");
  for (const k of ["group", "id", "base", "profile", "app"]) {
    if (options[k] !== undefined) requireInput(options[k].trim(), "Empty --" + k);
  }
  const { workspace, options: inputs, parent } = prepareFrontend(process.cwd(), options);
  const { paths, revisions } = changes(workspace, inputs);
  const { cases, checks, selection, scope, missing, copyReview } = select(workspace, options, paths);
  const registration = workspace.file ? projectCheck(workspace) : undefined;
  const gaps = [...(registration?.issues ?? []), ...copyReview];
  for (const issue of missing) if (!gaps.includes(issue)) gaps.push(issue);
  if (parent) gaps.push(...parent.issues.map(issue => "Parent check: " + issue));
  if (!workspace.file) gaps.push("Generic catalog only. Verify project-specific tests and expectations.");
  if (!cases.length) gaps.push("No matching changes. Check the review base, --file, --group or --all.");
  const basis = {
    revisions, profile: workspace.file ? relative(workspace.root, workspace.file) : null,
    scope_sha256: scopeDigest(scope),
    ...(missing.length ? { missing_required_checks: missing } : {}),
    profile_sha256: workspace.file ? digest(readFileSync(workspace.file)) : null,
    cases_sha256: digest(JSON.stringify(cases)), checks_sha256: checksDigest(checks),
    ...nativeBasis(workspace, checks), changed: [...paths.keys()].sort(),
    changes_sha256: digest(JSON.stringify([...paths].sort(([a], [b]) => a.localeCompare(b))))
  };
  const broad = new Map(selection.filter(entry => entry.native_scope === "full").map(({ app }) =>
    [app, `${app}: inferred scope selects all ${checks.filter(check => check.app === app).length} native suites; narrow the selection or use --all for intentional full regression` +
      (options.id || options.group || options.related ? "; use --confirm-full-native to keep these cases after checking the full native scope" : "")]));
  gaps.push(...broad.values());
  for (const check of checks) {
    if (action === "plan") check.status = "NOT RUN";
    else if (broad.has(check.app)) Object.assign(check, { status: "BLOCKED", reason: broad.get(check.app) });
    else if (check.browser && !options.browser)
      Object.assign(check, { status: "BLOCKED", reason: "Confirm isolated service and browser prerequisites, then use --browser" });
    else Object.assign(check, execute(workspace, check, basis.unavailable_native_inputs));
  }
  for (const entry of selection) {
    const unmapped = entry.groups.filter(g => !["BASE", "CLOSE", "FG"].includes(g) &&
      !checks.some(c => c.app === entry.app && c.groups.includes(g)));
    if (unmapped.length) gaps.push(entry.app + ": no native mapping for " + unmapped.join(","));
  }
  const results = cases.map(({ app, id }) => ({ app, id, variant: "default", status: "NOT RUN" }));
  const report = { schema_version: schema, action, scope, parent, basis, registration, selection, gaps, checks, cases, results };
  report.native_result_sha256 = resultDigest(report);
  report.summary = summarize(report);
  if (report.summary.native.FAIL) process.exitCode = 1;
  else if (action !== "plan" && (!checks.length || report.summary.native.BLOCKED || missing.length)) process.exitCode = 3;
  if (options.summary) {
    delete report.results;
    delete report.cases;
  }
  return report;
}
