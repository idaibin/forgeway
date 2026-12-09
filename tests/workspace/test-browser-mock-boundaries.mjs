import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { withTemporaryMock } from '../../skills/forgeway/tooling/browser/mock/temporary.mjs';
import { disposeTemporaryBrowser } from '../../skills/forgeway/tooling/browser/mock/temporary-cli.mjs';
import { startProxy, TOKEN_HEADER } from '../../skills/forgeway/tooling/browser/mock/proxy-runtime.mjs';

const never = () => new Promise(() => {});
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const pageURL = 'http://app.invalid/app/';
const apiOrigin = 'http://a.invalid';
function config(delayMs = 0) {
  const rules = ['a', 'b'].map(name => ({
    id: name, name, semantics: 'read', action: 'mock', method: 'GET', origin: `http://${name}.invalid`,
    path: '/api/list', pathMode: 'exact', response: { status: 200, delayMs, body: { source: name } }
  }));
  rules.push({ id: 'live', name: 'live', semantics: 'read', action: 'pass', method: 'GET', origin: apiOrigin, path: '/api/live', pathMode: 'exact' });
  return { schemaVersion: 1, projects: [{ id: 'demo', name: 'demo', environments: [{
    id: 'local', name: 'local', pageOrigin: 'http://app.invalid', pagePathPrefix: '/app',
    apis: ['a', 'b'].map(name => ({ origin: `http://${name}.invalid`, pathPrefix: '/api' }))
  }], scenarios: [{ id: 'test', name: 'test', rules }] }] };
}

// No browser and no network: only route/Fetch decisions reach this counter.
function fixture(driver, { delayMs = 0, failRequest, abortRoute, disposeWaitMs = 0 } = {}) {
  let protectedTarget = false, closed = false, handler, sequence = 0;
  const events = [], requests = new Map(), calls = [], frame = {};
  const state = { network: 0, verify: 0, dispose: 0, release: 0 };
  const finish = (id, outcome) => { requests.get(id)?.resolve(outcome); requests.delete(id); };
  const page = {
    url: () => pageURL, mainFrame: () => frame,
    route: async (_pattern, fn) => { handler = fn; protectedTarget = true; },
    unroute: async (_pattern, fn) => {
      assert.equal(fn, handler); state.release++; calls.push('release'); protectedTarget = false;
    }
  };
  const host = {
    pageState: async () => ({ url: pageURL, frameId: 'main' }),
    readEvents: async ({ afterSequence, timeoutMs = 0 }) => {
      if (timeoutMs) await delay(2);
      return { cursor: sequence, events: afterSequence === undefined ? [] : events.filter(e => e.sequence > afterSequence), truncated: false };
    },
    send: async (method, params) => {
      calls.push(method);
      if (method === 'Fetch.enable') { protectedTarget = true; return {}; }
      if (method === 'Fetch.failRequest') {
        if (failRequest) await failRequest();
        finish(params.requestId, 'blocked');
      } else if (method === 'Fetch.fulfillRequest') finish(params.requestId, 'mock');
      else if (method === 'Fetch.continueRequest') { state.network++; finish(params.requestId, 'network'); }
      return {};
    },
    clearInterception: async () => { state.release++; calls.push('release'); protectedTarget = false; }
  };
  const request = async (method = 'GET', url = `${apiOrigin}/api/list`) => {
    if (closed) return 'closed';
    if (!protectedTarget) { state.network++; return 'network'; }
    if (driver === 'cdp') {
      const id = String(++sequence), reply = deferred(); requests.set(id, reply);
      events.push({ sequence, params: { requestId: id, frameId: 'main', resourceType: 'Fetch', request: { url, method } } });
      return reply.promise;
    }
    let outcome, handled = false;
    const terminal = method => {
      if (handled) throw Error('Route is already handled');
      handled = true; calls.push('route.' + method);
    };
    await handler({
      request: () => ({ resourceType: () => 'fetch', frame: () => frame, url: () => url, method: () => method, postData: () => null }),
      abort: async () => { terminal('abort'); if (abortRoute) await abortRoute(); outcome = 'blocked'; },
      fulfill: async () => { terminal('fulfill'); outcome = 'mock'; },
      fallback: async () => { terminal('fallback'); state.network++; outcome = 'network'; }
    });
    return outcome;
  };
  const options = {
    driver, page, host, config: config(delayMs), projectId: 'demo', environmentId: 'local', scenarioId: 'test',
    url: pageURL, ownership: 'disposable-task-target', timeoutMs: 100,
    verifyRestored: async () => {
      state.verify++; calls.push('verify');
      assert.equal(protectedTarget, false);
      assert.equal(await request(), 'network');
      return { restored: true };
    },
    dispose: async () => {
      state.dispose++; calls.push('dispose');
      await delay(disposeWaitMs);
      closed = true; for (const reply of requests.values()) reply.resolve('closed'); requests.clear();
      calls.push('closed'); return { closed: true };
    }
  };
  return { options, request, state, calls, get protected() { return protectedTarget; }, get closed() { return closed; } };
}

