import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createLimiter } from "@/lib/ratelimit";
import { clientIp } from "@/lib/http";

describe("#7 hız sınırı bellek temizliği ve IP koruması", () => {
  it("süresi dolan anahtarları temizler ve harita boyutunu üst sınırda tutar", () => {
    const rl = createLimiter(5);
    let now = 1_000;
    for (let i = 0; i < 10; i++) {
      assert.equal(rl.allow(`k${i}`, 2, 100, now), true);
    }
    assert.ok(rl.size() <= 5, `harita boyutu üst sınırı aşmamalı: ${rl.size()}`);

    // Pencere geçince eski anahtarlar temizlenir
    now += 200;
    assert.equal(rl.allow("fresh", 2, 100, now), true);
    assert.equal(rl.size(), 1);
  });

  it("aynı anahtar pencere içinde limiti aşarsa reddeder, pencere bitince tekrar açılır", () => {
    const rl = createLimiter(10);
    assert.equal(rl.allow("u1", 2, 1000, 100), true);
    assert.equal(rl.allow("u1", 2, 1000, 200), true);
    assert.equal(rl.allow("u1", 2, 1000, 300), false);
    assert.equal(rl.allow("u1", 2, 1000, 1200), true);
  });

  it("clientIp x-real-ip öncelikli çalışır, yoksa x-forwarded-for veya local döner", () => {
    const r1 = new Request("http://localhost", { headers: { "x-real-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" } });
    assert.equal(clientIp(r1), "1.2.3.4");
    const r2 = new Request("http://localhost", { headers: { "x-forwarded-for": " 5.6.7.8 , 10.0.0.1" } });
    assert.equal(clientIp(r2), "5.6.7.8");
    const r3 = new Request("http://localhost");
    assert.equal(clientIp(r3), "local");
  });
});
