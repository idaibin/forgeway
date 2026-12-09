import assert from "node:assert/strict";
import { request } from "node:http";
import test from "node:test";
import { createDemoFrontend } from "../../skills/forgeway/templates/starters/http-demo/frontend/server.mjs";

test("malformed frontend targets return 400 and leave the demo serving", async t => {
  const server = createDemoFrontend({ config: () => ({ example: true }) });
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const get = pathname => new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: server.address().port, path: pathname }, res => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", chunk => { body += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.setTimeout(3000, () => req.destroy(new Error("demo request timed out")));
    req.end();
  });
  for (const pathname of ["//", "///", "//other.invalid/config.json", "/\\other.invalid/config.json", "http://[bad"]) {
    const response = await get(pathname);
    assert.equal(response.status, 400, pathname);
    assert.equal(response.body, "Bad request");
    assert.equal(response.headers["cache-control"], "no-store");
    assert.equal(response.headers["x-content-type-options"], "nosniff");
    assert.equal((await get("/")).status, 200);
  }
  const config = await get("/config.json?readback=1");
  assert.equal(config.status, 200);
  assert.deepEqual(JSON.parse(config.body), { example: true });
  assert.equal((await get("/client.js")).status, 200);
  assert.equal((await get("/favicon.ico")).status, 204);
  assert.equal((await get("/missing")).status, 404);
});
