// COMP-16 isolated synthetic geometry check.
// Usage: node tests/workspace/test-frontend-clipping-geometry.mjs (--chrome <Chrome> | --channel <distribution>) [--output <dir>] [--scenario faulty|partial|normal|all] [--strict]
// Synthetic fixtures only: no business pages, accounts, services or network.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const usage = "node tests/workspace/test-frontend-clipping-geometry.mjs (--chrome <Chrome> | --channel <distribution>) [--output <evidence-dir>] [--scenario faulty|partial|normal|all] [--strict]";
const { values } = parseArgs({ options: {
  chrome: { type: "string" }, channel: { type: "string" }, output: { type: "string" }, scenario: { type: "string", default: "all" }, strict: { type: "boolean", default: false }
} });
if ((values.chrome ? 1 : 0) + (values.channel ? 1 : 0) !== 1) throw new Error(usage);
const scenarioNames = ["faulty", "partial", "normal"];
if (values.scenario !== "all" && !scenarioNames.includes(values.scenario)) throw new Error(usage);

const skill = new URL("../../skills/forgeway/", import.meta.url);
const require_ = createRequire(new URL("package.json", skill));
const { chromium } = require_("playwright-core");
const work = await mkdtemp(path.join(tmpdir(), "forgeway-clip-geometry-"));
const output = values.output ? path.resolve(values.output) : null;
if (output) await mkdir(output, { recursive: true });

const VIEWPORTS = [{ name: "baseline-390", width: 390, height: 844 }, { name: "narrowest-320", width: 320, height: 568 }];
const FONT_SIZES = [16, 20];
const THEMES = ["light", "dark"];
const COPIES = { short: "收藏", long: "收藏这道菜并同步到全部常用清单与排除规则" };
// Fixture-declared contract: the icon box is centred on the text line box it labels.
// 0.5px only absorbs sub-pixel layout rounding in this synthetic fixture; it is not a product tolerance.
const CENTER_TOLERANCE_PX = 0.5;
const EXPECTED_CONSUMERS = ["action-bar", "card-head", "list-row"];

// The faulty input reproduces the reported defect: the shared icon class is shifted 4 units upward
// (px here, rpx in the reported product) and the shift pushes the icon outside its clipping ancestor.
const sharedRule = scenario => (scenario === "normal" ? ".row-icon { transform: none; }" : ".row-icon { transform: translateY(-4px); }");
// The partial input repairs one consumer only, so the remaining consumers of the same class stay broken.
const consumerOverride = scenario => (scenario === "partial" ? ".list-row .row-icon { transform: none; }" : "");
// Counterexample mutations deliberately break one guard each.
const mutationCss = mutation => mutation === "downward-shift" ? ".row-icon { transform: translateY(4px); }"
  : mutation === "layout-changed" ? ".row-icon { width: 24px; }"
  : mutation === "text-clipped" ? ".list-row .row-text { line-height: 12px; }" : "";

const html = (scenario, fontSize, theme, copy, mutation = "none") => `<!doctype html>
<html lang="zh-CN" data-theme="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
/* Keep text sizing and the fixed icon clipping boundary independent. */
:root { --row-height: max(24px, 1.4rem); --icon-size: 20px; --gap: 8px; }
html { font-size: ${fontSize}px; }
body { margin: 0; padding: 12px; font-family: system-ui, sans-serif; }
[data-theme="light"] { --surface: #ffffff; --ink: #1f2329; --accent: #d93025; }
[data-theme="dark"] { --surface: #1b1f24; --ink: #f2f4f7; --accent: #ff6b5e; }
.consumer { display: block; margin: 0 0 12px; padding: 0 12px; background: var(--surface); color: var(--ink);
  height: var(--row-height); overflow: hidden; box-sizing: border-box; }
.card-head { height: auto; min-height: var(--row-height); }
.row { display: flex; align-items: center; gap: var(--gap); height: var(--row-height); }
.card-head .row { height: auto; min-height: var(--row-height); }
.icon-slot { flex: 0 0 auto; display: block; width: var(--icon-size); height: var(--icon-size); overflow: hidden; }
.row-icon { flex: 0 0 auto; display: block; width: var(--icon-size); height: var(--icon-size); background: var(--accent); }
.row-text { flex: 1 1 auto; min-width: 0; line-height: var(--row-height); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.card-head .row-text { white-space: normal; line-height: 28px; }
${sharedRule(scenario)}
${consumerOverride(scenario)}
${mutationCss(mutation)}
</style>
</head>
<body>
<div class="consumer list-row" data-consumer="list-row"><div class="row"><span class="icon-slot"><span class="row-icon" data-icon></span></span><span class="row-text" title="${copy}">${copy}</span></div></div>
<div class="consumer card-head" data-consumer="card-head"><div class="row"><span class="icon-slot"><span class="row-icon" data-icon></span></span><span class="row-text" title="${copy}">${copy}</span></div></div>
${mutation === "missing-consumer" ? "" : `<div class="consumer action-bar" data-consumer="action-bar"><div class="row"><span class="icon-slot"><span class="row-icon" data-icon></span></span><span class="row-text" title="${copy}">${copy}</span></div></div>`}
</body>
</html>
`;

