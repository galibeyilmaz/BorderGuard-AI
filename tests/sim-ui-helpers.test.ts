import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { canFinishDrill, scenarioName } from "@/app/sim/sim-helpers";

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

  it("scenarioName silinmiş özel senaryo için 'Silinmiş senaryo' döner", () => {
    const list = [{ id: "agirlik", name: "Ağırlık farkı" }];
    assert.equal(scenarioName(list, "agirlik"), "Ağırlık farkı");
    assert.equal(scenarioName(list, "c-silinmis"), "Silinmiş senaryo");
  });
});
