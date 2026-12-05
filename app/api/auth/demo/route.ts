import { NextResponse } from "next/server";
import { repo, DEMO } from "@/lib/db";
import { startSession, flag } from "@/lib/auth";
import { bad, body } from "@/lib/http";

export async function POST(req: Request) {
  if (!flag("DEMO_LOGIN")) return bad("Demo girişi kapalı.", 403);
  const b = await body(req);
  const u = await repo().getUserByEmail(b.role === "manager" ? DEMO.managerEmail : DEMO.driverEmail);
  if (!u) return bad("Demo hesapları bulunamadı. Veritabanında `npm run db:setup` çalıştırın.", 404);
  await startSession(u);
  return NextResponse.json({ ok: true, role: u.role });
}