for (const driver of ['playwright', 'cdp']) {
  test(`${driver}: a 140ms noncooperative run cannot POST to original traffic after its 100ms timeout`, { timeout: 2000 }, async () => {
    const f = fixture(driver, { disposeWaitMs: 80 }), late = deferred();
    const result = await withTemporaryMock(f.options, async ({ signal }) => {
      await delay(140);
      assert.equal(signal.aborted, true);
      late.resolve(await f.request('POST'));
    });
    assert.ok(['blocked', 'closed'].includes(await late.promise));
    assert.equal(result.status, 'failed');
    assert.match(result.errors.join(';'), /execution timed out/);
    assert.equal(f.state.network, 0);
    assert.equal(f.state.release, 0);
    assert.equal(f.state.verify, 0);
    assert.equal(result.cleanup.released, false);
    assert.deepEqual(result.disposal, { closed: true });
    assert.equal(f.closed, true);
  });

  test(`${driver}: failed target closure leaves protection on even when run resumes later`, { timeout: 2000 }, async () => {
    const f = fixture(driver), continued = deferred();
    f.options.dispose = async () => ({ closed: false });
    const result = await withTemporaryMock(f.options, async () => {
      await delay(140); void f.request('POST'); continued.resolve();
    });
    await continued.promise;
    assert.equal(result.status, 'failed');
    assert.match(result.errors.join(';'), /closure not verified/);
    assert.equal(f.protected, true);
    assert.equal(f.state.release, 0);
    assert.equal(f.state.network, 0);
  });

  for (const failure of ['abort', 'error']) {
    test(`${driver}: ${failure} closes the target without releasing protection`, { timeout: 2000 }, async () => {
      const f = fixture(driver), controller = new AbortController();
      f.options.signal = controller.signal;
      const result = await withTemporaryMock(f.options, async () => {
        if (failure === 'error') throw Error('project failure');
        controller.abort(); await never();
      });
      assert.equal(result.status, 'failed');
      assert.match(result.errors.join(';'), failure === 'error' ? /project failure/ : /cancelled/);
      assert.equal(f.state.release, 0);
      assert.equal(result.restoration, null);
      assert.equal(f.state.dispose, 1);
      assert.equal(f.closed, true);
    });
  }

  test(`${driver}: successful work drains, restores real responses, then closes`, { timeout: 2000 }, async () => {
    const f = fixture(driver);
    const result = await withTemporaryMock(f.options, async () => {
      assert.equal(await f.request(), 'mock');
      assert.equal(await f.request('POST'), 'blocked');
      return 'verified';
    });
    assert.equal(result.status, 'passed', result.errors.join(';'));
    assert.equal(result.value, 'verified');
    assert.equal(result.cleanup.released, true);
    assert.equal(result.cleanup.pending, 0);
    assert.equal(result.cleanup.timers, 0);
    assert.equal(result.cleanup.jobs, 0);
    assert.deepEqual(result.restoration, { restored: true });
    assert.equal(f.state.network, 1);
    assert.ok(f.calls.indexOf('release') < f.calls.indexOf('verify'));
    assert.ok(f.calls.indexOf('verify') < f.calls.indexOf('dispose'));
  });

  test(`${driver}: successful work cancels an in-flight delayed request exactly once before restoring`, { timeout: 2000 }, async () => {
    const f = fixture(driver, { delayMs: 60000 });
    let request;
    const result = await withTemporaryMock(f.options, async () => { request = f.request(); await delay(15); return 'done'; });
    assert.equal(await request, 'blocked');
    assert.equal(result.status, 'passed', result.errors.join(';'));
    assert.deepEqual(result.cleanup.errors, []);
    assert.equal(result.cleanup.pending, 0);
    assert.equal(result.cleanup.jobs, 0);
    assert.equal(f.state.release, 1);
    assert.equal(f.state.verify, 1);
    assert.equal(f.state.network, 1);
    assert.equal(f.calls.filter(call => call === (driver === 'playwright' ? 'route.abort' : 'Fetch.failRequest')).length, 1);
  });

  test(`${driver}: restoration or closure without positive readback remains failed`, { timeout: 2000 }, async () => {
    const f = fixture(driver);
    f.options.verifyRestored = async () => ({ restored: false });
    const result = await withTemporaryMock(f.options, async () => 'done');
    assert.equal(result.status, 'failed');
    assert.match(result.errors.join(';'), /restoration not verified/);
    assert.equal(f.state.dispose, 1);
    const unclosed = fixture(driver);
    unclosed.options.dispose = async () => ({ closed: false });
    const failed = await withTemporaryMock(unclosed.options, async () => { throw Error('project failure'); });
    assert.match(failed.errors.join(';'), /closure not verified/);
    assert.equal(unclosed.state.release, 0);
  });
}

