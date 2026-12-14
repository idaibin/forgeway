// COMP-17 isolated synthetic equivalence check.
// Usage: node tests/workspace/test-frontend-dom-layer-equivalence.mjs (--chrome <Chrome> | --channel <distribution>) [--output <evidence-dir>] [--scenario normal|config-lost|icon-blank|interaction-lost|text-mismatch|long-press-opens|layer-kept|early-release|all]
// Synthetic fixtures only: no business pages, accounts, services or network.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const usage = "node tests/workspace/test-frontend-dom-layer-equivalence.mjs (--chrome <Chrome> | --channel <distribution>) [--output <evidence-dir>] [--scenario normal|config-lost|icon-blank|interaction-lost|text-mismatch|long-press-opens|layer-kept|early-release|all]";
const { values } = parseArgs({ options: {
  chrome: { type: "string" }, channel: { type: "string" }, output: { type: "string" }, scenario: { type: "string", default: "all" }
} });
if ((values.chrome ? 1 : 0) + (values.channel ? 1 : 0) !== 1) throw new Error(usage);
const faults = ["config-lost", "icon-blank", "interaction-lost", "text-mismatch", "long-press-opens", "layer-kept", "early-release"];
if (values.scenario !== "all" && values.scenario !== "normal" && !faults.includes(values.scenario)) throw new Error(usage);

const skill = new URL("../../skills/forgeway/", import.meta.url);
const require_ = createRequire(new URL("package.json", skill));
const { chromium } = require_("playwright-core");
const work = await mkdtemp(path.join(tmpdir(), "forgeway-dom-layer-"));
const output = values.output ? path.resolve(values.output) : null;
if (output) await mkdir(output, { recursive: true });

// Independent expectations: declared here, never read back from the page under test.
const EXPECT = {
  icon_size: { default: 20, override: 24 },
  center_tolerance_px: 0.5,
  consumers: ["card-head", "list-row"],
  rows: { "list-row": ["alpha", "beta"], "card-head": ["gamma"] },
  order: ["alpha", "beta"],
  sorted_order: ["beta", "alpha"],
  long_press_ms: 400,
  pending_samples: 2
};
const VIEWPORTS = [{ name: "baseline-390", width: 390, height: 844 }, { name: "narrowest-320", width: 320, height: 568 }];
const CONFIGS = ["default", "override"];
const LOADS = ["slow-ok", "slow-fail"];
const COPY = "收藏这道菜并同步到全部常用清单与排除规则";

const rowHtml = (id, config, fault) => {
  const iconClass = fault === "config-lost" ? "size-default" : `size-${config}`;
  const copy = fault === "text-mismatch" ? COPY.slice(0, 6) : COPY;
  const glyph = fault === "icon-blank" ? "" : `<i class="fallback" data-fallback></i><img class="art" data-art alt="" hidden>`;
  return `<div class="row" tabindex="0" data-id="${id}" data-size="${config}">
    <span class="lib-node"><span class="row-icon ${iconClass}" data-icon data-state="fallback">${glyph}</span></span>
    <span class="row-text" title="${COPY}">${copy}</span>
  </div>`;
};
const consumerHtml = (name, rows, merged) => `<div class="consumer ${name}" data-consumer="${name}">
  <div class="list">${merged ? rows.join("") : `<div class="own-wrap"><div class="own-inner">${rows.join("")}</div></div>`}</div>
  <button type="button" data-sort>排序</button>
</div>`;

