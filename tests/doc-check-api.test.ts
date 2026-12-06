import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { config as mwConfig } from "@/middleware";
import { normalizeExtractedDoc } from "@/lib/doc-check";

describe("evrak kontrol API uçları ve middleware koruması", () => {
  it("middleware /evrak-kontrol rotasını oturum korumasına dahil eder", () => {
    assert.ok(mwConfig.matcher.includes("/evrak-kontrol/:path*"));
  });

  it("extract ve doc-check API rotaları mevcuttur ve currentUser kontrolü içerir", () => {
    assert.equal(existsSync("app/api/doc-check/route.ts"), true);
    assert.equal(existsSync("app/api/doc-check/extract/route.ts"), true);
    assert.match(readFileSync("app/api/doc-check/route.ts", "utf8"), /currentUser/);
    assert.match(readFileSync("app/api/doc-check/extract/route.ts", "utf8"), /currentUser/);
  });

  it("normalizeExtractedDoc bozuk girdileri reddeder ve Türkçe sayı/plaka biçimlerini temizler", () => {
    assert.equal(normalizeExtractedDoc(null, 0), null);
    assert.equal(normalizeExtractedDoc("bozuk", 0), null);
    const d = normalizeExtractedDoc({
      type: "cmr",
      grossKg: "18.400 kg",
      plates: "34 KBR 118 / 34 DR 4471",
      srcType: "src 3",
    }, 0);
    assert.ok(d);
    assert.equal(d.grossKg, 18400);
    assert.deepEqual(d.plates, ["34 KBR 118", "34 DR 4471"]);
    assert.equal(d.srcType, "SRC3");
  });
});
