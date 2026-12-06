"use client";
import { useState } from "react";
import { apiJson } from "@/lib/client-fetch";

const OPTS = [["a", "Birincil daha iyi"], ["b", "Glimmer daha iyi"], ["tie", "Eşit"]] as const;

export default function Verdict({ id, initial }: { id: string; initial: "a" | "b" | "tie" | null }) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState("");
  const pick = async (next: "a" | "b" | "tie") => {
    const prev = v;
    setV(next); setErr("");
    const res = await apiJson("/api/dev/verdict", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, verdict: next }) });
    if (!res.ok) { setV(prev); setErr(res.error); }
  };
  return (
    <span className="verdict" role="group" aria-label="Hangi çıktı daha iyi?">
      {OPTS.map(([k, label]) => (
        <button key={k} type="button" className={v === k ? "go" : "ghost"} aria-pressed={v === k} onClick={() => pick(k)}>{label}</button>
      ))}
      {err && <i className="err" role="alert">{err}</i>}
    </span>
  );
}