const html = ({ merged, fault, config, load }) => `<!doctype html>
<html lang="zh-CN" data-load="${load}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
body { margin: 0; padding: 12px; font-family: system-ui, sans-serif; }
.consumer { display: block; margin: 0 0 12px; padding: 0 12px; }
.row { display: flex; align-items: center; gap: 8px; height: 40px; }
.lib-node { display: block; flex: 0 0 auto; }
.row-icon { position: relative; display: block; flex: 0 0 auto; }
.row-icon.size-default { width: 20px; height: 20px; }
.row-icon.size-override { width: 24px; height: 24px; }
.fallback { display: block; width: 100%; height: 100%; background: #c9cdd4; }
.art { position: absolute; top: 0; left: 0; width: 100%; height: 100%; display: block; background: #d93025; }
.art[hidden], .fallback[hidden] { display: none; }
.row-text { flex: 1 1 auto; min-width: 0; line-height: 40px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
</head>
<body>
${consumerHtml("list-row", [rowHtml("alpha", config, fault), rowHtml("beta", config, fault)], merged && fault !== "layer-kept")}
${consumerHtml("card-head", [rowHtml("gamma", config, fault)], merged && fault !== "layer-kept")}
<script>
const lost = ${fault === "interaction-lost"};
const suppressClickAfterLongPress = ${fault !== "long-press-opens"};
const earlyRelease = ${fault === "early-release"};
const OK_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
const BAD_URL = "data:image/png;base64,bm90LWFuLWltYWdl";
window.__frame = 0;
const tick = () => { window.__frame += 1; requestAnimationFrame(tick); };
requestAnimationFrame(tick);
document.querySelectorAll(".consumer").forEach(consumer => {
  const rows = [...consumer.querySelectorAll(".row")];
  rows.forEach(row => {
    if (lost) return;
    let timer = null;
    let held = false;
    row.addEventListener("click", () => {
      if (held && suppressClickAfterLongPress) { held = false; return; }
      held = false;
      row.dataset.clicks = String((Number(row.dataset.clicks) || 0) + 1);
    });
    row.addEventListener("pointerdown", () => {
      timer = setTimeout(() => { held = true; row.dataset.cancels = String((Number(row.dataset.cancels) || 0) + 1); }, ${EXPECT.long_press_ms});
    });
    const stop = () => { clearTimeout(timer); timer = null; };
    row.addEventListener("pointerup", stop);
    row.addEventListener("pointerleave", stop);
  });
  const sort = consumer.querySelector("[data-sort]");
  if (sort && !lost) sort.addEventListener("click", () => {
    const parent = rows[0].parentElement;
    [...parent.children].reverse().forEach(node => parent.appendChild(node));
  });
});
// The driver opens the pending window, finishes its cross-frame samples, and only then releases the source.
window.__begin = () => document.querySelectorAll("[data-icon]").forEach(icon => {
  const art = icon.querySelector("[data-art]");
  const fallback = icon.querySelector("[data-fallback]");
  if (!art || !fallback) { icon.dataset.state = "blank"; return; }
  icon.dataset.state = "pending";
  art.addEventListener("load", () => {
    art.hidden = false; fallback.hidden = true;
    icon.dataset.state = "loaded"; icon.dataset.naturalWidth = String(art.naturalWidth);
  }, { once: true });
  art.addEventListener("error", () => {
    icon.dataset.state = "failed"; icon.dataset.naturalWidth = String(art.naturalWidth);
  }, { once: true });
  if (earlyRelease) window.__release();
});
window.__release = () => document.querySelectorAll("[data-icon]").forEach(icon => {
  const art = icon.querySelector("[data-art]");
  if (!art || art.dataset.released) return;
  art.dataset.released = "1";
  art.src = document.documentElement.dataset.load === "slow-fail" ? BAD_URL : OK_URL;
});
</script>
</body>
</html>
`;

const measure = () => {
  const round = value => Math.round(value * 1000) / 1000;
  const box = rect => ({ top: round(rect.top), left: round(rect.left), width: round(rect.width), height: round(rect.height),
    center_x: round(rect.left + rect.width / 2), center_y: round(rect.top + rect.height / 2) });
  const painted = node => {
    if (!node || node.hidden) return null;
    const rect = node.getBoundingClientRect();
    // Hit testing plus a non-zero box: a clipped or missing node is not hit-testable. This is not pixel evidence.
    return { box: box(rect), hit: rect.width > 0 && rect.height > 0 &&
      document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) === node };
  };
  return [...document.querySelectorAll("[data-consumer]")].map(consumer => {
    const rows = [...consumer.querySelectorAll(".row")].map(row => {
      const icon = row.querySelector("[data-icon]");
      const text = row.querySelector(".row-text");
      const art = row.querySelector("[data-art]");
      const iconRect = icon.getBoundingClientRect();
      const textRect = text.getBoundingClientRect();
      let depth = 1;
      for (let parent = icon.parentElement; parent && parent !== consumer; parent = parent.parentElement) depth += 1;
      const fallback = painted(row.querySelector("[data-fallback]"));
      const image = painted(art);
      return {
        id: row.dataset.id, size: row.dataset.size, icon_class: icon.className, depth,
        lib_node: !!row.querySelector(".lib-node"), icon: box(iconRect), text: box(textRect),
        center_delta_px: round(Math.abs((iconRect.top + iconRect.height / 2) - (textRect.top + textRect.height / 2))),
        state: icon.dataset.state, natural_width: art ? art.naturalWidth : 0,
        fallback, image, visible: image ?? fallback,
        text_content: text.textContent, full_copy_route: text.getAttribute("title"),
        clicks: Number(row.dataset.clicks) || 0, cancels: Number(row.dataset.cancels) || 0
      };
    });
    return { consumer: consumer.dataset.consumer, frame: window.__frame, depth: Math.max(...rows.map(row => row.depth)), rows,
      order: [...consumer.querySelectorAll(".row")].map(row => row.dataset.id) };
  });
};

