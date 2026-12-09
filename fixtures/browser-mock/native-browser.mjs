import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const usage = 'Usage: npm run test:browser:native -- --chrome <Chrome-for-Testing-executable> --output <new-evidence-directory> [--quick | --natural-reconnect]';
const forgeway = new URL('../../skills/forgeway/', import.meta.url);
const cli = fileURLToPath(new URL('tooling/forgeway.mjs', forgeway));
const host = fileURLToPath(new URL('tooling/browser/mock/native-host.mjs', forgeway));
const run = promisify(execFile);
const viewport = { width: 1920, height: 1080 };
const timeout = 10_000;
const reconnectAlarm = 'forgeway-native-reconnect';

function unpackedExtensionId(directory) {
  // Chromium derives an unpacked, keyless extension ID from its path on macOS and Linux.
  return createHash('sha256').update(directory).digest('hex').slice(0, 32)
    .replace(/[0-9a-f]/g, digit => 'abcdefghijklmnop'[Number.parseInt(digit, 16)]);
}

const fixturePage = `<!doctype html>
<meta charset="utf-8"><link rel="icon" href="data:,"><title>Forgeway Native fixture</title>
<output></output>
<script>
  window.readFixture = async path => {
    const response = await fetch(path);
    const data = await response.json();
    document.querySelector('output').textContent = data.value || data.error;
    return { status: response.status, rule: response.headers.get('x-tab-mock'),
      value: data.value, size: data.padding?.length ?? 0, error: data.error };
  };
</script>`;

function configFor(origin, value, padding = '') {
  return { schemaVersion: 1, projects: [{
    id: 'sample', name: 'Sample',
    environments: [{ id: 'local', name: 'Local', pageOrigin: origin,
      pagePathPrefix: '/app/', apis: [{ origin, pathPrefix: '/api/' }] }],
    scenarios: [{ id: 'normal', name: 'Normal', rules: [{
      id: 'read', name: 'Read', semantics: 'read', action: 'mock', method: 'GET',
      origin, path: '/api/read', pathMode: 'exact',
      response: { status: 200, delayMs: 0, body: { value, padding } },
    }] }],
  }] };
}

async function readMock(page, value, size = 0) {
  await page.waitForFunction(async expected => {
    const actual = await window.readFixture('/api/read');
    return actual.status === 200 && actual.rule === 'read' && actual.value === expected.value && actual.size === expected.size;
  }, { value, size }, { timeout, polling: 200 });
  assert.equal(await page.locator('output').textContent(), value);
}

async function managerAt(context, extensionId, errors) {
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`chrome-extension://${extensionId}/manager.html`);
  await page.waitForFunction(() => document.querySelector('#editor')?.value.includes('"id": "sample"'));
  return page;
}

async function editProjectName(page, name) {
  const editor = page.locator('#editor');
  const draft = JSON.parse(await editor.inputValue());
  await editor.fill(JSON.stringify({ ...draft, name }));
}

async function expectNotice(page, message, error = false) {
  await page.waitForFunction(({ message, error }) =>
    document.querySelector(error ? '#notice.error' : '#notice')?.textContent.includes(message), { message, error });
}

async function activeHost(channel, registration, extensionId) {
  const { pid, ...identity } = JSON.parse(await readFile(path.join(channel, 'connection.json'), 'utf8'));
  const settings = JSON.parse(await readFile(path.join(channel, 'settings.json'), 'utf8'));
  assert.deepEqual(identity, { protocol: 'forgeway-mock-native/1', extensionId, channelId: settings.channelId });
  assert.ok(Number.isSafeInteger(pid) && pid > 1, 'native connection has no valid process ID');
  assert.equal((await readFile(path.join(channel, 'host.lock'), 'utf8')).trim(), String(pid));
  const { stdout } = await run('ps', ['-p', String(pid), '-o', 'command='], { timeout });
  assert.ok(stdout.trimEnd().endsWith(` ${host} --directory ${channel} ${registration.allowed_origins[0]}`),
    'native PID does not belong to this test channel');
  return pid;
}

