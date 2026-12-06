import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeScenario } from "@/lib/scenario-validate";
import { apiJson } from "@/lib/client-fetch";

describe("#15 senaryo belge başlığı doğrulaması ve istemci hata yakalama", () => {
  it("içi dolu ama başlığı boş bırakılmış belgeyi sessizce atmak yerine hata döner", () => {
    const res = normalizeScenario({
      name: "Vaka",
      open: { tr: "Açılış?" },
      docs: [
        { id: "d1", t: "Fatura", no: "1", f: [["f1", "Brüt", "100 kg"]] },
        { id: "d2", t: "", no: "2", f: [["f1", "Brüt", "120 kg"]] },
      ],
      issues: [{ fields: ["d1.f1"], title: "Fark", explain: "Açıklama" }],
      truth: "Doğru çözüm metni yeterince uzun olmalıdır.",
    }, "c-1");
    assert.equal(res.ok, false);
    if (!res.ok) assert.match(res.error, /belge.*adı/i);
  });

  it("tamamen boş bırakılmış yedek belge satırını yine görmezden gelir", () => {
    const res = normalizeScenario({
      name: "Vaka",
      open: { tr: "Açılış?" },
      docs: [
        { id: "d1", t: "Fatura", no: "1", f: [["f1", "Brüt", "100 kg"]] },
        { id: "d2", t: "", no: "", f: [["f1", "", ""]] },
      ],
      issues: [{ fields: ["d1.f1"], title: "Fark", explain: "Açıklama" }],
      truth: "Doğru çözüm metni yeterince uzun olmalıdır.",
    }, "c-1");
    assert.equal(res.ok, true);
    if (res.ok) assert.equal(res.sc.docs.length, 1);
  });

  it("apiJson ağ hatasını ve HTTP hatalarını fırlatmadan ok:false olarak döndürür", async () => {
    const netErr = await apiJson("/api/test", undefined, async () => { throw new TypeError("Failed to fetch"); });
    assert.equal(netErr.ok, false);
    if (!netErr.ok) assert.ok(netErr.error.length > 0);

    const httpErr = await apiJson("/api/test", undefined, async () => new Response(JSON.stringify({ error: "Yetkisiz" }), { status: 403 }));
    assert.deepEqual(httpErr, { ok: false, error: "Yetkisiz" });

    const ok = await apiJson<{ id: string }>("/api/test", undefined, async () => new Response(JSON.stringify({ id: "1" }), { status: 200 }));
    assert.deepEqual(ok, { ok: true, data: { id: "1" } });
  });
});
