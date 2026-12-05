import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { currentUser } from "@/lib/auth";
import { repo } from "@/lib/db";
import { SCENARIOS } from "@/lib/scenarios";
import { normalizeScenario } from "@/lib/scenario-validate";
import { bad, body } from "@/lib/http";

// Kaydet (yeni ya da mevcut şirket senaryosu)
export async function POST(req: Request) {
  const u = await currentUser(); if (!u || u.role !== "manager") return bad("Yalnızca filo yöneticisi senaryo düzenleyebilir.", 403);
  const b = await body(req);
  const r = repo();
  let id = typeof b.id === "string" ? b.id : "";
  if (id) {
    if (SCENARIOS.some((s) => s.id === id)) return bad("Hazır senaryolar değiştirilemez; kopyalayıp düzenleyin.", 400);
    const own = await r.listScenarios(u.companyId);
    if (!own.some((s) => s.id === id)) return bad("Senaryo bulunamadı.", 404);
  } else {
    if ((await r.listScenarios(u.companyId)).length >= 50) return bad("Bir şirket en fazla 50 senaryo ekleyebilir.");
    id = "c-" + randomUUID().slice(0, 8);
  }
  const n = normalizeScenario(b, id);
  if (!n.ok) return bad(n.error);
  await r.saveScenario(u.companyId, n.sc);
  return NextResponse.json({ ok: true, id });
}

export async function DELETE(req: Request) {
  const u = await currentUser(); if (!u || u.role !== "manager") return bad("Yetkiniz yok.", 403);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const ok = await repo().deleteScenario(u.companyId, id);
  return ok ? NextResponse.json({ ok: true }) : bad("Senaryo bulunamadı.", 404);
}
