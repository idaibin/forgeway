// Serial entry for the two isolated Chrome matrices (COMP-16 geometry, COMP-17 DOM layer equivalence).
// Usage: node tests/workspace/test-frontend-browser-checks.mjs [--chrome <executable>] [--channel <distribution>] [--strict]
// Synthetic fixtures only: no business pages, accounts, services, existing browser sessions or network.
import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const usage = "node tests/workspace/test-frontend-browser-checks.mjs [--chrome <executable>] [--channel <distribution>] [--strict]";
const { values } = parseArgs({ options: {
  chrome: { type: "string" }, channel: { type: "string", default: "chrome" }, strict: { type: "boolean", default: false }
} });
const scripts = ["test-frontend-clipping-geometry.mjs", "test-frontend-dom-layer-equivalence.mjs"];
const launchTarget = values.chrome ? { executablePath: path.resolve(values.chrome) } : { channel: values.channel };

// An explicitly named executable is never a skip: a wrong path is a caller mistake in either mode.
if (values.chrome && !(existsSync(launchTarget.executablePath) && statSync(launchTarget.executablePath).isFile())) {
  console.error(`--chrome must name an existing executable: ${values.chrome}`);
  process.exit(1);
}

const require_ = createRequire(new URL("../../skills/forgeway/package.json", import.meta.url));
const { chromium } = require_("playwright-core");
let browserVersion;
try {
  const browser = await chromium.launch({ ...launchTarget, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"], timeout: 30_000 });
  browserVersion = await browser.version();
  await browser.close();
} catch (error) {
  const reason = String(error.message).split("\n")[0];
  // Only a missing browser is skippable; any other launch failure is a real failure.
  if (/is not found at|executable doesn't exist/.test(reason)) {
    if (values.strict) { console.error(`browser unavailable: ${reason}`); process.exit(1); }
    console.log(`SKIP isolated Chrome checks: browser unavailable (${reason})`);
    process.exit(0);
  }
  console.error(`browser launch failed: ${reason}`);
  process.exit(1);
}

const selector = values.chrome ? ["--chrome", launchTarget.executablePath] : ["--channel", values.channel];
console.log(`isolated Chrome checks on ${browserVersion} (${values.chrome ? launchTarget.executablePath : `channel ${values.channel}`})`);
for (const script of scripts) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url)), ...selector, "--scenario", "all"], { stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`${script} failed (${result.status === null ? `signal ${result.signal}` : `exit code ${result.status}`})`);
    process.exit(1);
  }
}
