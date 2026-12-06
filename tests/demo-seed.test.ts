import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDemoSeed, SCORE_WEIGHTS } from "@/lib/demo-seed.mjs";

describe("#16 ortak demo veri üreticisi ve ağırlık tutarlılığı", () => {
  it("tüm alt puanları 0-100 aralığında kısıtlar ve total değerini mod ağırlıklarıyla hesaplar", () => {
    const seed = buildDemoSeed(Date.parse("2026-02-01T12:00:00Z"));
    assert.equal(seed.people.length, 7);
    assert.ok(seed.sessions.length > 20);
    for (const s of seed.sessions) {
      for (const k of ["ikna", "evrak", "mevzuat", "sure", "total"] as const) {
        assert.ok(s[k] >= 0 && s[k] <= 100, `${k} aralık dışı: ${s[k]}`);
      }
      const w = SCORE_WEIGHTS[s.mode];
      const expected = Math.round(s.ikna * w[0] + s.evrak * w[1] + s.mevzuat * w[2] + s.sure * w[3]);
      assert.equal(s.total, expected);
    }
  });

  it("driver ve ops ağırlıkları değerlendirme formülüyle aynıdır", () => {
    assert.deepEqual(SCORE_WEIGHTS.driver, [0.35, 0.15, 0.3, 0.2]);
    assert.deepEqual(SCORE_WEIGHTS.ops, [0.3, 0.25, 0.25, 0.2]);
  });
});
