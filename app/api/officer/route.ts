import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { findScenario } from "@/lib/catalog";
import { type Lang, type Mode } from "@/lib/scenarios";
import { officerTurn, type Turn } from "@/lib/llm";
import { bad, body } from "@/lib/http";
import { allow } from "@/lib/ratelimit";

export async function POST(req: Request) {
  const u = await currentUser(); if (!u) return bad("Giriş gerekli", 401);
  if (!allow("llm:" + u.id, 40, 10 * 60e3)) return bad("Çok hızlı istek gönderiliyor, biraz bekleyin.", 429);
  const b = await body(req);
  const s = await findScenario(u.companyId, String(b.scenarioId)); if (!s) return bad("Senaryo bulunamadı");
  const mode: Mode = b.mode === "ops" ? "ops" : "driver";
  const lang: Lang = b.lang === "en" ? "en" : "tr";
  const history: Turn[] = (Array.isArray(b.history) ? b.history : []).slice(-24).map((t: { who?: string; text?: unknown }) => ({ who: t.who === "officer" ? "officer" : "user", text: String(t.text ?? "").slice(0, 1200) }));
  const tension = Math.max(0, Math.min(100, typeof b.tension === "number" && Number.isFinite(b.tension) ? b.tension : 55));
  return NextResponse.json(await officerTurn(s, mode, lang, history, tension));
}
