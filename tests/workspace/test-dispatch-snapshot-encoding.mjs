import assert from "node:assert/strict";
import { parseDispatchSnapshot } from "../../skills/forgeway/tooling/workflow-dispatch.mjs";

const valid = Buffer.from('{"label":"中文�","名称":"😀"}', "utf8");
assert.deepEqual(parseDispatchSnapshot(valid), { label: "中文�", 名称: "😀" });

const malformed = [
  Buffer.concat([Buffer.from('{"label":"'), Buffer.from([0xff]), Buffer.from('"}')]),
  Buffer.concat([Buffer.from('{"'), Buffer.from([0xc0, 0xaf]), Buffer.from('":"value"}')]),
  Buffer.concat([Buffer.from('{"label":"'), Buffer.from([0xe6, 0x96]), Buffer.from('"}')])
];
for (const bytes of malformed) {
  assert.throws(() => parseDispatchSnapshot(bytes), { code: "WORKFLOW_DISPATCH_ENCODING" });
}
assert.throws(() => parseDispatchSnapshot(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), valid])), SyntaxError);
assert.throws(() => parseDispatchSnapshot(Buffer.from('{"label":}')), SyntaxError);
assert.throws(
  () => parseDispatchSnapshot(Buffer.from(JSON.stringify({ label: "x".repeat(4097) }))),
  { code: "WORKFLOW_DISPATCH_LIMIT" }
);
