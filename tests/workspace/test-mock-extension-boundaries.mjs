import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const extension = new URL('../../skills/forgeway/tooling/browser/mock/extension/', import.meta.url);
const source = name => readFileSync(new URL(name, extension), 'utf8');
const copy = value => structuredClone(value);
const plain = value => JSON.parse(JSON.stringify(value));
const configOf = (...projects) => ({ schemaVersion: 1, projects });
const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};
const event = () => {
  const listeners = [];
  return { addListener: fn => listeners.push(fn), emit: (...args) => Promise.all(listeners.map(fn => fn(...args))), listeners };
};
function timers(t) {
  const active = new Set();
  t.after(() => { for (const timer of active) clearTimeout(timer); });
  return {
    setTimeout(fn, ms) { const timer = setTimeout(() => { active.delete(timer); fn(); }, ms); active.add(timer); return timer; },
    clearTimeout(timer) { active.delete(timer); clearTimeout(timer); },
  };
}
async function bounded(work, label) {
  let timer;
  try { return await Promise.race([work, new Promise((_, reject) => { timer = setTimeout(() => reject(Error(label)), 1500); })]); }
  finally { clearTimeout(timer); }
}
function project(id, origin = `https://${id}.test`) {
  return {
    id, name: id,
    environments: [{ id: 'test', name: 'Test', pageOrigin: origin, pagePathPrefix: '/app', apis: [{ origin, pathPrefix: '/api' }] }],
    scenarios: [{ id: 'normal', name: 'Normal', rules: [] }],
  };
}

// Detached Chrome storage snapshots preserve stale-read races in the production scripts.
async function background(t, { config = configOf(), automatic = configOf(), tabs = [] } = {}) {
  let savedConfig = copy(config), nativeDispatch;
  const hooks = {}, pageStates = new Map(), sent = [], badges = new Map();
  const local = { autoSeeded: true, autoStartConfig: copy(automatic) }, session = {};
  const ready = deferred();
  const storage = (area, values) => ({
    async get(key) {
      const result = copy({ [key]: values[key] });
      await hooks.afterGet?.(area, key, result);
      return result;
    },
    async set(next) { Object.assign(values, copy(next)); },
  });
  const chrome = {
    runtime: {
      id: 'extension-test', getURL: path => `chrome-extension://extension-test/${path}`,
      getManifest: () => ({ version: '1.0.0', permissions: ['nativeMessaging'] }),
      onMessage: event(), onStartup: event(), onInstalled: event(),
    },
    storage: { local: storage('local', local), session: storage('session', session) },
    permissions: { contains: async () => true, request: async () => true, onRemoved: event() },
    scripting: {
      getRegisteredContentScripts: async () => [], registerContentScripts: async () => {},
      executeScript: async details => { await hooks.executeScript?.(details); return []; },
    },
    action: { setBadgeText: async ({ tabId, text }) => { badges.set(tabId, text); }, setBadgeBackgroundColor: async () => {} },
    tabs: {
      get: async id => { const tab = tabs.find(tab => tab.id === id); assert.ok(tab, `unknown tab ${id}`); return copy(tab); },
      query: async () => copy(tabs), reload: async () => {}, onRemoved: event(), onUpdated: event(),
      async sendMessage(tabId, message) {
        sent.push(copy({ tabId, ...message }));
        if (message.type === 'APPLY') { pageStates.set(tabId, copy(message.config)); return { applied: true }; }
        assert.equal(message.type, 'NATIVE_PAGE_STATUS');
        return hooks.pageStatus ? hooks.pageStatus(tabId) : { indicator: !!pageStates.get(tabId), version: pageStates.get(tabId)?.version || null };
      },
    },
    alarms: { create() {}, onAlarm: event() },
  };
  const context = vm.createContext({
    chrome, URL, TextEncoder, crypto: webcrypto, ...timers(t),
    fetch: async () => ({ ok: true, json: async () => ({}) }),
    readConfig: async () => copy(savedConfig), writeConfig: async value => { savedConfig = copy(value); },
    addLog: async () => {}, readLogs: async () => [], clearLogs: async () => {},
    startNativeControl({ dispatch }) { nativeDispatch = dispatch; ready.resolve(); return {}; },
  });
  vm.runInContext(source('core.js'), context, { filename: 'core.js' });
  vm.runInContext(source('background.js').replace(/^import .*;\n/gm, ''), context, { filename: 'background.js' });
  await ready.promise;
  const sender = { id: chrome.runtime.id, url: chrome.runtime.getURL('manager.html') };
  const message = (value, from = sender) => new Promise(resolve => {
    assert.equal(chrome.runtime.onMessage.listeners[0](copy(value), copy(from), reply => resolve(plain(reply))), true);
  });
  const send = async (type, data = {}) => {
    const reply = await message({ type, ...data });
    assert.equal(reply.ok, true, reply.error);
    return reply.value;
  };
  return {
    context, chrome, hooks, local, session, tabs, pageStates, badges, sent, message, send,
    get config() { return copy(savedConfig); },
    boot: tab => message({ type: 'BOOT' }, { id: chrome.runtime.id, frameId: 0, tab, url: tab.url }),
    arm: (p, tabId, selection = {}) => send('ARM', { projectId: p.id, environmentId: p.environments[0].id, scenarioId: p.scenarios[0].id, tabId, ...selection }),
    status: async () => plain(await nativeDispatch({ type: 'STATUS' })),
    async sync(p) {
      const config = configOf(p);
      const expectedHash = await vm.runInContext('nativeDigest', context)(config);
      return plain(await nativeDispatch({ type: 'SYNC', config, expectedHash, expiresAt: Date.now() + 10000 }));
    },
  };
}

