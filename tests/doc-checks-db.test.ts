import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPgRepo, repo } from "@/lib/db";
import { checkDocuments, DEMO_BUNDLES } from "@/lib/doc-check";

describe("doc_checks şeması ve depo katmanı", () => {
  it("db/schema.sql doc_checks tablosunu ve indekslerini tanımlar", () => {
    const sql = readFileSync("db/schema.sql", "utf8");
    assert.match(sql, /create table if not exists doc_checks/i);
    assert.match(sql, /doc_checks_company_time/i);
  });

  it("bellek deposu demo kontrollerini yükler, yeni kontrol ekler ve şirket/kullanıcıya göre listeler", async () => {
    const prevDb = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    delete (globalThis as { __bgMem?: unknown }).__bgMem;
    try {
      const r = repo();
      const drv = (await r.getUserByEmail("sofor@demo.borderguard"))!;
      const initial = await r.listDocChecks(drv.companyId);
      assert.ok(initial.length >= 2);

      const bundle = DEMO_BUNDLES[0];
      const report = checkDocuments(bundle.docs);
      const saved = await r.insertDocCheck({
        companyId: drv.companyId,
        userId: drv.id,
        status: report.status,
        docCount: bundle.docs.length,
        errorCount: report.errorCount,
        warnCount: report.warnCount,
        docs: bundle.docs,
        findings: report.findings,
        summary: "Test özeti",
      });
      assert.ok(saved.id);
      const mine = await r.listDocChecks(drv.companyId, { userId: drv.id, limit: 1 });
      assert.equal(mine.length, 1);
      assert.equal(mine[0].id, saved.id);
      assert.equal(mine[0].summary, "Test özeti");
    } finally {
      delete (globalThis as { __bgMem?: unknown }).__bgMem;
      if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    }
  });

  it("Postgres listDocChecks geçersiz userId UUID verildiğinde sorgu atmadan boş dizi döner", async () => {
    let queried = false;
    const fakeSql = Object.assign(
      async () => { queried = true; return []; },
      { json: (v: unknown) => v, begin: async <T>(fn: (tx: unknown) => Promise<T>) => fn(fakeSql) },
    );
    const r = createPgRepo(fakeSql as never);
    const rows = await r.listDocChecks("550e8400-e29b-41d4-a716-446655440000", { userId: "invalid-id" });
    assert.deepEqual(rows, []);
    assert.equal(queried, false);
  });
});
