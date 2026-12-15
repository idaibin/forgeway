// Measure only the list query, on the HTTP starter's actual schema.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { listItemsSql } from "../../skills/forgeway/templates/starters/http-demo/backend/server.mjs";

const migration = readFileSync(new URL("../../skills/forgeway/templates/starters/http-demo/backend/001-initial.sql", import.meta.url), "utf8");
const databases = [new DatabaseSync(":memory:"), new DatabaseSync(":memory:")];
try {
  const profiles = databases.map((db, index) => {
    db.exec(migration);
    db.exec(`WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<10000)
      INSERT INTO items SELECT 4+i, CASE WHEN i%100=0 THEN 1 ELSE 2 END, 'item' FROM seq`);
    // Change only the isolated control schema, never the statement under test.
    if (index === 0) db.exec("DROP INDEX items_owner_id");
    const args = [1, "%", 20, 30];
    const stmt = db.prepare(listItemsSql);
    return { plan: db.prepare("EXPLAIN QUERY PLAN " + listItemsSql).all(...args), read: () => stmt.all(...args), samples: [] };
  });
  // Check access to the data table without depending on SQLite's plan IDs.
  const details = profiles.map(profile => profile.plan.map(row => row.detail));
  assert.ok(details[0].some(detail => /^SCAN items$/.test(detail)), JSON.stringify(details[0]));
  assert.ok(details[1].some(detail => /^SEARCH items USING INDEX items_owner_id \(owner_id=\?\)/.test(detail)), JSON.stringify(details[1]));
  const expected = Array.from({length: 20}, (_, i) => 2804 + i*100);
  for (let i=0; i<110; i++) {
    for (const p of i%2 ? profiles : [...profiles].reverse()) {
      const start = performance.now();
      const rows = p.read();
      const elapsed = performance.now()-start;
      assert.deepEqual(rows.map(r => [r.id,r.title]), expected.map(id => [id,"item"]));
      if (i>=10) p.samples.push(elapsed);
    }
  }
  console.log(JSON.stringify(profiles.map(p => ({plan:p.plan, samples_ms:p.samples})), null, 2));
} finally {
  for (const db of databases) db.close();
}
