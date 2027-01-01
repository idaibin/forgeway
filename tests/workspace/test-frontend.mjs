import test from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, symlinkSync, rmSync, renameSync, realpathSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../../skills/forgeway/tooling/forgeway.mjs", import.meta.url));
// These isolated fixture profiles exercise registration, routing and exit handling;
// only the declared synthetic UI scanner case below exercises actual markup rules.
function fixture(t) {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), "frontend-")));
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
  function runAt(dir, code, ...args) {
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT; // Exercise the standalone CLI, not a recursive test worker.
    const result = spawnSync(process.execPath, [cli, "frontend", ...args], { cwd: dir, env, encoding: "utf8", timeout: 30000 });
    assert.equal(result.status, code, result.stderr + result.stdout.slice(0, 600));
    return JSON.parse(result.stdout || result.stderr);
  }
  function guidance(code, ...args) {
    const out = spawnSync(process.execPath, [cli, "workspace", "guidance", ".", ...args], { cwd, encoding: "utf8" });
    assert.equal(out.status, code, out.stderr);
    return JSON.parse(out.stdout);
  }
  return { cwd, git, put, profile, guidance, runAt, run: (...args) => runAt(cwd, ...args) };
}

test("generic catalog and clean scope, exact selection, invalid flags and read-only output", t => {
  const { run, cwd } = fixture(t);
  assert.equal(run(0, "plan").summary.templates, 0);
  const all = run(0, "plan", "--all");
  const catalog = readFileSync(new URL("../../skills/forgeway/standards/frontend-cases.md", import.meta.url), "utf8");
  const catalogIds = [...catalog.matchAll(/^\| ([A-Z]+-\d{2}) \|/gm)].map(([, id]) => id);
  assert.deepEqual(all.cases.map(row => row.id).sort(), catalogIds.sort());
  assert.equal(all.summary.counts["NOT RUN"], catalogIds.length);
  const cases = new Map(all.cases.map(row => [row.id, row]));
  assert.equal(cases.size, catalogIds.length);
  assert.match(cases.get("QUALITY-11").steps, /最低支持版本与最新兼容版本/);
  assert.match(cases.get("QUALITY-06").steps, /循环进出.*有缓存时.*淘汰/);
  assert.match(cases.get("START-01").steps, /必要读取延迟/);
  assert.match(cases.get("START-01").expect, /等待与失败.*读取失败不误判未登录/);
  assert.match(cases.get("NAV-08").steps, /B 仍在请求中.*释放 A 的成功、失败和 finally/);
  assert.match(cases.get("QUALITY-15").steps, /Service Worker.*HTTP 缓存和源站/);
  assert.match(cases.get("QUALITY-15").expect, /零传输不能证明零请求/);
  assert.match(cases.get("NAV-12").steps, /身份切换/);
  assert.match(cases.get("CAR-05").expect, /越阈值后取消也不提交切换/);
  assert.match(cases.get("COMP-02").steps, /受影响消费者.*有效的对照样本.*长内容、容器和主题.*事件载荷和次数.*未受影响维度复用有效证据/u);
  assert.match(cases.get("COMP-02").expect, /同一公共合同.*内嵌动作不重复触发主动作.*不以正确 emit 代证.*不同角色/u);
  assert.match(cases.get("COMP-02").steps, /绑定业务回调及合同规定的最终可见状态、路由或数据/u);
  assert.match(cases.get("COMP-08").steps, /业务回调实际产生的最终状态／路由／数据/u);
  assert.match(cases.get("COMP-08").expect, /证据有效则复用.*单点修复保留其余排除依据/u);
  assert.match(cases.get("COMP-02").steps, /真实消费者命中主动作、边缘、独立内嵌动作；App 主导航项还核整行／卡/u);
  assert.match(cases.get("COMP-02").expect, /App 有主导航时标题、内容、留白.*允许查看的只读详情仍整区进入.*对目标主导航无权限者不假可点/u);
  assert.match(cases.get("SPACE-02").steps, /整个组容器和各按钮外框、同排、宽高.*可见按钮数量/u);
  assert.match(cases.get("SPACE-02").expect, /同行、同高、等间距.*可见按钮数平均分配可用空间.*真实不同角色.*组几何及实际动作完成证据/u);
  assert.match(cases.get("COMP-15").steps, /完整页面.*默认、空、忙、成功、失败、权限、恢复/u);
  assert.match(cases.get("COMP-15").expect, /无重复品牌、口号、同义副标题/u);
  assert.match(cases.get("COMP-15").expect, /必要业务信息、状态、校验、风险告知、可访问名称/u);
  assert.match(cases.get("COMP-15").expect, /未完成语义审查不判通过，机器检查不得替代/u);
  assert.equal(all.results.find(row => row.id === "COMP-15").status, "NOT RUN");
  assert.equal(run(0, "plan", "--id", "IOS-02,CAR-16").cases.length, 2);
  assert.ok(run(0, "plan", "--group", "KA").cases.every(c => c.id.startsWith("KA-")));
  for (const args of [["--group", "BAD"], ["--id", "CAR-1"], ["--all", "--changed"], ["--id", ""],
    ["--app", "missing"], ["--help", "--output", "leak"], ["--file", "../other"]]) run(2, "plan", ...args);
  assert.ok(!existsSync(join(cwd, "leak")));
  run(3, "test", "--all");
});

test("COMP-15 native pass cannot close missing rendered copy review", t => {
  const { profile, put, run } = fixture(t);
  const file = "ui.test.mjs";
  profile({ web: { checks: [{ groups: ["COMP"], files: [file] }],
    requiredChecks: { "COMP-01": [file] } } });
  // Passing native test intentionally has no copy-review evidence.
  put("tests/" + file, 'import test from "node:test"; import assert from "node:assert/strict"; test("component present", () => assert.ok(true));');
  const report = run(0, "test", "--id", "COMP-15");
  assert.equal(report.summary.native.PASS, 1);
  assert.equal(report.results[0].status, "NOT RUN");
  put("result.json", JSON.stringify(report));
  const checked = run(3, "report", "--input", "result.json");
  assert.equal(checked.summary.first_outstanding["NOT RUN"].id, "COMP-15");
  assert.match(checked.summary.key_acceptance.find(row => row.id === "COMP-15").requirement,
    /有可见影响不得 N\/A.*实际排除观察和可回读证据.*报告只校验结构/u);
  Object.assign(report.results[0], { status: "N/A", reason: "静态检查即可，无需审查文案" });
  put("result.json", JSON.stringify(report));
  run(2, "report", "--input", "result.json");
  Object.assign(report.results[0], { actual: "fixture: changed string is internal log only; no rendered consumer",
    reason: "no user-visible impact", evidence: ["synthetic-source-impact-exclusion"] });
  put("result.json", JSON.stringify(report));
  assert.equal(run(0, "report", "--input", "result.json").summary.counts["N/A"], 1);
  // Synthetic manual results exercise propagation, not a semantic classifier.
  Object.assign(report.results[0], { status: "FAIL", actual: "fixture: repeated explanatory subtitle", evidence: ["synthetic-copy-review-red"] });
  put("result.json", JSON.stringify(report));
  assert.equal(run(1, "report", "--input", "result.json").summary.counts.FAIL, 1);
  Object.assign(report.results[0], { status: "PASS", actual: "fixture: required amount and action kept; duplicate removed", evidence: ["synthetic-copy-review-green"] });
  put("result.json", JSON.stringify(report));
  assert.equal(run(0, "report", "--input", "result.json").summary.counts.PASS, 1);
});

test("known copy resources select exact COMP-15; ambiguous script review remains explicit", t => {
  const { cwd, profile, put, git, run } = fixture(t);
  const planned = [
    ["src/locales/zh-CN.json", '{"summary":"旧文案"}', '{"summary":"新文案"}'],
    ["src/auth/messages.ts", 'export const hint = "旧文案";', 'export const hint = "新文案";'],
    ["src/pages/fees.ts", 'export const subtitle = "旧文案";', 'export const subtitle = "新文案";'],
    ["src/pages/fees.vue", '<template><Page title="费用"/></template>', '<template><Page title="费用" subtitle="记一次"/></template>'],
    ["src/api/client.ts", "const timeout = 500", "const timeout = 700"],
    ["backend/src/api/messages.ts", 'const message = "request timeout";', 'const message = "request expired";']
  ];
  const copy = "copy.test.mjs", unrelated = "unrelated.test.mjs";
  profile({ web: { checks: [{ groups: ["COMP"], files: [copy] }, { groups: ["COMP"], files: [unrelated] }],
    requiredChecks: { "COMP-01": [unrelated], "COMP-15": [copy] } } });
  for (const name of [copy, unrelated])
    put("tests/" + name, 'import test from "node:test"; test("fixture", () => {})');
  for (const [file, before] of planned) put(file, before);
  git("add", "."); git("commit", "-qm", "copy scope basis");
  for (const [file, , after] of planned) {
    put(file, after);
    const plan = run(0, "plan", "--changed");
    const comp = plan.cases.filter(row => row.id.startsWith("COMP-")).map(row => row.id);
    if (file.includes("/locales/") || file === "src/auth/messages.ts") {
      assert.deepEqual(comp, ["COMP-15"], file);
      assert.deepEqual(plan.checks.filter(check => check.groups.includes("COMP")).flatMap(check => check.files), [copy], file);
    } else if (file.endsWith(".vue")) {
      assert.ok(comp.includes("COMP-15") && comp.includes("COMP-01"), file);
    } else {
      assert.ok(!comp.includes("COMP-15"), file);
      if (file === "src/pages/fees.ts") {
        assert.ok(plan.gaps.some(gap => gap.includes("frontend plan --id COMP-15")), file);
        assert.equal(run(0, "plan", "--id", "COMP-15").cases[0].id, "COMP-15");
      } else assert.ok(!plan.gaps.some(gap => gap.includes("frontend plan --id COMP-15")), file);
    }
    git("checkout", "--", file);
  }
  put("src/locales/brand.json", '{"summary":"新增"}');
  assert.deepEqual(run(0, "plan", "--changed").cases.filter(row => row.id.startsWith("COMP-")).map(row => row.id), ["COMP-15"]);
  rmSync(join(cwd, "src/locales/brand.json"));
  profile({ web: { checks: [{ groups: ["COMP"], files: [unrelated] }],
    requiredChecks: { "COMP-01": [unrelated] } } });
  git("add", "."); git("commit", "-qm", "manual only copy review");
  put("src/locales/zh-CN.json", '{"summary":"更新"}');
  const manual = run(0, "plan", "--changed");
  assert.deepEqual(manual.cases.filter(row => row.id.startsWith("COMP-")).map(row => row.id), ["COMP-15"]);
  assert.ok(!manual.checks.some(check => check.groups.includes("COMP")));
});

// Synthetic project's declarative page format; Forgeway runs its registered
// validator and propagates its result, it does not parse framework templates.
test("COMP-01 propagates a project-wide UI gate, including violations outside the passing home page", t => {
  const { profile, put, run } = fixture(t);
  const file = "ui.test.mjs", key = "COMP-01";
  const app = { requiredChecks: { [key]: [file] }, checks: [{ groups: ["COMP"], files: [file] }] };
  profile({ web: app });
  const page = ["Layout", ["Card", ["slot:detail", ["div", ["Text", "课程"]]]]];
  put("pages/home.json", JSON.stringify(page));
  const writeDetail = tree => put("pages/detail.json", JSON.stringify(tree));
  writeDetail(page);
  put("tests/" + file, `
    import test from "node:test"; import assert from "node:assert/strict";
    import { readdirSync, readFileSync } from "node:fs";
    test("all declarative pages use the project's public UI", () => {
      const names = readdirSync("../pages").filter(name => name.endsWith(".json"));
      assert.ok(names.length > 0);
      function inspect(node, parent) {
        assert.ok(Array.isArray(node));
        const [type, ...children] = node;
        if (type === "Text") { assert.equal(children.length, 1); assert.equal(typeof children[0], "string"); return; }
        if (type === "slot:detail") assert.equal(parent, "Card");
        else if (type === "div") assert.equal(parent, "slot:detail");
        else assert.ok(["Layout", "Card", "Icon"].includes(type), type);
        for (const child of children) inspect(child, type);
      }
      for (const name of names) inspect(JSON.parse(readFileSync("../pages/" + name)), null);
    });`);
  const gate = code => run(code, "test", "--id", key, "--app", "web");
  assert.deepEqual(gate(0).summary.native, { PASS: 1 });
  for (const bad of [["div"], ["Card", ["div"]], ["Layout", ["slot:detail", ["div"]]],
    ["Card", ["slot:detail", ["button"]]], ["Layout", "raw title"], ["Layout", { style: "font-size:17px" }]]) {
    writeDetail(bad);
    assert.deepEqual(gate(1).summary.native, { FAIL: 1 }, JSON.stringify(bad));
  }
  writeDetail(page);
  assert.deepEqual(gate(0).summary.native, { PASS: 1 });
  put("tests/other.test.mjs", 'import test from "node:test"; test("unrelated", () => {});');
  profile({ web: { ...app, checks: [{ groups: ["COMP"], files: ["other.test.mjs"] }] } });
  assert.match(gate(3).basis.missing_required_checks.join(), /COMP-01.*ui\.test\.mjs/);
});

