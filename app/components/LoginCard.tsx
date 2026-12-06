"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiJson } from "@/lib/client-fetch";

export default function LoginCard({ demo, signup }: { demo: boolean; signup: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<"login" | "signup">("login");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const go = async (url: string, data: Record<string, string>) => {
    setBusy(true); setErr("");
    try {
      const res = await apiJson<{ role?: string }>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (!res.ok) { setErr(res.error); return; }
      router.push(res.data.role === "manager" ? "/panel" : "/sim"); router.refresh();
    } finally { setBusy(false); }
  };
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    go(tab === "login" ? "/api/auth/login" : "/api/auth/signup", f);
  };

  return (
    <div className="lc">
      {demo && (
        <div className="demo">
          <h2>Canlı demoyu deneyin</h2>
          <p className="small">Kayıt gerekmez; örnek şirket verisiyle açılır.</p>
          <div className="row">
            <button className="go" disabled={busy} onClick={() => go("/api/auth/demo", { role: "driver" })}>Şoför olarak dene</button>
            <button className="ghost" disabled={busy} onClick={() => go("/api/auth/demo", { role: "manager" })}>Filo yöneticisi olarak dene</button>
          </div>
        </div>
      )}
      <div className="tabs2" role="tablist">
        <button role="tab" aria-selected={tab === "login"} onClick={() => setTab("login")}>Giriş yap</button>
        {signup && <button role="tab" aria-selected={tab === "signup"} onClick={() => setTab("signup")}>Şirket hesabı aç</button>}
      </div>
      <form onSubmit={submit} className="frm">
        {tab === "signup" && (<>
          <label className="field">Şirket adı<input name="company" required autoComplete="organization" /></label>
          <label className="field">Ad soyad<input name="name" required autoComplete="name" /></label>
        </>)}
        <label className="field">E-posta<input name="email" type="email" required autoComplete="email" /></label>
        <label className="field">Şifre<input name="password" type="password" required minLength={tab === "signup" ? 8 : 1} autoComplete={tab === "login" ? "current-password" : "new-password"} /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="go" disabled={busy}>{tab === "login" ? "Giriş yap" : "Hesabı oluştur"}</button>
      </form>
      <style>{`
.lc{border:1px solid var(--line);border-radius:14px;padding:20px;background:var(--card);display:grid;gap:16px}
.demo{background:var(--paper);border:1px dashed var(--line);border-radius:10px;padding:14px}
.demo h2{font-size:24px;font-weight:600}
.row{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.row .ghost{border-color:var(--line)}
.tabs2{display:flex;gap:4px;border-bottom:1px solid var(--line)}
.tabs2 button{background:none;border:0;border-bottom:3px solid transparent;padding:10px 12px;min-height:44px;font-weight:500}
.tabs2 button[aria-selected=true]{border-color:var(--ink);font-weight:600}
.frm{display:grid;gap:12px}
`}</style>
    </div>
  );
}
