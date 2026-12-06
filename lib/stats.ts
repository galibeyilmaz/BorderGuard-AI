import type { SessionSummary, UserRow } from "./db";
import type { Scenario } from "./scenarios";

export const DIMS = [["ikna", "İkna"], ["evrak", "Evrak tespiti"], ["mevzuat", "Mevzuat ve prosedür"], ["sure", "Kriz süresi"]] as const;
type Dim = (typeof DIMS)[number][0];

const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
const DAY = 864e5;

export function weakest(ss: SessionSummary[]): string | null {
  if (!ss.length) return null;
  let best: [string, number] | null = null;
  for (const [k, label] of DIMS) { const v = avg(ss.map((s) => s[k as Dim]))!; if (!best || v < best[1]) best = [label, v]; }
  return best![0];
}

export function companyStats(users: UserRow[], sessions: SessionSummary[], scenarios: Scenario[], now = Date.now()) {
  const drivers = users.filter((u) => u.role === "driver");
  const driverIds = new Set(drivers.map((d) => d.id));
  const in30 = sessions.filter((s) => now - Date.parse(s.createdAt) < 30 * DAY);
  const prev30 = sessions.filter((s) => { const a = now - Date.parse(s.createdAt); return a >= 30 * DAY && a < 60 * DAY; });
  const kpi = {
    drivers: drivers.length,
    activeDrivers: new Set(in30.filter((s) => driverIds.has(s.userId)).map((s) => s.userId)).size,
    sessions30: in30.length,
    avg30: avg(in30.map((s) => s.total)),
    avgPrev30: avg(prev30.map((s) => s.total)),
    rejectRate30: in30.length ? Math.round((in30.filter((s) => s.verdict === "geri_cevirme").length / in30.length) * 100) : null,
    delay30: avg(in30.map((s) => s.delayHours)),
    delayPrev30: avg(prev30.map((s) => s.delayHours)),
  };
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const end = now - (7 - i) * 7 * DAY, start = end - 7 * DAY;
    const w = sessions.filter((s) => { const t = Date.parse(s.createdAt); return t >= start && (i === 7 ? t <= end : t < end); });
    return { label: new Date(start + DAY).toLocaleDateString("tr-TR", { day: "numeric", month: "short" }), avg: avg(w.map((s) => s.total)), n: w.length };
  });
  const recent = in30.length ? in30 : sessions;
  const dims = DIMS.map(([k, label]) => ({ key: k, label, avg: avg(recent.map((s) => s[k as Dim])) }));
  const byScenario = scenarios.map((sc) => {
    const ss = sessions.filter((s) => s.scenarioId === sc.id);
    return { id: sc.id, name: sc.name, tag: sc.tag, builtin: !!sc.builtin, n: ss.length, avg: avg(ss.map((s) => s.total)), reject: ss.length ? Math.round((ss.filter((s) => s.verdict === "geri_cevirme").length / ss.length) * 100) : null };
  });
  const table = drivers.map((d) => {
    const ss = sessions.filter((s) => s.userId === d.id); // yeni → eski
    const firsts = ss.slice(-3), lasts = ss.slice(0, 3);
    return {
      id: d.id, name: d.name, email: d.email, n: ss.length, avg: avg(ss.map((s) => s.total)), last: ss[0]?.total ?? null, lastAt: ss[0]?.createdAt ?? null,
      trend: ss.length >= 4 ? (avg(lasts.map((s) => s.total))! - avg(firsts.map((s) => s.total))!) : null,
      weakest: weakest(ss.slice(0, 5)),
    };
  }).sort((a, b) => (a.avg ?? -1) - (b.avg ?? -1));
  return { kpi, weeks, dims, byScenario, table };
}
