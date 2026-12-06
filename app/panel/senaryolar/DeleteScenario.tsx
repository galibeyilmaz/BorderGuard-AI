"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiJson } from "@/lib/client-fetch";

export default function DeleteScenario({ id, name }: { id: string; name: string }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const router = useRouter();
  if (!ask) return <button className="ghost sm" onClick={() => { setErr(""); setAsk(true); }}>Sil</button>;
  return (
    <span className="acts" role="group" aria-label={`${name} silinsin mi?`}>
      <button className="ghost sm" style={{ color: "var(--red)", borderColor: "var(--red)" }} disabled={busy}
        onClick={async () => {
          setBusy(true); setErr("");
          try {
            const res = await apiJson(`/api/scenarios?id=${encodeURIComponent(id)}`, { method: "DELETE" }, fetch, "Silinemedi.");
            if (!res.ok) { setErr(res.error); return; }
            router.refresh();
          } finally { setBusy(false); }
        }}>
        Evet, sil
      </button>
      <button className="ghost sm" disabled={busy} onClick={() => { setErr(""); setAsk(false); }}>Vazgeç</button>
      {err && <span className="err" role="alert">{err}</span>}
    </span>
  );
}
