import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readRules } from "../../skills/forgeway/tooling/read-rules.mjs";

const id = /^((?:standards|tooling)\/[^\s]+\.md(?:#[^\s]+)?)$/gmu;
const references = (keys) => [...readRules(keys).matchAll(id)].map(m => m[1]);

test("only approved layout sections for a layout correction; no frontend catalog or backend profiles", () => {
  assert.deepEqual(references(["ui-layout"]), [
    "standards/ui.md#平台默认值",
    "standards/ui-components-and-tokens.md#component-reuse-red-lines",
    "standards/frontend-css.md#contract-before-correction",
    "standards/frontend-css.md#layout-and-box-ownership",
    "standards/frontend-css.md#verification"
  ]);
  assert.match(readRules(["ui-layout"]), /父级 SHOULD 使用/u);
  assert.doesNotMatch(readRules(["ui-layout"]), /## Rendered wrapper gate|## BASE ·/u);
});
test("each UI slice loads the platform default body and a combined read emits it once", () => {
  const ui = ["ui-layout", "ui-component", "ui-feedback"];
  for (const key of ui) assert.match(readRules([key]), /^## 平台默认值$/mu);
  assert.equal(references(ui).filter(ref => ref === "standards/ui.md#平台默认值").length, 1);
});
test("UI feedback preserves the same product surface with fixture data", () => {
  const rules = readRules(["ui-feedback"]);
  assert.match(rules, /初始、正常、成功、空数据和失败/u);
  assert.match(rules, /测试只替换数据.*不增加说明/u);
  assert.match(rules, /横幅.*气泡.*轻提示/u);
  assert.match(rules, /保留.*校验.*确认/u);
  assert.match(rules, /不能通过审查.*获准修复时.*移除/u);
  assert.match(rules, /🔴 前端红线：界面文案最少且必要/u);
  assert.match(rules, /重复品牌、口号、栏目题义、同义副标题/u);
  assert.match(rules, /必要.*风险确认和无障碍名称/u);
  assert.match(rules, /授权范围内看完整页面及可达状态/u);
  assert.match(rules, /不以同样词语一律删除/u);
  assert.match(rules, /自动检查通过不能证明没有多余文案.*缺失语义审查证据不得将 COMP-15 判通过/u);
});
test("implementation and review expose simplicity and component styling requirements", () => {
  assert.match(readRules(["service"]), /最简实现.*禁止过度封装/su);
  for (const key of ["ui-component", "ui-layout"]) {
    const rules = readRules([key]);
    assert.match(rules, /默认样式.*公开参数.*待用户确认/su);
    assert.match(rules, /页面覆盖组件样式即使外观相同也不得通过/u);
    assert.match(rules, /🔴 前端研发铁律（红线）/u);
    assert.match(rules, /全项目扫描.*非零退出/u);
    assert.match(rules, /已声明.*slot.*必要.*结构/u);
    assert.match(rules, /title.*label.*value/u);
    assert.match(rules, /自带文本.*统一 Text/u);
    assert.match(rules, /同角色共用一个公开行为合同/u);
    assert.match(rules, /主动作和实际命中范围、事件及数据载荷、独立内嵌动作/u);
    assert.match(rules, /共同套用一个基础 Card、Text 或布局壳不证明/u);
    assert.match(rules, /项目已确认且可机械判定.*跨页面角色语义与实际命中、视觉结果仍须按 COMP-02、COMP-08/u);
    assert.match(rules, /App 主导航项默认整行／整卡可点/u);
    assert.match(rules, /仅展示且无约定主导航动作.*对目标主导航无权限的入口，不可伪装可点/u);
    assert.match(rules, /有查看权限但无编辑权的只读详情仍默认整行／整卡进入.*权限前置/u);
    assert.match(rules, /普通同级按钮组默认同行、等分/u);
    assert.match(rules, /按当前可见同级按钮数等分.*同高、等间距/u);
    assert.match(rules, /工具栏.*特殊风险操作.*不一律改等宽/u);
    assert.match(rules, /真实允许的长数据、不同实际容器/u);
    assert.match(rules, /已绑定业务回调.*最终可见状态、路由或实际数据结果/u);
    assert.match(rules, /COMP-02、COMP-08.*选中且适用.*不得 N\/A.*原回执/u);
    assert.doesNotMatch(rules, /无交互的结构布局无需包装成组件|未纳入的角色保留原生语义/u);
  }
});
for (const lang of ["rust", "java"]) test("service changes with confirmed " + lang + " profile", () => {
  assert.deepEqual(references(["service", lang]), [
    "standards/code-design.md#service-and-code-boundaries",
    "standards/code-design.md#backend-verification",
    "standards/profiles/" + lang + "-fullstack.md"
  ]);
});
test("UI, Rust, wire contract and SQL compose; shared sections appear once", () => {
  const keys = ["ui-layout", "ui-component", "service", "rust", "api", "sql"];
  const found = references(keys);
  assert.equal(found.length, new Set(found).size);
  for (const ref of ["standards/frontend-css.md#layout-and-box-ownership", "standards/ui-components-and-tokens.md#adapter-replacement-and-consumer-preservation", "standards/code-design.md#backend-verification", "standards/profiles/rust-fullstack.md", "standards/interfaces-and-data.md#openapi-wire-contract", "standards/interfaces-and-data.md#sql-verification"]) assert.ok(found.includes(ref), ref);
  assert.ok(!found.some(ref => /java|node\.md|frontend-cases/u.test(ref)));
  assert.equal(readRules(keys), readRules([...keys, ...keys]));
});
test("absent scope shows metadata only, unknown scope exits nonzero without partial output", () => {
  assert.match(readRules([]), /^ui-layout:/mu);
  assert.equal(references([]).length, 0);
  assert.throws(() => readRules(["ui"]), /未知切片/u);
  assert.throws(() => readRules(["../standards/code-design.md"]), /未知切片/u);
  const file = fileURLToPath(new URL("../../skills/forgeway/tooling/read-rules.mjs", import.meta.url));
  const res = spawnSync(process.execPath,[file, "service", "maybe"],{encoding:"utf8"});
  assert.equal(res.status,2); assert.equal(res.stdout,""); assert.match(res.stderr,/未知切片/u);
});
test("all declared routes have real owner text including baseline regression requirements", () => {
  const keys = readRules([]).split("\n").map(line => line.split(":")[0]);
  for (const key of keys) assert.ok(references([key]).length > 0, key);
  assert.match(readRules(["ui-regression"]),/间接依赖/u);
});
test("missing requirement never replaced with another section; metadata needs no body read", () => {
  const root = mkdtempSync(join(tmpdir(),"forgeway-reading-"));
  try {
    mkdirSync(join(root,"standards"));
    writeFileSync(join(root,"standards/README.md"),"| 切片 | 何时读 | 原文章节 |\n| --- | --- | --- |\n| `a` | 正常 | [一](./rules.md#one) |\n| `b` | 另一条 | [二](./absent.md#two) |\n\n| `unrelated-table` | 应忽略 | 正文其他表 |\n");
    assert.match(readRules([],root),/正常/u);
    assert.equal(existsSync(join(root,"standards/rules.md")),false);
    writeFileSync(join(root,"standards/rules.md"),"## One more\n相似标题\n## One\n保留\n\n```text\n## Two\n```\n## Else\n不应返回");
    assert.match(readRules(["a"],root),/保留/u);
    assert.doesNotMatch(readRules(["a"],root),/相似标题/u);
    assert.doesNotMatch(readRules(["a"],root),/不应返回/u);
    assert.throws(() => readRules(["a","b"],root),{code:"ENOENT"});
    writeFileSync(join(root,"standards/absent.md"),"\n```\n## Two\n```\n## Something else");
    assert.throws(() => readRules(["a","b"],root),/找不到章节/u);
    writeFileSync(join(root,"standards/absent.md"),"## Two\nX\n## Two\nY");
    assert.throws(() => readRules(["b"],root),/章节不唯一/u);
  } finally { rmSync(root,{recursive:true,force:true}); }
});
