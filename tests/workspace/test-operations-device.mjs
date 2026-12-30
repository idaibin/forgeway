import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { deflateSync } from "node:zlib";
import { crc32, main, validatePlan, validatePng } from "../../skills/forgeway/tooling/operations/device/scripts/android-debug.mjs";

function png({ method = 0, filter = 0, row = 0, end = [] } = {}) {
  const chunk = (name, bytes) => {
    const result = Buffer.alloc(12 + bytes.length);
    result.writeUInt32BE(bytes.length);
    result.write(name, 4);
    Buffer.from(bytes).copy(result, 8);
    result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4);
    return result;
  };
  const scan = Buffer.from([row, 255, 0, 0, 0, 255, 0]);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", [0, 0, 0, 2, 0, 0, 0, 2, 8, 2, method, filter, 0]),
    chunk("IDAT", deflateSync(Buffer.concat([scan, scan]))), chunk("IEND", end)
  ]);
}

const pkg = "example.app";
const tap = { op: "tap", selector: { text: "Next" }, expectPackage: pkg };
const swipe = { op: "swipe", from: [0, 0], to: [1, 1], expectPackage: pkg };
const plan = (...steps) => ({ schemaVersion: 1, expectedPackage: pkg, steps });
const inventory = "emulator-5554 device product:pixel model:Pixel transport_id:4\n";
const foreground = name => "topResumedActivity=ActivityRecord{0123 u0 " + name + "/.Main t20}";
const guestXml = name => '<hierarchy><node package="' + name +
  '" text="Next" clickable="true" enabled="true" bounds="[0,0][2,2]"/></hierarchy>';

test("plan validation rejects malformed later steps before earlier input", () => {
  assert.doesNotThrow(() => validatePlan(plan(tap, swipe, { op: "wait", milliseconds: 0 })));
  for (const invalid of [null, false, [], "12", ""]) {
    assert.throws(() => validatePlan(plan(tap, { ...swipe, from: [invalid, 0] })));
    assert.throws(() => validatePlan(plan(tap, { op: "wait", milliseconds: invalid })));
  }
  assert.throws(() => validatePlan(plan(tap, { ...swipe, durationMs: null })));
  assert.throws(() => validatePlan(plan(tap, { op: "open-url", url: ["https://example.test/"], browserPackage: pkg, expectPackage: pkg })));
});

test("PNG structural checks include encoding, scanline filters and terminal chunk", () => {
  assert.equal(validatePng(png({ row: 4 })).height, 2);
  for (const invalid of [{ method: 1 }, { filter: 1 }, { row: 5 }, { end: [0] }]) {
    assert.throws(() => validatePng(png(invalid)));
  }
});

