// Edge (middleware) ve Node ortamında ortak kullanılan JWT yardımcıları.
import { SignJWT, jwtVerify } from "jose";

export const COOKIE = "bg_session";
export type SessionUser = { id: string; companyId: string; role: "manager" | "driver"; name: string; email: string };

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s && process.env.NODE_ENV === "production" && process.env.VERCEL) throw new Error("AUTH_SECRET tanımlı değil");
  return new TextEncoder().encode(s || "yalnizca-gelistirme-icin-guvensiz-anahtar-degistirin");
}

export async function signSession(u: SessionUser): Promise<string> {
  return new SignJWT({ ...u }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("7d").sign(secret());
}

export async function verifySession(token?: string): Promise<SessionUser | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const p = payload as Record<string, unknown>;
    if (typeof p.id !== "string" || typeof p.companyId !== "string") return null;
    return { id: p.id, companyId: p.companyId, role: p.role === "manager" ? "manager" : "driver", name: String(p.name ?? ""), email: String(p.email ?? "") };
  } catch {
    return null;
  }
}
