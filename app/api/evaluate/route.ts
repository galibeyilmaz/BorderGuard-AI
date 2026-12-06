import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { repo } from "@/lib/db";
import { findScenario } from "@/lib/catalog";
import { type Mode } from "@/lib/scenarios";
import { evaluate, qaPairs, type Turn } from "@/lib/llm";
import { bad, body } from "@/lib/http";
import { allow } from "@/lib/ratelimit";

const W: Record<Mode, [number, number, number, number]> = { driver: [0.35, 0.15, 0.3, 0.2], ops: [0.3, 0.25, 0.25, 0.2] };

export async function POST(req: Request) {
  const u = await currentUser(); if (!u) return bad("Giriş gerekli", 401);
  if (!allow("eval:" + u.id, 15, 10 * 60e3)) return bad("Çok fazla değerlendirme isteği.", 429);
  const b = await body(req);
  const s = await findScenario(u.companyId, String(b.scenarioId)); if (!s) return bad("Senaryo bulunamadı");
  const mode: Mode = b.mode === "ops" ? "ops" : "driver";
  const lang = b.lang === "en" ? "en" : "tr";
  const verdict = ["serbest", "muayene", "geri_cevirme"].includes(String(b.verdict)) ? String(b.verdict) : "bitirildi";
  const history: Turn[] = (Array.isArray(b.history) ? b.history : []).slice(-40).map((t: { who?: string; text?: unknown }) => ({ who: t.who === "officer" ? "officer" : "user", text: String(t.text ?? "").slice(0, 1200) }));
  const flags: string[] = (Array.isArray(b.flags) ? b.flags : []).map(String).slice(0, 60);
  const minutes = Math.max(0, Math.min(120, Number(b.minutes) || 0));
  const delayHours = Math.max(0, Math.min(500, Number(b.delayHours) || 0));
  const tension = Math.max(0, Math.min(100, typeof b.tension === "number" && Number.isFinite(b.tension) ? b.tension : 50));
  const turns = history.filter((t) => t.who === "user").length;
  // Cevapsız çağrı cevap anahtarını (issues.fields) sızdırmasın.
  if (turns === 0) return bad("Değerlendirme için en az bir cevap verin.");

  const found = s.issues.map((i) => i.fields.some((f) => flags.includes(f)));
  const all = new Set(s.issues.flatMap((i) => i.fields));
  const falseFlags = flags.filter((f) => !all.has(f)).length;
  const flagScore = Math.max(0, Math.round((found.filter(Boolean).length / s.issues.length) * 100 - falseFlags * 10));
  const sure = Math.max(0, Math.min(100, Math.round(100 - Math.max(0, minutes - 3) * 10)));

  const e = await evaluate(s, mode, history, flags, verdict, tension);
  const evrak = Math.round((flagScore + e.evrak) / 2);
  const w = W[mode];
  const total = Math.round(e.ikna * w[0] + evrak * w[1] + e.mevzuat * w[2] + sure * w[3]);
  const issues = s.issues.map((i, k) => ({ title: i.title, explain: i.explain, found: found[k] }));

  await repo().insertSession({
    companyId: u.companyId, userId: u.id, scenarioId: s.id, mode, lang, verdict, total, ikna: e.ikna, evrak, mevzuat: e.mevzuat, sure,
    minutes: Math.round(minutes * 10) / 10, turns, delayHours, feedback: { guclu: e.guclu, gelistir: e.gelistir, ideal: e.ideal, issues }, transcript: history,
  });
  const saved = true;
  // Tatbikat bittiği için cevaplar artık gösterilebilir.
  const reveal = s.issues.map((i, k) => ({ ...issues[k], fields: i.fields }));
  return NextResponse.json({ total, ikna: e.ikna, evrak, mevzuat: e.mevzuat, sure, weights: w, flagScore, falseFlags, issues: reveal, guclu: e.guclu, gelistir: e.gelistir, ideal: e.ideal, qa: qaPairs(history).map((p, i) => ({ ...p, ideal: e.ideals[i] ?? "" })), saved });
}