function memoryDocument() {
  const nodes = new Map();
  class Element {
    constructor(tag) { this.tag = tag; this.children = []; this.style = {}; this._value = ''; this.textContent = ''; this.files = []; }
    get value() { return this.tag === 'select' ? (this.children.find(child => child.value === this._value) || this.children[0])?.value || '' : this._value; }
    set value(value) { this._value = String(value); }
    get options() { return this.children; }
    append(...children) { for (const child of children) { this.children.push(child); if (child.id) nodes.set(child.id, child); } }
    replaceChildren(...children) { this.children = []; this._value = ''; this.append(...children); }
    setAttribute(name, value) { this[name] = value; }
    remove() { nodes.delete(this.id); }
    click() { return this.onclick?.({ currentTarget: this }); }
  }
  return {
    nodes, createElement: tag => new Element(tag), getElementById: id => nodes.get(id) || null,
    documentElement: new Element('html'), addEventListener() {}, baseURI: 'https://page.test/app',
  };
}
async function manager(bg) {
  const document = memoryDocument(), requests = [];
  for (const [, id] of source('manager.html').matchAll(/\bid="([^"]+)"/g)) {
    const element = document.createElement(['environment', 'scenario', 'tab'].includes(id) ? 'select' : 'div');
    element.id = id; document.nodes.set(id, element);
  }
  const context = vm.createContext({
    document, URL, Blob, structuredClone, crypto: webcrypto, confirm: () => true,
    window: { addEventListener() {} },
    chrome: { ...bg.chrome, runtime: { ...bg.chrome.runtime, sendMessage: message => { requests.push(copy(message)); return bg.message(message); } } },
  });
  vm.runInContext(source('core.js'), context, { filename: 'core.js' });
  await vm.runInContext(source('manager.js').replace(/^import .*;\n/gm, ''), context, { filename: 'manager.js' });
  const get = id => document.getElementById(id);
  return {
    requests, get, click: id => get(id).click(),
    choose: id => get('projects').children.find(button => button.textContent === id).click(),
    edit(update) { const p = JSON.parse(get('editor').value); update(p); get('editor').value = JSON.stringify(p); get('editor').oninput(); },
    import: config => { get('file').files = [{ text: async () => JSON.stringify(config) }]; return get('file').onchange(); },
    get selected() { return JSON.parse(get('editor').value); },
  };
}