// Measures icon and text geometry against each element's nearest clipping ancestor inside the real browser.
const measure = () => {
  const round = value => Math.round(value * 1000) / 1000;
  const box = rect => ({ top: round(rect.top), right: round(rect.right), bottom: round(rect.bottom), left: round(rect.left),
    width: round(rect.width), height: round(rect.height), center_x: round(rect.left + rect.width / 2), center_y: round(rect.top + rect.height / 2) });
  const clippingAncestor = (node, includeSelf) => {
    for (let current = includeSelf ? node : node.parentElement; current; current = current.parentElement) {
      const style = getComputedStyle(current);
      if (style.overflowX === "visible" && style.overflowY === "visible") continue;
      const rect = current.getBoundingClientRect();
      const top = rect.top + parseFloat(style.borderTopWidth), left = rect.left + parseFloat(style.borderLeftWidth);
      const right = rect.right - parseFloat(style.borderRightWidth), bottom = rect.bottom - parseFloat(style.borderBottomWidth);
      return { selector: current.className ? `.${current.className.trim().split(/\s+/).join(".")}` : current.tagName.toLowerCase(),
        rule: `overflow ${style.overflowX}/${style.overflowY}; height ${style.height}`,
        clip: box({ top, left, right, bottom, width: right - left, height: bottom - top }) };
    }
    return null;
  };
  return [...document.querySelectorAll("[data-consumer]")].map(consumer => {
    const icon = consumer.querySelector("[data-icon]");
    const text = consumer.querySelector(".row-text");
    const iconAncestor = clippingAncestor(icon, false);
    const textAncestor = clippingAncestor(text, true);
    const iconRect = icon.getBoundingClientRect();
    const textRect = text.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(text);
    const lines = [...range.getClientRects()].map(box);
    const first = lines[0], last = lines[lines.length - 1];
    // Hit testing only: a clipped corner is not hit-testable. This is not pixel evidence.
    const corners = [[iconRect.left + 0.5, iconRect.top + 0.5], [iconRect.right - 0.5, iconRect.top + 0.5],
      [iconRect.left + 0.5, iconRect.bottom - 0.5], [iconRect.right - 0.5, iconRect.bottom - 0.5]]
      .map(([x, y]) => { const hit = document.elementFromPoint(x, y); return hit === icon || icon.contains(hit); });
    return {
      consumer: consumer.dataset.consumer,
      icon_clipping_ancestor: iconAncestor,
      text_clipping_ancestor: textAncestor,
      icon: box(iconRect),
      icon_layout: { offset_width: icon.offsetWidth, offset_height: icon.offsetHeight },
      text: { line_count: lines.length, lines, first_line_center_y: first.center_y,
        glyph_block_center_y: round((first.top + last.bottom) / 2), line_box: box(textRect),
        ellipsis: text.scrollWidth > text.clientWidth, full_copy_route: text.getAttribute("title") },
      icon_distances: iconAncestor ? {
        top: round(iconRect.top - iconAncestor.clip.top), right: round(iconAncestor.clip.right - iconRect.right),
        bottom: round(iconAncestor.clip.bottom - iconRect.bottom), left: round(iconRect.left - iconAncestor.clip.left)
      } : null,
      icon_corner_hit_test: corners,
      center_delta_px: round(Math.abs((iconRect.top + iconRect.height / 2) - (textRect.top + textRect.height / 2))),
      consumer_layout: { offset_height: consumer.offsetHeight, scroll_height: consumer.scrollHeight }
    };
  });
};