// The fixture uses a project-owned declarative page format and an independently
// accepted role contract. It exercises the native scanner/contract-test mapping
// and action model, not universal semantic detection, DOM bubbling or real UI.
test("COMP-02 detects a shared-card shell with forked consumer behavior", t => {
  const { profile, put, run } = fixture(t);
  const file = "roles.test.mjs";
  profile({ web: { checks: [{ groups: ["COMP"], files: [file] }],
    requiredChecks: { "COMP-01": [file], "COMP-02": [file], "COMP-08": [file] } } });
  const detail = { variant: "detail", hits: ["title", "content", "edge", "blank"], nested: "edit", text: "inline-value" };
  const button = { variant: "button", hits: ["primary-button"], nested: null, text: "inline-value" };
  const info = { variant: "summary", hits: [], nested: null, text: "readable-wrap" };
  put("contract.json", JSON.stringify({
    courses: detail, recharge: detail, specialAction: button, overview: info
  }));
  put("src/shared-card.mjs", `
    const variants = {
      detail: { hits: ["title", "content", "edge", "blank"], nested: "edit", text: "inline-value" },
      button: { hits: ["primary-button"], nested: null, text: "inline-value" },
      summary: { hits: [], nested: null, text: "readable-wrap" }
    };
    export function publicCard({ variant, record }) {
      const shared = variants[variant];
      return { display: { title: record.title, amount: record.amount, text: shared.text },
        primaryButton: variant === "button",
        activate(target, emit) {
          if (target === "nested" && shared.nested) {
            emit({ actionKey: shared.nested, id: record.id });
            return;
          }
          if (shared.hits.includes(target)) emit({ actionKey: "detail", id: record.id });
        }
      };
    }
    export function mount(page) {
      const card = publicCard(page.props);
      let route = "/list";
      return { display: { ...card.display, ...(page.localText ? { text: page.localText } : {}) },
        primaryButton: card.primaryButton || Boolean(page.localButton),
        visibleRoute: () => route,
        click(target) {
          const events = [];
          const boundCallback = event => {
            events.push(event);
            if (page.noopAction !== event.actionKey) route = "/" + event.actionKey + "/" + event.id;
          };
          card.activate(target, boundCallback);
          if ((page.localClicks ?? []).includes(target))
            boundCallback({ actionKey: "detail", id: page.props.record.id });
          return events;
        }
      };
    }
  `);
  const page = (variant, id) => ({ component: "PublicCard", props: {
    variant, record: { id, title: "允许的很长名称，不能因固定视觉角色丢失内容", amount: "1234567.89 元" }
  } });
  const pages = { courses: page("detail", 1), recharge: page("detail", 2),
    specialAction: page("button", 3), overview: page("summary", 4) };
  const write = (name, value) => put("pages/" + name + ".json", JSON.stringify(value));
  for (const [name, value] of Object.entries(pages)) write(name, value);
  put("tests/" + file, `
    import test from "node:test"; import assert from "node:assert/strict";
    import { readdirSync, readFileSync } from "node:fs";
    import { mount } from "../src/shared-card.mjs";
    const read = file => JSON.parse(readFileSync(file, "utf8"));
    const approved = read("../contract.json");
    const names = readdirSync("../pages").map(x => x.replace(/\.json$/, "")).sort();
    test("every declared consumer follows its approved public contract", () => {
      assert.deepEqual(names, Object.keys(approved).sort());
      for (const name of names) {
        const page = read("../pages/" + name + ".json"), expected = approved[name];
        assert.equal(page.component, "PublicCard", name);
        assert.equal(page.props.variant, expected.variant, name);
        assert.equal(page.localButton, undefined, name);
        assert.equal(page.localText, undefined, name);
        assert.deepEqual(page.localClicks ?? [], [], name);
      }
    });
    test("actual shared action dispatch and information roles match independently expected consumers", () => {
      for (const name of names) {
        const page = read("../pages/" + name + ".json"), expected = approved[name];
        const card = mount(page), record = page.props.record;
        assert.equal(card.primaryButton, expected.variant === "button", name);
        assert.deepEqual(card.display, { title: record.title, amount: record.amount, text: expected.text }, name);
        for (const target of ["title", "content", "edge", "blank", "primary-button", "nested"]) {
          const actionKey = target === "nested" ? expected.nested : expected.hits.includes(target) ? "detail" : null;
          const triggered = mount(page);
          assert.deepEqual(triggered.click(target), actionKey ? [{ actionKey, id: record.id }] : [], name + ":" + target);
          assert.equal(triggered.visibleRoute(), actionKey ? "/" + actionKey + "/" + record.id : "/list", name + ":" + target);
        }
      }
    });
  `);
  const verify = code => run(code, "test", "--id", "COMP-01,COMP-02,COMP-08");
  assert.deepEqual(verify(0).summary.native, { PASS: 1 });
  // All pages still use PublicCard. A page that recreates a detail button over
  // a passive shell instead of the agreed whole-card variant must fail.
  write("recharge", { ...page("summary", 2), localButton: true, localClicks: ["primary-button"] });
  assert.deepEqual(verify(1).summary.native, { FAIL: 1 });
  // The correct role with a duplicate nested-to-primary event is also red.
  write("recharge", { ...pages.recharge, localClicks: ["nested"] });
  assert.deepEqual(verify(1).summary.native, { FAIL: 1 });
  // The same text token does not authorize a page-local semantic display override.
  write("recharge", { ...pages.recharge, localText: "readable-wrap" });
  assert.deepEqual(verify(1).summary.native, { FAIL: 1 });
  // This consumer still emits the exact correct event, but the bound detail
  // callback no longer changes its route. Static contract remains green.
  write("recharge", { ...pages.recharge, noopAction: "detail" });
  const noop = verify(1);
  assert.deepEqual(noop.summary.native, { FAIL: 1 });
  assert.equal(noop.checks[0].metrics.pass, 1);
  assert.equal(noop.checks[0].metrics.fail, 1);
  write("recharge", pages.recharge);
  const pass = verify(0);
  assert.deepEqual(pass.summary.native, { PASS: 1 });
  assert.ok(pass.results.every(row => row.status === "NOT RUN"));
});

test("COMP-02 and COMP-08 exclusions need observations; valid old evidence stays PASS", t => {
  const { git, put, run } = fixture(t);
  put("src/api/client.ts", "const timeout = 500");
  git("add", "."); git("commit", "-qm", "internal api basis");
  put("src/api/client.ts", "const timeout = 700");
  assert.ok(!run(0, "plan", "--changed").cases.some(row => ["COMP-02", "COMP-08"].includes(row.id)));
  const report = run(0, "plan", "--id", "COMP-02,COMP-08,COMP-15");
  const writeReport = code => {
    put("result.json", JSON.stringify(report));
    return run(code, "report", "--input", "result.json");
  };
  writeReport(3);
  for (const row of report.results)
    Object.assign(row, { status: "N/A", reason: "已套公共Card，静态通过" });
  const copy = report.results.find(row => row.id === "COMP-15");
  Object.assign(copy, { actual: "internal timeout only; no copy consumers", reason: "no copy impact", evidence: ["evidence/source-impact.json"] });
  writeReport(2);
  // A real source-bound exclusion can be recorded from this fixture. The
  // report validates structure, not the source or human conclusion itself.
  put("evidence/source-impact.json", JSON.stringify({ changed: "src/api/client.ts", observed: "internal timeout; no UI role or copy dependency" }));
  const roles = report.results.filter(row => row.id !== "COMP-15");
  Object.assign(roles[0], { actual: "internal timeout changes no shared UI role", reason: "no applicable role impact", evidence: ["evidence/source-impact.json"] });
  writeReport(2);
  Object.assign(roles[1], { actual: "no affected same-role consumer", reason: "no applicable caller impact", evidence: ["evidence/source-impact.json"] });
  const excluded = writeReport(0);
  assert.equal(excluded.summary.counts["N/A"], 3);
  for (const row of roles) {
    assert.match(excluded.summary.key_acceptance.find(entry => entry.id === row.id).requirement,
      new RegExp("N/A 仅限确实无适用同角色.*可回读证据.*报告只校验结构", "u"));
  }
  // The reviewed, unchanged consumer has a previous valid receipt. A new
  // report can reuse it as PASS without executing an unrelated native suite.
  put("evidence/prior-consumer.json", JSON.stringify({ source: "src/card.vue", accepted: "unchanged contract and target" }));
  for (const row of roles) Object.assign(row, { status: "PASS", actual: "unchanged consumer with prior applicable evidence",
    evidence: ["evidence/prior-consumer.json"] });
  const reused = writeReport(0);
  assert.equal(reused.summary.counts.PASS, 2);
  assert.equal(reused.summary.counts["N/A"], 1);
  assert.deepEqual(reused.summary.native, {});
});