function pauseBindingRead(bg) {
  const captured = deferred(), resume = deferred();
  bg.hooks.afterGet = async (area, key) => {
    if (area !== 'local' || key !== 'manualBindingSnapshots') return;
    delete bg.hooks.afterGet;
    captured.resolve(); await resume.promise;
  };
  return { captured: captured.promise, resume: resume.resolve };
}

test('F06: a stale BOOT revocation cannot erase another tab ARM or its persisted snapshot', async t => {
  const a = project('a'), b = project('b');
  const tabs = [{ id: 1, url: 'https://a.test/app' }, { id: 2, url: 'https://b.test/app' }];
  const bg = await background(t, { config: configOf(a, b), tabs });
  await bg.arm(a, 1);
  tabs[0].url = 'https://outside.test/';
  const gate = pauseBindingRead(bg), boot = bg.boot(tabs[0]);
  await gate.captured;
  const armed = await bg.arm(b, 2);
  gate.resume();
  assert.deepEqual(await boot, { ok: true, value: null });
  const state = await bg.send('GET');
  assert.deepEqual(Object.keys(state.bindings), ['2']);
  assert.deepEqual(state.bindings[2], armed);
  assert.deepEqual(plain(bg.local.manualBindingSnapshots), { [armed.version]: armed });
  assert.equal(bg.badges.get(2), 'ON');
});

test('F06: queued BOOT rechecks a replacement binding on its own tab', async t => {
  const a = project('a'), b = project('b');
  const tabs = [{ id: 1, url: 'https://a.test/app' }];
  const bg = await background(t, { config: configOf(a, b), tabs });
  await bg.arm(a, 1);
  tabs[0].url = 'https://b.test/app';
  const gate = pauseBindingRead(bg), boot = bg.boot(tabs[0]);
  await gate.captured;
  const armed = await bg.arm(b, 1);
  gate.resume();
  assert.deepEqual(await boot, { ok: true, value: armed });
  assert.deepEqual((await bg.send('GET')).bindings[1], armed);
});

test('F06: ARM injection waiting on the original BOOT listener does not deadlock', async t => {
  const a = project('a'), tabs = [{ id: 1, url: 'https://a.test/app' }];
  const bg = await background(t, { config: configOf(a), tabs });
  let boot;
  bg.hooks.executeScript = async details => {
    if (details.files.includes('bridge.js')) boot = await bg.boot(tabs[0]);
  };
  const armed = await bounded(bg.arm(a, 1), 'ARM deadlocked waiting for BOOT');
  assert.deepEqual(boot, { ok: true, value: armed });
  assert.equal(bg.pageStates.get(1).version, armed.version);
});

for (const secondAction of ['new', 'duplicate']) {
  test(`F07: stale managers create/${secondAction} without erasing a concurrent Native project`, async t => {
    const a = project('a'), n = project('native');
    const bg = await background(t, { config: configOf(a), tabs: [{ id: 1, url: 'https://a.test/app' }, { id: 2, url: 'https://native.test/app' }] });
    const original = await bg.arm(a, 1);
    const first = await manager(bg), second = await manager(bg);
    // Native commits while both manager pages still hold their pre-Native view.
    await bg.sync(n);
    await Promise.all([first.click('new'), second.click(secondAction)]);
    const firstId = first.selected.id, secondId = second.selected.id;
    assert.notEqual(firstId, 'a'); assert.notEqual(secondId, 'a'); assert.notEqual(firstId, secondId);
    assert.deepEqual(bg.config.projects.map(p => p.id).sort(), ['a', 'native', firstId, secondId].sort());
    const state = await bg.send('GET');
    assert.deepEqual(state.bindings[1], original);
    assert.equal(state.bindings[2].projectId, 'native');
    assert.equal(state.bindings[2].automatic, true);
    assert.equal(state.automatic.projects[0].id, 'native');
    for (const ui of [first, second]) {
      const save = ui.requests.find(message => message.type === 'SAVE_PROJECT');
      assert.ok(save); assert.equal(save.expectedVersion, null);
      assert.equal(ui.get('notice').className, '');
    }
  });
}

