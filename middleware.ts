import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifySession } from "./lib/session-token";

const PUBLIC_API = ["/api/auth/", "/api/health", "/api/dev/"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_API.some((p) => pathname.startsWith(p))) return NextResponse.next();
  const user = await verifySession(req.cookies.get(COOKIE)?.value);
  if (!user) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Giriş gerekli" }, { status: 401 });
    const url = req.nextUrl.clone(); url.pathname = "/"; url.search = ""; return NextResponse.redirect(url);
  }
  if (pathname.startsWith("/panel") && user.role !== "manager") {
    const url = req.nextUrl.clone(); url.pathname = "/sim"; return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/sim/:path*", "/evrak-kontrol/:path*", "/panel/:path*", "/api/:path*"] };