async function exercise({ chrome, work, report }) {
  let stepStarted = performance.now();
  const { chromium } = createRequire(new URL('package.json', forgeway))('playwright-core');
  const quick = report.mode === 'quick';
  const profile = path.join(work, 'profile');
  const extension = path.join(work, 'extension');
  const channel = path.join(work, 'channel');
  const configFile = path.join(work, 'config.json');
  const request = async (...args) => {
    const { stdout } = await run(process.execPath, [cli, 'browser', 'mock', ...args, '--json'], { cwd: work, timeout: 65_000 });
    return JSON.parse(stdout);
  };
  const native = (action, ...args) => request(`native-${action}`, '--directory', channel, ...args);
  const status = (milliseconds = timeout) => native('status', '--timeout-ms', String(milliseconds));
  const select = url => ['--config', configFile, '--project', 'sample', '--environment', 'local', '--scenario', 'normal', '--url', url];
  const writeConfig = (origin, value, padding) => writeFile(configFile, JSON.stringify(configFor(origin, value, padding)), { mode: 0o600 });
  const pass = (name, details = true) => {
    report.checks[name] = details;
    const now = performance.now();
    report.step_ms[name] = Math.round(now - stepStarted);
    stepStarted = now;
    console.log(`PASS ${name}`);
  };
  const launch = async () => {
    const browser = await chromium.launchPersistentContext(profile, {
      executablePath: chrome, headless: true, viewport, timeout: 20_000,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    });
    browser.setDefaultTimeout(timeout);
    return browser;
  };

  const upstream = [];
  const server = createServer((req, res) => {
    if (req.url.startsWith('/api/')) {
      upstream.push(req.url);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ value: 'server' }));
      return;
    }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(fixturePage);
  });
  let context;
  try {
    const { stdout } = await run(chrome, ['--version'], { timeout });
    report.chrome = stdout.trim();
    assert.match(report.chrome, /^Google Chrome for Testing \d/);
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const port = server.address().port;
    const origin = `http://127.0.0.1:${port}`;
    const url = `${origin}/app/index`;
    await writeConfig(origin, 'seed');
    const generated = await request('extension', ...select(url), '--directory', extension);
    assert.equal(generated.installed, false);
    const extensionId = unpackedExtensionId(await realpath(extension));
    const initialized = await native('init', '--extension-directory', extension, '--extension-id', extensionId);
    assert.equal(initialized.registered, false);
    const registrationDirectory = path.join(profile, 'NativeMessagingHosts');
    const registered = await native('register', '--registration-directory', registrationDirectory);
    assert.equal(registered.registered, true);
    assert.equal(registered.registration_manifest, path.join(registrationDirectory, 'com.forgeway.mock.json'));
    const registration = JSON.parse(await readFile(registered.registration_manifest, 'utf8'));
    assert.deepEqual(registration.allowed_origins, [`chrome-extension://${extensionId}/`]);
    assert.equal(registration.path, path.join(channel, 'host.sh'));
    if (!quick) pass('isolated_registration');

    context = await launch();
    const worker = context.serviceWorkers().find(item => item.url().endsWith('/background.js'))
      ?? await context.waitForEvent('serviceworker', { timeout });
    const identity = await worker.evaluate(() => ({ id: chrome.runtime.id, manifest: chrome.runtime.getManifest().manifest_version }));
    assert.equal(identity.manifest, 3);
    assert.equal(identity.id, extensionId);
    const page = context.pages()[0] ?? await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    if (!quick) await context.addCookies([{ name: 'synthetic_session', value: 'test-only', url: origin, httpOnly: true }]);
    await page.goto(url);
    assert.deepEqual(await page.evaluate(() => ({ width: innerWidth, height: innerHeight })), viewport);
    await readMock(page, 'seed');
    pass('mv3_seed', identity);
    if (quick) {
      await writeConfig(origin, 'quick-update');
      const synced = await native('sync', ...select(url));
      assert.equal(synced.extensionId, identity.id);
      assert.equal(synced.automatic, true);
      assert.ok(synced.pages.some(tab => tab.applied && !tab.requiresRefresh));
      pass('native_sync_small', { config_sha256: synced.config_sha256 });
      await readMock(page, 'quick-update');
      assert.equal(page.url(), url);
      assert.deepEqual(upstream, []);
      assert.deepEqual(pageErrors, []);
      pass('page_readback');
      return;
    }

    const initial = await status();
    assert.equal(initial.extensionId, identity.id);
    assert.equal(initial.projects[0].automatic, true);
    assert.ok(initial.pages.some(tab => tab.applied && !tab.requiresRefresh));
    pass('native_online');

    // Exceeds the native single-frame maximum and must arrive in multiple frames.
    const padding = 'Q'.repeat(1_100_000);
    await writeConfig(origin, 'updated', padding);
    const updated = await native('sync', ...select(url));
    assert.ok(updated.pages.some(tab => tab.applied && !tab.requiresRefresh));
    assert.notEqual(updated.config_sha256, initial.projects[0].config_sha256);
    await readMock(page, 'updated', padding.length);
    assert.equal(page.url(), url);
    assert.equal((await context.cookies(origin)).find(cookie => cookie.name === 'synthetic_session')?.value, 'test-only');
    pass('native_sync_visible', { response_padding_bytes: padding.length, config_sha256: updated.config_sha256 });

    const second = await context.newPage();
    await Promise.all([page.reload(), second.goto(url)]);
    await Promise.all([readMock(page, 'updated', padding.length), readMock(second, 'updated', padding.length)]);
    const blocked = await page.evaluate(() => window.readFixture('/api/unknown'));
    assert.equal(blocked.status, 403);
    assert.equal(blocked.error, 'FORGEWAY_MOCK_BLOCKED');
    assert.deepEqual(upstream, []);
    const outside = await context.newPage();
    await outside.goto(`${origin}/outside`);
    assert.equal((await outside.evaluate(() => window.readFixture('/api/read'))).value, 'server');
    assert.deepEqual(upstream, ['/api/read']);

    const ungranted = `http://localhost:${port}`;
    await writeConfig(ungranted, 'ungranted');
    await assert.rejects(native('sync', ...select(`${ungranted}/app/index`)), /Native operation rejected/);
    const afterRejection = await status();
    assert.equal(afterRejection.pages.filter(tab => tab.applied).length, 2);
    pass('reload_new_tab_and_network_scope');
    assert.equal(afterRejection.projects[0].config_sha256, updated.config_sha256);
    pass('origin_permission_rejected');

    const pid = await activeHost(channel, registration, identity.id);
    const nativeWorker = context.serviceWorkers().find(item => item.url() === `chrome-extension://${identity.id}/background.js`);
    assert.ok(nativeWorker, 'native extension service worker must be running before the crash');
    assert.equal(await nativeWorker.evaluate(name => chrome.alarms.get(name), reconnectAlarm), undefined);
    const killedAt = Date.now();
    process.kill(pid, 'SIGKILL');
    await assert.rejects(status(400), /Native request timed out/);
    const alarm = await nativeWorker.evaluate(async name => {
      const deadline = Date.now() + 5_000;
      do {
        const pending = await chrome.alarms.get(name);
        if (pending) return pending;
        await new Promise(resolve => setTimeout(resolve, 50));
      } while (Date.now() < deadline);
    }, reconnectAlarm);
    assert.ok(alarm, 'host disconnect must schedule a reconnect alarm');
    assert.equal(alarm.periodInMinutes, undefined, 'reconnect alarm must be one-shot');
    assert.ok(alarm.scheduledTime >= killedAt + 29_000 && alarm.scheduledTime <= Date.now() + 31_000,
      'disconnect must schedule the production 30-second retry');
    if (report.reconnect_timing === 'accelerated') {
      // Advance the verified alarm in this test Profile. Chrome still dispatches the real onAlarm event.
      await nativeWorker.evaluate(name => chrome.alarms.create(name, { when: Date.now() }), reconnectAlarm);
    }
    assert.equal((await status(50_000)).projects[0].config_sha256, updated.config_sha256);
    assert.notEqual(await activeHost(channel, registration, identity.id), pid);
    pass('native_host_crash_reconnected');
    await context.close();
    context = await launch();
    const restarted = context.pages()[0] ?? await context.newPage();
    await restarted.goto(url);
    await readMock(restarted, 'updated', padding.length);
    const persisted = await status();
    assert.equal(persisted.projects[0].config_sha256, updated.config_sha256);
    assert.ok(persisted.pages.some(tab => tab.applied));
    pass('browser_restart_persisted');

    const [left, right] = await Promise.all([
      managerAt(context, identity.id, pageErrors), managerAt(context, identity.id, pageErrors),
    ]);
    const conflict = '其他页面或 Native 修改';
    await Promise.all([editProjectName(left, 'Manager saved'), editProjectName(right, 'Stale draft')]);
    await left.locator('#save').click();
    await expectNotice(left, '项目已保存');
    await right.locator('#save').click();
    await expectNotice(right, conflict, true);
    assert.equal(JSON.parse(await right.locator('#editor').inputValue()).name, 'Stale draft');
    const third = await managerAt(context, identity.id, pageErrors);
    assert.equal(JSON.parse(await third.locator('#editor').inputValue()).name, 'Manager saved');
    await editProjectName(third, 'Draft before Native');
    await writeConfig(origin, 'native-saved');
    const saved = await native('sync', ...select(url));
    assert.ok(saved.pages.some(tab => tab.applied));
    await third.locator('#save').click();
    await Promise.all([expectNotice(third, conflict, true), readMock(restarted, 'native-saved')]);
    await third.locator('#editor').fill('{');
    await third.locator('#save').click();
    await third.waitForFunction(previous => {
      const message = document.querySelector('#notice.error')?.textContent;
      return message && !message.includes(previous);
    }, conflict);
    assert.equal((await status()).projects[0].config_sha256, saved.config_sha256);
    assert.deepEqual(pageErrors, []);
    pass('manager_save_conflicts_and_invalid_json');
  } finally {
    try { await context?.close(); }
    finally {
      server.closeAllConnections();
      if (server.listening) await new Promise(resolve => server.close(resolve));
    }
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    chrome: { type: 'string' }, output: { type: 'string' }, quick: { type: 'boolean' },
    'natural-reconnect': { type: 'boolean' }, help: { type: 'boolean' },
  } });
  if (values.help) return console.log(usage);
  if (!values.chrome || !values.output) throw Error(usage);
  if (values.quick && values['natural-reconnect']) throw Error('--natural-reconnect requires full mode');
  if (!['darwin', 'linux'].includes(process.platform)) throw Error('Native browser acceptance requires macOS or Linux');
  const chrome = await realpath(values.chrome);
  const target = path.resolve(values.output);
  await mkdir(target, { mode: 0o700 });
  const output = await realpath(target);
  const work = path.join(output, 'runtime');
  await mkdir(work, { mode: 0o700 });
  const report = { status: 'failed', mode: values.quick ? 'quick' : 'full', node: process.version,
    platform: process.platform, viewport, checks: {}, step_ms: {} };
  if (!values.quick) report.reconnect_timing = values['natural-reconnect'] ? 'natural' : 'accelerated';
  try {
    await exercise({ chrome, work, report });
    report.status = 'passed';
  } catch (error) {
    report.error = error.message;
    throw error;
  } finally {
    try { await rm(work, { recursive: true }); }
    catch (error) {
      report.status = 'failed';
      report.cleanup_error = error.message;
    }
    const result = path.join(output, 'result.json');
    await writeFile(result, JSON.stringify(report, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    console.log(`Evidence: ${result}`);
  }
  if (report.cleanup_error) throw Error(report.cleanup_error);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