test('F07: stale managers save disjoint projects without deleting concurrent Native projects or bindings', async t => {
  const a = project('a'), b = project('b'), n = project('native');
  const bg = await background(t, { config: configOf(a, b), tabs: [{ id: 1, url: 'https://a.test/app' }, { id: 2, url: 'https://native.test/app' }] });
  const original = await bg.arm(a, 1);
  const first = await manager(bg), second = await manager(bg);
  second.choose('b');
  first.edit(p => { p.name = 'A edited'; }); second.edit(p => { p.name = 'B edited'; });
  await bg.sync(n);
  await Promise.all([first.click('save'), second.click('save')]);
  assert.deepEqual(Object.fromEntries(bg.config.projects.map(p => [p.id, p.name])), { a: 'A edited', b: 'B edited', native: 'native' });
  const state = await bg.send('GET');
  assert.deepEqual(state.bindings[1], original);
  assert.equal(state.bindings[2].projectId, 'native');
  assert.equal(first.get('notice').className, ''); assert.equal(second.get('notice').className, '');
});

test('F07: same-project conflicts stay explicit even after a manager refresh preserves dirty text', async t => {
  const a = project('a');
  const bg = await background(t, { config: configOf(a) });
  const first = await manager(bg), second = await manager(bg);
  first.edit(p => { p.name = 'First saved'; }); second.edit(p => { p.name = 'Stale edit'; });
  await first.click('save');
  await second.click('refresh');
  assert.equal(second.selected.name, 'Stale edit');
  await second.click('save');
  assert.equal(second.get('notice').className, 'error');
  assert.match(second.get('notice').textContent, /其他页面或 Native 修改/);
  assert.equal(bg.config.projects[0].name, 'First saved');
  second.choose('a');
  second.edit(p => { p.name = 'Reloaded edit'; }); await second.click('save');
  assert.equal(bg.config.projects[0].name, 'Reloaded edit');
  const native = copy(a); native.name = 'Native saved';
  await bg.sync(native);
  second.edit(p => { p.name = 'Stale against Native'; }); await second.click('save');
  assert.equal(second.get('notice').className, 'error');
  assert.equal(bg.config.projects[0].name, 'Native saved');
  const collision = await bg.message({ type: 'SAVE_PROJECT', project: a, expectedVersion: null });
  assert.equal(collision.ok, false);
  assert.equal(bg.config.projects[0].name, 'Native saved');
});

test('F07: full import/deletion rejects stale views; refreshed and intentional full replacements still work', async t => {
  const a = project('a'), n = project('native'), imported = project('imported');
  const bg = await background(t, { config: configOf(a), tabs: [{ id: 1, url: 'https://a.test/app' }, { id: 2, url: 'https://native.test/app' }] });
  await bg.arm(a, 1);
  const ui = await manager(bg);
  await bg.sync(n);
  await ui.import(configOf(imported));
  assert.equal(ui.get('notice').className, 'error');
  assert.deepEqual(bg.config.projects.map(p => p.id), ['a', 'native']);
  await ui.click('delete');
  assert.equal(ui.get('notice').className, 'error');
  assert.deepEqual(Object.keys((await bg.send('GET')).bindings), ['1', '2']);
  await ui.click('refresh'); await ui.import(configOf(imported));
  assert.equal(ui.get('notice').className, '');
  assert.deepEqual(bg.config.projects.map(p => p.id), ['a', 'native', 'imported']);
  ui.choose('a'); await ui.click('delete');
  assert.deepEqual(bg.config.projects.map(p => p.id), ['native', 'imported']);
  assert.deepEqual(Object.keys((await bg.send('GET')).bindings), ['2']);
  // This is the actual full SAVE contract used by owned-session control.mjs.
  await bg.send('SAVE', { config: configOf(imported) });
  const state = await bg.send('GET');
  assert.deepEqual(state.config, configOf(imported));
  assert.deepEqual(state.bindings, {}); assert.deepEqual(state.automatic.projects, []);
});