for (const acknowledgement of ['never', 'late', 'reject']) {
  test(`CDP: ${acknowledgement} cancellation acknowledgement cannot hang cleanup or release protection`, { timeout: 2000 }, async () => {
    const ack = deferred();
    const f = fixture('cdp', { delayMs: 60000, failRequest: acknowledgement === 'never' ? never : acknowledgement === 'late' ? () => ack.promise : async () => { throw Error('CDP acknowledgement lost'); } });
    const started = performance.now();
    const result = await withTemporaryMock(f.options, async () => {
      void f.request();
      await delay(15); // Let the synthetic Fetch event enter its delayed response.
    });
    assert.equal(result.status, 'failed');
    assert.match(result.errors.join(';'), /cleanup timed out|acknowledgement/);
    assert.ok(performance.now() - started < 1000);
    assert.ok(f.calls.includes('Fetch.failRequest'));
    assert.equal(f.state.dispose, 1);
    assert.equal(f.closed, true);
    assert.equal(f.state.release, 0);
    assert.equal(result.restoration, null);
    ack.resolve(); await delay(5);
    assert.equal(f.state.release, 0, 'a late drain must not clear interception');
  });
}

test('CDP: cleanup-initiated cancellation itself has a deadline before any job can claim the request', { timeout: 2000 }, async () => {
  const f = fixture('cdp', { failRequest: never });
  const state = f.options.host.pageState;
  let reads = 0;
  f.options.host.pageState = () => ++reads === 1 ? state() : never();
  const result = await withTemporaryMock(f.options, async () => { void f.request(); await delay(15); });
  assert.equal(reads, 2);
  assert.equal(f.calls.filter(method => method === 'Fetch.failRequest').length, 1);
  assert.match(result.errors.join(';'), /cleanup timed out/);
  assert.equal(result.status, 'failed');
  assert.equal(f.closed, true);
  assert.equal(f.state.release, 0);
  assert.equal(result.restoration, null);
});

test('CDP: a lost event-read acknowledgement cannot prevent target disposal', { timeout: 2000 }, async () => {
  const f = fixture('cdp');
  let reads = 0;
  f.options.host.readEvents = async () => ++reads === 1 ? { cursor: 0, events: [], truncated: false } : never();
  const result = await withTemporaryMock(f.options, async () => 'done');
  assert.match(result.errors.join(';'), /cleanup timed out/);
  assert.equal(f.closed, true);
  assert.equal(f.state.release, 0);
});

