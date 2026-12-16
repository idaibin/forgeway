// Optional QUALITY-15 control. Ephemeral IPv4 loopback and an isolated browser
// context only. Do not use request interception on the positive cache path.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: { chrome: { type: "string" }, channel: { type: "string" } } });
if (!!values.chrome === !!values.channel) {
  console.error("Usage: node tests/workspace/test-frontend-http-cache.mjs (--chrome <executable> | --channel <distribution>)");
  process.exit(2);
}
const require_ = createRequire(new URL("../../skills/forgeway/package.json", import.meta.url));
const { chromium } = require_("playwright-core");
const target = values.chrome ? { executablePath: resolve(values.chrome) } : { channel: values.channel };

let version = "v1";
const originRequests = [];
const server = createServer((request, response) => {
  if (request.url === "/") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; connect-src 'self'; img-src data:" });
    return response.end('<!doctype html><link rel="icon" href="data:,"><output id="content">unloaded</output>');
  }
  if (request.url !== "/resource" && request.url !== "/resource?revision=other")
    return response.writeHead(404).end();
  const body = request.url === "/resource" ? version : "other";
  const etag = JSON.stringify(body);
  const condition = request.headers["if-none-match"] ?? null;
  response.setHeader("ETag", etag);
  response.writeHead(condition === etag ? 304 : 200, {
    "Cache-Control": "private, max-age=3600", "Content-Type": "text/plain"
  });
  originRequests.push({ path: request.url, condition, status: response.statusCode, etag: response.getHeader("ETag") });
  response.end(response.statusCode === 304 ? undefined : body);
});

try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
} catch (error) {
  console.error("BLOCKED: IPv4 loopback unavailable:", error.code);
  process.exit(3);
}

let browser;
try {
  browser = await chromium.launch({ ...target, headless: true, timeout: 30_000 });
  const origin = "http://127.0.0.1:" + server.address().port;
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  await page.goto(origin + "/");
  const observations = [];
  async function check(name, expectedBody, expectedOrigin, { url = "/resource", cache = "default" } = {}) {
    const start = originRequests.length;
    const { fetchStatus, fetchTag } = await page.evaluate(async ({ url, cache }) => {
      const response = await fetch(url, { cache, signal: AbortSignal.timeout(5_000) });
      document.querySelector("#content").textContent = await response.text();
      return { fetchStatus: response.status, fetchTag: response.headers.get("ETag") };
    }, { url, cache });
    const { displayed, visible } = await page.locator("#content").evaluate(node => ({
      displayed: node.innerText, visible: node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
    }));
    assert.ok(visible, name + ": visible content");
    const requests = originRequests.slice(start);
    observations.push({ name, url, cache, requests, fetchStatus, fetchTag, displayed });
    // The fixture contract uses a strong tag named for each version, not a general HTTP requirement.
    const tag = '"' + expectedBody + '"';
    assert.deepEqual(requests, expectedOrigin.map(entry => ({ path: url, ...entry, etag: tag })), name + ": origin");
    assert.equal(fetchTag, tag, name + ": browser ETag");
    assert.equal(fetchStatus, 200, name + ": browser");
    assert.equal(displayed, expectedBody, name + ": rendered body");
  }
  const unconditional = [{ condition: null, status: 200 }];
  await check("cold", "v1", unconditional);
  await check("fresh", "v1", []);
  await check("revalidate", "v1", [{ condition: '"v1"', status: 304 }], { cache: "no-cache" });
  version = "v2";
  await check("changed", "v2", [{ condition: '"v1"', status: 200 }], { cache: "no-cache" });
  await check("other key", "other", unconditional, { url: "/resource?revision=other" });
  await check("original key", "v2", []);

  // Even a pass-through Playwright route disables the HTTP cache. Demonstrate
  // the extra request while the JavaScript status and visible body stay equal.
  await page.route(origin + "/**", route => route.continue());
  await check("interception control", "v2", unconditional);
  console.log(JSON.stringify({ case: "QUALITY-15", fixture: "loopback", browser: browser.version(), observations }, null, 2));
} catch (error) {
  if (browser || !/is not found at|executable doesn't exist/i.test(error.message)) throw error;
  console.error("BLOCKED: browser unavailable:", error.message.split("\n")[0]);
  process.exitCode = 3;
} finally {
  server.close();
  server.closeAllConnections();
  await browser?.close();
}
