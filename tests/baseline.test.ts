import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { signSession, verifySession } from "@/lib/session-token";
import { SCENARIOS, docsText, publicScenario } from "@/lib/scenarios";
import { normalizeScenario } from "@/lib/scenario-validate";
import { qaPairs } from "@/lib/llm";

describe("temel güvenlik ve alan yardımcıları", () => {
  it("signSession ve verifySession oturum kullanıcısını doğrular ve bozuk jetonu reddeder", async () => {
    const u = { id: "u1", companyId: "c1", role: "manager" as const, name: "Ayşe", email: "a@b.co" };
    const token = await signSession(u);
    assert.deepEqual(await verifySession(token), u);
    assert.equal(await verifySession(token + "x"), null);
    assert.equal(await verifySession(undefined), null);
  });

  it("publicScenario gizli çözüm, tutarsızlık ve yedek soruları tarayıcıya sızdırmaz", () => {
    const pub = publicScenario(SCENARIOS[0]) as Record<string, unknown>;
    assert.equal("truth" in pub, false);
    assert.equal("issues" in pub, false);
    assert.equal("script" in pub, false);
    assert.equal("driverFocus" in pub, false);
    assert.ok(docsText(SCENARIOS[0]).includes("Ticari fatura"));
  });

  it("normalizeScenario geçerli senaryoyu kabul eder ve eksik alanları reddeder", () => {
    const bad = normalizeScenario({ name: "" }, "c-1");
    assert.equal(bad.ok, false);

    const ok = normalizeScenario({
      name: "Test vaka",
      open: { tr: "Ağırlık neden farklı?" },
      docs: [{ id: "inv", t: "Fatura", no: "1", f: [["g", "Brüt", "100 kg"]] }],
      issues: [{ fields: ["inv.g"], title: "Ağırlık farkı", explain: "Palet farkı" }],
      truth: "Fark paletten kaynaklanır; çeki listesi bunu kanıtlar.",
    }, "c-1");
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.sc.id, "c-1");
      assert.equal(ok.sc.open.en, ok.sc.open.tr);
    }
  });

  it("qaPairs her kullanıcı cevabını bir önceki memur sorusuyla eşleştirir", () => {
    const pairs = qaPairs([
      { who: "officer", text: "Soru 1" },
      { who: "user", text: "Cevap 1" },
      { who: "officer", text: "Soru 2" },
      { who: "user", text: "Cevap 2" },
    ]);
    assert.deepEqual(pairs, [
      { q: "Soru 1", a: "Cevap 1" },
      { q: "Soru 2", a: "Cevap 2" },
    ]);
  });
});
