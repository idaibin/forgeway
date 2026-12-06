import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { launchHeadless } from "../../skills/forgeway/tooling/browser/index.mjs";

const target = { webSocketDebuggerUrl: "ws://127.0.0.1:1234/devtools/page/test" };
function fixture(t, run) {
  const child = Object.assign(new EventEmitter(), {
    pid: 42, exitCode: null, signalCode: null, stderr: new PassThrough()
  });
  const kills = [];
  child.kill = (signal) => { kills.push(signal); };
  let profile;
  const options = {
    cleanupWaitMs: 20, pollWaitMs: 1,
    spawnChild(_exe, args) {
      profile = args.find((arg) => arg.startsWith("--user-data-dir=")).split("=").slice(1).join("=");
      t.after(() => rmSync(profile, { recursive: true, force: true }));
      queueMicrotask(() => run(child, profile));
      return child;
    },
    targets: async () => [target],
    connect: async () => { throw new Error("unexpected CDP connection in fixture"); }
  };
  return { child, kills, options, get profile() { return profile; } };
}

test("failed launch exposes bounded byte counts, not Chrome stderr or error text", async (t) => {
  const sensitive = "private-profile-内容";
  const bytes = Buffer.from(sensitive.repeat(1200));
  const f = fixture(t, (child) => {
    child.stderr.write(bytes);
    child.stderr.end();
    child.emit("error", Object.assign(new Error(sensitive), { code: "EACCES" }));
    child.emit("close", -13, null);
  });
  await assert.rejects(launchHeadless(process.execPath, f.options), (err) => {
    assert.equal(err.code, "BROWSER_LAUNCH_FAILED");
    assert.equal(err.exitCode, 3);
    assert.deepEqual(err.launchDiagnostics, {
      stage: "spawn", spawn_code: "EACCES", exit_code: null, signal: null, timeout: false,
      stderr_bytes: bytes.length, stderr_tail_bytes: 16384, stderr_truncated: true, cleanup_confirmed: true
    });
    assert.ok(!err.message.includes(sensitive));
    assert.ok(!err.message.includes(f.profile));
    return true;
  });
  assert.deepEqual(f.kills, []);
  assert.equal(existsSync(f.profile), false);
});

test("exit without stdio close retains the owned profile and does not signal", async (t) => {
  const f = fixture(t, (child) => {
    child.emit("spawn");
    child.exitCode = 8;
    child.emit("exit", 8, null);
  });
  await assert.rejects(launchHeadless(process.execPath, f.options), (err) => {
    assert.equal(err.launchDiagnostics.exit_code, 8);
    assert.equal(err.launchDiagnostics.cleanup_confirmed, false);
    return true;
  });
  assert.deepEqual(f.kills, []);
  assert.equal(existsSync(f.profile), true);
  assert.equal(f.child.stderr.destroyed, true);
});

test("a CDP session resolving after failed launch is closed exactly once", async (t) => {
  const f = fixture(t, (child, profile) => {
    child.emit("spawn");
    writeFileSync(join(profile, "DevToolsActivePort"), "1234\n");
  });
  let deliver, closes = 0;
  f.options.connect = () => new Promise((resolve) => {
    deliver = resolve;
    queueMicrotask(() => {
      f.child.exitCode = 1;
      f.child.emit("exit", 1, null);
      f.child.emit("close", 1, null);
    });
  });
  await assert.rejects(launchHeadless(process.execPath, f.options), (err) => {
    assert.equal(err.launchDiagnostics.stage, "cdp-connect");
    assert.equal(err.launchDiagnostics.cleanup_confirmed, true);
    return true;
  });
  deliver({ close: () => { closes += 1; } });
  await Promise.resolve();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(closes, 1);
  assert.deepEqual(f.kills, []);
  assert.equal(existsSync(f.profile), false);
});

test("successful launch transfers profile, process and CDP ownership to the caller", async (t) => {
  const f = fixture(t, (child, profile) => {
    child.emit("spawn");
    writeFileSync(join(profile, "DevToolsActivePort"), "1234\n");
  });
  let closes = 0;
  const session = { close: () => { closes += 1; } };
  f.options.connect = async () => session;
  const result = await launchHeadless(process.execPath, f.options);
  assert.equal(result.session, session);
  assert.equal(result.child, f.child);
  assert.equal(result.profile, f.profile);
  assert.equal(result.launchDiagnostics.stage, "ready");
  assert.equal(closes, 0);
  assert.deepEqual(f.kills, []);
  assert.equal(existsSync(result.profile), true);
  result.session.close();
  assert.equal(closes, 1);
});


test("successful launcher waits for process close before removing the profile", async (t) => {
  const f = fixture(t, (child, profile) => {
    child.emit("spawn");
    writeFileSync(join(profile, "DevToolsActivePort"), "1234\n");
  });
  f.options.connect = async () => ({ close() {} });
  const r = await launchHeadless(process.execPath, f.options);
  let cleanup;
  f.child.kill = (signal) => {
    f.kills.push(signal);
    assert.equal(existsSync(r.profile), true);
    setImmediate(() => {
      f.child.signalCode = signal;
      f.child.emit("exit", null, signal);
      f.child.emit("close", null, signal);
    });
  };
  cleanup = r.shutdown();
  await Promise.all([cleanup, r.shutdown()]);
  assert.deepEqual(f.kills, ["SIGTERM"]);
  assert.equal(existsSync(r.profile), false);
});
