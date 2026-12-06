import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { repo } from "@/lib/db";
import { companyStats } from "@/lib/stats";
import { scenariosFor } from "@/lib/catalog";
import Nav from "../components/Nav";
import AddDriver from "./AddDriver";

export const dynamic = "force-dynamic";
const VERDICT: Record<string, [string, string]> = { serbest: ["Geçti", "g"], muayene: ["Muayene", "y"], geri_cevirme: ["Geri çevrildi", "r"], bitirildi: ["Yarıda bıraktı", "y"] };
const CHECK_STATUS: Record<string, [string, string]> = { ok: ["Hazır", "g"], warn: ["Uyarı", "y"], fail: ["Çelişki var", "r"] };
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
const delta = (a: number | null, b: number | null, invert = false) => {
  if (a == null || b == null) return null;
  const d = a - b; if (!d) return <i>önceki 30 güne göre değişmedi</i>;
  const good = invert ? d < 0 : d > 0;
  return <i className={good ? "up" : "down"}>{d > 0 ? "▲" : "▼"} {Math.abs(d)} önceki 30 güne göre</i>;
};

export default async function Panel() {
  const u = await currentUser();
  if (!u) redirect("/");
  if (u.role !== "manager") redirect("/sim");
  const r = repo();
  const [company, users, sessions, scs, checks] = await Promise.all([
    r.getCompanyName(u.companyId),
    r.listUsers(u.companyId),
    r.listSessionSummaries(u.companyId),
    scenariosFor(u.companyId),
    r.listDocChecks(u.companyId, { limit: 15 }),
  ]);
  const st = companyStats(users, sessions, scs);
  const failedChecks = checks.filter((c) => c.status === "fail").length;
  const names = new Map(users.map((x) => [x.id, x.name]));
  const weakDim = [...st.dims].filter((d) => d.avg != null).sort((a, b) => a.avg! - b.avg!)[0];
  const risky = st.table.filter((d) => d.avg != null && d.avg < 50);
  const maxW = Math.max(1, ...st.weeks.map((w) => w.n));

  return (
    <>
      <Nav name={u.name} role={u.role} company={company} />
      <main>
        <section className="band">
          <div className="wrap">
            <h1 className="pt">{weakDim ? <>Filonun en zayıf alanı: <span className="hl">{weakDim.label.toLowerCase()}</span></> : "Filo paneli"}</h1>
            <p className="small">{company} · son 30 gün · {r.kind === "memory" ? "DEMO modu: örnek veriler, kayıtlar kalıcı değildir" : "canlı veri"}</p>
            <div className="kpis" style={{ marginTop: 16 }}>
              <div className="kpi"><span>Ortalama tatbikat puanı</span><b>{st.kpi.avg30 ?? "—"}</b>{delta(st.kpi.avg30, st.kpi.avgPrev30)}</div>
              <div className="kpi"><span>Tamamlanan tatbikat</span><b>{st.kpi.sessions30}</b><i>{st.kpi.activeDrivers} / {st.kpi.drivers} şoför aktif</i></div>
              <div className="kpi"><span>Geri çevrilme oranı</span><b>{st.kpi.rejectRate30 == null ? "—" : "%" + st.kpi.rejectRate30}</b><i>simülasyonda aracın sınırdan döndüğü tatbikatlar</i></div>
              <div className="kpi"><span>Ort. simüle bekleme</span><b>{st.kpi.delay30 == null ? "—" : st.kpi.delay30 + " sa"}</b>{delta(st.kpi.delay30, st.kpi.delayPrev30, true)}</div>
            </div>
          </div>
        </section>

        <section className="band two" style={{ paddingTop: 0 }}>
          <div className="wrap g2">
            <div className="card">
              <h2>Haftalık ortalama puan</h2>
              <div className="weeks" role="img" aria-label="Son 8 haftanın ortalama puanları">
                {st.weeks.map((w) => (
                  <div key={w.label} className="wk">
                    <b>{w.avg ?? ""}</b>
                    <div className="col"><i style={{ height: (w.avg ?? 0) + "%", opacity: w.n ? 0.35 + 0.65 * (w.n / maxW) : 0.15 }} /></div>
                    <span>{w.label}</span>
                  </div>
                ))}
              </div>
              <p className="small">Sütun koyuluğu o haftaki tatbikat sayısını gösterir.</p>
            </div>
            <div className="card">
              <h2>Beceri alanları</h2>
              {st.dims.map((d) => (
                <div key={d.key} className="drow"><span>{d.label}</span><div className="hbar"><i style={{ width: (d.avg ?? 0) + "%", background: d === weakDim ? "var(--red)" : undefined }} /></div><b>{d.avg ?? "—"}</b></div>
              ))}
              <p className="small" style={{ marginTop: 12 }}>{risky.length ? `${risky.length} şoförün ortalaması 50'nin altında: ${risky.map((d) => d.name).join(", ")}. Sefer öncesi tekrar tatbikat önerilir.` : "Ortalaması 50'nin altında şoför yok."}</p>
            </div>
          </div>
        </section>

        <section className="band" style={{ paddingTop: 0 }}>
          <div className="wrap card">
            <div className="head"><h2>Şoförler</h2><AddDriver /></div>
            <div className="scroll"><table className="stack">
              <thead><tr><th>Şoför</th><th className="n">Tatbikat</th><th className="n">Ortalama</th><th className="n">Son puan</th><th className="n">Gelişim</th><th>En zayıf alan</th><th>Son tatbikat</th></tr></thead>
              <tbody>
                {st.table.map((d) => (
                  <tr key={d.id}>
                    <td data-l="Şoför"><Link href={`/panel/driver/${d.id}`}>{d.name}</Link></td>
                    <td className="n" data-l="Tatbikat">{d.n}</td>
                    <td className="n" data-l="Ortalama">{d.avg == null ? "—" : <span className={"pill " + (d.avg < 50 ? "r" : d.avg < 70 ? "y" : "g")}>{d.avg}</span>}</td>
                    <td className="n" data-l="Son puan">{d.last ?? "—"}</td>
                    <td className="n" data-l="Gelişim">{d.trend == null ? "—" : <span className={d.trend >= 0 ? "up" : "down"}>{d.trend >= 0 ? "+" : ""}{d.trend}</span>}</td>
                    <td data-l="En zayıf alan">{d.weakest ?? "—"}</td>
                    <td data-l="Son tatbikat">{d.lastAt ? fmtDate(d.lastAt) : "Henüz yok"}</td>
                  </tr>
                ))}
                {!st.table.length && <tr><td colSpan={7}>Henüz şoför eklemediniz. Sağ üstteki düğmeyle ilk şoförünüzü ekleyin.</td></tr>}
              </tbody>
            </table></div>
          </div>
        </section>

        <section className="band" style={{ paddingTop: 0 }}>
          <div className="wrap card">
            <div className="head">
              <div>
                <h2>Son evrak kontrolleri</h2>
                <p className="small">{checks.length ? `${checks.length} son kontrol${failedChecks ? ` · ${failedChecks} kontrolde kritik çelişki var` : " · kritik çelişki yok"}` : "Henüz evrak kontrolü yapılmadı."}</p>
              </div>
              <Link href="/evrak-kontrol">Evrak kontrol ekranı →</Link>
            </div>
            {checks.length > 0 && (
              <div className="chkList">
                {checks.map((c) => {
                  const [lbl, cls] = CHECK_STATUS[c.status] ?? [c.status, "y"];
                  const issues = c.findings.filter((f) => f.severity !== "ok");
                  return (
                    <details key={c.id} className="chk">
                      <summary>
                        <span className={"pill " + cls}>{lbl}</span>
                        <span>
                          <Link href={`/panel/driver/${c.userId}`}>{names.get(c.userId) ?? "Kullanıcı"}</Link>
                          {" · "}{c.docCount} belge · {c.errorCount} çelişki, {c.warnCount} uyarı
                        </span>
                        <span className="small">{fmtDate(c.createdAt)}</span>
                      </summary>
                      <div className="chkBody">
                        <p className="small" style={{ margin: "0 0 8px" }}>{c.summary}</p>
                        {issues.length > 0 ? (
                          <div className="chkFindings">
                            {issues.map((f) => (
                              <div key={f.id} className={"chkF " + (f.severity === "error" ? "r" : "y")}>
                                <b>{f.title}</b>
                                <p className="small" style={{ margin: "2px 0 4px" }}>{f.detail}</p>
                                {f.docs.length > 0 && (
                                  <div className="chkPairs">
                                    {f.docs.map((d, i) => (
                                      <span key={d.docId + "-" + i} className="mono">{d.label}: <b>{d.value}</b></span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="small">Tüm tekil ve çapraz kontroller uyumlu geçti.</p>
                        )}
                      </div>
                    </details>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="band two" style={{ paddingTop: 0 }}>
          <div className="wrap g2">
            <div className="card">
              <div className="head"><h2>Senaryolara göre</h2><Link href="/panel/senaryolar">Senaryoları düzenle →</Link></div>
              <div className="scroll"><table>
                <thead><tr><th>Senaryo</th><th className="n">Tatbikat</th><th className="n">Ort. puan</th><th className="n">Geri çevrilme</th></tr></thead>
                <tbody>{st.byScenario.map((x) => <tr key={x.id}><td>{x.name}{!x.builtin && <span className="pill y" style={{ marginLeft: 6 }}>Şirketinize özel</span>}<br /><span className="small">{x.tag}</span></td><td className="n">{x.n}</td><td className="n">{x.avg ?? "—"}</td><td className="n">{x.reject == null ? "—" : "%" + x.reject}</td></tr>)}</tbody>
              </table></div>
            </div>
            <div className="card">
              <h2>Son tatbikatlar</h2>
              <div className="scroll"><table>
                <thead><tr><th>Şoför</th><th>Senaryo</th><th>Sonuç</th><th className="n">Puan</th></tr></thead>
                <tbody>{sessions.slice(0, 8).map((x) => { const v = VERDICT[x.verdict] ?? [x.verdict, "y"]; return <tr key={x.id}><td><Link href={`/panel/driver/${x.userId}`}>{names.get(x.userId)}</Link><br /><span className="small">{fmtDate(x.createdAt)}</span></td><td>{scs.find((s) => s.id === x.scenarioId)?.name ?? "Silinmiş senaryo"}</td><td><span className={"pill " + v[1]}>{v[0]}</span></td><td className="n">{x.total}</td></tr>; })}</tbody>
              </table></div>
            </div>
          </div>
        </section>
      </main>
      <style>{`
.pt{font-size:clamp(30px,4.4vw,46px);font-weight:700}
.hl{background:linear-gradient(transparent 62%,rgba(242,194,0,.55) 62%)}
.card{border:1px solid var(--line);border-radius:14px;padding:18px;background:var(--card)}
.card h2{font-size:24px;font-weight:600;margin-bottom:10px}
.g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:18px}
.weeks{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:6px;height:220px;align-items:end;margin:6px 0 8px}
.wk{display:flex;flex-direction:column;align-items:center;gap:4px;height:100%}
.wk b{font-size:14px;font-variant-numeric:tabular-nums;height:18px}
.wk .col{flex:1;width:100%;display:flex;align-items:flex-end;background:var(--paper);border-radius:6px 6px 0 0}
.wk .col i{display:block;width:100%;background:var(--blue);border-radius:6px 6px 0 0}
.wk span{font-size:12px;color:var(--mut);white-space:nowrap}
.drow{display:grid;grid-template-columns:minmax(0,11em) minmax(0,1fr) 2.5em;gap:10px;align-items:center;margin:10px 0}
.drow b{text-align:right;font-variant-numeric:tabular-nums}
.head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px}
.chkList{display:grid;gap:8px;margin-top:8px}
.chk{border:1px solid var(--line);border-radius:10px;background:var(--paper)}
.chk summary{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:8px 12px;align-items:center;padding:10px 12px;cursor:pointer;min-height:44px}
.chkBody{padding:0 12px 12px}
.chkFindings{display:grid;gap:8px}
.chkF{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--line);border-radius:8px;padding:8px 10px}
.chkF.r{border-left-color:var(--red)}.chkF.y{border-left-color:var(--yel)}
.chkPairs{display:flex;flex-wrap:wrap;gap:6px;font-size:13px}
.chkPairs span{background:var(--paper);border:1px solid var(--line);border-radius:6px;padding:3px 8px}
@media(max-width:520px){.wk span{font-size:10px}.weeks{gap:3px}.chk summary{grid-template-columns:auto minmax(0,1fr)}}
`}</style>
    </>
  );
}
