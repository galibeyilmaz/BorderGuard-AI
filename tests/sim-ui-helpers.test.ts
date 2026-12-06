import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canFinishDrill, finishDrillAction, scenarioName, shouldEnableKeyboardFallback } from "@/app/sim/sim-helpers";

describe("#14 simülatör bitir düğmesi ve son tatbikatlar listesi", () => {
  it("canFinishDrill en az 1 cevap verilmeden veya bağlantı/düşünme aşamasında false döner", () => {
    assert.equal(canFinishDrill({ live: false, turns: 2, phase: "done" }), false);
    assert.equal(canFinishDrill({ live: true, turns: 0, phase: "listening" }), false);
    assert.equal(canFinishDrill({ live: true, turns: 0, phase: "connecting" }), false);
    assert.equal(canFinishDrill({ live: true, turns: 1, phase: "connecting" }), false);
    assert.equal(canFinishDrill({ live: true, turns: 1, phase: "thinking" }), false);
    assert.equal(canFinishDrill({ live: true, turns: 1, phase: "listening" }), true);
    assert.equal(canFinishDrill({ live: true, turns: 2, phase: "tap" }), true);
  });

  it("finishDrillAction canlıyken cevapsız tıklamada need_answer, cevap varsa finish döner", () => {
    assert.equal(finishDrillAction({ live: false, turns: 0, phase: "idle" }), "disabled");
    assert.equal(finishDrillAction({ live: true, turns: 0, phase: "connecting" }), "disabled");
    assert.equal(finishDrillAction({ live: true, turns: 1, phase: "thinking" }), "disabled");
    assert.equal(finishDrillAction({ live: true, turns: 0, phase: "speaking" }), "need_answer");
    assert.equal(finishDrillAction({ live: true, turns: 0, phase: "listening" }), "need_answer");
    assert.equal(finishDrillAction({ live: true, turns: 0, phase: "tap" }), "need_answer");
    assert.equal(finishDrillAction({ live: true, turns: 1, phase: "listening" }), "finish");
  });

  it("shouldEnableKeyboardFallback network ve audio-capture hatalarında klavye yedeğini açar", () => {
    assert.equal(shouldEnableKeyboardFallback("not-allowed"), true);
    assert.equal(shouldEnableKeyboardFallback("service-not-allowed"), true);
    assert.equal(shouldEnableKeyboardFallback("audio-capture"), true);
    assert.equal(shouldEnableKeyboardFallback("network"), true);
    assert.equal(shouldEnableKeyboardFallback("no-speech"), false);
    assert.equal(shouldEnableKeyboardFallback("aborted"), false);
  });

  it("globals.css .ghost:disabled için görsel pasif stil tanımlar", () => {
    const css = readFileSync("app/globals.css", "utf8");
    assert.match(css, /\.ghost:disabled/);
  });

  it("scenarioName silinmiş özel senaryo için 'Silinmiş senaryo' döner", () => {
    const list = [{ id: "agirlik", name: "Ağırlık farkı" }];
    assert.equal(scenarioName(list, "agirlik"), "Ağırlık farkı");
    assert.equal(scenarioName(list, "c-silinmis"), "Silinmiş senaryo");
  });
});
