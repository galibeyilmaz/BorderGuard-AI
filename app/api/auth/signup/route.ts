import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { isDuplicateEmailError, repo } from "@/lib/db";
import { startSession, flag } from "@/lib/auth";
import { bad, body, isEmail, str } from "@/lib/http";
import { allow } from "@/lib/ratelimit";

export async function POST(req: Request) {
  if (!flag("ALLOW_SIGNUP")) return bad("Yeni hesap açılışı kapalı.", 403);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!allow("signup:" + ip, 5, 60 * 60e3)) return bad("Çok fazla deneme.", 429);
  const b = await body(req);
  const company = str(b.company, 120), name = str(b.name, 120), email = str(b.email).toLowerCase(), password = str(b.password, 200);
  if (!company || !name) return bad("Şirket ve ad soyad gerekli.");
  if (!isEmail(email)) return bad("Geçerli bir e-posta girin.");
  if (password.length < 8) return bad("Şifre en az 8 karakter olmalı.");
  const r = repo();
  if (await r.getUserByEmail(email)) return bad("Bu e-posta zaten kayıtlı.", 409);
  try {
    const u = await r.createCompanyWithManager({ company, name, email, passwordHash: await bcrypt.hash(password, 10) });
    await startSession(u);
    return NextResponse.json({ ok: true, role: u.role });
  } catch (e) {
    if (isDuplicateEmailError(e)) return bad("Bu e-posta zaten kayıtlı.", 409);
    throw e;
  }
}