const violationsOf = row => {
  const found = [];
  if (!row.icon_clipping_ancestor) found.push({ kind: "no-clipping-ancestor" });
  if (row.icon_distances) for (const side of ["top", "right", "bottom", "left"]) {
    if (row.icon_distances[side] < 0) found.push({ kind: "icon-exceeds-clip", side, px: -row.icon_distances[side] });
  }
  if (row.icon_corner_hit_test.some(hit => !hit)) {
    found.push({ kind: "icon-corner-not-hit-testable", corners: row.icon_corner_hit_test
      .map((hit, index) => hit ? null : ["top-left", "top-right", "bottom-left", "bottom-right"][index]).filter(Boolean) });
  }
  if (row.center_delta_px > CENTER_TOLERANCE_PX) found.push({ kind: "icon-centre-offset", px: row.center_delta_px });
  if (row.icon_layout.offset_width !== 20 || row.icon_layout.offset_height !== 20) found.push({ kind: "icon-layout-size-changed" });
  if (row.text_clipping_ancestor && row.text.lines.some(line =>
    line.top < row.text_clipping_ancestor.clip.top || line.bottom > row.text_clipping_ancestor.clip.bottom)) {
    found.push({ kind: "text-line-cut" });
  }
  if (!row.text.full_copy_route) found.push({ kind: "full-copy-unreadable" });
  return found;
};

// The reported defect is an upward shift, so a failing consumer must show both the top-edge overflow and the offset.
const topOverflowAndOffset = row => row.violations.some(v => v.kind === "icon-exceeds-clip" && v.side === "top" && v.px > 0)
  && row.violations.some(v => v.kind === "icon-centre-offset" && v.px > 0);

const expected = {
  faulty: rows => rows.every(row => row.violations.length > 0 && topOverflowAndOffset(row)),
  partial: rows => rows.find(row => row.consumer === "list-row").violations.length === 0
    && rows.filter(row => row.consumer !== "list-row").every(row => row.violations.length > 0 && topOverflowAndOffset(row)),
  normal: rows => rows.every(row => row.violations.length === 0)
};

const key = combination => [combination.viewport, combination.font_size, combination.theme, combination.copy].join("|");
const layoutOf = combination => combination.consumers.map(row =>
  [row.consumer, row.consumer_layout.offset_height, row.icon_layout.offset_width, row.icon_layout.offset_height]);
const consumersPresent = combination =>
  JSON.stringify(combination.consumers.map(row => row.consumer).sort()) === JSON.stringify(EXPECTED_CONSUMERS);

const evaluate = combinations => {
  const reference = combinations.filter(combination => combination.scenario === "normal");
  const others = combinations.filter(combination => combination.scenario !== "normal");
  const layoutInvariant = reference.length && others.length
    ? reference.every(combination => others.filter(other => key(other) === key(combination))
      .every(other => JSON.stringify(layoutOf(other)) === JSON.stringify(layoutOf(combination))))
    : null;
  const missing = combinations.filter(combination => !consumersPresent(combination))
    .map(combination => ({ scenario: combination.scenario, combination: key(combination),
      consumers: combination.consumers.map(row => row.consumer) }));
  const behaviour = Object.fromEntries(scenarioNames.filter(name => combinations.some(row => row.scenario === name)).map(name =>
    [name, combinations.filter(row => row.scenario === name)
      .every(combination => consumersPresent(combination) && expected[name](combination.consumers))]));
  return { behaviour, layoutInvariant, missing };
};

