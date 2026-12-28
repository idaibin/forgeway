import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const usage = "npm run test:report -- --chrome <Chromium-executable> [--output <evidence-directory>]";
const { values } = parseArgs({ options: { chrome: { type: "string" }, output: { type: "string" } } });
if (!values.chrome) throw new Error(usage);

const skill = new URL("../../skills/forgeway/", import.meta.url);
const templatePath = fileURLToPath(new URL("templates/verification-report.html", skill));
const html = await readFile(templatePath, "utf8");
const dataBlock = /(<script\b(?=[^>]*\bid=["']report-data["'])[^>]*>)([\s\S]*?)(<\/script>)/u;
const match = dataBlock.exec(html);
assert.ok(match, "template must contain its single embedded report-data record");
const sample = JSON.parse(match[2]);
const { chromium } = createRequire(new URL("package.json", skill))("playwright-core");
const work = await mkdtemp(path.join(tmpdir(), "forgeway-report-browser-"));
const output = values.output ? path.resolve(values.output) : null;
if (output) await mkdir(output, { recursive: true });
const basis = { template: "skills/forgeway/templates/verification-report.html", template_sha256: createHash("sha256").update(html).digest("hex"), started_at: new Date().toISOString() };
const saveReceipt = async receipt => { if (output) await writeFile(path.join(output, "report-browser-checks.json"), JSON.stringify({ ...basis, ...receipt }, null, 2) + "\n"); };
const checks = [];
const pageErrors = [];
const externalRequests = [];
let browser, page, fixtureNumber = 0;

const clone = () => structuredClone(sample);
const visibleCases = () => page.locator("#cases .case:visible").evaluateAll(rows => rows.map(row => row.dataset.caseId));
const visibleResults = () => page.locator("#cases .target:visible").evaluateAll(rows => rows.map(row => [row.dataset.target, row.dataset.status, row.dataset.issue]));
const summary = () => page.locator("#summary tbody tr").evaluateAll(rows => rows.map(row => [...row.children].map(cell => cell.textContent)));
const check = async (name, fn) => { await fn(); checks.push(name); console.log(`ok ${checks.length} - ${name}`); };

async function load(data = clone(), raw) {
  const json = raw ?? JSON.stringify(data).replaceAll("<", "\\u003c");
  const fixture = path.join(work, `report-${++fixtureNumber}.html`);
  // Replace only the data block; use a callback so dollar signs remain literal data.
  await writeFile(fixture, html.replace(dataBlock, (_, open, _old, close) => `${open}${json}${close}`));
  await page.goto(pathToFileURL(fixture).href);
  await page.locator("#verdict").waitFor();
}

async function valid() {
  assert.equal(await page.locator("#report-errors").isVisible(), false, await page.locator("#error-list").textContent());
}

async function rejected(data, pattern, raw) {
  await load(data, raw);
  assert.equal(await page.locator("#report-errors").isVisible(), true);
  assert.match(await page.locator("#error-list").textContent(), pattern);
  assert.equal(await page.locator("#verdict").textContent(), "Not verified");
  assert.equal(await page.locator("#summary-panel").isVisible(), false);
  assert.equal(await page.locator("#cases").isVisible(), false);
}

async function clearFilters() {
  await page.locator("#search").fill("");
  for (const id of ["status-filter", "issue-filter", "target-filter"]) await page.locator(`#${id}`).selectOption("all");
}

async function noPageOverflow() {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true,
    "report must not overflow the viewport; a summary table may scroll inside its own container");
}

// Synthetic local files are shared by reference, while each evidence record keeps its own context.
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1ZkAAAAASUVORK5CYII=", "base64");
const log = Buffer.from("synthetic browser-test evidence; not a product acceptance result\n");
await writeFile(path.join(work, "shared.png"), png);
await writeFile(path.join(work, "evidence.txt"), log);

function formalFixture() {
  const data = clone();
  data.demo = false;
  data.title = "合成测试夹具：正式字段验证";
  data.scope = "仅验证报告阅读器，不构成真实验收";
  data.recordSource = "synthetic-current-record";
  data.verdictBasis = "synthetic source verdict for reader validation";
  data.basis = { repository: "example/fixture", commit: "a".repeat(40), dirty: "clean", testRevision: "b".repeat(40), environment: "isolated synthetic fixture", dataSource: "synthetic fixture" };
  for (const item of data.evidence) {
    item.locator = item.kind === "image" ? "shared.png" : "evidence.txt";
    item.sha256 = createHash("sha256").update(item.kind === "image" ? png : log).digest("hex");
  }
  return data;
}

try {
  await saveReceipt({ ok: false, status: "running", checks });
  browser = await chromium.launch({ executablePath: path.resolve(values.chrome), headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"], timeout: 30_000 });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: "block" });
  await context.route(/^https?:\/\//u, route => { externalRequests.push(route.request().url()); return route.abort(); });
  page = await context.newPage();
  page.on("pageerror", error => pageErrors.push(error.message));
  page.setDefaultTimeout(5_000);

  await check("offline sample stays visibly synthetic and reconciles all nine planned results", async () => {
    await load(); await valid();
    assert.match(await page.locator("#demo-notice").textContent(), /合成示例.*不代表真实验收/su);
    assert.equal(await page.locator("#verdict").textContent(), "Not verified");
    assert.equal((await visibleCases()).length, 3);
    assert.equal((await visibleResults()).length, 9);
    assert.deepEqual(await summary(), [
      ["Android", "3", "1", "2", "2", "2 / 0", "1", "1", "0 / 0", "1", "1/2 · 50.0%", "1/1 · 100.0%"],
      ["iOS", "3", "1", "2", "2", "1 / 1", "1", "0", "0 / 0", "1", "2/2 · 100.0%", "1/2 · 50.0%"],
      ["Harmony", "3", "1", "2", "0", "0 / 0", "0", "0", "1 / 1", "0", "0/2 · 0.0%", "0/0 · N/A"]
    ]);
    assert.match(await page.locator('.case[data-case-id="CASE-SEARCH-CLEAR"] .target[data-target="ios"]').textContent(), /沿用原记录（非本轮实跑）/u);
    await noPageOverflow();
    if (output) await page.screenshot({ path: path.join(output, "report-preview.png") });
  });

  await check("module, page and copy searches preserve the unfiltered summary", async () => {
    const before = await summary();
    for (const [query, expected] of [["系统能力", "CASE-PLATFORM-SHARE"], ["新闻详情", "CASE-NEWS-DETAIL"], ["旧请求不得覆盖", "CASE-SEARCH-CLEAR"]]) {
      await page.locator("#search").fill(query);
      assert.deepEqual(await visibleCases(), [expected]);
    }
    await page.locator("#search").fill("不存在的检索词 ZZZ");
    assert.equal(await page.locator("#empty").isVisible(), true);
    assert.deepEqual(await visibleCases(), []);
    await clearFilters();
    assert.equal((await visibleCases()).length, 3);
    assert.deepEqual(await summary(), before);
  });

  await check("status, issue and target filters never turn a subset into a new verdict", async () => {
    const before = await summary();
    await page.locator("#status-filter").selectOption("fail");
    assert.deepEqual(await visibleResults(), [["ios", "fail", "open"]]);
    await clearFilters();
    await page.locator("#issue-filter").selectOption("fixed");
    assert.deepEqual(await visibleResults(), [["android", "pass", "fixed"]]);
    await clearFilters();
    await page.locator("#target-filter").selectOption("harmony");
    assert.deepEqual(await visibleResults(), [["harmony", "blocked", "none"], ["harmony", "not-run", "none"], ["harmony", "excluded", "none"]]);
    assert.deepEqual(await summary(), before);
    assert.equal(await page.locator("#verdict").textContent(), "Not verified");
    await clearFilters();
  });

  await check("original image opens and both Escape and Close return keyboard focus", async () => {
    const captions = page.locator('.case[data-case-id="CASE-NEWS-DETAIL"] .target[data-target="android"] figcaption');
    assert.match(await captions.nth(0).textContent(), /合成：修复前基线/u);
    assert.match(await captions.nth(0).textContent(), /2026-12-12T10:00:00\+08:00/u);
    assert.match(await captions.nth(1).textContent(), /合成：当前基线/u);
    assert.match(await captions.nth(1).textContent(), /2026-12-13T10:00:00\+08:00/u);
    for (const caption of await captions.allTextContents()) {
      assert.match(caption, /Android · 新闻详情/u);
      assert.match(caption, /合成示意/u);
    }
    const image = page.getByRole("button", { name: "查看原图：修复前 E-A-BEFORE", exact: true });
    await image.click();
    assert.equal(await page.locator("#image-dialog").isVisible(), true);
    await page.waitForFunction(() => { const image = document.getElementById("image-full"); return image.complete && image.naturalWidth > 0; });
    await page.keyboard.press("Escape");
    await page.locator("#image-dialog").waitFor({ state: "hidden" });
    assert.equal(await image.evaluate(node => document.activeElement === node), true);
    await image.click(); await page.locator("#image-close").click();
    await page.locator("#image-dialog").waitFor({ state: "hidden" });
    assert.equal(await image.evaluate(node => document.activeElement === node), true);
  });

  await check("zero applicable inventory reports N/A rather than full coverage or a pass", async () => {
    const data = clone(); data.cases = [data.cases[2]]; data.verdict = "Pass";
    await load(data); await valid();
    const rows = await summary();
    assert.equal(rows.length, 3);
    for (const row of rows) { assert.equal(row[3], "0"); assert.equal(row[10], "0/0 · N/A"); assert.equal(row[11], "0/0 · N/A"); }
    assert.equal(await page.locator("#verdict").textContent(), "Not verified");
  });

  await check("missing images stay explicit and do not substitute another target image", async () => {
    const data = clone(); data.evidence.find(item => item.id === "E-A-AFTER").locator = "missing-image.png";
    await load(data); await valid();
    const android = page.locator('.case[data-case-id="CASE-NEWS-DETAIL"] .target[data-target="android"]');
    await android.scrollIntoViewIfNeeded();
    await android.getByText(/缺图或读取失败：E-A-AFTER/u).waitFor();
    assert.equal(await android.locator(".image-button").count(), 1);
    assert.match(await page.locator('.case[data-case-id="CASE-NEWS-DETAIL"] .target[data-target="ios"]').textContent(), /不可比：缺少匹配的修复前图/u);
    assert.equal(await page.locator("#verdict").textContent(), "Not verified");
  });

  await check("malformed JSON, duplicate identities and unknown status fail closed", async () => {
    await rejected(null, /JSON|position|Expected|property/iu, '{"demo":');
    const duplicate = clone(); duplicate.cases.push(structuredClone(duplicate.cases[0]));
    await rejected(duplicate, /重复用例与状态/u);
    const target = clone(); target.cases[0].results.push(structuredClone(target.cases[0].results[0]));
    await rejected(target, /重复结果/u);
    const status = clone(); status.cases[0].results[0].status = "__proto__";
    await rejected(status, /未知执行状态/u);
    const reference = clone(); reference.cases[0].results[0].evidenceIds = ["missing-evidence"];
    await rejected(reference, /证据 missing-evidence 不存在/u);
    const comparison = clone(); comparison.cases[0].results[0].comparison.after = "E-I-CURRENT";
    await rejected(comparison, /after|当前.*证据/u);
    const reused = clone(); reused.cases[1].results[1].reuseReason = "";
    await rejected(reused, /沿用结果缺少适用理由/u);
  });

  await check("hostile copy stays text and unsafe evidence URLs cannot become links", async () => {
    const data = clone();
    const payload = '</script><img src=x onerror="globalThis.reportInjected=true">$&';
    data.cases[0].expected = payload;
    await load(data); await valid();
    assert.match(await page.locator(".case .expected").first().textContent(), /<\/script><img/u);
    assert.equal(await page.evaluate(() => Boolean(globalThis.reportInjected)), false);
    assert.equal(await page.locator('img[src="x"]').count(), 0);
    for (const url of ["javascript:globalThis.reportInjected=true", "//example.invalid/image.png", "file:///etc/passwd", "../outside.png", "%2e%2e/outside.png", " ../outside.png", " /tmp/forgeway-synthetic-fixture/outside.png", " //example.invalid/x.png"]) {
      const hostile = clone(); hostile.evidence[0].locator = url;
      await rejected(hostile, /证据路径不安全或不支持/u);
      assert.equal(await page.locator('a[href^="javascript:"]').count(), 0);
    }
  });

  await check("HTTPS evidence is a deliberate link and never an automatic image fetch", async () => {
    const data = clone(); data.evidence[1].locator = "https://example.invalid/evidence.png";
    await load(data); await valid();
    assert.equal(await page.locator('img[src^="https:"]').count(), 0);
    assert.equal(await page.getByRole("link", { name: "打开原始证据" }).count(), 1);
    assert.equal(await page.getByRole("link", { name: "打开原始证据" }).getAttribute("rel"), "noopener noreferrer");
    assert.deepEqual(externalRequests, []);
  });

  await check("formal missing bindings and contradictory Pass are never presented as approval", async () => {
    const missing = formalFixture(); missing.verdict = "Pass"; missing.basis.commit = "Not verified";
    missing.evidence[1].sha256 = "Not verified";
    await load(missing); await valid();
    assert.equal(await page.locator("#verdict").textContent(), "Not verified");
    assert.match(await page.locator('.case[data-case-id="CASE-NEWS-DETAIL"] .target[data-target="android"]').textContent(), /通过待核验/u);
    const data = formalFixture(); data.verdict = "Pass";
    await load(data); await valid();
    assert.equal(await page.locator("#demo-notice").isVisible(), false);
    assert.equal(await page.locator("#verdict").textContent(), "Not verified");
    assert.match(await page.locator("#verdict-basis").textContent(), /当前明细不一致/u);
    data.verdict = "Not verified";
    await load(data); await valid();
    assert.equal(await page.locator("#verdict").textContent(), "Not verified");
    assert.equal(await page.locator("#evidence-list a[href='shared.png']").count(), 3,
      "three scoped evidence records may reference one byte-identical file without copying it");
  });

  await check("image comparison needs distinct bound evidence records, not distinct bytes", async () => {
    const data = formalFixture();
    data.targets = [data.targets[0]]; data.cases = [data.cases[0]];
    data.cases[0].results = [data.cases[0].results[0]];
    data.verdict = "Pass";
    const { comparison } = data.cases[0].results[0];
    const before = data.evidence.find(item => item.id === comparison.before);
    const after = data.evidence.find(item => item.id === comparison.after);
    const label = () => page.locator(".target .screens + .comparison-note").textContent();
    const verify = async pattern => {
      await load(data); await valid();
      assert.match(await label(), pattern);
      assert.equal(await page.locator("#verdict").textContent(), "Pass");
      assert.equal((await summary())[0][6], "1");
    };
    assert.equal(before.sha256, after.sha256);
    await verify(/^可对照：/u);
    comparison.before = comparison.after;
    await verify(/^不可比：.*同一证据/u);
    comparison.before = before.id;
    before.sha256 = "Not verified";
    await verify(/^不可比：.*尚未绑定/u);
  });

  await check("a source verdict is never inferred and image readback remains a separate axis", async () => {
    const data = formalFixture();
    data.targets = [data.targets[0]]; data.cases = [data.cases[0]];
    data.cases[0].results = [data.cases[0].results[0]];
    await load(data); await valid();
    assert.equal(await page.locator("#verdict").textContent(), "Not verified", "passing detail must not create a source verdict");
    data.verdict = "Pass";
    await load(data); await valid();
    await page.locator(".image-button").first().scrollIntoViewIfNeeded();
    await page.waitForFunction(() => [...document.querySelectorAll(".image-button img")].every(image => image.complete && image.naturalWidth > 0));
    assert.equal(await page.locator("#verdict").textContent(), "Pass");
    data.evidence.find(item => item.id === "E-A-AFTER").locator = "missing-formal-image.png";
    await load(data); await valid();
    await page.locator(".target").scrollIntoViewIfNeeded();
    await page.getByText(/缺图或读取失败：E-A-AFTER/u).waitFor();
    assert.equal(await page.locator("#image-warning").isVisible(), true);
    assert.match(await page.locator("#image-warning").textContent(), /图像回读：Not verified/u);
    assert.equal(await page.locator("#verdict").textContent(), "Pass", "reading an image must not rewrite the source verdict");
  });

  await check("an offscreen missing image cannot change source totals or verdict on scroll", async () => {
    const data = formalFixture(), originalCase = data.cases[0], originalResult = originalCase.results[0];
    const originalEvidence = data.evidence.find(item => item.id === "E-A-AFTER");
    data.targets = [data.targets[0]]; data.verdict = "Pass";
    data.cases = Array.from({ length: 30 }, (_, index) => ({ ...structuredClone(originalCase), id: `CASE-LAZY-${index}`,
      results: [{ ...structuredClone(originalResult), issue: "none", comparison: null, evidenceIds: [`E-LAZY-${index}`] }] }));
    data.evidence = data.cases.map((row, index) => ({ ...originalEvidence, id: row.results[0].evidenceIds[0],
      locator: index === 29 ? "missing-last-image.png" : "shared.png" }));
    await load(data); await valid();
    const before = await summary();
    assert.equal(await page.locator("#verdict").textContent(), "Pass");
    assert.match(await page.locator("#image-warning").textContent(), /未作全量文件与哈希核验/u);
    assert.equal(await page.locator(".case").last().locator("img").evaluate(image => image.complete), false,
      "the last picture must remain outside the lazy-loading window before scrolling");
    await page.locator(".case").last().scrollIntoViewIfNeeded();
    await page.getByText(/缺图或读取失败：E-LAZY-29/u).waitFor();
    assert.equal(await page.locator("#verdict").textContent(), "Pass");
    assert.deepEqual(await summary(), before);
    assert.match(await page.locator("#image-warning").textContent(), /Not verified.*原记录总评和统计保持原值/u);
  });

  await check("unknown reuse applicability preserves the original result without counting a current pass", async () => {
    const data = formalFixture();
    data.targets = [data.targets[0]]; data.cases = [data.cases[0]];
    data.cases[0].results = [data.cases[0].results[0]];
    const result = data.cases[0].results[0];
    result.origin = "reused"; result.reuseReason = "Not verified"; data.verdict = "Pass";
    await load(data); await valid();
    assert.equal(await page.locator("#verdict").textContent(), "Not verified");
    assert.match(await page.locator(".target").textContent(), /通过待核验/u);
    assert.match(await page.locator(".target").textContent(), /沿用原记录（非本轮实跑）/u);
    assert.ok((await page.locator(".target").textContent()).includes(result.executedAt));
    assert.equal((await summary())[0][5], "0 / 1");
    assert.equal((await summary())[0][6], "0");
    assert.equal((await summary())[0][11], "0/1 · 0.0%");
    const before = await summary();
    const original = await visibleResults();
    assert.equal(original.length, 1);
    assert.equal(original[0][1], "pass");
    const status = page.locator("#status-filter");
    for (const [choice, expected] of [["pass", []], ["partial", []], ["all", original]]) {
      await status.selectOption(choice);
      assert.deepEqual(await visibleResults(), expected);
      assert.deepEqual(await summary(), before);
    }

    result.reuseReason = "Same fixed environment and relevant implementation as recorded.";
    await load(data); await valid();
    const verified = await summary();
    assert.equal(verified[0][6], "1");
    await status.selectOption("pass");
    assert.deepEqual(await visibleResults(), original);
    assert.deepEqual(await summary(), verified);
  });

  await check("long multiline copy remains readable on desktop and a 390px viewport", async () => {
    const data = clone();
    const long = `长文案与换行\n${"long-path-without-spaces".repeat(24)}\n结束`;
    data.cases[0].expected = long;
    data.cases[0].results[0].actual = long;
    data.basis.testRevision = long;
    await load(data); await valid();
    await noPageOverflow();
    await page.setViewportSize({ width: 390, height: 844 });
    await noPageOverflow();
    assert.ok((await page.locator(".expected").first().textContent()).includes(long));
    assert.ok((await page.locator("#summary tbody tr").count()) === 3);
    await page.locator("#search").fill("长文案");
    assert.deepEqual(await visibleCases(), ["CASE-NEWS-DETAIL"]);
    await page.setViewportSize({ width: 1440, height: 1000 });
  });

  await check("all scenarios finish without uncaught browser errors or external requests", async () => {
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(externalRequests, []);
  });

  const receipt = { ...basis, ok: true, status: "passed", finished_at: new Date().toISOString(), browser: await browser.version(), checks, scope: "Report reader with synthetic fixtures; no target application acceptance or host installation was tested." };
  await saveReceipt(receipt);
  console.log(JSON.stringify(receipt));
} catch (error) {
  if (output && page) await page.screenshot({ path: path.join(output, "report-failure.png") }).catch(() => {});
  const receipt = { ...basis, ok: false, status: "failed", finished_at: new Date().toISOString(), passed: checks, error: error.message, pageErrors, externalRequests };
  await saveReceipt(receipt);
  console.error(JSON.stringify(receipt));
  process.exitCode = 1;
} finally {
  await browser?.close();
  await rm(work, { recursive: true, force: true });
}
