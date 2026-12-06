import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { companyStats } from "@/lib/stats";
import { SCENARIOS } from "@/lib/scenarios";
import type { SessionRow, UserRow } from "@/lib/db";

const mkUser = (id: string, role: "manager" | "driver"): UserRow => ({
  id, companyId: "c1", name: id, email: `${id}@x.co`, role, passwordHash: "h", createdAt: "2026-01-01T00:00:00.000Z",
});

const mkSession = (id: string, userId: string, total: number, createdAt: string): SessionRow => ({
  id, companyId: "c1", userId, scenarioId: "agirlik", mode: "driver", lang: "tr",
  verdict: total >= 70 ? "serbest" : "geri_cevirme",
  total, ikna: total, evrak: total, mevzuat: total, sure: total,
  minutes: 4, turns: 3, delayHours: 2,
  feedback: { guclu: [], gelistir: [], ideal: "", issues: [] },
  transcript: [], createdAt,
});

describe("#8 companyStats aktif şoför sayısını korurken tüm tatbikatlarla paneli günceller", () => {
  const now = Date.parse("2026-02-01T12:00:00.000Z");

  it("şoför yokken yöneticinin tatbikatı aktif şoförü 1/0 yapmaz ama tamamlanan tatbikat ve ortalama puanı günceller", () => {
    const users = [mkUser("mgr", "manager")];
    const sessions = [mkSession("s1", "mgr", 95, "2026-02-01T12:00:00.000Z")];
    const st = companyStats(users, sessions, SCENARIOS, now);
    assert.equal(st.kpi.drivers, 0);
    assert.equal(st.kpi.activeDrivers, 0);
    assert.equal(st.kpi.sessions30, 1);
    assert.equal(st.kpi.avg30, 95);
    assert.equal(st.weeks[7].n, 1);
    assert.equal(st.byScenario.find((x) => x.id === "agirlik")?.n, 1);
  });

  it("yönetici ve şoför tatbikatları birlikte KPI ve puanları günceller, aktif şoför yalnızca şoförleri sayar", () => {
    const users = [mkUser("mgr", "manager"), mkUser("drv", "driver")];
    const sessions = [
      mkSession("s1", "mgr", 100, "2026-01-30T10:00:00.000Z"),
      mkSession("s2", "drv", 40, "2026-01-29T10:00:00.000Z"),
    ];
    const st = companyStats(users, sessions, SCENARIOS, now);
    assert.equal(st.kpi.drivers, 1);
    assert.equal(st.kpi.activeDrivers, 1);
    assert.equal(st.kpi.sessions30, 2);
    assert.equal(st.kpi.avg30, 70);
    assert.equal(st.kpi.rejectRate30, 50);
    assert.equal(st.byScenario.find((x) => x.id === "agirlik")?.n, 2);
  });
});
