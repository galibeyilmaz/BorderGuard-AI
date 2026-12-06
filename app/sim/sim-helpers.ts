import type { Phase } from "../components/Avatar";

export function canFinishDrill(s: { live: boolean; turns: number; phase: Phase }): boolean {
  return s.live && s.turns > 0 && s.phase !== "connecting" && s.phase !== "thinking";
}

export function scenarioName(scenarios: { id: string; name: string }[], id: string): string {
  return scenarios.find((x) => x.id === id)?.name ?? "Silinmiş senaryo";
}
