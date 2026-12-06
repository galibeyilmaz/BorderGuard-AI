import { notFound } from "next/navigation";
import { flag } from "@/lib/auth";
import { repo, type ModelRun, type ModelTask } from "@/lib/db";
import Verdict from "./Verdict";

export const dynamic = "force-dynamic";

const TASK_LABEL: Record<ModelTask, string> = {
  officer: "Simülasyon: memur cevabı",
  evaluate: "Simülasyon: değerlendirme",
  extract: "Evrak okuma (görsel/PDF)",
  summary: "Evrak kontrol özeti",
};

const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) + "%" : "—");
const pretty = (v: unknown, max = 6000) => { const t = typeof v === "string" ? v : JSON.stringify(v, null, 2); return t && t.length > max ? t.slice(0, max) + "\n…" : t ?? ""; };

function stats(runs: ModelRun[]) {
  return (Object.keys(TASK_LABEL) as ModelTask[]).map((task) => {
    const rs = runs.filter((r) => r.task === task);
    const ag = rs.filter((r) => r.agreement);
    return {
      task, n: rs.length,
      aMs: avg(rs.filter((r) => !r.a.error).map((r) => r.a.ms)), bMs: avg(rs.filter((r) => !r.b.error).map((r) => r.b.ms)),
      aErr: rs.filter((r) => r.a.error).length, bErr: rs.filter((r) => r.b.error).length,
      agree: pct(ag.reduce((s, r) => s + r.agreement!.agreed, 0), ag.reduce((s, r) => s + r.agreement!.compared, 0)),
      va: rs.filter((r) => r.verdict === "a").length, vb: rs.filter((r) => r.verdict === "b").length, vt: rs.filter((r) => r.verdict === "tie").length,
    };
  });
}

// shortcut: girişsiz açık geliştirici paneli (DEV_PANEL=off ile kapanır); gerçek müşteri belgeleri gelmeden önce yetki ekleyin.
export default async function DevPage() {
  if (!flag("DEV_PANEL")) notFound();
  let runs: ModelRun[] = [];
  let dbError = "";
  try { runs = await repo().listModelRuns(200); } catch (e) { dbError = e instanceof Error ? e.message : String(e); }
  const st = stats(runs);
  const models = runs[0] ? `${runs[0].a.model} ↔ ${runs[0].b.model}` : "—";

  return (
    <main className="band">
      <div className="wrap dev">
        <p><a href="/">← Ana sayfa</a></p>
        <h1>Geliştirici paneli: model karşılaştırma</h1>
        <p className="lead">Her yapay zekâ çağrısında birincil model kullanıcıya cevap verir, açık ağırlıklı gölge model (Muse Glimmer) aynı girdiyle çalışır. İkisi burada yan yana saklanır. Evrak okumada iki model aynı anda çalışır ve farklı okunan alanlar kullanıcıya sorulur. Modeller: <b className="mono">{models}</b></p>
        {dbError && <p className="err" role="alert">Kayıtlar okunamadı: {dbError}. Veritabanında <code>npm run db:setup</code> çalıştırın.</p>}

        <table>
          <thead><tr><th>Görev</th><th>Kayıt</th><th>Ort. süre (birincil / Glimmer)</th><th>Hata (birincil / Glimmer)</th><th>Alan uyumu</th><th>Elle seçim (birincil / Glimmer / eşit)</th></tr></thead>
          <tbody>
            {st.map((s) => (
              <tr key={s.task}>
                <td>{TASK_LABEL[s.task]}</td><td>{s.n}</td>
                <td className="mono">{s.aMs ?? "—"} / {s.bMs ?? "—"} ms</td>
                <td className="mono">{s.aErr} / {s.bErr}</td>
                <td className="mono">{s.task === "extract" ? s.agree : "—"}</td>
                <td className="mono">{s.va} / {s.vb} / {s.vt}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2>Son {runs.length} çağrı</h2>
        {!runs.length && !dbError && <p>Henüz kayıt yok. Bir tatbikat yapın veya evrak kontrolde belge yükleyin.</p>}
        <div className="runs">
          {runs.map((r) => (
            <details key={r.id} className="run">
              <summary>
                <span className="mono">{new Date(r.createdAt).toLocaleString("tr-TR")}</span>
                <b>{TASK_LABEL[r.task]}</b>
                <span className="mono">{r.a.ms} / {r.b.ms} ms</span>
                {r.agreement && <span className={"pill " + (r.agreement.fields.length ? "y" : "g")}>{r.agreement.agreed}/{r.agreement.compared} alan aynı</span>}
                {(r.a.error || r.b.error) && <span className="pill r">hata</span>}
                {r.verdict && <span className="pill g">seçildi: {r.verdict === "a" ? "birincil" : r.verdict === "b" ? "Glimmer" : "eşit"}</span>}
              </summary>
              {r.agreement?.fields.length ? <p>Farklı okunan alanlar: <span className="mono">{r.agreement.fields.join(", ")}</span></p> : null}
              <div className="pair2">
                {([["Birincil", r.a], ["Glimmer (gölge)", r.b]] as const).map(([label, side]) => (
                  <section key={label}>
                    <h3>{label} <span className="mono">{side.model} · {side.ms} ms</span></h3>
                    {side.error && <p className="err">{side.error}</p>}
                    <pre>{pretty(side.out)}</pre>
                  </section>
                ))}
              </div>
              <Verdict id={r.id} initial={r.verdict} />
              <details><summary>Girdi (istem)</summary><pre>{pretty(r.input)}</pre></details>
            </details>
          ))}
        </div>
      </div>
      <style>{`
.dev h1{font-size:clamp(28px,4vw,40px);font-weight:700}
.dev h2{font-size:26px;font-weight:600;margin:28px 0 10px}
.dev .lead{max-width:90ch;margin:8px 0 18px}
.runs{display:grid;gap:8px}
.run{border:1px solid var(--line);border-radius:8px;padding:10px 12px}
.run>summary{display:flex;flex-wrap:wrap;gap:10px;align-items:center;cursor:pointer}
.pair2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;margin:10px 0}
.pair2 h3{font-size:16px;font-weight:600;margin-bottom:4px}
.dev pre{white-space:pre-wrap;word-break:break-word;font-size:13px;background:light-dark(#f4f5f7,#1d2127);padding:10px;border-radius:6px;max-height:420px;overflow:auto}
.verdict{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}
.verdict button{min-height:36px;padding:6px 12px;font-size:14px}
@media(max-width:860px){.pair2{grid-template-columns:minmax(0,1fr)}}
`}</style>
    </main>
  );
}