for (const mode of ['automatic', 'manual-same', 'manual-other-project', 'manual-other-scenario', 'manual-other-environment', 'manual-edited-scenario', 'stale-version', 'no-indicator', 'no-binding']) {
  test(`F08: Native applied status verifies project, snapshot semantics and version (${mode})`, async t => {
    const a = project('a'), automatic = copy(a), b = project('b', 'https://a.test');
    a.scenarios.push({ id: 'other', name: 'Other', rules: [] });
    a.environments.push({ ...copy(a.environments[0]), id: 'other', apis: [{ origin: 'https://a.test', pathPrefix: '/other-api' }] });
    if (mode === 'manual-edited-scenario') a.scenarios[0].rules.push({ id: 'deny', name: 'Deny', action: 'block', semantics: 'write', method: 'POST', origin: 'https://a.test', path: '/api', pathMode: 'prefix' });
    const tabs = [{ id: 1, url: 'https://a.test/app' }];
    const bg = await background(t, { config: configOf(a, b), automatic: configOf(automatic), tabs });
    if (mode === 'automatic') {
      const boot = await bg.boot(tabs[0]); assert.equal(boot.ok, true); bg.pageStates.set(1, boot.value);
    } else if (mode !== 'no-binding') {
      await bg.arm(mode === 'manual-other-project' ? b : a, 1, {
        ...(mode === 'manual-other-scenario' ? { scenarioId: 'other' } : {}),
        ...(mode === 'manual-other-environment' ? { environmentId: 'other' } : {}),
      });
    }
    if (mode === 'stale-version') bg.hooks.pageStatus = () => ({ indicator: true, version: 'older-version' });
    if (mode === 'no-indicator') bg.hooks.pageStatus = () => ({ indicator: false, version: bg.pageStates.get(1).version });
    if (mode === 'no-binding') bg.hooks.pageStatus = () => ({ indicator: true });
    const applied = ['automatic', 'manual-same'].includes(mode);
    assert.deepEqual((await bg.status()).pages, [{ tabId: 1, projectId: 'a', applied, requiresRefresh: !applied }]);
  });
}

function runtime(t, snapshot, { adapter = false, pageURL = 'https://page.test/app', nativeStatus = 200 } = {}) {
  const calls = [], stateRequests = [], listeners = new Map(), document = memoryDocument();
  const location = new URL(pageURL);
  const window = {
    async fetch(input, init) {
      // Node's real Request/streams enforce consumption and RequestInit merging.
      const request = new Request(input, init);
      calls.push({ url: request.url, method: request.method, headers: Object.fromEntries(request.headers), body: await request.text(), cache: request.cache, credentials: request.credentials, redirect: request.redirect });
      return new Response('native', { status: nativeStatus });
    },
    XMLHttpRequest: class {},
    addEventListener(type, listener) { const handlers = listeners.get(type) || []; handlers.push(listener); listeners.set(type, handlers); },
    postMessage() {},
  };
  const context = vm.createContext({
    window, document, location, URL, URLSearchParams, Request, Response, Headers, Blob,
    AbortController, DOMException, EventTarget, Event, performance, TextEncoder, TextDecoder, atob, ...timers(t),
    ...(adapter ? { TabMockProjectAdapter: { version: 1, matches: () => false, respond: async ({ request }) => { stateRequests.push(plain(request)); return null; } } } : {}),
  });
  vm.runInContext(source('core.js'), context, { filename: 'core.js' });
  vm.runInContext(source('runtime.js'), context, { filename: 'runtime.js' });
  for (const listener of listeners.get('message')) listener({ source: window, origin: location.origin, data: { source: 'tab-mock-bridge', type: 'CONFIG', config: snapshot } });
  return { fetch: window.fetch, calls, stateRequests };
}
function requestSnapshot(method, path, action, body, fallback) {
  const p = project('runtime', 'https://page.test');
  p.environments[0].apis = [{ origin: 'https://api.test', pathPrefix: '/api' }];
  // A rule can be a body candidate outside the selected environment's API scope.
  p.environments.push({ ...copy(p.environments[0]), id: 'external', apis: [{ origin: 'https://api.test', pathPrefix: '/external' }] });
  p.scenarios[0].rules = [{
    id: 'body-rule', name: 'Body rule', method, origin: 'https://api.test', path, pathMode: 'exact', action, semantics: 'read', body,
    ...(action === 'mock' ? { response: { status: 200, delayMs: 0, body: { mocked: true } } } : {}),
    ...(fallback ? { fallback } : {}),
  }];
  const context = vm.createContext({ URL });
  vm.runInContext(source('core.js'), context);
  context.TabMockCore.validateConfig(configOf(p));
  return { projectId: p.id, environment: p.environments[0], scenario: p.scenarios[0], version: 'request-snapshot' };
}
function bodyRequest(url, variant) {
  const input = new Request(url, { method: 'POST', body: JSON.stringify({ source: 'input' }), headers: { 'content-type': 'application/json', 'x-original': 'yes' }, cache: 'reload', credentials: 'include', redirect: 'error' });
  if (variant === 'plain') return { input, init: undefined, body: { source: 'input' }, method: 'POST', headers: { 'content-type': 'application/json', 'x-original': 'yes' }, cache: 'reload', credentials: 'include', redirect: 'error' };
  const body = { source: variant === 'inherited-body' ? 'input' : 'init' };
  const init = { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-override': 'yes' }, cache: 'no-store', credentials: 'omit', redirect: 'manual' };
  if (variant === 'override-body') init.body = JSON.stringify(body);
  if (variant === 'stream-body') {
    init.body = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode(JSON.stringify(body))); controller.close(); } });
    init.duplex = 'half';
  }
  return { input, init, body, method: 'PATCH', headers: init.headers, cache: init.cache, credentials: init.credentials, redirect: init.redirect };
}

