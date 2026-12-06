import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { repo } from "@/lib/db";
import { findScenario } from "@/lib/catalog";
import { officerTurn } from "@/lib/llm";
import { bad, body, str } from "@/lib/http";
import { allow } from "@/lib/ratelimit";

const MAX_TURNS = 8;

export async function POST(req: Request) {
  const u = await currentUser(); if (!u) return bad("Giriş gerekli", 401);
  if (!allow("llm:" + u.id, 40, 10 * 60e3)) return bad("Çok hızlı istek gönderiliyor, biraz bekleyin.", 429);
  const b = await body(req);
  const runId = str(b.runId, 64);
  const text = str(b.text, 1200);
  if (!runId) return bad("Tatbikat oturumu gerekli.");
  if (!text) return bad("Cevap boş olamaz.");

  const r = repo();
  const run = await r.getSimRun(runId, u.id);
  if (!run) return bad("Tatbikat oturumu bulunamadı.", 404);
  if (run.finishedAt || run.verdict !== "devam" || run.turns >= MAX_TURNS) return bad("Bu tatbikat sona erdi.");

  const s = await findScenario(u.companyId, run.scenarioId);
  if (!s) return bad("Senaryo bulunamadı", 404);

  const history = [...run.history, { who: "user" as const, text }].slice(-24);
  const reply = await officerTurn(s, run.mode, run.lang, history, run.tension);
  const nextHistory = [...run.history, { who: "user" as const, text }, { who: "officer" as const, text: reply.say }].slice(-40);
  const saved = await r.updateSimRun(run.id, u.id, {
    tension: reply.tension,
    delayHours: Math.min(500, run.delayHours + reply.delay_hours),
    verdict: reply.verdict,
    turns: run.turns + 1,
    history: nextHistory,
  });
  if (!saved) return bad("Bu tatbikat sona erdi.", 409);
  return NextResponse.json(reply);
}
