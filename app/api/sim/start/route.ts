import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { repo } from "@/lib/db";
import { findScenario } from "@/lib/catalog";
import type { Lang, Mode } from "@/lib/scenarios";
import { bad, body } from "@/lib/http";
import { allow } from "@/lib/ratelimit";

export async function POST(req: Request) {
  const u = await currentUser(); if (!u) return bad("Giriş gerekli", 401);
  if (!allow("sim-start:" + u.id, 30, 10 * 60e3)) return bad("Çok hızlı yeni tatbikat başlatılıyor, biraz bekleyin.", 429);
  const b = await body(req);
  const s = await findScenario(u.companyId, String(b.scenarioId ?? "")); if (!s) return bad("Senaryo bulunamadı");
  const mode: Mode = b.mode === "ops" ? "ops" : "driver";
  const lang: Lang = b.lang === "en" ? "en" : "tr";
  const run = await repo().createSimRun({
    companyId: u.companyId, userId: u.id, scenarioId: s.id, mode, lang, openingText: s.open[lang],
  });
  return NextResponse.json({ runId: run.id, opening: s.open[lang], tension: run.tension });
}