for (const adapter of [false, true]) {
  for (const route of ['outside-page', 'outside-api', 'pass', 'mock']) {
    for (const variant of ['plain', 'inherited-body', 'override-body', 'stream-body']) {
      test(`F09: body Request ${route}, ${variant}, adapter=${adapter}`, async t => {
        const path = route === 'outside-api' ? '/external' : '/api';
        const url = 'https://api.test' + path, request = bodyRequest(url, variant);
        const snapshot = requestSnapshot(request.method, path, route === 'pass' ? 'pass' : 'mock', request.body);
        const page = runtime(t, snapshot, { adapter, ...(route === 'outside-page' ? { pageURL: 'https://outside.test/' } : {}) });
        const response = await page.fetch(request.input, request.init);
        assert.equal(response.status, 200);
        if (route === 'mock') {
          assert.deepEqual(await response.json(), { mocked: true });
          assert.equal(response.headers.get('x-tab-mock'), 'body-rule');
          assert.equal(page.calls.length, 0);
          assert.deepEqual(page.stateRequests, adapter ? [{ url, method: request.method, body: request.body }] : []);
        } else {
          assert.equal(await response.text(), 'native');
          assert.deepEqual(page.calls, [{ url, method: request.method, body: JSON.stringify(request.body), headers: request.headers, cache: request.cache, credentials: request.credentials, redirect: request.redirect }]);
          assert.deepEqual(page.stateRequests, []);
        }
      });
    }
  }
  for (const nativeStatus of [200, 503]) {
    test(`F09: body-inspected fallback forwards one intact request, status=${nativeStatus}, adapter=${adapter}`, async t => {
      const url = 'https://api.test/api', request = bodyRequest(url, 'inherited-body');
      const snapshot = requestSnapshot(request.method, '/api', 'mock', request.body, { statuses: [503], emptyPaths: [] });
      const page = runtime(t, snapshot, { adapter, nativeStatus });
      const response = await page.fetch(request.input, request.init);
      assert.equal(await response.text(), nativeStatus === 503 ? '{"mocked":true}' : 'native');
      assert.deepEqual(page.calls, [{ url, method: request.method, body: JSON.stringify(request.body), headers: request.headers, cache: request.cache, credentials: request.credentials, redirect: request.redirect }]);
    });
  }
}
