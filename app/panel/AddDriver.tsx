"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiJson } from "@/lib/client-fetch";

export default function AddDriver() {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setBusy(true); setErr(""); setOk("");
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      const res = await apiJson("/api/drivers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }, fetch, "Eklenemedi.");
      if (!res.ok) { setErr(res.error); return; }
      setOk(`${data.name} eklendi. Giriş bilgilerini şoförle paylaşın: ${data.email} / girdiğiniz geçici şifre.`);
      form.reset(); router.refresh();
    } finally { setBusy(false); }
  };
  return (
    <div className="ad">
      <button className="go" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Kapat" : "Şoför ekle"}</button>
      {open && (
        <form onSubmit={submit} className="adf">
          <label className="field">Ad soyad<input name="name" required /></label>
          <label className="field">E-posta<input name="email" type="email" required /></label>
          <label className="field">Geçici şifre<input name="password" type="text" minLength={8} required placeholder="en az 8 karakter" /></label>
          <button className="go" disabled={busy}>Ekle</button>
          {err && <p className="err" role="alert">{err}</p>}
        </form>
      )}
      {ok && <p className="small" role="status" style={{ color: "var(--ok)" }}>{ok}</p>}
      <style>{`.ad{display:grid;gap:8px;justify-items:end;width:min(100%,640px)}.adf{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:10px;align-items:end;width:100%}.adf .err{grid-column:1/-1}`}</style>
    </div>
  );
}
