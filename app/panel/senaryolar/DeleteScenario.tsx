"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function DeleteScenario({ id, name }: { id: string; name: string }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  if (!ask) return <button className="ghost sm" onClick={() => setAsk(true)}>Sil</button>;
  return (
    <span className="acts" role="group" aria-label={`${name} silinsin mi?`}>
      <button className="ghost sm" style={{ color: "var(--red)", borderColor: "var(--red)" }} disabled={busy}
        onClick={async () => { setBusy(true); await fetch(`/api/scenarios?id=${encodeURIComponent(id)}`, { method: "DELETE" }); router.refresh(); }}>
        Evet, sil
      </button>
      <button className="ghost sm" onClick={() => setAsk(false)}>Vazgeç</button>
    </span>
  );
}
