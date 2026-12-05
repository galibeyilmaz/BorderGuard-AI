import "server-only";
import { cookies } from "next/headers";
import { COOKIE, signSession, verifySession, type SessionUser } from "./session-token";
import type { UserRow } from "./db";

export type { SessionUser };

export async function currentUser(): Promise<SessionUser | null> {
  const c = await cookies();
  return verifySession(c.get(COOKIE)?.value);
}

export async function startSession(u: UserRow) {
  const token = await signSession({ id: u.id, companyId: u.companyId, role: u.role, name: u.name, email: u.email });
  const c = await cookies();
  c.set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 7 });
}

export async function endSession() {
  const c = await cookies();
  c.delete(COOKIE);
}

export function flag(name: string, def = "on"): boolean {
  return (process.env[name] ?? def).toLowerCase() !== "off" && (process.env[name] ?? def).toLowerCase() !== "false";
}
