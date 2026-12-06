"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export default function Nav({ name, role, company }: { name: string; role: "manager" | "driver"; company: string }) {
  const path = usePathname();
  const router = useRouter();
  const logout = async () => { await fetch("/api/auth/logout", { method: "POST" }); router.push("/"); router.refresh(); };
  return (
    <header className="nav">
      <b>BorderGuard <span>AI</span></b>
      <nav aria-label="Ana menü">
        <Link href="/sim" aria-current={path.startsWith("/sim") ? "page" : undefined}>Tatbikat</Link>
        <Link href="/evrak-kontrol" aria-current={path.startsWith("/evrak-kontrol") ? "page" : undefined}>Evrak kontrol</Link>
        {role === "manager" && <Link href="/panel" aria-current={path === "/panel" || path.startsWith("/panel/driver") ? "page" : undefined}>Filo paneli</Link>}
        {role === "manager" && <Link href="/panel/senaryolar" aria-current={path.startsWith("/panel/senaryolar") ? "page" : undefined}>Senaryolar</Link>}
        <span className="who">{name} · {company}</span>
        <button onClick={logout}>Çıkış</button>
      </nav>
    </header>
  );
}