const launchTarget = values.chrome ? { executablePath: path.resolve(values.chrome) } : { channel: values.channel };
const browser = await chromium.launch({ ...launchTarget, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"], timeout: 30_000 });
const browserVersion = await browser.version();
const externalRequests = [];
const pageErrors = [];
const results = [];
const counterexamples = [];
let strictFailure = null;
try {
  const context = await browser.newContext({ viewport: VIEWPORTS[0], serviceWorkers: "block" });
  await context.route(/^https?:\/\//u, route => { externalRequests.push(route.request().url()); return route.abort(); });
  const page = await context.newPage();
  page.on("pageerror", error => pageErrors.push(error.message));
  page.setDefaultTimeout(5_000);

  const measureOnce = async (scenario, mutation, viewport, fontSize, theme, copyName) => {
    const file = path.join(work, `${scenario}-${mutation}-${viewport.name}-${fontSize}-${theme}-${copyName}.html`);
    await writeFile(file, html(scenario, fontSize, theme, COPIES[copyName], mutation));
    await page.goto(pathToFileURL(file).href);
    const rows = (await page.evaluate(measure)).map(row => ({ ...row, violations: violationsOf(row) }));
    return { scenario, mutation, viewport: viewport.name, font_size: fontSize, theme, copy: copyName,
      dpr: await page.evaluate(() => devicePixelRatio), consumers: rows };
  };

  for (const scenario of scenarioNames.filter(name => values.scenario === "all" || name === values.scenario)) {
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      for (const fontSize of FONT_SIZES) for (const theme of THEMES) for (const copyName of Object.keys(COPIES)) {
        const combination = await measureOnce(scenario, "none", viewport, fontSize, theme, copyName);
        results.push(combination);
        if (values.strict && !strictFailure) {
          for (const row of combination.consumers) if (row.violations.length) {
            strictFailure = { scenario, viewport: viewport.name, font_size: fontSize, theme, copy: copyName,
              consumer: row.consumer, violations: row.violations };
            break;
          }
        }
      }
    }
  }

  // Each guard must reject a deliberately wrong fixture.
  if (values.scenario === "all") {
    await page.setViewportSize({ width: VIEWPORTS[0].width, height: VIEWPORTS[0].height });
    const normalOnce = await measureOnce("normal", "none", VIEWPORTS[0], 16, "light", "short");
    for (const [mutation, guard] of [["missing-consumer", "expected-consumers"], ["downward-shift", "fault-signature"],
      ["layout-changed", "layout-invariance"], ["text-clipped", "text-line-cut"]]) {
      const variant = await measureOnce(mutation === "text-clipped" ? "normal" : "faulty", mutation, VIEWPORTS[0], 16, "light", "short");
      const verdict = evaluate([normalOnce, variant]);
      const rejected = guard === "expected-consumers" ? verdict.missing.length > 0
        : guard === "fault-signature" ? verdict.behaviour.faulty === false
        : guard === "layout-invariance" ? verdict.layoutInvariant === false
        : variant.consumers.find(row => row.consumer === "list-row").violations.some(v => v.kind === "text-line-cut")
          && verdict.behaviour.normal === false;
      counterexamples.push({ mutation, guard, rejected, missing_consumers: verdict.missing,
        behaviour: verdict.behaviour, layout_invariant: verdict.layoutInvariant });
      assert.equal(rejected, true, `guard ${guard} must reject ${mutation}`);
    }
  }
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(externalRequests, []);
} finally {
  await browser.close();
  await rm(work, { recursive: true, force: true });
}

const verdict = evaluate(results);
const receipt = {
  case: "COMP-16", scope: "isolated synthetic fixture pages in a real browser; no business page, account, service or network",
  started_at: new Date().toISOString(), node: process.version, browser_executable: values.chrome ?? null, browser_channel: values.channel ?? null,
  browser_version: browserVersion, playwright_core: require_("playwright-core/package.json").version,
  center_tolerance_px: CENTER_TOLERANCE_PX, combinations: results.length, consumers_per_combination: 3,
  expected_consumers: EXPECTED_CONSUMERS, combinations_missing_expected_consumers: verdict.missing,
  evidence: { icon_corner: "hit test through elementFromPoint; this is not pixel evidence", pixel_evidence: "not collected" },
  scenario_behaviour_as_expected: verdict.behaviour, layout_size_invariant_across_scenarios: verdict.layoutInvariant,
  counterexamples, strict_failure: strictFailure, page_errors: pageErrors, external_requests: externalRequests, results
};
if (output) await writeFile(path.join(output, `comp16-clipping-geometry-${values.scenario}.json`), JSON.stringify(receipt, null, 2) + "\n");
console.log(JSON.stringify({ ...receipt, results: undefined }, null, 2));

const failures = [];
if (!Object.values(verdict.behaviour).every(Boolean)) failures.push("scenario behaviour, expected consumers or fault signature did not match");
if (verdict.layoutInvariant === false) failures.push("consumer or icon layout size changed across scenarios");
if (counterexamples.some(item => !item.rejected)) failures.push("a guard failed to reject its counterexample");
if (values.strict && strictFailure) {
  console.error(JSON.stringify({ strict_failure: strictFailure }, null, 2));
  process.exitCode = 1;
} else if (failures.length) {
  console.error(failures.join("; "));
  process.exitCode = 1;
}