// No device executable, socket, host UI, or external service is needed. All
// process launches and listen calls use in-memory doubles for this test only.
async function harness(t) {
  const root = await mkdtemp(path.join(tmpdir(), "fw-device-"));
  const code = process.exitCode;
  t.after(async () => {
    process.exitCode = code;
    t.mock.restoreAll();
    syncBuiltinESMExports();
    await rm(root, { recursive: true, force: true });
  });
  const log = [];
  t.mock.method(console, "log", line => log.push(JSON.parse(line)));
  t.mock.method(net, "createServer", () => Object.assign(new EventEmitter(), {
    listen(port, host, cb) { cb(); }, close(cb) { cb(); }
  }));
  let cfg, calls, child, count = 0;
  t.mock.method(childProcess, "spawn", (file, args) => {
    const p = Object.assign(new EventEmitter(), {
      pid: 12345, stdout: new EventEmitter(), stderr: new EventEmitter(), unref() {}
    });
    if (file === "/usr/sbin/ioreg") {
      queueMicrotask(() => {
        p.stdout.emit("data", Buffer.from('"IOConsoleLocked" = Yes'));
        p.emit("close", 1, null);
      });
      return p;
    }
    assert.equal(file, import.meta.filename);
    if (args[0] === "-avd") { child = p; return p; }
    const command = args[0] === "-s" ? args.slice(2).join(" ").replaceAll("'", "") : args.join(" ");
    if (args[0] === "-s") assert.equal(args[1], "emulator-5554");
    calls.push(command);
    queueMicrotask(async () => {
      let output = "", rc = 0;
      if (command === "devices -l") output = cfg.start && !child ? "" : cfg.inventory?.(calls) ?? inventory;
      else if (command === "-list-avds") output = "Phone\n";
      else if (command === "emu avd name") output = (cfg.avd || "Phone") + "\nOK\n";
      else if (command.includes("sys.boot_completed")) {
        output = "1\n";
        if (cfg.activityFailure && calls.includes("shell dumpsys activity activities")) child.emit("exit", 1, null);
      }
      else if (command.includes("dumpsys activity")) {
        output = foreground(cfg.foreground?.(calls) || pkg);
        if (cfg.exit) child.emit("exit", 1, null);
        if (cfg.activityFailure) rc = 1;
      } else if (command.includes("window policy")) output = cfg.lock ?? "KeyguardServiceDelegate\n    showing=false\n";
      else if (command === "shell getprop") output = "[ro.product.model]: [Pixel]\n";
      else if (command.includes("screencap")) output = png();
      else if (command.includes("uiautomator dump")) rc = cfg.dumpFailure ? 1 : 0;
      else if (command.startsWith("shell cat ")) output = guestXml(cfg.nodePackage || pkg);
      else if (command.startsWith("shell rm ")) rc = cfg.removeFailure && command.endsWith(".mp4") ? 1 : 0;
      else if (command.startsWith("shell input ")) rc = cfg.inputFailure ? 1 : 0;
      else if (command.startsWith("logcat ")) rc = cfg.logFailure ? 1 : 0;
      else if (command === "shell screenrecord --help") output = "--time-limit";
      else if (command.startsWith("shell screenrecord ")) rc = cfg.recordFailure ? 1 : 0;
      else if (command.startsWith("pull ")) {
        if (cfg.pullFailure) rc = 1;
        else await writeFile(args.at(-1), "test movie");
      }
      else assert.fail("Unexpected fake device command " + command);
      p.stdout.emit("data", Buffer.from(output));
      p.emit("close", rc, null);
    });
    return p;
  });
  syncBuiltinESMExports();
  return async (options = {}) => {
    cfg = options;
    calls = [];
    child = null;
    process.exitCode = 0;
    const out = path.join(root, String(++count)), filename = path.join(root, "input.json");
    await writeFile(filename, JSON.stringify(options.plan ?? plan(tap)));
    const optionsForDevice = ["--serial", "emulator-5554", "--kind", "emulator"];
    const args = cfg.start ? ["emulator-start", "--emulator", import.meta.filename, "--allow-start", "--avd", "Phone", "--port", "5554"]
      : cfg.collect ? ["collect", ...optionsForDevice]
      : cfg.record ? ["record", ...optionsForDevice, "--seconds", "1"]
      : ["run", ...optionsForDevice, "--allow-input", "--plan", filename];
    await main([...args, "--adb", import.meta.filename, "--out", out]);
    const receipt = JSON.parse(await readFile(path.join(out, cfg.start ? "launch.json" : "manifest.json"), "utf8"));
    return { receipt, code: process.exitCode, calls, inputs: calls.filter(c => c.startsWith("shell input ")), result: log.at(-1) };
  };
}

test("normal guarded plan accepts keyguard formats, keeps one endpoint per capture and distinguishes no-op", async t => {
  const run = await harness(t);
  for (const lock of ["KeyguardServiceDelegate:\n  showing=false\n", "mKeyguardShowing=false\n", "KeyguardShowing=false\n"]) {
    const { code, inputs, receipt } = await run({ lock, plan: plan(tap, swipe, { op: "wait", milliseconds: 0 }) });
    assert.equal(code, 0, receipt.error);
    assert.deepEqual(inputs, ["shell input tap 1 1", "shell input swipe 0 0 1 1 300"]);
    assert.equal(receipt.steps.at(-1).status, "valid-noop");
    assert.equal(receipt.hostLockBefore, "unknown");
    assert.equal(receipt.hostLockAfter, "unknown");
  }
});

test("unknown, malformed or conflicting keyguard states cannot authorize input", async t => {
  const run = await harness(t);
  for (const lock of ["OtherWindow:\n  showing=false\n", "mKeyguardShowing=falseX", "mKeyguardShowing=true\nKeyguardShowing=false"]) {
    const { inputs, code } = await run({ lock });
    assert.equal(inputs.length, 0);
    assert.equal(code, 1);
  }
});

