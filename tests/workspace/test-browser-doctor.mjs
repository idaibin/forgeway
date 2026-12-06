import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { promisify } from "node:util";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const posix = { skip: process.platform === "win32" ? "requires executable POSIX launcher fixtures" : false };
const cli = fileURLToPath(new URL("../../skills/forgeway/tooling/forgeway.mjs", import.meta.url));

function doctor(t, contents) {
  const dir = mkdtempSync(join(tmpdir(), "forgeway-browser-doctor-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const chrome = join(dir, "test-chromium");
  writeFileSync(chrome, "#!/bin/sh\n" + contents, { mode: 0o700 });
  writeFileSync(join(dir, "ffprobe"), "#!/bin/sh\nprintf 'ffprobe version fixture\\n'\n", { mode: 0o700 });
  return spawnSync(process.execPath, [cli, "browser", "doctor", "--chrome", chrome], {
    encoding: "utf8", timeout: 8000, killSignal: "SIGKILL",
    env: { ...process.env, PATH: dir, FIXTURE_NODE: process.execPath }
  });
}

test("doctor still reports a working browser and ffprobe", posix, (t) => {
  const result = doctor(t, "printf 'Chromium 123.4.5.6\\n'\n");
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  const report = JSON.parse(result.stdout);
  assert.equal(report.schema_version, "forgeway-browser-doctor/2");
  assert.equal(report.chrome, "Chromium 123.4.5.6");
  assert.equal(report.ffprobe, "ffprobe version fixture");
  assert.equal(report.launch_prerequisites_present, true);
  assert.equal(report.ready_for_existing, false);
});

test("doctor reports non-ready when the browser launcher fails without echoing stderr", posix, (t) => {
  const result = doctor(t, "printf 'private-launcher-message\\n' >&2\nexit 127\n");
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  assert.ok(!result.stdout.includes("private-launcher-message"));
  const report = JSON.parse(result.stdout);
  assert.equal(report.schema_version, "forgeway-browser-doctor/2");
  assert.equal(report.chrome, null);
  assert.equal(report.ffprobe, "ffprobe version fixture");
  assert.equal(report.launch_prerequisites_present, false);
  assert.equal(report.ready_for_existing, false);
});

test("doctor reports non-ready when the browser version probe exceeds its budget", posix, (t) => {
  const result = doctor(t, `exec "$FIXTURE_NODE" -e 'setTimeout(() => console.log("Chromium late"), 4000)'
`);
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  const report = JSON.parse(result.stdout);
  assert.equal(report.chrome, null);
  assert.equal(report.launch_prerequisites_present, false);
});

const exec = promisify(execFile);

test("doctor checks reachability without probing protocols or attaching to pages", async () => {
  const hits = [];
  const server = createServer((req, res) => {
    hits.push(req.url);
    if (req.url !== "/json/list") {
      res.destroy();
      return;
    }
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify([
      { type: "page", id: "fixture-page", webSocketDebuggerUrl: "ws://127.0.0.1:1/devtools/page/fixture-page" },
      { type: "worker", id: "fixture-worker", webSocketDebuggerUrl: "ws://127.0.0.1:1/devtools/worker/fixture-worker" },
    ]));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const endpoint = `http://127.0.0.1:${server.address().port}`;
    const { stdout } = await exec(process.execPath, [cli, "browser", "doctor", "--endpoint", endpoint], { timeout: 8000 });
    const report = JSON.parse(stdout);
    assert.deepEqual(hits, ["/json/list"]);
    assert.deepEqual(report.connection, {
      reachable: true, targets: 1, native_recording: false, native_recording_status: "not_checked",
    });
    assert.equal(report.ready_for_existing, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("doctor reports failed target discovery separately from recording capability", async () => {
  const server = createServer((req, res) => {
    res.statusCode = 503;
    res.end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const endpoint = `http://127.0.0.1:${server.address().port}`;
    const { stdout } = await exec(process.execPath, [cli, "browser", "doctor", "--endpoint", endpoint], { timeout: 8000 });
    const report = JSON.parse(stdout);
    assert.deepEqual(report.connection, {
      reachable: false, targets: 0, native_recording: false, native_recording_status: "not_checked",
    });
    assert.equal(report.ready_for_existing, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("doctor does not follow redirects from the diagnostic endpoint", async () => {
  const hits = [];
  const server = createServer((req, res) => {
    hits.push(req.url);
    if (req.url === "/json/list") res.writeHead(302, { Location: "/another-list" });
    else res.setHeader("Content-Type", "application/json");
    res.end(req.url === "/json/list" ? "" : "[]");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const endpoint = `http://127.0.0.1:${server.address().port}`;
    const { stdout } = await exec(process.execPath, [cli, "browser", "doctor", "--endpoint", endpoint], { timeout: 8000 });
    const report = JSON.parse(stdout);
    assert.deepEqual(hits, ["/json/list"]);
    assert.equal(report.connection.reachable, false);
    assert.equal(report.connection.native_recording_status, "not_checked");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
