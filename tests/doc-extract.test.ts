import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { detectMime, extractDocFromUpload, guessDocTypeFromName, buildExtractMessages } from "@/lib/doc-extract";

describe("dosya doğrulama (fotoğraf + PDF) ve alan çıkarım katmanı", () => {
  it("detectMime gerçek dosya imzasından (magic bytes) JPEG, PNG, WebP ve PDF tanır; sahte uzantıyı reddeder", () => {
    assert.equal(detectMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00])), "image/jpeg");
    assert.equal(detectMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
    assert.equal(detectMime(new TextEncoder().encode("RIFF\x00\x00\x00\x00WEBP")), "image/webp");
    assert.equal(detectMime(new TextEncoder().encode("%PDF-1.7\n...")), "application/pdf");
    assert.equal(detectMime(new TextEncoder().encode("<html>not a pdf</html>")), null);
    assert.equal(detectMime(new Uint8Array([0x00, 0x01, 0x02])), null);
  });

  it("guessDocTypeFromName dosya adından belge türünü tahmin eder", () => {
    assert.equal(guessDocTypeFromName("cmr-0045821.pdf"), "cmr");
    assert.equal(guessDocTypeFromName("TIR_karnesi.jpg"), "tir");
    assert.equal(guessDocTypeFromName("ehliyet_on.png"), "license");
    assert.equal(guessDocTypeFromName("src3-belgesi.pdf"), "src");
    assert.equal(guessDocTypeFromName("pasaport.webp"), "passport");
    assert.equal(guessDocTypeFromName("arac_ruhsat.jpg"), "registration");
    assert.equal(guessDocTypeFromName("packing_list.pdf"), "packing_list");
    assert.equal(guessDocTypeFromName("atr-dolasim.pdf"), "pref");
    assert.equal(guessDocTypeFromName("fatura-1187.pdf"), "invoice");
  });

  it("buildExtractMessages görselde image_url, PDF'te file veri parçasını oluşturur", () => {
    const imgMsgs = buildExtractMessages("ruhsat.jpg", "image/jpeg", "data:image/jpeg;base64,AA==");
    assert.equal(imgMsgs[0].role, "system");
    assert.ok(Array.isArray(imgMsgs[1].content));
    assert.equal(imgMsgs[1].content[1].type, "image_url");

    const pdfMsgs = buildExtractMessages("fatura.pdf", "application/pdf", "data:application/pdf;base64,AA==");
    assert.equal(pdfMsgs[0].role, "system");
    assert.ok(Array.isArray(pdfMsgs[1].content));
    assert.equal(pdfMsgs[1].content[1].type, "file");
  });

  it("anahtarsız modda desteklenmeyen dosyayı reddeder, geçerli PDF'te metin ipuçlarıyla düzenlenebilir belge döner", async () => {
    const prevKey = process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    try {
      const bad = await extractDocFromUpload({ filename: "bad.pdf", bytes: new TextEncoder().encode("not a pdf") });
      assert.equal(bad.ok, false);

      const samplePdf = new TextEncoder().encode(
        "%PDF-1.4\nTicari Fatura GTIP 6109.10.00 Plaka 34 KBR 118 SRC3 2028-05-01\n%%EOF",
      );
      const ok = await extractDocFromUpload({ filename: "src3-fatura.pdf", bytes: samplePdf });
      assert.equal(ok.ok, true);
      if (ok.ok) {
        assert.equal(ok.mode, "manual");
        assert.equal(ok.doc.hsCode, "6109.10.00");
        assert.equal(ok.doc.srcType, "SRC3");
        assert.equal(ok.doc.expiryDate, "2028-05-01");
        assert.deepEqual(ok.doc.plates, ["34 KBR 118"]);
      }
    } finally {
      if (prevKey !== undefined) process.env.OPENROUTER_API_KEY = prevKey;
    }
  });
});
