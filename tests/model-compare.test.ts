import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractDocFromUpload, mergeExtractions } from "@/lib/doc-extract";
import { repo } from "@/lib/db";

describe("birincil + gölge (Glimmer) model karşılaştırması", () => {
  it("mergeExtractions aynı okunan alanları kabul eder, farklı veya tek tarafta dolu alanları işaretler", () => {
    const a = { id: "x", type: "cmr" as const, grossKg: 19950, sealNo: "TR 0712456", plates: ["34 KBR 118", "34 DR 4471"], driverName: "Mehmet Kaya" };
    const b = { id: "x", type: "cmr" as const, grossKg: 19950, sealNo: "tr0712456", plates: ["34 DR 4471", "34 KBR 118"], driverName: "Mehmet Kaya", docNo: "UYDURMA-1" };
    const m = mergeExtractions(a, b);
    assert.deepEqual(m.agreement, { compared: 6, agreed: 5, fields: ["docNo"] });
    assert.equal(m.doc?.docNo, undefined, "gösterilen değer birincil modelinki");
    assert.deepEqual(m.doc?.disagree, [{ field: "docNo", a: null, b: "UYDURMA-1" }]);
    assert.deepEqual(mergeExtractions(a, null), { doc: a, agreement: null });
  });

  it("extractDocFromUpload iki modeli birlikte çağırır, anlaşmazlığı belgeye ekler ve karşılaştırmayı kaydeder", async () => {
    const prev = { key: process.env.OPENROUTER_API_KEY, shadow: process.env.OPENROUTER_SHADOW_MODEL, vision: process.env.OPENROUTER_VISION_MODEL };
    process.env.OPENROUTER_API_KEY = "test";
    process.env.OPENROUTER_VISION_MODEL = "primary/m";
    process.env.OPENROUTER_SHADOW_MODEL = "shadow/m";
    const seen: string[] = [];
    const fakeFetch = (async (_url: string, init: RequestInit) => {
      const req = JSON.parse(String(init.body));
      seen.push(req.model);
      assert.equal(req.response_format?.type, "json_schema", "çıkarımda structured output isteniyor");
      const out = req.model === "primary/m" ? { type: "invoice", grossKg: 18400, hsCode: "6109.10" } : { type: "invoice", grossKg: 18900, hsCode: "6109.10" };
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(out) } }] }), { status: 200 });
    }) as typeof fetch;
    try {
      const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
      const r = await extractDocFromUpload({ filename: "fatura.png", bytes: png, fetchImpl: fakeFetch });
      assert.deepEqual(seen.sort(), ["primary/m", "shadow/m"]);
      assert.equal(r.ok, true);
      if (r.ok) {
        assert.equal(r.doc.grossKg, 18400);
        assert.deepEqual(r.doc.disagree, [{ field: "grossKg", a: 18400, b: 18900 }]);
        assert.ok(r.note);
      }
      const [run] = await repo().listModelRuns(1);
      assert.equal(run.task, "extract");
      assert.equal(run.a.model, "primary/m");
      assert.equal(run.b.model, "shadow/m");
      assert.deepEqual(run.agreement, { compared: 3, agreed: 2, fields: ["grossKg"] });
      assert.ok(await repo().setModelRunVerdict(run.id, "a"));
      assert.equal((await repo().listModelRuns(1))[0].verdict, "a");
    } finally {
      for (const [k, v] of [["OPENROUTER_API_KEY", prev.key], ["OPENROUTER_SHADOW_MODEL", prev.shadow], ["OPENROUTER_VISION_MODEL", prev.vision]] as const) {
        if (v === undefined) delete process.env[k]; else process.env[k] = v;
      }
    }
  });
});
