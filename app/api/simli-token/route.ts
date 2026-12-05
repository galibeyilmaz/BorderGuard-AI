import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { bad } from "@/lib/http";
import { allow } from "@/lib/ratelimit";

// Simli anahtarı sunucuda kalır; tarayıcıya yalnızca tek seferlik oturum jetonu gider.
export async function POST() {
  const u = await currentUser(); if (!u) return bad("Giriş gerekli", 401);
  const key = process.env.SIMLI_API_KEY, faceId = process.env.SIMLI_FACE_ID;
  if (!key || !faceId) return bad("Canlı avatar yapılandırılmamış", 501);
  if (!allow("simli:" + u.id, 10, 10 * 60e3)) return bad("Çok fazla avatar oturumu açıldı.", 429);
  const r = await fetch("https://api.simli.ai/compose/token", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-simli-api-key": key },
    body: JSON.stringify({ faceId, handleSilence: true, maxSessionLength: 900, maxIdleTime: 120 }),
  });
  if (!r.ok) { console.error("Simli", r.status, (await r.text()).slice(0, 300)); return bad("Avatar oturumu açılamadı", 502); }
  const j = await r.json();
  return NextResponse.json({ session_token: j.session_token });
}
