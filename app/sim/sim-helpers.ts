import type { Phase } from "../components/Avatar";

export function canFinishDrill(s: { live: boolean; turns: number; phase: Phase }): boolean {
  return s.live && s.turns > 0 && s.phase !== "connecting" && s.phase !== "thinking";
}

export function finishDrillAction(s: { live: boolean; turns: number; phase: Phase }): "disabled" | "need_answer" | "finish" {
  if (!s.live || s.phase === "connecting" || s.phase === "thinking") return "disabled";
  return s.turns > 0 ? "finish" : "need_answer";
}

const KB_ERRORS = new Set(["not-allowed", "service-not-allowed", "audio-capture", "network"]);
export function shouldEnableKeyboardFallback(err: string): boolean {
  return KB_ERRORS.has(err);
}

export function scenarioName(scenarios: { id: string; name: string }[], id: string): string {
  return scenarios.find((x) => x.id === id)?.name ?? "Silinmiş senaryo";
}