// Isolated project grammar: the existing CLI executes a specific accepted
// shared group/row contract. Layout boxes and taps below are a synthetic model,
// not browser-measured pixels, native gestures or a generic UI classifier.
test("ordinary peer-group geometry and App navigation defaults preserve approved variants", t => {
  const { profile, put, run } = fixture(t);
  const file = "defaults.test.mjs";
  profile({ web: { checks: [{ groups: ["COMP", "SPACE"], files: [file] }],
    requiredChecks: { "COMP-01": [file], "COMP-02": [file], "SPACE-02": [file] } } });
  const buttons = (count, hidden = []) => Array.from({ length: count }, (_, i) =>
    ({ id: i + 1, visible: !hidden.includes(i + 1), emphasis: i ? "secondary" : "primary" }));
  const pages = {
    editor: { group: "ordinary", width: 320, buttons: buttons(2), row: "nav", id: 101 },
    course: { group: "ordinary", width: 350, buttons: buttons(3, [2]), row: "nav", id: 202 },
    toolbar: { group: "toolbar", width: 320, buttons: buttons(2), row: "independent", id: 303 },
    readonly: { group: "risk-separate", width: 320, buttons: buttons(1), row: "readonly", id: 404 },
    readOnlyDetail: { group: "toolbar", width: 320, buttons: buttons(1), row: "nav", canEdit: false, id: 505 }
  };
  const expected = Object.fromEntries(Object.entries(pages).map(([name, p]) =>
    [name, { group: p.group, row: p.row, canEdit: p.canEdit !== false }]));
  put("approved.json", JSON.stringify(expected));
  put("src/shared-defaults.mjs", `
    export function mount(page) {
      const visible = page.buttons.filter(x => x.visible), gap = 8;
      const equal = (page.width - (visible.length - 1) * gap) / visible.length;
      let left = 0, state = "/list";
      const boxes = visible.map((button, i) => {
        const width = page.fixedWidth?.[i] ?? (page.group === "ordinary" ? equal :
          page.group === "toolbar" ? 32 + i * 16 : 104);
        const box = { id: button.id, left, top: page.splitRow && i ? 48 : 0, width, height: 44, emphasis: button.emphasis };
        left += width + gap;
        return box;
      });
      const rowTargets = page.row === "nav" ? ["title", "value", "blank", "edge", "arrow"] :
        page.row === "independent" ? ["utility-icon"] : [];
      return { boxes, gap, feedback: page.row !== "readonly", arrow: page.row === "nav",
        tapRow(target) {
          if (page.row === "nav" && page.canEdit !== false && target === "nested") state = "/edit/" + page.id;
          else if (rowTargets.includes(target)) state = (page.row === "independent" ? "/utility/" : "/detail/") + page.id;
          return state;
        },
        tapButton(id) {
          if (boxes.some(box => box.id === id)) state = "/action/" + id;
          return state;
        }
      };
    }
  `);
  const write = (name, page) => put("pages/" + name + ".json", JSON.stringify(page));
  for (const [name, page] of Object.entries(pages)) write(name, page);
  put("tests/" + file, `
    import test from "node:test"; import assert from "node:assert/strict";
    import { readdirSync, readFileSync } from "node:fs";
    import { mount } from "../src/shared-defaults.mjs";
    const read = name => JSON.parse(readFileSync(name, "utf8"));
    const roles = read("../approved.json");
    const names = readdirSync("../pages").map(name => name.slice(0, -5)).sort();
    const near = (a, b) => Math.abs(a - b) < 1e-8; // synthetic arithmetic only, not a production UI tolerance.
    test("actual group container geometry and all visible actions", () => {
      assert.deepEqual(names, Object.keys(roles).sort());
      for (const name of names) {
        const page = read("../pages/" + name + ".json"), role = roles[name].group;
        assert.equal(page.group, role);
        assert.equal(page.fixedWidth, undefined);
        assert.equal(page.splitRow, undefined);
        const visible = page.buttons.filter(button => button.visible);
        const { boxes, gap } = mount(page);
        assert.deepEqual(boxes.map(b => b.id), visible.map(b => b.id));
        assert.deepEqual(boxes.map(b => b.emphasis), visible.map(b => b.emphasis));
        if (role === "ordinary") {
          const expectedWidth = (page.width - (boxes.length - 1) * gap) / boxes.length;
          boxes.forEach((box, i) => {
            assert.ok(near(box.width, expectedWidth), name);
            assert.equal(box.height, boxes[0].height);
            assert.equal(box.top, boxes[0].top);
            assert.ok(near(box.left, i * (expectedWidth + gap)), name);
          });
          assert.ok(near(boxes.at(-1).left + boxes.at(-1).width, page.width), name);
        } else assert.ok(boxes[0].width < page.width, name);
        for (const button of visible) assert.equal(mount(page).tapButton(button.id), "/action/" + button.id);
        for (const button of page.buttons.filter(button => !button.visible))
          assert.equal(mount(page).tapButton(button.id), "/list");
      }
    });
    test("App default row hit areas and actual navigation result", () => {
      for (const name of names) {
        const page = read("../pages/" + name + ".json"), role = roles[name].row;
        assert.equal(page.row, role);
        assert.equal(mount(page).feedback, role !== "readonly");
        assert.equal(mount(page).arrow, role === "nav");
        for (const target of ["title", "value", "blank", "edge", "arrow", "nested", "utility-icon"]) {
          const primary = role === "nav" && ["title", "value", "blank", "edge", "arrow"].includes(target);
          const nested = role === "nav" && roles[name].canEdit && target === "nested";
          const independent = role === "independent" && target === "utility-icon";
          const next = primary ? "/detail/" + page.id : nested ? "/edit/" + page.id : independent ? "/utility/" + page.id : "/list";
          assert.equal(mount(page).tapRow(target), next, name + ":" + target);
        }
      }
    });
  `);
  const verify = code => run(code, "test", "--id", "COMP-02,SPACE-02");
  assert.deepEqual(verify(0).summary.native, { PASS: 1 });
  // Ordinary peers must equalize the *group*, not just individual public buttons.
  write("editor", { ...pages.editor, fixedWidth: [80, 240] });
  assert.deepEqual(verify(1).summary.native, { FAIL: 1 });
  write("editor", { ...pages.editor, splitRow: true });
  assert.deepEqual(verify(1).summary.native, { FAIL: 1 });
  write("editor", pages.editor);
  // The same App main navigation cannot be replaced by a tiny independent trigger.
  write("course", { ...pages.course, row: "independent" });
  assert.deepEqual(verify(1).summary.native, { FAIL: 1 });
  write("course", { ...pages.course, width: 320, buttons: buttons(3) });
  // A viewer may open the approved read-only detail even though nested edit
  // is unavailable. Treating its row as non-navigable because edit is denied is red.
  write("readOnlyDetail", { ...pages.readOnlyDetail, row: "readonly" });
  assert.deepEqual(verify(1).summary.native, { FAIL: 1 });
  write("readOnlyDetail", pages.readOnlyDetail);
  const pass = verify(0);
  assert.deepEqual(pass.summary.native, { PASS: 1 });
  assert.ok(pass.results.every(row => row.status === "NOT RUN"));

  // The native geometry check cannot be used as a reason-only manual skip.
  // Reuse the already executed native suite instead of rerunning it for reporting.
  const plan = pass;
  const role = plan.results.find(row => row.id === "COMP-02");
  const groupRow = plan.results.find(row => row.id === "SPACE-02");
  put("evidence/shared-role.json", JSON.stringify({ scope: "synthetic accepted navigation model" }));
  Object.assign(role, { status: "PASS", actual: "synthetic accepted shared-role observation", evidence: ["evidence/shared-role.json"] });
  const report = code => {
    put("result.json", JSON.stringify(plan));
    return run(code, "report", "--input", "result.json");
  };
  assert.equal(report(3).summary.first_outstanding["NOT RUN"].id, "SPACE-02");
  Object.assign(groupRow, { status: "N/A", reason: "都用公共Button，静态通过" });
  report(2);
  // A separate, genuinely unrelated synthetic source scope exercises the
  // legitimate exclusion rather than labeling the changed group as unaffected.
  const unrelated = fixture(t);
  unrelated.put("src/api/client.ts", "const timeout = 500");
  unrelated.git("add", "."); unrelated.git("commit", "-qm", "api basis");
  unrelated.put("src/api/client.ts", "const timeout = 700");
  assert.ok(!unrelated.run(0, "plan", "--changed").cases.some(row => row.id === "SPACE-02"));
  const exclusion = unrelated.run(0, "plan", "--id", "SPACE-02");
  unrelated.put("evidence/unrelated-source.json", JSON.stringify({ scope: "src/api/client.ts timeout only", affectedGroups: [] }));
  Object.assign(exclusion.results[0], { status: "N/A", reason: "no applicable group impact",
    actual: "internal API timeout, no group consumer", evidence: ["evidence/unrelated-source.json"] });
  unrelated.put("result.json", JSON.stringify(exclusion));
  const excluded = unrelated.run(0, "report", "--input", "result.json");
  assert.equal(excluded.summary.counts["N/A"], 1);
  assert.match(excluded.summary.key_acceptance.find(row => row.id === "SPACE-02").requirement, /同行、同高、等间距.*实际组几何.*实际排除观察和可回读证据/u);
  put("evidence/prior-group.json", JSON.stringify({ scope: "unchanged accepted ordinary group and actual action contract", native: pass.summary.native }));
  Object.assign(groupRow, { status: "PASS", actual: "prior applicable unchanged group result",
    evidence: ["evidence/prior-group.json"] });
  assert.equal(report(0).summary.counts.PASS, 2);
});

test("explicit and inferred UI red-line acceptance requires a registered scanner", t => {
  const { profile, put, run, guidance } = fixture(t);
  const file = "ui.test.mjs";
  const other = "unrelated.test.mjs";
  const app = { include: ["COMP-12"], checks: [
    { groups: ["COMP"], files: [other] }, { groups: ["FORM"], files: [other] }
  ] };
  put("AGENTS.md", "[cases](tests/forgeway.frontend.json)\n" + guidance(0).managed_rules);
  put("src/hidden.tsx", "export const Hidden = () => <button style={{color:'red'}}>bad</button>;");
  put("tests/" + other, 'import test from "node:test"; test("unrelated", () => {});');
  profile({ web: app });
  const selectors = [["--id", "COMP-01"], ["--id", "COMP-12"], ["--group", "COMP"], ["--all"], ["--file", "src/hidden.tsx"]];
  for (const args of selectors) {
    const report = run(3, "test", "--app", "web", ...args);
    assert.match(report.basis.missing_required_checks.join(), /web:.*COMP-01/);
  }
  const registered = run(3, "check");
  assert.equal(registered.valid, false);
  assert.match(registered.issues.join(), /web:.*COMP-01/);
  // Exact unrelated execution and another selected group are not "red-line passed".
  assert.equal(run(0, "test", "--group", "FORM").summary.native.PASS, 1);
  assert.equal(run(0, "test", "--file", "tests/" + other).summary.native.PASS, 1);
  // Merely naming an unselected scan is also a registration miss.
  profile({ web: { ...app, requiredChecks: { "COMP-01": [file] } } });
  for (const args of selectors)
    assert.match(run(3, "review", "--app", "web", ...args).basis.missing_required_checks.join(), /COMP-01.*ui\.test\.mjs/);
});

test("render source extensions select the mandatory UI gate without relying on component keywords", t => {
  const { cwd, git, profile, put, run } = fixture(t);
  const kinds = [
    ["jsx", "export default () => <button style={{color:'red'}}>bad</button>;", "export default () => <UiButton />;"],
    ["wxml", "<button style='color:red'>bad</button>", "<ui-button />"]
  ];
  const file = "scan.test.mjs";
  const cases = [{ id: "BIZ-01", title: "Page", steps: "Inspect", expect: "Valid", evidence: "源" }];
  put(".gitignore", "tests/ran\n");
  put("tests/unrelated.test.mjs", 'import test from "node:test"; test("unrelated", () => {});');
  profile({ web: { cases, checks: [{ groups: ["BIZ", "SPACE"], files: ["unrelated.test.mjs"] }] } });
  git("add", ".");
  git("commit", "-qm", "unrelated mapping");
  for (const [ext, bad] of kinds) {
    const path = "src/pages/home." + ext;
    put(path, bad);
    // The page path already matches BIZ; the added markup matches SPACE too.
    // Neither fact may replace the COMP-01 scan.
    for (const args of [["--file", path], ["--changed"]]) {
      const report = run(3, "test", ...args);
      assert.ok(report.selection[0].groups.includes("COMP"), path);
      assert.match(report.basis.missing_required_checks.join(), /COMP-01/);
      assert.deepEqual(report.summary.native, { PASS: 1 });
    }
    rmSync(join(cwd, path));
  }

  // The fixture owns exactly these two source forms. This is a real failing/passing
  // native assertion on the changed files, not an AST implementation for JSX/WXML.
  put("tests/" + file, `
    import test from "node:test"; import assert from "node:assert/strict";
    import { appendFileSync, readdirSync, readFileSync } from "node:fs";
    const approved = ${JSON.stringify(Object.fromEntries(kinds.map(([ext, , good]) => [ext, good])))};
    test("fixture gate inspects both declared page formats", () => {
      const names = readdirSync("../src/pages");
      assert.ok(names.length > 0);
      for (const name of names) {
        appendFileSync("ran", name + String.fromCharCode(10));
        assert.equal(readFileSync("../src/pages/" + name, "utf8"), approved[name.split(".").at(-1)]);
      }
    });`);
  profile({ web: { cases, checks: [{ groups: ["BIZ", "SPACE", "COMP"], files: [file] }],
    requiredChecks: { "COMP-01": [file] } } });
  git("add", "tests");
  git("commit", "-qm", "static gate mapping");
  for (const [ext, bad, good] of kinds) {
    const path = "src/pages/home." + ext;
    put(path, bad);
    assert.deepEqual(run(1, "test", "--changed").summary.native, { FAIL: 1 });
    put(path, good);
    assert.deepEqual(run(0, "test", "--file", path).summary.native, { PASS: 1 });
    rmSync(join(cwd, path));
  }
  assert.deepEqual(readFileSync(join(cwd, "tests/ran"), "utf8").trim().split("\n"),
    kinds.flatMap(([ext]) => ["home." + ext, "home." + ext]));
  for (const ext of ["html", "htm", "svelte", "astro", "nvue", "sass", "tsx", "uvue"]) {
    const plan = run(0, "plan", "--file", "src/pages/home." + ext);
    assert.ok(plan.cases.some(row => row.id === "COMP-01"), ext);
  }
  for (const path of ["server/api/home.js", "src/pages/home.jsx.bak", "src/pages/home.wxml.mock"])
    assert.ok(!run(0, "plan", "--file", path).cases.some(row => row.id === "COMP-01"), path);
  put("src/pages/home.wxml", "<input/>");
  const newFile = run(0, "plan", "--changed");
  assert.ok(newFile.selection[0].groups.includes("FORM"), "new WXML content is read");
});

