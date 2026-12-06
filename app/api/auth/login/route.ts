import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { repo } from "@/lib/db";
import { startSession } from "@/lib/auth";
import { bad, body, clientIp, str } from "@/lib/http";
import { allow } from "@/lib/ratelimit";

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!allow("login-ip:" + ip, 25, 10 * 60e3)) return bad("Çok fazla deneme. Birkaç dakika sonra tekrar deneyin.", 429);
  const b = await body(req);
  const email = str(b.email).toLowerCase(), password = str(b.password, 200);
  // Hesap başına gevşek üst sınır: IP değiştirerek (veya sahte x-real-ip ile) tahmin dağıtmayı engeller.
  if (!allow("login:" + email, 50, 60 * 60e3)) return bad("Çok fazla deneme. Birkaç dakika sonra tekrar deneyin.", 429);
  if (!allow("login:" + ip + ":" + email, 10, 10 * 60e3)) return bad("Çok fazla deneme. Birkaç dakika sonra tekrar deneyin.", 429);
  const u = email ? await repo().getUserByEmail(email) : null;
  if (!u || !(await bcrypt.compare(password, u.passwordHash))) return bad("E-posta veya şifre hatalı.", 401);
  await startSession(u);
  return NextResponse.json({ ok: true, role: u.role });
}