const sameBox = (a, b) => ["top", "left", "width", "height"].every(key => Math.abs(a[key] - b[key]) <= EXPECT.center_tolerance_px);
const blank = painted => !painted || painted.box.width === 0 || painted.box.height === 0 || !painted.hit;

const violationsOf = (run, baseline) => {
  const found = [];
  const add = (kind, detail) => found.push({ kind, ...detail });
  const { spec } = run;
  const pendingFrames = run.pending.map(sample => sample[0].frame);
  if (pendingFrames.some((frame, index) => index > 0 && frame <= pendingFrames[index - 1]))
    add("pending-samples-not-cross-frame", { frames: pendingFrames });
  const consumerNames = run.loaded.map(entry => entry.consumer).sort();
  if (JSON.stringify(consumerNames) !== JSON.stringify(EXPECT.consumers)) add("consumer-missing", { consumers: consumerNames });
  for (const consumer of run.loaded) {
    const base = baseline?.loaded.find(entry => entry.consumer === consumer.consumer);
    const expectedIds = EXPECT.rows[consumer.consumer];
    if (JSON.stringify([...consumer.rows.map(row => row.id)].sort()) !== JSON.stringify([...expectedIds].sort()))
      add("row-missing", { consumer: consumer.consumer, rows: consumer.rows.map(row => row.id) });
    if (base && consumer.depth >= base.depth) add("depth-not-reduced", { consumer: consumer.consumer, before: base.depth, after: consumer.depth });
    for (const row of consumer.rows) {
      const first = run.first.find(entry => entry.consumer === consumer.consumer).rows.find(entry => entry.id === row.id);
      const expectedSize = EXPECT.icon_size[spec.config];
      if (row.text_content !== COPY) add("text-mismatch", { consumer: consumer.consumer, id: row.id, text: row.text_content });
      if (!row.full_copy_route) add("full-copy-unreadable", { consumer: consumer.consumer, id: row.id });
      if (row.size !== spec.config || row.icon_class !== `row-icon size-${spec.config}`)
        add("config-lost", { consumer: consumer.consumer, id: row.id, size: row.size, icon_class: row.icon_class });
      if (row.icon.width !== expectedSize || row.icon.height !== expectedSize)
        add("icon-size-mismatch", { consumer: consumer.consumer, id: row.id, box: row.icon, expected: expectedSize });
      if (row.center_delta_px > EXPECT.center_tolerance_px) add("icon-centre-offset", { consumer: consumer.consumer, id: row.id, px: row.center_delta_px });
      if (!row.lib_node) add("required-node-missing", { consumer: consumer.consumer, id: row.id, node: ".lib-node" });
      if (blank(row.visible)) add("icon-blank", { consumer: consumer.consumer, id: row.id, frame: "loaded" });
      if (blank(first.visible)) add("icon-blank", { consumer: consumer.consumer, id: row.id, frame: "first" });
      if (first.state !== "fallback") add("first-frame-not-fallback", { consumer: consumer.consumer, id: row.id, state: first.state });
      for (const [index, sample] of run.pending.entries()) {
        const pendingRow = sample.find(entry => entry.consumer === consumer.consumer).rows.find(entry => entry.id === row.id);
        if (blank(pendingRow.visible)) add("icon-blank", { consumer: consumer.consumer, id: row.id, frame: `pending-${index}` });
        if (pendingRow.state !== "pending") add("pending-window-closed", { consumer: consumer.consumer, id: row.id, frame: sample[0].frame, state: pendingRow.state });
      }
      if (spec.load === "slow-ok") {
        if (row.state !== "loaded" || row.natural_width <= 0 || !row.image)
          add("load-state", { consumer: consumer.consumer, id: row.id, state: row.state, natural_width: row.natural_width, load: spec.load });
      } else if (row.state !== "failed" || row.image || !row.fallback) {
        add("load-state", { consumer: consumer.consumer, id: row.id, state: row.state, load: spec.load });
      }
      if (row.visible && first.visible && !sameBox(row.visible.box, first.visible.box))
        add("load-jump", { consumer: consumer.consumer, id: row.id, first: first.visible.box, loaded: row.visible.box });
      const before = base?.rows.find(entry => entry.id === row.id);
      if (before && (!sameBox(row.icon, before.icon) || !sameBox(row.text, before.text) || row.text_content !== before.text_content))
        add("geometry-changed", { consumer: consumer.consumer, id: row.id, before: { icon: before.icon, text: before.text, text_content: before.text_content }, after: { icon: row.icon, text: row.text, text_content: row.text_content } });
    }
  }
  const row = (state, consumer, id) => state.find(entry => entry.consumer === consumer).rows.find(entry => entry.id === id);
  const lost = [];
  if (row(run.afterShort, "list-row", "alpha").cancels !== 0) lost.push("short-press-cancelled");
  if (row(run.afterShort, "list-row", "alpha").clicks !== 1) lost.push("short-press-click-count");
  if (row(run.afterLong, "list-row", "alpha").cancels !== 1) lost.push("long-press-lost");
  if (row(run.afterLong, "card-head", "gamma").cancels !== 1) lost.push("long-press-lost-card-head");
  if (row(run.afterClick, "list-row", "beta").clicks !== 1) lost.push("click-lost");
  if (row(run.afterClick, "card-head", "gamma").clicks !== 1) lost.push("click-lost-card-head");
  if (JSON.stringify(run.afterSort.find(entry => entry.consumer === "list-row").order) !== JSON.stringify(EXPECT.sorted_order)) lost.push("sort-lost");
  if (run.focus.some(entry => entry.active !== entry.id)) lost.push("focus-lost");
  if (lost.length) add("interaction-lost", { detail: lost });
  // A long press must not open the row in either consumer; afterShort is the state right before the long presses.
  for (const [consumer, id] of [["list-row", "alpha"], ["card-head", "gamma"]]) {
    const before = row(run.afterShort, consumer, id).clicks;
    const after = row(run.afterLong, consumer, id).clicks;
    if (after > before) add("long-press-opens", { consumer, id, before, after });
  }
  return found;
};

