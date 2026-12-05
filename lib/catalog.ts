import "server-only";
import { repo } from "./db";
import { SCENARIOS, type Scenario } from "./scenarios";

// Bir şirketin görebildiği tüm senaryolar: hazır kütüphane + şirketin kendi vakaları.
export async function scenariosFor(companyId: string): Promise<Scenario[]> {
  const own = await repo().listScenarios(companyId);
  return [...own, ...SCENARIOS];
}

export async function findScenario(companyId: string, id: string): Promise<Scenario | undefined> {
  const b = SCENARIOS.find((s) => s.id === id);
  if (b) return b;
  return (await repo().listScenarios(companyId)).find((s) => s.id === id);
}
