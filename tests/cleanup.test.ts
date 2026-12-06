import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as scenarios from "@/lib/scenarios";

describe("#20 kullanılmayan kod ve gereksiz dosya temizliği", () => {
  it("lib/scenarios kullanılmayan MODE_LABEL dışa aktarımını içermez", () => {
    assert.equal("MODE_LABEL" in scenarios, false);
  });

  it(".DS_Store dosyaları repo içinde bulunmaz ve .gitignore bunu engeller", () => {
    assert.equal(existsSync(".DS_Store"), false);
    assert.equal(existsSync("app/.DS_Store"), false);
    assert.equal(existsSync("app/components/.DS_Store"), false);
    const gi = readFileSync(".gitignore", "utf8");
    assert.match(gi, /^\.DS_Store$/m);
    assert.equal(gi.includes("Student_Hackathon_Technical_Brief"), false);
  });
});