test('Playwright: a lost route.abort acknowledgement is also bounded', { timeout: 2000 }, async () => {
  const f = fixture('playwright', { delayMs: 60000, abortRoute: never });
  const result = await withTemporaryMock(f.options, async () => { void f.request(); await delay(5); });
  assert.equal(result.status, 'failed');
  assert.match(result.errors.join(';'), /cleanup timed out/);
  assert.equal(f.state.release, 0);
  assert.equal(f.closed, true);
});

test('CDP: delayed startup cannot enable interception after cancellation and disposal', { timeout: 2000 }, async () => {
  const f = fixture('cdp');
  f.options.host.pageState = async () => { await delay(140); return { url: pageURL, frameId: 'main' }; };
  const result = await withTemporaryMock(f.options, async () => assert.fail('run must not start'));
  assert.equal(result.status, 'failed');
  assert.equal(f.calls.includes('Fetch.enable'), false);
  assert.equal(f.closed, true);
  assert.equal(f.state.release, 0);
});

for (const failure of ['never', 'reject']) {
  test(`CLI disposal: ${failure} Context close still closes Browser and reports failure`, { timeout: 2000 }, async () => {
    let browserClosed = false;
    const context = { close: failure === 'never' ? never : async () => { throw Error('synthetic close error'); } };
    const browser = { close: async () => { browserClosed = true; }, isConnected: () => !browserClosed, contexts: () => [] };
    await assert.rejects(disposeTemporaryBrowser(context, browser, 25), /Context closure/);
    assert.equal(browserClosed, true);
  });
}

test('CLI disposal: both closure calls and browser readback are required', async () => {
  let contexts = 1, connected = true;
  const result = await disposeTemporaryBrowser({ close: async () => { contexts = 0; } }, {
    close: async () => { connected = false; }, isConnected: () => connected, contexts: () => Array(contexts)
  }, 25);
  assert.deepEqual(result, { closed: true });
});

function request(endpoint, requestPath, token = 'synthetic-token') {
  return new Promise((resolve, reject) => {
    const req = http.request(endpoint, { path: requestPath, headers: { [TOKEN_HEADER]: token } }, res => {
      const chunks = [];
      res.on('data', bytes => chunks.push(bytes));
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString()) }));
      res.on('error', reject);
    });
    req.setTimeout(1000, () => req.destroy(Error('fixture request timed out')));
    req.on('error', reject); req.end();
  });
}

test('proxy: raw HTTP backslash authorities cannot select a second environment origin', { timeout: 3000 }, async t => {
  const forwarded = [];
  const upstream = http.createServer((req, res) => {
    forwarded.push({ url: req.url, token: req.headers[TOKEN_HEADER] });
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ source: 'upstream', path: req.url }));
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { upstream.closeAllConnections(); upstream.close(resolve); }));
  const proxy = await startProxy({
    upstream: `http://127.0.0.1:${upstream.address().port}/backend`, stripPrefix: '/api', apiOrigin,
    token: 'synthetic-token', instanceId: 'synthetic', projectId: 'demo', environmentId: 'local', scenarioId: 'test', url: pageURL
  }, config());
  t.after(() => proxy.stop());
  assert.deepEqual(await request(proxy.endpoint, '/api/list'), { status: 200, body: { source: 'a' } });
  for (const target of ['/\\b.invalid/api/list', '/\\b.invalid/api/live', '//b.invalid/api/list', 'http://b.invalid/api/list', '/api\\list', '/api/list#fragment']) {
    assert.equal((await request(proxy.endpoint, target)).status, 400, target);
  }
  assert.equal((await request(proxy.endpoint, '/outside')).status, 403);
  assert.equal((await request(proxy.endpoint, '/api/list', 'wrong-token')).status, 403);
  assert.deepEqual(await request(proxy.endpoint, '/api/live?x=1'), { status: 200, body: { source: 'upstream', path: '/backend/live?x=1' } });
  assert.deepEqual(forwarded, [{ url: '/backend/live?x=1', token: undefined }]);
  assert.equal(proxy.status().logs.some(log => log.ruleId === 'b'), false);
});
