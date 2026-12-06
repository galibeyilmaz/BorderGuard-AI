import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

describe("evrak kontrol arayüzü ve gezinme menüsü", () => {
  it("Nav bileşeni /evrak-kontrol bağlantısını içerir", () => {
    const nav = readFileSync("app/components/Nav.tsx", "utf8");
    assert.ok(nav.includes("/evrak-kontrol"));
  });

  it("/evrak-kontrol sayfası ve DocChecker bileşeni fotoğraf ve PDF yüklemeyi destekler", () => {
    assert.equal(existsSync("app/evrak-kontrol/page.tsx"), true);
    assert.equal(existsSync("app/evrak-kontrol/DocChecker.tsx"), true);
    const ui = readFileSync("app/evrak-kontrol/DocChecker.tsx", "utf8");
    assert.ok(ui.includes("application/pdf"));
    assert.ok(ui.includes("image/jpeg"));
    assert.ok(ui.includes("/api/doc-check/extract"));
    assert.ok(ui.includes("/api/doc-check"));
  });

  it("filo yöneticisi paneli ve şoför detay sayfası evrak kontrollerini listeler", () => {
    const panel = readFileSync("app/panel/page.tsx", "utf8");
    const driver = readFileSync("app/panel/driver/[id]/page.tsx", "utf8");
    assert.ok(panel.includes("listDocChecks"));
    assert.ok(driver.includes("listDocChecks"));
  });
});
