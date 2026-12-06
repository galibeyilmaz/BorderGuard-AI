import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createPgRepo, repo } from "@/lib/db";

describe("#13 hafif oturum özet sorguları ve senaryo sayımı", () => {
  it("Postgres listSessionSummaries transcript/feedback sütunlarını çekmez ve limit uygular", async () => {
    const queries: string[] = [];
    const params: unknown[][] = [];
    const fakeSql = Object.assign(
      async (strings: TemplateStringsArray, ...vals: unknown[]) => {
        queries.push(strings.join("?").toLowerCase());
        params.push(vals);
        return [{
          id: "s1", company_id: "550e8400-e29b-41d4-a716-446655440000", user_id: "550e8400-e29b-41d4-a716-446655440001",
          scenario_id: "agirlik", mode: "driver", lang: "tr", verdict: "serbest",
          total: 80, ikna: 80, evrak: 80, mevzuat: 80, sure: 80,
          minutes: 3.5, turns: 4, delay_hours: 1, created_at: "2026-01-10T00:00:00Z",
        }];
      },
      { json: (v: unknown) => v, begin: async <T>(fn: (tx: unknown) => Promise<T>) => fn(fakeSql) },
    );

    const r = createPgRepo(fakeSql as never);
    const rows = await r.listSessionSummaries("550e8400-e29b-41d4-a716-446655440000", {
      userId: "550e8400-e29b-41d4-a716-446655440001",
      limit: 6,
    });
    assert.equal(rows.length, 1);
    assert.equal("transcript" in rows[0], false);
    assert.equal("feedback" in rows[0], false);
    // Parçalar (and user_id / limit) ayrı çağrı olarak kaydedilir; tüm metne ve parametrelere bakılır.
    const all = queries.join(" ");
    assert.equal(all.includes("select *"), false);
    assert.equal(all.includes("transcript"), false);
    assert.equal(all.includes("feedback"), false);
    assert.ok(all.includes("limit ?"));
    assert.ok(params.flat().includes(6));
  });

  it("Postgres countSessionsByScenario GROUP BY ile sayım döner", async () => {
    const queries: string[] = [];
    const fakeSql = Object.assign(
      async (strings: TemplateStringsArray) => {
        queries.push(strings.join("?").toLowerCase());
        return [{ scenario_id: "agirlik", n: 12 }, { scenario_id: "gtip", n: 5 }];
      },
      { json: (v: unknown) => v, begin: async <T>(fn: (tx: unknown) => Promise<T>) => fn(fakeSql) },
    );

    const r = createPgRepo(fakeSql as never);
    const counts = await r.countSessionsByScenario("550e8400-e29b-41d4-a716-446655440000");
    assert.deepEqual(counts, { agirlik: 12, gtip: 5 });
    assert.ok(queries[0].includes("group by scenario_id"));
  });

  it("bellek deposu limit ve countSessionsByScenario değerlerini doğru döndürür", async () => {
    const prevDb = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    delete (globalThis as { __bgMem?: unknown }).__bgMem;
    try {
      const r = repo();
      const mgr = (await r.getUserByEmail("yonetici@demo.borderguard"))!;
      const top6 = await r.listSessionSummaries(mgr.companyId, { limit: 6 });
      assert.equal(top6.length, 6);
      assert.equal("transcript" in top6[0], false);

      const all = await r.listSessionSummaries(mgr.companyId);
      const counts = await r.countSessionsByScenario(mgr.companyId);
      const sum = Object.values(counts).reduce((a, b) => a + b, 0);
      assert.equal(sum, all.length);
    } finally {
      delete (globalThis as { __bgMem?: unknown }).__bgMem;
      if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    }
  });
});
