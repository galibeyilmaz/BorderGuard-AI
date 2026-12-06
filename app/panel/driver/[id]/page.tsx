import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { repo } from "@/lib/db";
import { DIMS, weakest } from "@/lib/stats";
import { scenariosFor } from "@/lib/catalog";
import Nav from "../../../components/Nav";

export const dynamic = "force-dynamic";
const VERDICT: Record<string, string> = { serbest: "Geçti", muayene: "Muayene", geri_cevirme: "Geri çevrildi", bitirildi: "Yarıda bıraktı" };
const CHECK_STATUS: Record<string, [string, string]> = { ok: ["Hazır", "g"], warn: ["Uyarı", "y"], fail: ["Çelişki var", "r"] };

export default async function DriverPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await currentUser();
  if (!u) redirect("/");
  if (u.role !== "manager") redirect("/sim");
  const r = repo();
  const d = await r.getUserById(id);
  if (!d || d.companyId !== u.companyId) notFound();
  const [company, ss, scs, checks] = await Promise.all([
    r.getCompanyName(u.companyId),
    r.listSessions(u.companyId, id),
    scenariosFor(u.companyId),
    r.listDocChecks(u.companyId, { userId: id, limit: 15 }),
  ]);
  const avg = (k: (typeof DIMS)[number][0]) => (ss.length ? Math.round(ss.reduce((a, s) => a + s[k], 0) / ss.length) : null);
  const w = weakest(ss.slice(0, 5));
  return (
    <>
      <Nav name={u.name} role={u.role} company={company} />
      <main className="band">
        <div className="wrap">
          <p><Link href="/panel">← Filo paneli</Link></p>
          <h1 className="pt">{d.name}</h1>
          <p className="small">{d.email} · {ss.length} tatbikat{w ? ` · son 5 tatbikatta en zayıf alan: ${w.toLowerCase()}` : ""}</p>
          <div className="kpis" style={{ margin: "16px 0 24px" }}>
            {DIMS.map(([k, l]) => <div className="kpi" key={k}><span>{l}</span><b>{avg(k) ?? "—"}</b></div>)}
          </div>
          <h2 style={{ fontSize: 26, fontWeight: 600, marginBottom: 8 }}>Tatbikat geçmişi</h2>
          {!ss.length && <p>Bu şoför henüz tatbikat yapmadı.</p>}
          <div className="list">
            {ss.map((s) => (
              <details key={s.id} className="sess">
                <summary>
                  <b className="sc2">{s.total}</b>
                  <span>{scs.find((x) => x.id === s.scenarioId)?.name ?? "Silinmiş senaryo"} · {s.mode === "ops" ? "Operasyon" : "Şoför"} modu · {s.lang === "en" ? "İngilizce" : "Türkçe"}</span>
                  <span className="small">{VERDICT[s.verdict] ?? s.verdict} · {new Date(s.createdAt).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" })}</span>
                </summary>
                <div className="body">
                  <p className="small">İkna {s.ikna} · Evrak {s.evrak} · Mevzuat {s.mevzuat} · Süre {s.sure} · {s.turns} tur · {s.minutes} dk · simüle bekleme {s.delayHours} saat</p>
                  {s.feedback?.gelistir?.length ? <><b>Geliştirilecekler</b><ul>{s.feedback.gelistir.map((x) => <li key={x}>{x}</li>)}</ul></> : null}
                  {s.feedback?.guclu?.length ? <><b>Güçlü yönler</b><ul>{s.feedback.guclu.map((x) => <li key={x}>{x}</li>)}</ul></> : null}
                  {s.transcript?.length ? <><b>Konuşma</b><div className="tr">{s.transcript.map((t, i) => <p key={i}><span className="small">{t.who === "officer" ? "Memur" : "Şoför"}:</span> {t.text}</p>)}</div></> : null}
                </div>
              </details>
            ))}
          </div>

          <h2 style={{ fontSize: 26, fontWeight: 600, margin: "28px 0 8px" }}>Evrak kontrolleri ({checks.length})</h2>
          {!checks.length && <p className="small">Bu şoför henüz evrak kontrolü yüklemedi.</p>}
          <div className="list">
            {checks.map((c) => {
              const [lbl, cls] = CHECK_STATUS[c.status] ?? [c.status, "y"];
              const issues = c.findings.filter((f) => f.severity !== "ok");
              return (
                <details key={c.id} className="sess">
                  <summary>
                    <span className={"pill " + cls}>{lbl}</span>
                    <span>{c.docCount} belge · {c.errorCount} çelişki, {c.warnCount} uyarı</span>
                    <span className="small">{new Date(c.createdAt).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" })}</span>
                  </summary>
                  <div className="body">
                    <p className="small" style={{ marginTop: 0 }}>{c.summary}</p>
                    {issues.length > 0 ? (
                      <div className="list">
                        {issues.map((f) => (
                          <div key={f.id} className="tr">
                            <b>{f.title}</b>
                            <p className="small">{f.detail}</p>
                            {f.docs.length > 0 && (
                              <p className="mono small">{f.docs.map((d) => `${d.label}: ${d.value}`).join("  ↔  ")}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="small">Tüm kontroller uyumlu geçti.</p>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        </div>
      </main>
      <style>{`
.pt{font-size:clamp(30px,4.4vw,46px);font-weight:700}
.list{display:grid;gap:8px}
.sess{border:1px solid var(--line);border-radius:10px;background:var(--card)}
.sess summary{display:grid;grid-template-columns:3em minmax(0,1fr) auto;gap:4px 12px;align-items:center;padding:12px 14px;cursor:pointer;min-height:44px}
.sc2{font-family:var(--f-head);font-size:28px;font-weight:600;color:var(--blue)}
.sess .body{padding:0 14px 14px 14px}
.tr{background:var(--paper);border-radius:8px;padding:8px 12px;max-height:320px;overflow-y:auto}.tr p{margin:6px 0}
@media(max-width:600px){.sess summary{grid-template-columns:3em minmax(0,1fr)}.sess summary .small{grid-column:2}}
`}</style>
    </>
  );
}
