import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkDocuments, type ExtractedDoc } from "@/lib/doc-check";

describe("evrak kontrol ve belgeler arası çapraz karşılaştırma motoru", () => {
  const NOW = Date.parse("2026-12-06T12:00:00Z");

  it("uyumlu (A+B) belge setinde hata/uyarı vermez ve çapraz eşleşmeleri ok işaretler", () => {
    const docs: ExtractedDoc[] = [
      { id: "d1", type: "invoice", docNo: "EXP-1", grossKg: 18400, netKg: 16850, packages: 1180, hsCode: "6109.10.00", goodsDesc: "Pamuklu tişört", destination: "Düsseldorf, DE" },
      { id: "d2", type: "cmr", docNo: "CMR-1", grossKg: 18400, packages: 1180, plates: ["34 KBR 118", "34 DR 4471"], driverName: "Mehmet Kaya", destination: "Düsseldorf, DE" },
      { id: "d3", type: "pref", docNo: "ATR-1", prefKind: "A.TR", hsCode: "6109.10.00", packages: 1180 },
      { id: "d4", type: "license", docNo: "EHL-1", driverName: "MEHMET KAYA", licenseClasses: ["B", "C", "CE"], expiryDate: "2029-05-01" },
      { id: "d5", type: "src", docNo: "SRC-1", driverName: "Mehmet Kaya", srcType: "SRC3", expiryDate: "2028-03-01" },
      { id: "d6", type: "registration", docNo: "RUH-1", plates: ["34 KBR 118"], expiryDate: "2027-08-01" },
    ];
    const r = checkDocuments(docs, { now: NOW });
    assert.equal(r.status, "ok");
    assert.equal(r.errorCount, 0);
    assert.equal(r.warnCount, 0);
    assert.ok(r.comparisons.some((c) => c.field === "grossKg" && c.severity === "ok"));
    assert.ok(r.comparisons.some((c) => c.field === "plates" && c.severity === "ok"));
    assert.ok(r.comparisons.some((c) => c.field === "driverName" && c.severity === "ok"));
    assert.ok(r.comparisons.some((c) => c.field === "hsCode" && c.severity === "ok"));
  });

  it("çeki listesi palet ağırlığını açıklıyorsa ağırlık farkını hata yerine uyarı (warn) olarak raporlar", () => {
    const docs: ExtractedDoc[] = [
      { id: "d1", type: "invoice", docNo: "EXP-1", grossKg: 18400, netKg: 16850, packages: 1180 },
      { id: "d2", type: "tir", docNo: "TIR-1", grossKg: 19950, packages: 1180 },
      { id: "d3", type: "packing_list", docNo: "PL-1", grossKg: 18400, grossWithPalletKg: 19950, palletKg: 1550, packages: 1180 },
    ];
    const r = checkDocuments(docs, { now: NOW });
    const w = r.comparisons.find((c) => c.field === "grossKg");
    assert.ok(w);
    assert.equal(w.severity, "warn");
    assert.match(w.title, /palet/i);
    assert.equal(r.errorCount, 0);
  });

  it("açıklanmayan ağırlık, koli hane kayması, GTİP, mühür ve EUR.1/A.TR çelişkilerini yakalar", () => {
    const docs: ExtractedDoc[] = [
      { id: "d1", type: "invoice", docNo: "EXP-1", grossKg: 18400, netKg: 19000, packages: 1240, hsCode: "8413.70.81", destination: "München, DE" },
      { id: "d2", type: "tir", docNo: "TIR-1", grossKg: 19950, packages: 1420, sealNo: "TR 4471882" },
      { id: "d3", type: "cmr", docNo: "CMR-1", sealNo: "TR 4471828", packages: 1240 },
      { id: "d4", type: "t1", docNo: "T1-1", hsCode: "8481.80" },
      { id: "d5", type: "pref", docNo: "P-1", prefKind: "EUR.1", packages: 1240 },
    ];
    const r = checkDocuments(docs, { now: NOW });
    assert.equal(r.status, "fail");
    assert.ok(r.findings.some((f) => f.scope === "single" && f.field === "grossKg" && f.severity === "error"));
    assert.ok(r.comparisons.some((c) => c.field === "grossKg" && c.severity === "error"));
    assert.ok(r.comparisons.some((c) => c.field === "packages" && c.severity === "error"));
    assert.ok(r.comparisons.some((c) => c.field === "hsCode" && c.severity === "error"));
    assert.ok(r.comparisons.some((c) => c.field === "sealNo" && c.severity === "error" && /hane/i.test(c.detail)));
    assert.ok(r.comparisons.some((c) => c.field === "prefKind" && c.severity === "error"));
  });

  it("şoför ve araç belgelerinde süre dolumu, eksik CE/SRC3 ve (A↔B) plaka/isim uyumsuzluğunu yakalar", () => {
    const docs: ExtractedDoc[] = [
      { id: "d1", type: "license", docNo: "EHL-1", driverName: "Hasan Yıldız", licenseClasses: ["B", "C"], expiryDate: "2026-10-01" },
      { id: "d2", type: "src", docNo: "SRC-1", driverName: "Hasan Yıldız", srcType: "SRC4", expiryDate: "2026-12-20" },
      { id: "d3", type: "passport", docNo: "U1234", driverName: "HASAN YILDIZ", expiryDate: "2027-01-15", visaValidUntil: "2026-11-01" },
      { id: "d4", type: "registration", docNo: "RUH-1", plates: ["34 ABC 123"], expiryDate: "2028-01-01" },
      { id: "d5", type: "cmr", docNo: "CMR-1", driverName: "Ali Şahin", plates: ["34 XYZ 999"], destination: "Rotterdam, NL" },
    ];
    const r = checkDocuments(docs, { now: NOW });
    assert.equal(r.status, "fail");
    // Süresi dolmuş ehliyet + yakında dolacak SRC + süresi dolmuş vize
    assert.ok(r.findings.some((f) => f.field === "expiryDate" && f.severity === "error" && f.docs[0]?.docId === "d1"));
    assert.ok(r.findings.some((f) => f.field === "expiryDate" && f.severity === "warn" && f.docs[0]?.docId === "d2"));
    assert.ok(r.findings.some((f) => f.field === "visaValidUntil" && f.severity === "error"));
    // CE ve SRC3 eksikliği
    assert.ok(r.findings.some((f) => f.field === "licenseClasses" && f.severity === "error"));
    assert.ok(r.findings.some((f) => f.field === "srcType" && f.severity === "error"));
    // A↔B plaka ve şoför adı çelişkisi
    assert.ok(r.comparisons.some((c) => c.field === "plates" && c.severity === "error"));
    assert.ok(r.comparisons.some((c) => c.field === "driverName" && c.severity === "error"));
  });

  it("Türkçe karakter farkı (Pasaport ASCII vs Ehliyet Türkçe) yanlış isim hatası üretmez", () => {
    const docs: ExtractedDoc[] = [
      { id: "d1", type: "passport", docNo: "P1", driverName: "AYSE SAHIN GUL", expiryDate: "2029-01-01" },
      { id: "d2", type: "license", docNo: "L1", driverName: "Ayşe Şahin Gül", licenseClasses: ["CE"], expiryDate: "2029-01-01" },
    ];
    const r = checkDocuments(docs, { now: NOW });
    const nameCmp = r.comparisons.find((c) => c.field === "driverName");
    assert.equal(nameCmp?.severity, "ok");
  });
});
