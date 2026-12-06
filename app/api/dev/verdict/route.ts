import { NextResponse } from "next/server";
import { flag } from "@/lib/auth";
import { repo } from "@/lib/db";
import { bad, body, clientIp, str } from "@/lib/http";
import { allow } from "@/lib/ratelimit";

// shortcut: geliştirici paneli girişsiz açık (DEV_PANEL=off ile kapanır); canlı müşteri verisi gelmeden önce yetki ekleyin.
export async function POST(req: Request) {
  if (!flag("DEV_PANEL")) return bad("Geliştirici paneli kapalı.", 404);
  if (!allow("dev-verdict:" + clientIp(req), 120, 10 * 60e3)) return bad("Çok fazla istek.", 429);
  const b = await body(req);
  const id = str(b.id, 64), verdict = b.verdict;
  if (!id || (verdict !== "a" && verdict !== "b" && verdict !== "tie")) return bad("Geçersiz istek.");
  if (!(await repo().setModelRunVerdict(id, verdict))) return bad("Kayıt bulunamadı.", 404);
  return NextResponse.json({ ok: true });
}
