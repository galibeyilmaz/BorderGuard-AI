import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeScenario } from "@/lib/scenario-validate";
import { cleanHistory } from "@/lib/llm";

describe("#19 bozuk dizi girdilerinde çökmeme", () => {
  it("normalizeScenario docs ve issues içinde null/ilkel değer varken çökmez", () => {
    const res = normalizeScenario({
      name: "Test",
      open: { tr: "Soru?" },
      docs: [null, "bozuk", { id: "d1", t: "Fatura", no: "1", f: [["k", "Brüt", "10 kg"]] }],
      issues: [null, 42, { fields: ["d1.k"], title: "Fark", explain: "Açıklama" }],
      truth: "Doğru çözüm metni yeterince uzun olmalıdır.",
    }, "c-1");
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.sc.docs.length, 1);
      assert.equal(res.sc.issues.length, 1);
    }
  });

  it("cleanHistory null ve nesne olmayan elemanları atlayıp geçerli turları döndürür", () => {
    const h = cleanHistory([null, undefined, "metin", 123, { who: "officer", text: "Merhaba" }, { who: "user", text: "Selam" }], 24);
    assert.deepEqual(h, [
      { who: "officer", text: "Merhaba" },
      { who: "user", text: "Selam" },
    ]);
  });
});
