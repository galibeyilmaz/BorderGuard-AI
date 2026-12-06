import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { repo } from "@/lib/db";
import { findScenario } from "@/lib/catalog";
import { SCORE_WEIGHTS as W } from "@/lib/demo-seed.mjs";
import { evaluate, qaPairs } from "@/lib/llm";
import { bad, body, str } from "@/lib/http";
import { allow } from "@/lib/ratelimit";

export async function POST(req: Request) {
  const u = await currentUser(); if (!u) return bad("Giriş gerekli", 401);
  if (!allow("eval:" + u.id, 15, 10 * 60e3)) return bad("Çok fazla değerlendirme isteği.", 429);
  const b = await body(req);
  const runId = str(b.runId, 64);
  if (!runId) return bad("Tatbikat oturumu gerekli.");

  const r = repo();
  const existing = await r.getSimRun(runId, u.id);
  if (!existing) return bad("Tatbikat oturumu bulunamadı.", 404);
  if (existing.finishedAt) return bad("Bu tatbikat zaten değerlendirildi.", 409);
  // Cevapsız çağrı cevap anahtarını (issues.fields) sızdırmasın.
  if (existing.turns === 0) return bad("Değerlendirme için en az bir cevap verin.");

  const s = await findScenario(u.companyId, existing.scenarioId);
  if (!s) return bad("Senaryo bulunamadı", 404);

  const run = existing;

  const flags = [...new Set((Array.isArray(b.flags) ? b.flags : []).filter((x): x is string => typeof x === "string").slice(0, 60))];
  const verdict = ["serbest", "muayene", "geri_cevirme"].includes(run.verdict) ? run.verdict : "bitirildi";
  const minutes = Math.max(0, Math.min(120, (Date.now() - Date.parse(run.startedAt)) / 60000));

  const found = s.issues.map((i) => i.fields.some((f) => flags.includes(f)));
  const all = new Set(s.issues.flatMap((i) => i.fields));
  const falseFlags = flags.filter((f) => !all.has(f)).length;
  const flagScore = Math.max(0, Math.round((found.filter(Boolean).length / s.issues.length) * 100 - falseFlags * 10));
  const sure = Math.max(0, Math.min(100, Math.round(100 - Math.max(0, minutes - 3) * 10)));

  const e = await evaluate(s, run.mode, run.history, flags, verdict, run.tension);
  const evrak = Math.round((flagScore + e.evrak) / 2);
  const w = W[run.mode];
  const total = Math.round(e.ikna * w[0] + evrak * w[1] + e.mevzuat * w[2] + sure * w[3]);
  const issues = s.issues.map((i, k) => ({ title: i.title, explain: i.explain, found: found[k] }));

  // Oturumu ancak kayıttan hemen önce kapat: LLM çağrısı sırasında hata/zaman aşımı olursa tatbikat yeniden değerlendirilebilir.
  if (!(await r.finishSimRun(run.id, u.id))) return bad("Bu tatbikat zaten değerlendirildi.", 409);
  await r.insertSession({
    companyId: u.companyId, userId: u.id, scenarioId: s.id, mode: run.mode, lang: run.lang, verdict,
    total, ikna: e.ikna, evrak, mevzuat: e.mevzuat, sure,
    minutes: Math.round(minutes * 10) / 10, turns: run.turns, delayHours: run.delayHours,
    feedback: { guclu: e.guclu, gelistir: e.gelistir, ideal: e.ideal, issues }, transcript: run.history,
  });
  // Tatbikat bittiği için cevaplar artık gösterilebilir.
  const reveal = s.issues.map((i, k) => ({ ...issues[k], fields: i.fields }));
  return NextResponse.json({
    total, ikna: e.ikna, evrak, mevzuat: e.mevzuat, sure, weights: w, falseFlags,
    issues: reveal, guclu: e.guclu, gelistir: e.gelistir, ideal: e.ideal,
    qa: qaPairs(run.history).map((p, i) => ({ ...p, ideal: e.ideals[i] ?? "" })),
  });
}
