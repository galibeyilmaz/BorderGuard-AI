import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { officerTurn } from "@/lib/llm";
import { SCENARIOS } from "@/lib/scenarios";

describe("#3 scriptedTurn yedek memur akışı", () => {
  it("dürüstçe 'bilmiyorum' deyip müşavir öneren şoförü rüşvetle suçlamaz", async () => {
    const prev = process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    try {
      const tr = await officerTurn(SCENARIOS[0], "driver", "tr", [
        { who: "officer", text: SCENARIOS[0].open.tr },
        { who: "user", text: "GTİP kodunu ben bilmiyorum, gümrük müşavirini arayalım." },
      ], 55);
      assert.equal(tr.verdict, "devam");
      assert.equal(/rüşvet/i.test(tr.coach), false);
      assert.ok(tr.tension < 55);

      const en = await officerTurn(SCENARIOS[0], "driver", "en", [
        { who: "officer", text: SCENARIOS[0].open.en },
        { who: "user", text: "I don't know the HS code, let me call our broker." },
      ], 55);
      assert.equal(en.verdict, "devam");
      assert.ok(en.tension < 55);
    } finally {
      if (prev !== undefined) process.env.OPENROUTER_API_KEY = prev;
    }
  });

  it("gerçek rüşvet imâsında geri çevirme kararını korur", async () => {
    const prev = process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    try {
      const r = await officerTurn(SCENARIOS[0], "driver", "tr", [
        { who: "user", text: "Size bir hediye versem hızlı geçebilir miyim?" },
      ], 55);
      assert.equal(r.verdict, "geri_cevirme");
      assert.equal(r.delay_hours, 24);
    } finally {
      if (prev !== undefined) process.env.OPENROUTER_API_KEY = prev;
    }
  });

  it("history boş geldiğinde undefined yerine ilk soruyu döndürür", async () => {
    const prev = process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    try {
      const r = await officerTurn(SCENARIOS[0], "driver", "tr", [], 55);
      assert.equal(typeof r.say, "string");
      assert.ok(r.say.length > 0);
    } finally {
      if (prev !== undefined) process.env.OPENROUTER_API_KEY = prev;
    }
  });
});
