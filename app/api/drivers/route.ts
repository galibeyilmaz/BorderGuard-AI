import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { currentUser } from "@/lib/auth";
import { isDuplicateEmailError, repo } from "@/lib/db";
import { bad, body, isEmail, str } from "@/lib/http";

export async function POST(req: Request) {
  const u = await currentUser(); if (!u || u.role !== "manager") return bad("Yalnızca filo yöneticisi şoför ekleyebilir.", 403);
  const b = await body(req);
  const name = str(b.name, 120), email = str(b.email).toLowerCase(), password = str(b.password, 200);
  if (!name) return bad("Ad soyad gerekli.");
  if (!isEmail(email)) return bad("Geçerli bir e-posta girin.");
  if (password.length < 8) return bad("Geçici şifre en az 8 karakter olmalı.");
  const r = repo();
  if (await r.getUserByEmail(email)) return bad("Bu e-posta zaten kayıtlı.", 409);
  try {
    const d = await r.createUser({ companyId: u.companyId, name, email, passwordHash: await bcrypt.hash(password, 10), role: "driver" });
    return NextResponse.json({ ok: true, id: d.id });
  } catch (e) {
    if (isDuplicateEmailError(e)) return bad("Bu e-posta zaten kayıtlı.", 409);
    throw e;
  }
}