test("inferred full-suite work needs an explicit scope before executing", t => {
  const { cwd, git, put, profile, run } = fixture(t);
  const files = [["COMP", "component"], ["AUTH", "auth"], ["CAR", "carousel"]];
  profile({ web: { include: ["CAR-01"], requiredChecks: {"COMP-01": ["component.test.mjs"]}, checks: files.map(([group, name]) => ({ groups: [group], files: [name + ".test.mjs"] })) } });
  put(".gitignore", "tests/runs\n");
  for (const [, name] of files) put("tests/" + name + ".test.mjs",
    `import test from "node:test"; import fs from "node:fs"; test("ran", () => fs.appendFileSync("runs", ${JSON.stringify(name + "\n")}));`);
  git("add", ".");
  git("commit", "-qm", "registered suites");
  const marker = join(cwd, "tests/runs");
  put("src/unknown.blob", "changed");
  const fallback = run(0, "plan", "--changed");
  assert.equal(fallback.selection[0].mode, "conservative");
  assert.equal(fallback.checks.length, 3);
  assert.deepEqual(run(3, "test", "--changed").summary.native, { BLOCKED: 3 });
  assert.ok(!existsSync(marker));

  rmSync(join(cwd, "src/unknown.blob"));
  put("src/banner.js", "const autoplay = true; const login = true;");
  const broad = run(0, "plan", "--changed");
  assert.equal(broad.selection[0].mode, "changed");
  assert.equal(broad.selection[0].native_scope, "full");
  assert.match(broad.gaps.join(), /3.*--all/);
  assert.deepEqual(run(3, "review", "--changed").summary.native, { BLOCKED: 3 });
  assert.ok(!existsSync(marker));

  put("src/banner.js", "const autoplay = false;");
  assert.deepEqual(run(0, "test", "--changed").summary.native, { PASS: 2 });
  assert.deepEqual(readFileSync(marker, "utf8").trim().split("\n"), ["component", "carousel"]);
  rmSync(marker);
  assert.deepEqual(run(0, "test", "--all").summary.native, { PASS: 3 });
  assert.deepEqual(readFileSync(marker, "utf8").trim().split("\n"), ["component", "auth", "carousel"]);
});

test("shared browser setup alone does not approve every consuming suite", t => {
  const { cwd, git, put, run } = fixture(t);
  const setup = "scripts/component.mjs";
  put("tests/forgeway.frontend.json", JSON.stringify({ sourceRoot: "..", browserSetup: setup, apps: {
    web: { checks: [
      { groups: ["COMP"], files: ["component.test.mjs"], browser: true },
      { groups: ["AUTH"], files: ["login.test.mjs"], browser: true }
    ] }
  } }));
  const good = 'import test from "node:test"; test("check", () => {})';
  put("tests/component.test.mjs", good);
  put("tests/login.test.mjs", good);
  put("tests/" + setup, "export {}");
  git("add", ".");
  git("commit", "-qm", "registered browser suites");
  put("tests/" + setup, 'import fs from "node:fs"; fs.appendFileSync("setup-ran", "x");');
  const plan = run(0, "plan", "--changed");
  assert.deepEqual(plan.checks.map(check => check.files), [["component.test.mjs"], ["login.test.mjs"]]);
  assert.equal(plan.selection[0].native_scope, "full");
  assert.deepEqual(run(3, "test", "--changed", "--browser").summary.native, { BLOCKED: 2 });
  assert.ok(!existsSync(join(cwd, "tests/setup-ran")));
  const browser = run(3, "test", "--group", "COMP", "--browser");
  assert.deepEqual(browser.summary.native, { PASS: 1 });
  assert.match(browser.basis.missing_required_checks.join(), /COMP-01/);
  assert.equal(readFileSync(join(cwd, "tests/setup-ran"), "utf8"), "x");
});

test("one shared changed test cannot silently run its unchanged suite siblings", t => {
  const { git, put, profile, run } = fixture(t);
  const shared = "component.test.mjs";
  const siblings = ["layout.test.mjs", "login.test.mjs"];
  profile({ web: { requiredChecks: {"COMP-01": [siblings[0]]}, checks: [
    { groups: ["COMP"], files: [shared, siblings[0]] },
    { groups: ["AUTH"], files: [shared, siblings[1]] }
  ] } });
  const good = 'import test from "node:test"; test("check", () => {})';
  for (const file of [shared, ...siblings]) put("tests/" + file, good);
  git("add", ".");
  git("commit", "-qm", "overlapping suites");
  put("tests/" + shared, good + "; // direct component change");
  assert.deepEqual(run(3, "test", "--changed").summary.native, { BLOCKED: 2 });
  assert.equal(run(0, "test", "--file", "tests/" + shared).checks[0].metrics.tests, 1);
  for (const file of siblings) put("tests/" + file, good + "; // direct sibling change");
  assert.deepEqual(run(0, "test", "--changed").summary.native, { PASS: 2 });
});

test("initialization failure, same-address history and HTTP cache select independent evidence", t => {
  const { put, run, cwd, profile } = fixture(t);
  const plan = run(0, "plan", "--id", "START-01,NAV-12,QUALITY-15");
  const cases = new Map(plan.cases.map(row => [row.id, row]));
  assert.equal(cases.size, 3);
  assert.match(cases.get("START-01").expect, /永久忙态/);
  assert.match(cases.get("NAV-12").steps, /URL 相同但身份不同/);
  assert.match(cases.get("QUALITY-15").expect, /应用内缓存和历史恢复不算 HTTP 缓存命中/);
  for (const file of ["src/App.vue", "src/bootstrap.ts"]) {
    put(file, file.endsWith(".vue") ? "<template><main/></template>" : "export const ready = true;");
    const startup = run(0, "plan");
    assert.equal(startup.selection[0].mode, "changed", file);
    assert.ok(startup.cases.some(c => c.id === "START-01"), file);
    assert.ok(!startup.cases.some(c => c.id === "NAV-12"), file);
    rmSync(join(cwd, file));
  }
  put("src/router.ts", "export const route = '/list';");
  const history = run(0, "plan");
  assert.equal(history.selection[0].mode, "changed");
  assert.ok(history.cases.some(c => c.id === "NAV-12"));
  assert.ok(!history.cases.some(c => c.id === "START-01"));
  profile({ web: {} });
  const absent = run(0, "plan", "--all");
  assert.ok(!absent.cases.some(c => c.id === "QUALITY-15"));
  profile({ web: {
    include: ["QUALITY-15"],
    cases: [{ id: "STATE-19", title: "Project upload", steps: "Choose several files",
      expect: "The model retains file identities", evidence: "态" }]
  } });
  const optedIn = run(0, "plan", "--all");
  assert.ok(optedIn.cases.some(c => c.id === "QUALITY-15"));
  assert.equal(optedIn.cases.find(c => c.id === "STATE-19")?.title, "Project upload");
  assert.ok(optedIn.cases.some(c => c.id === "START-01"));
});

test("icon and text clipping is a shared case selected by group, id and style changes", t => {
  const { put, git, run, cwd } = fixture(t);
  const clip = run(0, "plan", "--id", "COMP-16").cases;
  assert.equal(clip.length, 1);
  assert.match(clip[0].title + clip[0].steps + clip[0].expect, /裁切/);
  assert.equal(clip[0].evidence, "源图机");
  assert.ok(run(0, "plan", "--group", "COMP").cases.some(c => c.id === "COMP-16"));
  // Supported style and single-file component formats reach COMP on their own, without the FORM keyword.
  const styles = [["src/card.wxss", "top: -4rpx"], ["src/card.less", "margin-top: -4rpx"],
    ["src/views/Favorite.uvue", "overflow: hidden"], ["src/like-icon.wxss", "top: -4rpx"]];
  for (const [file] of styles) put(file, ".row-icon { display: block }");
  git("add", ".");
  git("commit", "-qm", "styles");
  for (const [file, rule] of styles) {
    put(file, `.row-icon { ${rule} }`);
    const plan = run(0, "plan", "--changed");
    assert.equal(plan.selection[0].mode, "changed", file);
    assert.ok(plan.selection[0].groups.includes("COMP"), file);
    assert.ok(!plan.selection[0].groups.includes("FORM"), file);
    assert.ok(plan.cases.some(c => c.id === "COMP-16"), file);
    git("checkout", "--", file);
  }
  // A name that only starts with a supported extension must keep the full-scope fallback.
  for (const file of ["src/like-icon.lesson", "src/like-icon.wxssx", "src/like-icon.uvuex"]) {
    put(file, ".row-icon { top: -4rpx }");
    const plan = run(0, "plan", "--changed");
    assert.equal(plan.selection[0].mode, "conservative", file);
    assert.ok(plan.cases.some(c => c.id === "COMP-16"), file);
    rmSync(join(cwd, file), { force: true });
  }
  // An unrecognised path still expands to the full scope instead of silently narrowing it.
  put("src/unknown.xyz", "unclassified");
  const fallback = run(0, "plan", "--changed");
  assert.equal(fallback.selection[0].mode, "conservative");
  assert.ok(fallback.cases.some(c => c.id === "COMP-16"));
});

test("DOM layer equivalence is a shared case selected by group, id and style changes", t => {
  const { put, git, run } = fixture(t);
  const layer = run(0, "plan", "--id", "COMP-17").cases;
  assert.equal(layer.length, 1);
  assert.equal(layer[0].evidence, "源图态机");
  assert.match(layer[0].title, /DOM 层级/);
  assert.match(layer[0].steps, /不设固定深度/);
  // Layer count may drop: it is recorded with the reason for each removal or retention, never held equal.
  assert.match(layer[0].expect, /层数变化/);
  assert.match(layer[0].expect, /允许减少/);
  assert.match(layer[0].expect, /等价/);
  assert.doesNotMatch(layer[0].expect, /层数[^；]*一致/);
  assert.ok(run(0, "plan", "--group", "COMP").cases.some(c => c.id === "COMP-17"));
  const styles = [["src/card.wxss", "top: -4rpx"], ["src/card.less", "margin-top: -4rpx"],
    ["src/views/Favorite.uvue", "overflow: hidden"]];
  for (const [file] of styles) put(file, ".row-icon { display: block }");
  git("add", ".");
  git("commit", "-qm", "styles");
  for (const [file, rule] of styles) {
    put(file, `.row-icon { ${rule} }`);
    const plan = run(0, "plan", "--changed");
    assert.equal(plan.selection[0].mode, "changed", file);
    assert.ok(plan.selection[0].groups.includes("COMP"), file);
    assert.ok(plan.cases.some(c => c.id === "COMP-17"), file);
    git("checkout", "--", file);
  }
});

test("pseudo extensions keep real keywords, untracked style content is read and transform alone skips FORM and STATE", t => {
  const { put, git, run, cwd } = fixture(t);
  // A name that only starts with a supported extension is not narrowed by the extension; real keywords still apply.
  for (const file of ["src/card.less.bak", "card.wxss-old", "card.uvue.mock", "card.vuex"]) {
    put(file, ".row-icon { top: -4rpx }");
    const plan = run(0, "plan", "--changed");
    assert.equal(plan.selection[0].mode, "changed", file);
    assert.ok(plan.selection[0].groups.includes("SPACE"), file);
    assert.ok(!plan.selection[0].groups.includes("COMP"), file);
    assert.ok(!plan.cases.some(c => c.id === "COMP-17"), file);
    rmSync(join(cwd, file), { force: true });
  }
  // A new untracked style file contributes its content, exactly like a tracked one.
  for (const file of ["src/new.less", "src/new.wxss"]) {
    put(file, "input");
    const plan = run(0, "plan", "--changed");
    assert.equal(plan.selection[0].mode, "changed", file);
    assert.ok(plan.selection[0].groups.includes("COMP"), file);
    assert.ok(plan.selection[0].groups.includes("FORM"), file);
    rmSync(join(cwd, file), { force: true });
  }
  const words = ["form", "FormField", "loginForm", "input"];
  put("src/motion.css", "placeholder");
  put("src/motion.txt", "placeholder");
  for (const [index] of words.entries()) put(`src/word-${index}.txt`, "placeholder");
  git("add", ".");
  git("commit", "-qm", "keywords");
  // A style file whose only content is transform reaches COMP on its own, without FORM or STATE.
  put("src/motion.css", "transform: translateY(-4px)");
  const motion = run(0, "plan", "--changed");
  assert.equal(motion.selection[0].mode, "changed");
  assert.ok(motion.selection[0].groups.includes("COMP"));
  assert.ok(!motion.selection[0].groups.includes("FORM"));
  assert.ok(!motion.selection[0].groups.includes("STATE"));
  assert.ok(motion.cases.some(c => c.id === "COMP-17"));
  git("checkout", "--", "src/motion.css");
  // The same content in a file of unknown impact keeps the full-scope fallback.
  put("src/motion.txt", "transform: translateY(-4px)");
  const unknown = run(0, "plan", "--changed");
  assert.equal(unknown.selection[0].mode, "conservative");
  git("checkout", "--", "src/motion.txt");
  // Each real form word still reaches FORM on its own.
  for (const [index, word] of words.entries()) {
    const file = `src/word-${index}.txt`;
    put(file, word);
    const plan = run(0, "plan", "--changed");
    assert.ok(plan.selection[0].groups.includes("FORM"), word);
    git("checkout", "--", file);
  }
});