test("a repeated serial or changed transport prevents stale commands", async t => {
  const run = await harness(t);
  await assert.rejects(run({ inventory: () => inventory + inventory }), /ambiguous|unique/i);
  const { calls, inputs, code } = await run({
    inventory: history => history.some(c => c.startsWith("shell cat ")) ? inventory.replace("id:4", "id:5") : inventory
  });
  assert.equal(inputs.length, 0);
  assert.equal(code, 1);
  assert.ok(!calls.some(c => c.startsWith("shell rm ")));
});

test("plan stops on conflicting current screen or node owner and does not retry a failed input", async t => {
  const run = await harness(t);
  for (const options of [
    { nodePackage: "example.other" },
    { foreground: history => history.filter(c => c.includes("dumpsys activity")).length === 4 ? "example.other" : pkg }
  ]) {
    const { inputs, code } = await run(options);
    assert.equal(inputs.length, 0);
    assert.equal(code, 1);
  }
  const failed = await run({ inputFailure: true, plan: plan(tap, tap) });
  assert.equal(failed.code, 1);
  assert.equal(failed.inputs.length, 1);
  assert.equal(failed.receipt.steps[0].status, "attempted");
});

test("an incomplete capture or missing activity logs cannot produce a complete result", async t => {
  const run = await harness(t);
  const failed = await run({ dumpFailure: true, plan: plan(swipe) });
  assert.equal(failed.inputs.length, 0);
  assert.equal(failed.receipt.captures.length, 1);
  assert.ok(failed.receipt.captures[0].uiError);
  const incomplete = await run({ logFailure: true });
  assert.notEqual(incomplete.receipt.status, "completed");
  assert.equal(incomplete.code, 1);
  assert.equal(incomplete.inputs.length, 1);
});

test("collection preserves independent evidence when the hierarchy is unavailable", async t => {
  const run = await harness(t);
  const full = await run({ collect: true });
  assert.equal(full.receipt.status, "completed");
  assert.equal(full.receipt.captures.length, 1);
  assert.equal(full.receipt.captures[0].xml, true);
  const partial = await run({ collect: true, dumpFailure: true });
  assert.equal(partial.code, 1);
  assert.equal(partial.receipt.status, "partial");
  assert.equal(partial.receipt.captures.length, 1);
  assert.equal(partial.receipt.captures[0].xml, false);
  assert.ok(partial.receipt.captures[0].uiError);
  assert.equal(partial.receipt.captures[0].image.width, 2);
  assert.ok(partial.calls.some(c => c.startsWith("logcat ")));
});

test("recording cleanup does not claim removal or retention without proof", async t => {
  const run = await harness(t);
  const ok = await run({ record: true });
  const recording = ({ receipt }) => receipt.cleanup.find(item => item.guest === receipt.recording.guest);
  assert.equal(recording(ok).removed, true);
  assert.equal(ok.receipt.status, "completed");
  const uncertain = await run({ record: true, removeFailure: true });
  assert.equal(recording(uncertain).removed, null);
  assert.equal(recording(uncertain).status, "removal-unverified");
  assert.equal(uncertain.code, 1);
  for (const options of [{ recordFailure: true }, { pullFailure: true }]) {
    const failure = await run({ record: true, ...options });
    assert.equal(failure.code, 1);
    assert.equal(recording(failure).removed, null);
    assert.notEqual(recording(failure).retained, true);
    assert.ok(!failure.calls.some(c => c.startsWith("shell rm ") && c.endsWith(".mp4")));
  }
});

test("emulator boot requires the running process and the requested AVD", async t => {
  const run = await harness(t);
  assert.equal((await run({ start: true })).receipt.status, "booted");
  const exited = await run({ start: true, exit: true });
  assert.equal(exited.receipt.status, "not-verified");
  assert.equal(exited.result.retained, false);
  const wrong = await run({ start: true, avd: "Other" });
  assert.equal(wrong.receipt.status, "not-verified");
  const failedProbe = await run({ start: true, activityFailure: true });
  assert.equal(failedProbe.receipt.status, "not-verified");
  assert.equal(failedProbe.code, 1);
});
