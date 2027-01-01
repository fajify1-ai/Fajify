// Optional offline benchmark. Supply @electric-sql/pglite via NODE_PATH outside the workspace.
const { PGlite } = require("@electric-sql/pglite");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
(async () => {
  const db = new PGlite();
  try {
    await db.exec(`create table business_orders(business_id int,branch_id int,created_at timestamp,status text,total_minor bigint);
 insert into business_orders select i%10,i%7,now(),(array['fulfilled','cancelled','pending'])[1+i%3],i from generate_series(1,100000)i;
 create index on business_orders(business_id,branch_id,created_at desc);
 create table business_branches(business_id int,active boolean);
 create table business_catalogue(business_id int,active boolean);
 create table business_reservations(business_id int,status text);
 analyze;`);
    const src = fs.readFileSync(
      path.join(__dirname, "../src/business/management.service.ts"),
      "utf8",
    );
    const sql = src
      .split("async overview(")[1]
      .split("const r=await c.query(`")[1]
      .split("`,[business]")[0];
    const prior =
      sql.split("AS reservations,")[0] +
      `AS reservations,
 (SELECT COUNT(*)::int FROM business_orders WHERE business_id=$1 AND status<>'cancelled') AS orders,
 (SELECT COALESCE(SUM(total_minor),0)::text FROM business_orders WHERE business_id=$1 AND status='fulfilled') AS fulfilled_order_total_minor`;
    for (const id of [1, 2, 55]) {
      const old = (await db.query(prior, [id])).rows;
      assert.deepEqual((await db.query(sql, [id])).rows, old);
      for (const query of [prior, sql]) {
        const samples = [];
        for (let i = 0; i < 11; i++) {
          const [plan] = (
            await db.query("EXPLAIN (ANALYZE,FORMAT JSON) " + query, [id])
          ).rows;
          samples.push(plan["QUERY PLAN"][0]["Execution Time"]);
        }
        console.log(
          id,
          query === prior ? "prior" : "candidate",
          samples.sort((a, b) => a - b)[5],
          "ms median",
        );
      }
    }
  } finally {
    await db.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