test("keyboard-specific work is opt-in for mobile and ordinary web", t => {
  const { run } = fixture(t);
  const ids = ["FORM-13", "SPACE-07", "CAR-10", "STATE-04", "STATE-06", "STATE-10", "STATE-17", "QUALITY-02"];
  const cases = run(0, "plan", "--id", ids.join(",")).cases;
  assert.deepEqual(cases.map(c => c.id).sort(), [...ids].sort());
  // The general rule lives in the preamble; these rows keep only their own non-keyboard operations.
  for (const row of cases.filter(c => c.id !== "QUALITY-02")) {
    assert.doesNotMatch(row.steps + row.expect, /Tab|Esc|回车|键盘|方向键|确认/, row.id);
    assert.doesNotMatch(row.steps + row.expect, /默认去掉点击或触摸|不判缺陷/, row.id);
  }
  // QUALITY-02 carries the executable click/touch release check, and screen readers are not bundled with keys.
  const quality = cases.find(c => c.id === "QUALITY-02");
  assert.match(quality.steps, /点击或触摸/);
  assert.match(quality.steps, /松开/);
  assert.match(quality.steps, /读屏/);
  assert.doesNotMatch(quality.steps, /Tab|Esc|回车|键盘|方向键|确认/);
  assert.match(quality.expect, /不残留键盘焦点框/);
  assert.match(quality.expect, /按压反馈/);
});

test("surface defaults have one owner and keep evidence scoped to the actual platform", () => {
  const base = new URL("../../skills/forgeway/", import.meta.url);
  const read = path => readFileSync(new URL(path, base), "utf8");
  const policy = read("standards/ui.md").split("## 平台默认值\n")[1]?.split("\n## ")[0] ?? "";
  const row = surface => policy.split("\n").find(line => line.startsWith("- " + surface)) ?? "";
  assert.match(row("桌面 Web"), /1920×1080.*最低支持宽度.*1440.*不限定高度/);
  assert.match(row("App H5"), /手机.*宽度随屏幕.*按内容定高.*不为平板或桌面另设断点/);
  assert.match(row("Web、App"), /删除自定义键盘.*保留系统原生焦点.*不得全局禁用焦点/);
  assert.match(row("App 的 Web 内容（H5、内嵌网页）"), /CSS、JS.*iOS Safari 15\.0.*源码和交付产物.*语法和 API.*本项不要求 iOS 15 真机.*不记为真机实测/);
  for (const path of ["standards/frontend-cases.md", "standards/ui-components-and-tokens.md",
    "tooling/frontend/specification/references/workflow.md"]) {
    const source = read(path);
    assert.match(source, /ui\.md#平台默认值/, path);
    assert.doesNotMatch(source, /make `1440x900` optional/, path);
  }
});

test("summary states key acceptance only for selected cases, once across applications", t => {
  const { git, profile, put, run } = fixture(t);
  // Nothing selected that carries a restated requirement: the summary stays silent.
  assert.equal(run(0, "plan").summary.key_acceptance, undefined);
  assert.equal(run(0, "plan", "--id", "CAR-16").summary.key_acceptance, undefined);
  const picked = run(0, "plan", "--id", "COMP-17,QUALITY-02");
  const compact = run(0, "plan", "--id", "COMP-17,QUALITY-02", "--summary", "--compact");
  assert.deepEqual(compact.summary, picked.summary);
  assert.equal(compact.cases, undefined);
  assert.equal(compact.results, undefined);
  assert.deepEqual(picked.summary.key_acceptance.map(r => r.id).sort(), ["COMP-17", "QUALITY-02"]);
  const requirement = id => picked.summary.key_acceptance.find(r => r.id === id).requirement;
  assert.match(requirement("COMP-17"), /重复自有层/);
  assert.match(requirement("COMP-17"), /配置/);
  assert.match(requirement("COMP-17"), /点击/);
  assert.match(requirement("COMP-17"), /对照/);
  // The comparison must run on an isolated copy with the duplicate layers really removed.
  assert.match(requirement("COMP-17"), /测试、审查各自独立验证.*只读.*浏览器内存隔离副本.*不写源码/);
  assert.match(requirement("COMP-17"), /移除重复层/);
  assert.match(requirement("COMP-17"), /改造前/);
  assert.match(requirement("COMP-17"), /只测重合/);
  assert.match(requirement("COMP-17"), /不得判通过/);
  assert.match(requirement("QUALITY-02"), /点击或触摸/);
  assert.match(requirement("QUALITY-02"), /不残留键盘焦点框/);
  assert.match(requirement("QUALITY-02"), /自定义按键效果/);
  assert.match(requirement("QUALITY-02"), /不额外测键盘/);
  assert.match(requirement("QUALITY-02"), /输入框正常聚焦输入/);
  assert.match(requirement("QUALITY-02"), /按压反馈/);
  assert.match(requirement("QUALITY-02"), /业务选中态/);
  // Selection and statuses stay untouched.
  assert.deepEqual(picked.cases.map(c => c.id).sort(), ["COMP-17", "QUALITY-02"]);
  assert.deepEqual(picked.summary.counts, { PASS: 0, FAIL: 0, BLOCKED: 0, "NOT RUN": 2, "N/A": 0 });
  // The same case selected by two applications is stated once.
  profile({ one: { paths: ["one/"] }, two: { paths: ["two/"] } });
  const both = run(0, "plan", "--id", "COMP-17");
  assert.deepEqual(both.selection.map(s => s.app), ["one", "two"]);
  assert.equal(both.cases.length, 2);
  assert.deepEqual(both.summary.key_acceptance.map(r => r.id), ["COMP-17"]);
  // Execution and review carry the same requirement.
  profile({ web: { paths: ["src/"], checks: [{ groups: ["COMP"], files: ["ui.test.mjs"] }] } });
  put("tests/ui.test.mjs", 'import test from "node:test"; test("layer", () => {})');
  git("add", "tests");
  git("commit", "-qm", "register");
  for (const action of ["test", "review"]) {
    const executed = run(0, action, "--id", "COMP-17", "--summary", "--compact");
    assert.deepEqual(executed.summary.key_acceptance.map(r => r.id), ["COMP-17"], action);
    assert.equal(executed.summary.native.PASS, 1, action);
  }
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
    { cases: [single.cases[0]] }, { checks: [{ groups: ["COMP"], files: ["../outside.test.mjs"] }] },
    { requiredChecks: [] }, { requiredChecks: { "COMP-01": [] } }, { requiredChecks: { "COMP-01": ["../outside.test.mjs"] } }]) {
    profile({ one: bad });
    run(2, "plan", "--all");
  }
});