const launchTarget = values.chrome ? { executablePath: path.resolve(values.chrome) } : { channel: values.channel };
const browser = await chromium.launch({ ...launchTarget, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"], timeout: 30_000 });
const browserVersion = await browser.version();
const externalRequests = [];
const pageErrors = [];
const normal = [];
const faultRuns = [];
let baselineProbe = null;
const expectedKind = { "layer-kept": "depth-not-reduced", "early-release": "pending-window-closed" };
try {
  const context = await browser.newContext({ viewport: VIEWPORTS[0], serviceWorkers: "block" });
  await context.route(/^https?:\/\//u, route => { externalRequests.push(route.request().url()); return route.abort(); });
  const page = await context.newPage();
  page.on("pageerror", error => pageErrors.push(error.message));
  page.setDefaultTimeout(5_000);

  const runPage = async spec => {
    const file = path.join(work, `${spec.variant}-${spec.fault}-${spec.viewport.name}-${spec.config}-${spec.load}.html`);
    await writeFile(file, html({ merged: spec.variant === "after", fault: spec.fault, config: spec.config, load: spec.load }));
    await page.setViewportSize({ width: spec.viewport.width, height: spec.viewport.height });
    await page.goto(pathToFileURL(file).href);
    const first = await page.evaluate(measure);
    await page.evaluate(() => window.__begin());
    const pending = [];
    for (let index = 0; index < EXPECT.pending_samples; index += 1) {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      pending.push(await page.evaluate(measure));
    }
    await page.evaluate(() => window.__release());
    await page.waitForFunction(() => [...document.querySelectorAll("[data-icon]")].every(icon => ["loaded", "failed", "blank"].includes(icon.dataset.state)));
    const loaded = await page.evaluate(measure);
    const focus = [];
    for (const id of ["alpha", "gamma"]) {
      await page.focus(`[data-consumer] .row[data-id="${id}"]`);
      focus.push({ id, active: await page.evaluate(() => document.activeElement?.dataset?.id ?? null) });
    }
    const press = async (consumer, id, ms) => {
      const box = await page.locator(`[data-consumer="${consumer}"] .row[data-id="${id}"]`).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(ms);
      await page.mouse.up();
    };
    await press("list-row", "alpha", 50);
    const afterShort = await page.evaluate(measure);
    await press("list-row", "alpha", EXPECT.long_press_ms + 150);
    await press("card-head", "gamma", EXPECT.long_press_ms + 150);
    const afterLong = await page.evaluate(measure);
    await page.click('[data-consumer="list-row"] .row[data-id="beta"]');
    await page.click('[data-consumer="card-head"] .row[data-id="gamma"]');
    const afterClick = await page.evaluate(measure);
    await page.click('[data-consumer="list-row"] [data-sort]');
    const afterSort = await page.evaluate(measure);
    return { spec, first, pending, loaded, focus, afterShort, afterLong, afterClick, afterSort };
  };

  if (values.scenario === "all" || values.scenario === "normal") {
    for (const viewport of VIEWPORTS) for (const config of CONFIGS) for (const load of LOADS) {
      const base = { variant: "before", fault: "none", viewport, config, load };
      const before = await runPage(base);
      const after = await runPage({ ...base, variant: "after" });
      normal.push({ viewport: viewport.name, config, load, before_depth: before.loaded.map(entry => ({ consumer: entry.consumer, depth: entry.depth })),
        after_depth: after.loaded.map(entry => ({ consumer: entry.consumer, depth: entry.depth })),
        baseline_violations: violationsOf(before, null), violations: violationsOf(after, before) });
    }
    // Baseline assertions are independent of any comparison: a broken pre-merge page must be reported on its own.
    const probe = await runPage({ variant: "before", fault: "text-mismatch", viewport: VIEWPORTS[0], config: "override", load: "slow-ok" });
    const probeViolations = violationsOf(probe, null);
    baselineProbe = { fault: "text-mismatch", caught: probeViolations.some(item => item.kind === "text-mismatch"), violations: probeViolations };
  }
  for (const fault of faults.filter(name => values.scenario === "all" || name === values.scenario)) {
    const spec = { variant: "after", fault, viewport: VIEWPORTS[0], config: "override", load: "slow-ok" };
    const baseline = fault === "layer-kept" ? await runPage({ ...spec, variant: "before", fault: "none" }) : null;
    const run = await runPage(spec);
    const violations = violationsOf(run, baseline);
    const expected = expectedKind[fault] ?? fault;
    faultRuns.push({ fault, expected_kind: expected, caught: violations.some(item => item.kind === expected), violations });
  }
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(externalRequests, []);
} finally {
  await browser.close();
  await rm(work, { recursive: true, force: true });
}

const failures = [];
if (normal.some(entry => entry.baseline_violations.length)) failures.push("baseline pages reported violations");
if (normal.some(entry => entry.violations.length)) failures.push("normal matrix reported violations");
if (faultRuns.some(entry => !entry.caught)) failures.push("a fault injection was not caught");
if (baselineProbe && !baselineProbe.caught) failures.push("baseline assertions did not reject a broken baseline page");
const receipt = {
  case: "COMP-17", scope: "isolated synthetic fixture pages in a real browser; no business page, account, service or network",
  started_at: new Date().toISOString(), node: process.version, browser_executable: values.chrome ?? null, browser_channel: values.channel ?? null,
  browser_version: browserVersion,
  playwright_core: require_("playwright-core/package.json").version,
  expectations: EXPECT, consumers: ["list-row", "card-head"],
  evidence: { glyph_visible: "non-zero box plus elementFromPoint hit test; this is not pixel evidence", pixel_evidence: "not collected",
    load: "real img load/error events on a locally released data URL, naturalWidth checked on success, fallback kept on failure",
    pending_window: `${EXPECT.pending_samples} samples taken across real animation frames before the source is released` },
  normal, baseline_probe: baselineProbe, fault_injections: faultRuns, page_errors: pageErrors, external_requests: externalRequests
};
if (output) await writeFile(path.join(output, `comp17-dom-layer-equivalence-${values.scenario}.json`), JSON.stringify(receipt, null, 2) + "\n");
console.log(JSON.stringify({ ...receipt, normal: normal.map(entry => ({ ...entry,
  baseline_violations: entry.baseline_violations.length, violations: entry.violations.length })) }, null, 2));
if (failures.length) { console.error(failures.join("; ")); process.exitCode = 1; }