test("development, review and testing select and run the same changed checks across Git states", t => {
  const { git, profile, put, run } = fixture(t);
  const web = { paths: ["src/"], include: ["CAR-16", "IOS-03"], requiredChecks: {"COMP-01": ["slider.test.mjs"]}, checks: [
    { groups: ["CAR", "COMP"], files: ["slider.test.mjs"] },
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

test("changed registered tests cannot be lost to filename or diff keywords", t => {
  const { put, run, profile, git, cwd } = fixture(t);
  const file = "unit/component.test.mjs";
  const path = "tests/" + file;
  const good = 'import test from "node:test"; test("check", () => {})';
  profile({ web: { requiredChecks: {"COMP-01": ["controls.test.mjs"]}, checks: [
    { groups: ["FORM"], files: [file] },
    { groups: ["COMP"], files: ["controls.test.mjs"] },
    { groups: ["AUTH"], files: ["other.test.mjs"] }
  ] } });
  put(path, good);
  put("tests/controls.test.mjs", good);
  put("tests/other.test.mjs", good);
  git("add", ".");
  git("commit", "-qm", "registered suites");
  // Neither the path nor the changed lines mention the registered FORM group.
  put(path, 'import test from "node:test"; test("check", () => { throw Error("regression") })');
  const plan = run(0, "plan", "--changed");
  assert.deepEqual(plan.checks.map(c => c.files), [[file], ["controls.test.mjs"]]);
  assert.ok(plan.cases.some(c => c.id === "FORM-01"));
  const exact = run(0, "plan", "--file", path);
  assert.deepEqual(exact.checks.map(c => c.groups), [["FORM"]]);
  git("add", path);
  assert.deepEqual(run(1, "test").summary.native, { FAIL: 1, PASS: 1 });
  git("commit", "-qm", "test regression");
  assert.deepEqual(run(1, "review", "--base", "HEAD^").summary.native, { FAIL: 1, PASS: 1 });
  rmSync(join(cwd, path));
  assert.deepEqual(run(3, "test").summary.native, { BLOCKED: 1, PASS: 1 });
  put(path, good);
  assert.deepEqual(run(0, "test").summary.native, { PASS: 2 });
  assert.deepEqual(run(0, "test", "--all").summary.native, { PASS: 3 });
});

test("a changed browser setup reaches each consuming app without bypassing browser opt-in", t => {
  const { put, run, git } = fixture(t);
  const setup = "scripts/component.mjs";
  const good = 'import test from "node:test"; test("check", () => {})';
  put("tests/forgeway.frontend.json", JSON.stringify({ sourceRoot: "..", browserSetup: setup, apps: {
    web: { paths: ["src/"], checks: [{ groups: ["FORM"], files: ["field.test.mjs"], browser: true }] },
    admin: { paths: ["tests/"], checks: [
      { groups: ["AUTH"], files: ["login.test.mjs"], browser: true },
      { groups: ["COMP"], files: ["controls.test.mjs"] },
      { groups: ["FORM"], files: ["dialog.test.mjs"] }
    ] }
  } }));
  for (const file of ["field", "login", "controls", "dialog"]) put("tests/" + file + ".test.mjs", good);
  put("tests/" + setup, "export {}");
  git("add", ".");
  git("commit", "-qm", "shared setup");
  put("tests/" + setup, 'throw Error("regression")');
  assert.deepEqual(run(0, "plan").checks.map(c => c.files), [
    ["field.test.mjs"], ["login.test.mjs"], ["controls.test.mjs"]
  ]);
  assert.deepEqual(run(3, "test").summary.native, { BLOCKED: 2, PASS: 1 });
  assert.deepEqual(run(1, "review", "--browser", "--app", "web").summary.native, { FAIL: 1 });
  assert.deepEqual(run(0, "test", "--file", "tests/controls.test.mjs").summary.native, { PASS: 1 });
  put("tests/" + setup, "export {}");
  put("tests/field.test.mjs", good + "; // component");
  assert.deepEqual(run(0, "plan", "--app", "web").checks.map(c => c.groups), [["FORM"]]);
});

test("a source baseline plus a file keeps local changes in a separate test repository", t => {
  const { put, run, git } = fixture(t);
  put(".gitignore", "tests/\n");
  git("add", ".gitignore");
  git("commit", "-qm", "separate repositories");
  git("tag", "source-only");
  git("init", "-q", "tests");
  const args = ["--base", "source-only", "--file", "src/card.vue", "--app", "web"];
  const setup = "tests/scripts/component.mjs", field = "tests/field.test.mjs";
  const good = 'import test from "node:test"; test("check", () => {})';
  put("tests/forgeway.frontend.json", JSON.stringify({ sourceRoot: "..", browserSetup: "scripts/component.mjs", apps: {
    web: { paths: ["src/"], requiredChecks: {"COMP-01": ["controls.test.mjs"]}, checks: [
      { groups: ["FORM"], files: ["field.test.mjs"], browser: true },
      { groups: ["COMP"], files: ["controls.test.mjs"] },
      { groups: ["AUTH"], files: ["login.test.mjs"] }
    ] },
    admin: { paths: ["tests/"] }
  } }));
  put(setup, "export {}");
  put(field, good);
  put("tests/controls.test.mjs", good);
  put("tests/login.test.mjs", good);
  const fresh = run(0, "plan", ...args).basis;
  assert.equal(fresh.revisions[1].head, null);
  assert.ok(fresh.changed.includes(field));
  git("-C", "tests", "add", ".");
  git("-C", "tests", "commit", "-qm", "register tests");
  put(setup, 'throw Error("regression")');
  const plan = run(0, "plan", ...args);
  assert.deepEqual(plan.basis.changed, ["src/card.vue", setup]);
  assert.equal(plan.basis.revisions[1].base, undefined);
  assert.deepEqual(run(3, "test", ...args).summary.native, { BLOCKED: 1, PASS: 1 });
  assert.deepEqual(run(1, "review", ...args, "--browser").summary.native, { FAIL: 1, PASS: 1 });
  assert.deepEqual(run(0, "test", "--file", "src/card.vue", "--app", "web").summary.native, { PASS: 1 });
  put(setup, "export {}");
  put(field, 'throw Error("regression")');
  git("-C", "tests", "add", "field.test.mjs");
  assert.deepEqual(run(1, "test", ...args, "--browser").summary.native, { FAIL: 1, PASS: 1 });
  git("-C", "tests", "commit", "-qm", "separate history");
  assert.deepEqual(run(0, "plan", ...args).basis.changed, ["src/card.vue"]);
});

test("identical suites run once per app and runtime without losing mapped groups", t => {
  const { put, run, git, cwd, profile } = fixture(t);
  const file = "component.test.mjs", path = "tests/" + file;
  const check = (group, files = [file], browser = true) => ({ groups: [group], files, browser });
  const registrations = [check("FORM"), check("AUTH"), check("NAV", [file], false)];
  profile({ web: { checks: registrations }, admin: { checks: [check("FORM")] } });
  put(path, 'import test from "node:test"; test("initial", () => {})');
  put(".gitignore", "tests/count\n");
  git("add", ".");
  git("commit", "-qm", "multiple mappings");
  put(path, 'import test from "node:test"; import fs from "node:fs"; test("run", () => fs.appendFileSync("count", "x"))');
  const expected = [[true, ["FORM", "AUTH"]], [false, ["NAV"]]];
  for (const args of [["--changed"], ["--file", path], ["--file", path, "--related"]]) {
    const inferred = args.includes("--changed");
    const result = run(inferred ? 3 : 0, "test", "--app", "web", "--browser", ...args);
    if (inferred) assert.match(result.basis.missing_required_checks.join(), /COMP-01/);
    assert.equal(readFileSync(join(cwd, "tests/count"), "utf8"), "xx");
    assert.deepEqual(result.checks.map(c => [c.browser, c.groups]), expected);
    assert.ok(!result.gaps.some(g => /no native mapping for .*AUTH/.test(g)));
    rmSync(join(cwd, "tests/count"));
  }
  assert.deepEqual(run(0, "plan", "--all").checks.map(c => c.app), ["web", "web", "admin"]);
  profile({ web: { checks: [check("FORM", [file, "a.test.mjs"]), check("AUTH", ["a.test.mjs", file]),
    check("NAV", [file, "b.test.mjs"])] } });
  const related = run(0, "plan", "--file", path, "--related");
  assert.deepEqual(related.checks.map(c => [c.files, c.groups]), [
    [[file, "a.test.mjs"], ["FORM", "AUTH"]], [[file, "b.test.mjs"], ["NAV"]]
  ]);
});

test("explicit native files run in full, related regression expands only their registered suites", t => {
  const { cwd, put, run, profile, git } = fixture(t);
  const name = "unit/component-index.test.mjs", file = "tests/" + name;
  const sibling = "unit/usage.test.mjs";
  const group = { groups: ["COMP", "SPACE", "QUALITY"], files: [sibling, name] };
  profile({ web: { checks: [group, { groups: ["COMP"], files: ["other.test.mjs"] }] },
    admin: { checks: [{ groups: ["COMP"], files: ["admin.test.mjs"] }] } });
  put(file, 'import test from "node:test"; test("index", () => {}); test("different topic", () => {})');
  put("tests/" + sibling, 'throw Error("related failure")');
  put("tests/other.test.mjs", 'throw Error("unrelated")');
  put("tests/admin.test.mjs", 'throw Error("different app")');
  git("add", "tests");
  git("commit", "-qm", "mapping");
  put("src/session.js", "login");
  const plan = run(0, "plan", "--file", file, "--summary");
  assert.equal(plan.scope.mode, "test-files");
  assert.deepEqual(plan.scope.excludedRelatedFiles, [sibling]);
  assert.deepEqual(plan.basis.changed, [file]);
  assert.deepEqual(plan.checks.map(c => [c.app, c.files]), [["web", [name]]]);
  const exact = run(0, "test", "--file", file, "--file", join(cwd, file));
  assert.deepEqual(exact.basis, plan.basis);
  assert.deepEqual(exact.scope, plan.scope);
  assert.equal(exact.checks[0].metrics.pass, 2);
  assert.equal(exact.summary.counts.PASS, 0);
  const related = run(0, "plan", "--file", file, "--related");
  assert.equal(related.scope.mode, "related");
  assert.deepEqual(related.checks.map(c => c.files), [[sibling, name]]);
  assert.deepEqual(related.cases, exact.cases);
  const result = run(1, "review", "--related", "--file", file);
  assert.equal(result.summary.native.FAIL, 1);
  assert.equal(result.checks[0].metrics.pass, 2);
  assert.equal(result.checks[0].metrics.fail, 1);
  put("tests/" + sibling, 'import test from "node:test"; test("usage", () => {})');
  const both = run(0, "test", "--file", file, "--file", "tests/" + sibling);
  assert.equal(both.checks[0].metrics.pass, 3);
  assert.deepEqual(both.scope.excludedRelatedFiles, []);
  assert.equal(run(0, "test", "--file", file, "--related").checks[0].metrics.pass, 3);
  for (const args of [["--file", "src/card.vue"], ["--file", file, "--changed"], ["--group", "COMP"], []])
    run(2, "plan", "--related", ...args);
  run(2, "test", "--file", file, "--app", "admin");
  run(2, "test", "--file", file, "--file", "tests/missing.test.mjs");
  run(2, "test", "--file", "tests/other/component-index.test.mjs");
  for (const args of [["--changed"], ["--base", "HEAD"], ["--file", "src/card.vue"]]) {
    const mixed = run(0, "plan", "--file", file, ...args);
    assert.equal(mixed.scope, undefined);
    assert.equal(mixed.checks.length, 3);
  }
});

test("explicit files honor nested roots, browser setup, missing files and duplicate mappings", t => {
  const { put, run, cwd } = fixture(t);
  const file = "apps/web/tests/unit/dialog.test.mjs";
  const check = { groups: ["FORM"], files: ["unit/dialog.test.mjs"], browser: true };
  put("apps/web/tests/forgeway.frontend.json", JSON.stringify({
    sourceRoot: "..", apps: { web: { checks: [check, check] } }
  }));
  put(file, 'import test from "node:test"; test("one", () => {})');
  assert.deepEqual(run(3, "test", "--file", file).summary.native, { BLOCKED: 1 });
  const result = run(0, "review", "--file", file, "--file", "tests/unit/dialog.test.mjs", "--browser");
  assert.equal(result.checks.length, 1);
  assert.equal(result.checks[0].metrics.pass, 1);
  rmSync(join(cwd, file));
  assert.equal(run(3, "test", "--file", file, "--related", "--browser").summary.native.BLOCKED, 1);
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
  const browser = run(3, "review", "--group", "COMP", "--browser");
  assert.equal(browser.summary.native.PASS, 1);
  assert.match(browser.basis.missing_required_checks.join(), /COMP-01/);
  put("tests/" + file, body.replace('test("check"', 'test.skip("check"'));
  run(3, "test", "--group", "FORM");
  put("tests/" + file, 'throw Error("fixture failure")');
  assert.equal(run(1, "test", "--group", "FORM").summary.native.FAIL, 1);
  rmSync(join(cwd, "tests/" + file));
  run(3, "test", "--group", "FORM");
  symlinkSync(join(cwd, "src/banner.js"), join(cwd, "tests/" + file));
  run(3, "test", "--group", "FORM");
});

test("named cases, groups and related files cannot silently expand to every native suite", t => {
  const { cwd, put, profile, run } = fixture(t);
  const shared = "common.test.mjs";
  const files = [shared, "left.test.mjs", "right.test.mjs"];
  const test = 'import test from "node:test"; import fs from "node:fs"; test("ok", () => fs.writeFileSync("ran", "1"))';
  for (const file of files) put("tests/" + file, test);
  profile({ web: { checks: files.slice(1).map(file => ({ groups: ["FORM"], files: [shared, file] })) } });
  for (const args of [["--id", "FORM-01"], ["--group", "FORM"], ["--file", "tests/" + shared, "--related"]]) {
    const result = run(3, "test", ...args);
    assert.equal(result.selection[0].native_scope, "full");
    assert.deepEqual(result.summary.native, { BLOCKED: 2 });
    assert.ok(!existsSync(join(cwd, "tests/ran")));
  }
  const approved = run(0, "test", "--id", "FORM-01", "--confirm-full-native");
  assert.equal(approved.summary.templates, 1);
  assert.deepEqual(approved.summary.native, { PASS: 2 });
  assert.equal(approved.selection[0].native_scope, "confirmed-full");
  assert.deepEqual(run(0, "test", ...files.flatMap(file => ["--file", "tests/" + file])).summary.native, { PASS: 2 });
  run(2, "plan", "--changed", "--confirm-full-native");
});

test("direct changes to every registered test remain direct even with unknown impact", t => {
  const { git, put, profile, run } = fixture(t);
  const files = ["a.test.mjs", "b.test.mjs"];
  profile({ web: { checks: files.map(file => ({ groups: ["FORM"], files: [file] })) } });
  const body = 'import test from "node:test"; test("ok", () => {})';
  for (const file of files) put("tests/" + file, body);
  git("add", "tests");
  git("commit", "-qm", "register");
  put("tests/" + files[0], body + "; // v2");
  assert.deepEqual(run(3, "test", "--changed").summary.native, { BLOCKED: 2 });
  put("tests/" + files[1], body + "; // v2");
  const result = run(3, "test", "--changed");
  assert.match(result.basis.missing_required_checks.join(), /COMP-01/);
  assert.equal(result.selection[0].mode, "conservative");
  assert.deepEqual(result.summary.native, { PASS: 2 });
});

test("a second app cannot satisfy an explicitly requested missing case", t => {
  const { profile, put, run } = fixture(t);
  const file = "banner.test.mjs";
  put("tests/" + file, 'import test from "node:test"; test("ok", () => {})');
  profile({
    one: { checks: [{ groups: ["COMP"], files: [file] }], requiredChecks: { "CAR-16": [file], "COMP-01": [file] } },
    two: { include: ["CAR-16"], requiredChecks: {"COMP-01": [file]}, checks: [{ groups: ["CAR", "COMP"], files: [file] }] }
  });
  for (const args of [["--id", "CAR-16"], ["--group", "CAR"], ["--id", "COMP-01,CAR-16"]]) {
    const result = run(3, "test", "--app", "one,two", ...args);
    assert.deepEqual(result.basis.missing_required_checks, ["one: unknown required case CAR-16"]);
    for (const row of result.results) Object.assign(row, { status: "PASS", actual: "seen", evidence: ["view"] });
    put("result.json", JSON.stringify(result));
    run(3, "report", "--input", "result.json");
  }
  run(0, "test", "--app", "two", "--id", "CAR-16");
  run(0, "test", "--app", "one", "--id", "COMP-01");
});

test("unknown required cases survive full and inferred reports without blocking a different app", t => {
  const { put, profile, run } = fixture(t);
  const file = "component.test.mjs";
  const checks = [{ groups: ["COMP"], files: [file] }];
  put("tests/" + file, 'import test from "node:test"; test("ok", () => {})');
  profile({ web: { requiredChecks: { "CAR-16": [file], "COMP-01": [file] }, checks }, other: { requiredChecks: {"COMP-01": [file]}, checks } });
  for (const args of [["--all"], ["--file", "src/banner.js"]]) {
    const result = run(3, "test", "--app", "web", ...args);
    assert.match(result.basis.missing_required_checks.join(), /web.*unknown.*CAR-16/);
    for (const row of result.results) Object.assign(row, { status: "PASS", actual: "seen", evidence: ["view"] });
    put("result.json", JSON.stringify(result));
    run(3, "report", "--input", "result.json");
  }
  run(0, "test", "--app", "other", "--all");
  run(0, "test", "--app", "web", "--id", "COMP-01");
  run(0, "test", "--app", "web", "--file", "tests/" + file);
});

test("a named test cannot lose its exact scope in a report", t => {
  const { put, profile, run } = fixture(t);
  const files = ["input.test.mjs", "next.test.mjs"];
  for (const file of files) put("tests/" + file, 'import test from "node:test"; test("ok", () => {})');
  profile({ web: { checks: [{ groups: ["FORM"], files }], requiredChecks: { "FORM-01": files } } });
  const result = run(0, "test", "--file", "tests/" + files[0]);
  for (const row of result.results) Object.assign(row, { status: "PASS", actual: "seen", evidence: ["view"] });
  put("result.json", JSON.stringify(result));
  assert.equal(run(0, "report", "--input", "result.json").scope.mode, "test-files");
  for (const scope of [undefined, { mode: "related" }, { ...result.scope, excludedRelatedFiles: [] }]) {
    put("result.json", JSON.stringify({ ...result, scope }));
    run(2, "report", "--input", "result.json");
  }
});

test("case reports bind the absence of file scope while older reports remain readable", t => {
  const { put, run } = fixture(t);
  const report = run(0, "plan", "--id", "FORM-01");
  Object.assign(report.results[0], { status: "PASS", actual: "seen", evidence: ["view"] });
  const inspect = (code, value) => {
    put("case.json", JSON.stringify(value));
    return run(code, "report", "--input", "case.json");
  };
  inspect(0, report);
  for (const scope of [null, { mode: "related" }, { mode: "test-files" }]) inspect(2, { ...report, scope });
  delete report.basis.scope_sha256;
  report.native_result_sha256 = createHash("sha256").update(JSON.stringify([report.action, report.basis, report.checks])).digest("hex");
  inspect(0, report);
});

test("a required case must reach each named test in its own app and group without expanding selection", t => {
  const { cwd, profile, put, run, guidance } = fixture(t);
  const unit = "fields.test.mjs", browser = "focus.test.mjs";
  const web = { requiredChecks: { "FORM-01": [unit, browser], "COMP-01": [unit] }, checks: [
    { groups: ["FORM", "COMP"], files: [unit] }, { groups: ["FORM"], files: [browser], browser: true }
  ] };
  const save = () => profile({ web, other: { requiredChecks: {"COMP-01": [browser]}, checks: [{ groups: ["FORM", "COMP"], files: [browser] }] } });
  for (const name of [unit, browser, "unrelated.test.mjs"])
    put("tests/" + name, 'import fs from "node:fs"; fs.writeFileSync("ran","yes")');
  put("AGENTS.md", "[cases](tests/forgeway.frontend.json)\n" + guidance(0).managed_rules);
  save();
  assert.equal(run(0, "check").valid, true);
  const byCase = () => run(0, "plan", "--app", "web", "--id", "FORM-01");
  assert.deepEqual(byCase().checks.map(c => [c.files, c.browser]), [[[unit], false], [[browser], true]]);
  const single = run(0, "plan", "--file", "tests/" + unit);
  assert.equal(single.registration.valid, true);
  assert.deepEqual(single.checks.map(c => c.files), [[unit]]);
  const removed = web.checks.pop();
  save();
  const missing = run(3, "check").issues;
  assert.equal(missing.length, 1);
  assert.match(missing[0], /web.*FORM-01.*focus\.test\.mjs/);
  assert.deepEqual(byCase().gaps, missing);
  web.checks.push({ ...removed, groups: ["COMP"] });
  save();
  assert.deepEqual(run(3, "check").issues, missing);
  web.requiredChecks = { "FORM-99": [unit], "COMP-01": [unit] };
  save();
  assert.match(run(3, "check").issues.join(), /web.*FORM-99/);
  assert.ok(!existsSync(join(cwd, "tests/ran")));
});

test("a passing sibling cannot close a selected case with a missing required test", t => {
  const { profile, put, run, guidance } = fixture(t);
  put("AGENTS.md", "[cases](tests/forgeway.frontend.json)\n" + guidance(0).managed_rules);
  const file = "form.test.mjs";
  put("tests/" + file, 'import test from "node:test"; test("adjacent", () => {})');
  profile({ web: { checks: [{ groups: ["FORM", "COMP"], files: [file] }],
    requiredChecks: { "FORM-01": ["missing.test.mjs"], "COMP-01": [file] } } });
  const report = run(3, "review", "--id", "FORM-01");
  assert.equal(report.summary.native.PASS, 1);
  assert.match(report.basis.missing_required_checks.join(), /FORM-01.*missing\.test/);
  Object.assign(report.results[0], { status: "PASS", actual: "form visible", evidence: ["view"] });
  put("result.json", JSON.stringify(report));
  run(3, "report", "--input", "result.json");
  delete report.basis.missing_required_checks;
  put("result.json", JSON.stringify(report));
  run(2, "report", "--input", "result.json");
  run(0, "test", "--file", "tests/" + file);
  run(0, "test", "--id", "COMP-01");
});

test("upgrades preserve project links, check all entry points, and never start suites", t => {
  const { cwd, profile, put, run, guidance } = fixture(t);
  const entry = "[cases](tests/forgeway.frontend.json) `forgeway frontend plan` " +
    "`forgeway frontend test` `forgeway frontend review`\n";
  put("AGENTS.md", entry);
  profile({ web: { requiredChecks: {"COMP-01": ["fields.test.mjs"]}, checks: [{ groups: ["FORM", "COMP"], files: ["fields.test.mjs"] }] } });
  put("tests/fields.test.mjs", 'import fs from "node:fs"; fs.writeFileSync("ran","yes")');
  assert.equal(run(3, "check").valid, false);
  const applied = guidance(0, "--apply", "--expect", guidance(0).current_sha256);
  assert.equal(applied.frontend.valid, true);
  assert.equal(guidance(0).changed, false);
  const check = run(0, "check");
  assert.deepEqual(check.entries, ["AGENTS.md"]);
  assert.equal(check.rules[0].status, "current");
  assert.equal(check.selection[0].checks, 1);
  const plan = run(0, "plan", "--id", "COMP-17", "--summary", "--compact");
  assert.equal(plan.registration.valid, true);
  assert.deepEqual(plan.registration.issues, []);
  assert.equal(plan.summary.key_acceptance[0].id, "COMP-17");
  assert.equal(run(0, "plan", "--file", "src/form.ts").registration.valid, true);
  assert.ok(!existsSync(join(cwd, "tests/ran")));
  const rules = applied.managed_rules;
  const automatic = "先用 `forgeway frontend plan`，开发后跑 `forgeway frontend test`，审查跑 `forgeway frontend review`。";
  put("AGENTS.md", entry + rules + automatic);
  assert.match(run(3, "check").issues.join(), /AGENTS.md.*frontend review/);
  put("AGENTS.md", entry + "纯静态审查必须执行 `forgeway frontend test --changed`。\n" + rules);
  assert.match(run(3, "check").issues.join(), /AGENTS.md.*frontend test/);
  put("AGENTS.md", entry + "纯静态审查必须执行 `forgeway frontend test --group FORM,COMP`。\n" + rules);
  assert.match(run(3, "check").issues.join(), /AGENTS.md.*frontend test/);
  put("AGENTS.md", entry + "审查不跑 `forgeway frontend review`。审查需要运行时可用 `forgeway frontend test`。\n" +
    "审查执行 `forgeway frontend review --id FORM-01,FORM-02`，仅限已获运行授权时。\n" +
    "审查执行 `forgeway frontend review` 前须取得运行授权。\n" +
    "审查执行 forgeway frontend review --changed 前须取得运行授权。\n" +
    "审查执行 `forgeway frontend review`，仅限已获运行授权时。\n" +
    "已获运行授权时，" + automatic + "\n<!-- " + automatic + " -->\n```md\n" + automatic + "\n```\n" + rules);
  assert.equal(run(0, "check").valid, true);
  put("AGENTS.md", entry.replace("frontend review", "review") + "\n" + rules);
  assert.equal(run(0, "check").valid, true);
  put("AGENTS.md", "[cases](tests/forgeway.frontend.json)\n" + rules);
  assert.equal(run(0, "check").valid, true);
  assert.ok(!existsSync(join(cwd, "tests/ran")));
  put("AGENTS.md", entry.replace("tests/", "other/") + "\n" + rules);
  assert.match(run(3, "check").issues.join(), /No AGENTS.md link/);
  assert.equal(guidance(3, "--apply", "--expect", guidance(0).current_sha256).frontend.valid, false);
  put("AGENTS.md", entry + "\n" + rules);
  put("AGENTS.override.md", "override");
  assert.match(run(3, "check").issues.join(), /override/);
  rmSync(join(cwd, "AGENTS.override.md"));
  rmSync(join(cwd, "tests/fields.test.mjs"));
  assert.match(run(3, "check").issues.join(), /fields.test.mjs/);
  assert.ok(!existsSync(join(cwd, "tests/ran")));
});

test("parent checks only named repositories and follows linked Web guidance", t => {
  const { cwd, put, run, runAt } = fixture(t);
  // A local container with one explicitly linked repository and an unrelated sibling.
  rmSync(join(cwd, ".git"), { recursive: true });
  const parent = "Run `forgeway frontend check`. [web](site/AGENTS.md)\n";
  put("AGENTS.md", parent);
  put("other/AGENTS.md", "unrelated");
  put("site/AGENTS.md", "[checks](apps/web/AGENTS.md)\n");
  put("site/apps/web/AGENTS.md", "[cases](tests/forgeway.frontend.json) " +
    "`forgeway frontend plan` `forgeway frontend test` `forgeway frontend review`\n");
  put("site/apps/web/tests/forgeway.frontend.json", JSON.stringify({
    sourceRoot: "..", apps: { web: { requiredChecks: {"COMP-01": ["local.test.mjs"]}, checks: [{ groups: ["FORM", "COMP"], files: ["local.test.mjs"] }] } }
  }));
  put("site/apps/web/tests/local.test.mjs", 'import { writeFileSync } from "node:fs"; writeFileSync("ran", "yes");');
  execFileSync("git", ["init", "-q", "site"], { cwd });
  const guidance = (...args) => JSON.parse(execFileSync(process.execPath,
    [cli, "workspace", "guidance", "site", ...args], { cwd, encoding: "utf8" }));
  const result = guidance("--apply", "--expect", guidance().current_sha256);
  const checked = run(0, "check");
  assert.deepEqual(checked.projects.map(p => p.project), ["site"]);
  assert.deepEqual(checked.projects[0].entries, ["apps/web/AGENTS.md"]);
  assert.deepEqual(run(0, "check", "--summary", "--compact").projects,
    [{ project: "site", valid: true, issues: [] }]);
  const expected = { valid: true, project: "site", checked: ["site"], issues: [] };
  const fromParent = run(0, "plan", "--file", "site/apps/web/src/label.vue", "--summary");
  assert.deepEqual(fromParent.parent, expected);
  assert.deepEqual(fromParent.basis.changed, ["src/label.vue"]);
  const site = join(cwd, "site");
  const scoped = run(0, "plan", "--file", "site/apps/web/tests/local.test.mjs");
  assert.deepEqual(scoped.parent, expected);
  assert.equal(scoped.scope.mode, "test-files");
  assert.deepEqual(scoped.checks.map(check => check.files), [["local.test.mjs"]]);
  const fromRepo = runAt(site, 0, "plan", "--file", "apps/web/src/label.vue");
  assert.deepEqual(fromRepo.parent, expected);
  assert.deepEqual(fromRepo.basis, fromParent.basis);
  run(2, "test");
  run(2, "review", "--file", "site/apps/web/src/label.vue", "--file", "other/label.vue");
  assert.ok(!existsSync(join(site, "apps/web/tests/ran")));
  for (const action of ["test", "review"]) {
    const result = runAt(join(site, "apps/web"), 0, action, "--file", "src/label.vue", "--summary");
    assert.deepEqual(result.parent, expected);
    assert.deepEqual(result.basis, fromRepo.basis);
    assert.equal(result.summary.native.PASS, 1);
  }
  put("AGENTS.md", parent + "审查默认跑 `forgeway frontend review`。");
  assert.match(run(3, "check").issues.join(), /AGENTS.md.*frontend review/);
  put("AGENTS.md", parent + "[missing](missing/AGENTS.md)");
  assert.match(run(3, "check").issues.join(), /missing/);
  const stale = runAt(site, 0, "plan", "--group", "FORM");
  assert.equal(stale.parent.valid, false);
  assert.match(stale.gaps.join(), /Parent check: .*missing/);
  put("AGENTS.md", parent);
  put("site/AGENTS.md", result.managed_rules);
  assert.match(run(3, "check", "--summary").projects[0].issues.join(), /No AGENTS.md link/);
  assert.match(runAt(site, 0, "plan").parent.issues.join(), /site: No AGENTS.md link/);
});

test("nested file aliases select one application and merge with Git changes", t => {
  const { cwd, put, git, run, runAt } = fixture(t);
  put("apps/web/tests/forgeway.frontend.json", JSON.stringify({ sourceRoot: "..", apps: {
    ui: { paths: ["ui/"], checks: [{ groups: ["FORM"], files: ["ui.test.mjs"] }] },
    admin: { paths: ["admin/"] }
  } }));
  git("add", ".");
  git("commit", "-qm", "project");
  const name = "ui/label.vue", path = "apps/web/" + name;
  const planned = run(0, "plan", "--file", path);
  assert.equal(planned.parent, undefined);
  assert.deepEqual(planned.basis.changed, [name]);
  assert.deepEqual(planned.selection.map(s => s.app), ["ui"]);
  assert.deepEqual(planned.checks.map(c => c.files), [["ui.test.mjs"]]);
  const multi = runAt(join(cwd, "apps/web"), 0, "plan", "--file", name,
    "--file", "./" + path, "--file", join(cwd, path));
  assert.deepEqual(multi, planned);
  for (const invalid of ["../outside", "apps/server/main.js", "apps/web/../../outside", join(cwd, "src/card.vue")])
    run(2, "plan", "--file", invalid);
  put(path, "const dialog = true");
  const check = () => {
    const plain = run(0, "plan");
    assert.deepEqual(plain.basis.changed, [name]);
    assert.deepEqual(run(0, "plan", "--changed", "--file", path, "--file", name), plain);
  };
  check();
  git("add", path);
  check();
  git("commit", "-qm", "add");
  git("rm", "-q", path);
  check();
});

test("nested project notices inherited instructions without selecting sibling code", t => {
  const { git, put, run } = fixture(t);
  put("apps/web/tests/forgeway.frontend.json", JSON.stringify({ sourceRoot: "..", apps: { web: {} } }));
  put("AGENTS.md", "baseline");
  git("add", ".");
  git("commit", "-qm", "app");
  put("apps/server/session.js", "login");
  assert.equal(run(0, "plan").summary.templates, 0);
  put("AGENTS.md", "check form changes");
  const plan = run(0, "plan");
  assert.deepEqual(plan.basis.changed, ["../../AGENTS.md"]);
  assert.deepEqual(plan.cases, run(0, "plan", "--all").cases);
  git("add", "AGENTS.md");
  assert.deepEqual(run(0, "plan").cases, plan.cases);
  git("commit", "-qm", "rules");
  assert.deepEqual(run(0, "plan", "--base", "HEAD^").cases, plan.cases);
  put("apps/AGENTS.override.md", "override");
  assert.deepEqual(run(0, "plan").basis.changed, ["../AGENTS.override.md"]);
  put("apps/web/button.vue", "<button/>");
  assert.deepEqual(run(0, "plan").basis.changed, ["../AGENTS.override.md", "button.vue"]);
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
  assert.equal(report(0, [pass]).summary.first_outstanding, undefined);
  const result = report(3, [pass, { ...row, variant: "no action" }]);
  assert.equal(result.summary.instances, 2);
  assert.equal(result.summary.counts.PASS, 1);
  const blocked = { ...row, variant: "A", status: "BLOCKED", reason: "no device" };
  const middle = { ...pass, variant: "B" };
  const last = { ...row, variant: "C" };
  const identity = ({ app, id, variant }) => ({ app, id, variant });
  assert.deepEqual(report(3, [blocked, middle, last]).summary.first_outstanding,
    { BLOCKED: identity(blocked), "NOT RUN": identity(last) });
  const partial = report(3, [blocked, middle, { ...pass, variant: "C" }]).summary;
  assert.deepEqual(partial.first_outstanding, { BLOCKED: identity(blocked) });
  assert.equal(partial.counts.PASS, 2);
  report(1, [{ ...pass, status: "FAIL" }]);
  report(3, [{ ...row, status: "BLOCKED", reason: "device missing" }]);
  input.cases.length = 0;
  report(2, []);
});

test("report pins only the application source HEAD supplied independently by the caller", t => {
  const { put, run, git, profile } = fixture(t);
  git("init", "-q", "tests");
  profile({ web: { checks: [{ groups: ["FORM"], files: ["field.test.mjs"] }] } });
  put("tests/field.test.mjs", 'import test from "node:test"; test("field", () => {})');
  git("-C", "tests", "add", ".");
  git("-C", "tests", "commit", "-qm", "test harness");
  const head = git("rev-parse", "HEAD").toString().trim();
  const harness = git("-C", "tests", "rev-parse", "HEAD").toString().trim();
  assert.notEqual(harness, head);
  const report = run(0, "test", "--id", "FORM-01");
  report.results = report.results.map(row => ({ ...row, status: "PASS", actual: "observed", evidence: ["fixture"] }));
  const inspect = (code, value, ...args) => {
    put("run.json", JSON.stringify(value));
    return run(code, "report", "--input", "run.json", ...args);
  };
  const pin = "--expect-source-head";
  assert.equal(inspect(0, report).summary.source_head, undefined);
  assert.deepEqual(inspect(0, report, pin, head).summary.source_head, { status: "match", expected: head, actual: head });
  put("src/card.vue", "<textarea/>");
  git("add", "src/card.vue");
  git("commit", "-qm", "next source");
  const next = git("rev-parse", "HEAD").toString().trim();
  for (const expected of [next, harness]) {
    assert.deepEqual(inspect(3, report, pin, expected).summary.source_head, { status: "mismatch", expected, actual: head });
  }

  // Alter only the basis: an internally inconsistent record is not a stale, otherwise valid one.
  const tampered = structuredClone(report);
  tampered.basis.revisions = [];
  assert.equal(inspect(2, tampered, pin, next).error.message, "Native result does not match this run");
  // Self-consistent synthetic producer records still need a unique application root.
  const root = { path: ".", head };
  for (const revisions of [undefined, [{ path: "tests", head }], [root, root], [{ path: ".", head: null }]]) {
    const altered = structuredClone(report);
    altered.basis.revisions = revisions;
    altered.native_result_sha256 = createHash("sha256").update(JSON.stringify([altered.action, altered.basis, altered.checks])).digest("hex");
    assert.deepEqual(inspect(3, altered, pin, head).summary.source_head, { status: "unbound", expected: head });
  }
  const legacy = structuredClone(report);
  delete legacy.basis.checks_sha256;
  delete legacy.native_result_sha256;
  assert.equal(inspect(3, legacy).summary.native_plan, "legacy-unbound");
  assert.deepEqual(inspect(3, legacy, pin, head).summary.source_head, { status: "unbound", expected: head });
  for (const invalid of ["", "HEAD", head.slice(0, 8), "0".repeat(40), head + "\n"]) {
    assert.equal(inspect(2, report, pin, invalid).error.code, "FRONTEND_INPUT_INVALID");
  }
  assert.equal(inspect(2, report, pin, head, pin, next).error.code, "FRONTEND_INPUT_INVALID");
  assert.equal(run(2, "plan", pin, head).error.code, "ERR_PARSE_ARGS_UNKNOWN_OPTION");
});

test("reports preserve native checks independently of manual product results", t => {
  const { git, put, run, profile } = fixture(t);
  profile({ web: { checks: ["field", "control"].map(file => ({ groups: ["FORM"], files: [file + ".test.mjs"] })) } });
  const good = 'import test from "node:test"; test("ok", () => {})';
  put("tests/field.test.mjs", 'import test from "node:test"; test("bad", () => { throw Error("fixture") })');
  put("tests/control.test.mjs", good);
  const report = (code, input, checks = input.checks, native = input.summary.native) => {
    const results = input.results.map(row => ({ ...row, status: "PASS", actual: "manual", evidence: ["fixture"] }));
    put("run.json", JSON.stringify({ ...input, results, checks, summary: { ...input.summary, native } }));
    return run(code, "report", "--input", "run.json");
  };
  const args = ["--id", "FORM-01", "--confirm-full-native"];
  git("add", "tests");
  git("commit", "-qm", "failure control");
  const plan = run(0, "plan", ...args);
  const failed = run(1, "test", ...args);
  assert.deepEqual(plan.basis, failed.basis);
  const [bad, ok] = failed.checks;
  report(3, plan);
  report(1, failed);
  report(2, failed, [ok]);
  report(2, failed, [ok, ok], { PASS: 2 });
  report(2, failed, [{ ...bad, files: ["other.test.mjs"] }, ok]);
  report(2, failed, [{ ...bad, status: "PASS" }, ok], { PASS: 2 });
  report(2, failed, [{ ...bad, status: "N/A", reason: "skip" }, ok], { "N/A": 1, PASS: 1 });
  put("tests/field.test.mjs", good);
  git("add", "tests");
  git("commit", "-qm", "success control");
  const passed = run(0, "test", ...args);
  assert.notEqual(passed.basis.revisions[0].head, failed.basis.revisions[0].head);
  assert.equal(passed.basis.checks_sha256, failed.basis.checks_sha256);
  report(2, failed, passed.checks, passed.summary.native);
  report(2, { ...failed, basis: passed.basis, native_result_sha256: passed.native_result_sha256 });
  report(2, { ...passed, native_result_sha256: undefined });
  report(0, passed);
  const [first, second] = passed.checks;
  report(2, passed, [{ ...first, metrics: { ...first.metrics, skipped: 1 } }, second]);
  report(2, passed, [{ ...first, exit: 1 }, second]);
  report(2, passed, [{ ...first, output_sha256: "" }, second]);
  // Earlier v1 reports have native counts, not a fingerprint of the planned suites.
  delete passed.basis.checks_sha256;
  delete failed.basis.checks_sha256;
  report(2, passed);
  delete passed.native_result_sha256;
  delete failed.native_result_sha256;
  assert.equal(report(3, passed).summary.native_plan, "legacy-unbound");
  report(1, failed);
  report(2, failed, [ok]);
  report(3, failed, [ok], { PASS: 1 });
  report(2, passed, [first, first]);
  for (const action of ["test", "review"])
    report(3, run(3, action, "--id", "NAV-04"));
});

test("explicit selectors bind selected test and setup bytes without scanning other suites", t => {
  const { cwd, git, put, run } = fixture(t);
  const file = "tests/field.test.mjs", setup = "tests/scripts/local.mjs";
  const testBody = 'import test from "node:test"; test("input", () => { if (0) throw Error("bad") })';
  const prelude = "/*" + " ".repeat(70000) + "*/";
  put("tests/forgeway.frontend.json", JSON.stringify({ sourceRoot: "..", browserSetup: "scripts/local.mjs",
    apps: { web: { checks: [
      { groups: ["FORM"], files: ["field.test.mjs"], browser: true },
      { groups: ["NAV"], files: ["nav.test.mjs"] }
    ] } }
  }));
  put(file, testBody);
  put(setup, prelude + "if (0) throw Error('setup')");
  put("tests/nav.test.mjs", testBody);
  git("add", "tests");
  git("commit", "-qm", "native inputs");
  const byId = ["--id", "FORM-01"];
  const plan = run(0, "plan", ...byId);
  const first = run(0, "review", "--browser", ...byId);
  assert.deepEqual(first.basis, plan.basis);
  const full = run(0, "plan", "--all").basis;
  put("tests/nav.test.mjs", testBody.replace("(0)", "(1)"));
  assert.deepEqual(run(0, "plan", ...byId).basis, plan.basis);
  assert.notDeepEqual(run(0, "plan", "--all").basis, full);
  put(file, testBody.replace("(0)", "(1)"));
  const failed = run(1, "review", "--browser", ...byId);
  assert.deepEqual(first.basis.revisions, failed.basis.revisions);
  assert.notDeepEqual(first.basis, failed.basis);
  put("run.json", JSON.stringify({ ...failed, checks: first.checks, summary: first.summary,
    native_result_sha256: first.native_result_sha256 }));
  run(2, "report", "--input", "run.json");
  put(file, testBody);
  const group = run(0, "plan", "--group", "FORM").basis;
  const exact = run(0, "plan", "--file", file).basis;
  put(setup, prelude + "if (1) throw Error('setup')");
  assert.notDeepEqual(run(0, "plan", "--group", "FORM").basis, group);
  assert.notDeepEqual(run(1, "test", "--browser", "--file", file).basis, exact);
  put(setup, "");
  const empty = run(0, "plan", ...byId).basis;
  rmSync(join(cwd, setup));
  const missing = run(3, "test", "--browser", ...byId).basis;
  assert.notDeepEqual(missing, empty);
  assert.deepEqual(missing.unavailable_native_inputs, ["scripts/local.mjs"]);
  symlinkSync(join(cwd, "src/banner.js"), join(cwd, setup));
  assert.deepEqual(run(3, "test", "--browser", ...byId).basis, missing);
});
