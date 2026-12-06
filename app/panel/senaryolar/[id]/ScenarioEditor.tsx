"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Scenario } from "@/lib/scenarios";
import { apiJson } from "@/lib/client-fetch";

type Field = { k: string; l: string; v: string };
type DocD = { id: string; t: string; no: string; f: Field[] };
type IssueD = { fields: string[]; title: string; explain: string };

const DOC_TITLES = ["Ticari fatura", "CMR hamule senedi", "TIR karnesi", "A.TR dolaşım belgesi", "EUR.1 dolaşım belgesi", "Çeki listesi", "Transit beyannamesi (NCTS T1)", "Konşimento", "Fitosanitar sertifika", "Kantar fişi", "Araç kontrol notu (memur)"];
const FIELD_LABELS = ["Satıcı", "Alıcı", "Mal tanımı", "GTİP", "Koli adedi", "Net ağırlık", "Brüt ağırlık", "Tutar", "Mühür no", "Plaka", "Yükleme", "Teslim yeri", "Belge türü", "Menşe"];

const nextId = (prefix: string, used: string[]) => { let i = 1; while (used.includes(prefix + i)) i++; return prefix + i; };

export default function ScenarioEditor({ initial, isNew }: { initial: Scenario; isNew: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [tag, setTag] = useState(initial.tag);
  const [route, setRoute] = useState(initial.route);
  const [officer, setOfficer] = useState(initial.officer);
  const [offShort, setOffShort] = useState(initial.offShort);
  const [openTr, setOpenTr] = useState(initial.open.tr);
  const [openEn, setOpenEn] = useState(initial.open.en === initial.open.tr ? "" : initial.open.en);
  const [docs, setDocs] = useState<DocD[]>(initial.docs.map((d) => ({ id: d.id, t: d.t, no: d.no, f: d.f.map(([k, l, v]) => ({ k, l, v })) })));
  const [issues, setIssues] = useState<IssueD[]>(initial.issues.map((i) => ({ ...i, fields: [...i.fields] })));
  const [truth, setTruth] = useState(initial.truth);
  const [driverFocus, setDriverFocus] = useState(initial.driverFocus);
  const [scriptTr, setScriptTr] = useState(initial.script.tr.join("\n"));
  const [scriptEn, setScriptEn] = useState(initial.script.en.join("\n"));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const upDoc = (i: number, p: Partial<DocD>) => setDocs(docs.map((d, j) => (j === i ? { ...d, ...p } : d)));
  const upField = (i: number, k: number, p: Partial<Field>) => upDoc(i, { f: docs[i].f.map((f, j) => (j === k ? { ...f, ...p } : f)) });
  const dropRef = (ref: (x: string) => boolean) => setIssues((is) => is.map((x) => ({ ...x, fields: x.fields.filter((f) => !ref(f)) })));
  const upIssue = (i: number, p: Partial<IssueD>) => setIssues(issues.map((x, j) => (j === i ? { ...x, ...p } : x)));

  const save = async () => {
    setBusy(true); setErr("");
    const payload = {
      id: isNew ? undefined : initial.id, name, tag, route, officer, offShort,
      open: { tr: openTr, en: openEn }, truth, driverFocus,
      docs: docs.map((d) => ({ id: d.id, t: d.t, no: d.no, f: d.f.map((f) => [f.k, f.l, f.v]) })),
      issues, script: { tr: scriptTr, en: scriptEn },
    };
    try {
      const res = await apiJson("/api/scenarios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }, fetch, "Kaydedilemedi.");
      if (!res.ok) { setErr(res.error); return; }
      router.push("/panel/senaryolar"); router.refresh();
    } finally { setBusy(false); }
  };

  return (
    <main className="band ed">
      <div className="wrap">
        <p><Link href="/panel/senaryolar">← Senaryo kütüphanesi</Link></p>
        <h1 className="pt">{isNew ? "Yeni senaryo" : name || "Senaryoyu düzenle"}</h1>
        <p className="small">Gerçek bir vakayı anlatın: araçta hangi belgeler vardı, nerede tutarsızlık vardı, doğru davranış neydi. Memurun sesi ve soruları bunlardan üretilir.</p>
        <datalist id="docTitles">{DOC_TITLES.map((x) => <option key={x} value={x} />)}</datalist>
        <datalist id="fieldLabels">{FIELD_LABELS.map((x) => <option key={x} value={x} />)}</datalist>

        <section className="blk">
          <h2><span>1</span> Temel bilgiler</h2>
          <div className="g">
            <label className="field">Senaryo adı *<input value={name} onChange={(e) => setName(e.target.value)} placeholder="ör. Eksik fitosanitar sertifika" maxLength={80} /></label>
            <label className="field">Kısa etiket<input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="ör. Kapıkule · Taze meyve" maxLength={80} /></label>
            <label className="field wide">Güzergâh<input value={route} onChange={(e) => setRoute(e.target.value)} placeholder="ör. Mersin → Kapıkule → Kapitan Andreevo (BG) → Viyana" maxLength={160} /></label>
            <label className="field">Memurun rolü<input value={officer} onChange={(e) => setOfficer(e.target.value)} placeholder="ör. Kapitan Andreevo (Bulgaristan) gümrük memuru" maxLength={100} /></label>
            <label className="field">Kabin başlığı<input value={offShort} onChange={(e) => setOffShort(e.target.value)} placeholder="ör. Kapitan Andreevo — BG gümrüğü" maxLength={60} /></label>
          </div>
        </section>

        <section className="blk">
          <h2><span>2</span> Memurun ilk sözü</h2>
          <p className="small">Sayıları okunduğu gibi yazın (ör. “on sekiz bin kilo”); memur bunu sesli söyleyecek.</p>
          <div className="g">
            <label className="field wide">Türkçe *<textarea rows={3} value={openTr} onChange={(e) => setOpenTr(e.target.value)} maxLength={600} /></label>
            <label className="field wide">İngilizce (boşsa İngilizce modda da Türkçesi kullanılır)<textarea rows={3} value={openEn} onChange={(e) => setOpenEn(e.target.value)} maxLength={600} /></label>
          </div>
        </section>

        <section className="blk">
          <h2><span>3</span> Araçtaki belgeler</h2>
          {docs.map((d, i) => (
            <div className="doc" key={d.id}>
              <div className="g">
                <label className="field">Belge adı<input list="docTitles" value={d.t} onChange={(e) => upDoc(i, { t: e.target.value })} maxLength={60} /></label>
                <label className="field">Belge no / tarih<input value={d.no} onChange={(e) => upDoc(i, { no: e.target.value })} maxLength={80} /></label>
              </div>
              <div className="rows">
                {d.f.map((f, k) => (
                  <div className="fr" key={f.k}>
                    <input aria-label="Alan adı" list="fieldLabels" value={f.l} placeholder="Alan (ör. Brüt ağırlık)" onChange={(e) => upField(i, k, { l: e.target.value })} maxLength={40} />
                    <input aria-label="Değer" className="mono" value={f.v} placeholder="Değer (ör. 18.400 kg)" onChange={(e) => upField(i, k, { v: e.target.value })} maxLength={120} />
                    <button className="x" aria-label="Alanı sil" onClick={() => { dropRef((r) => r === d.id + "." + f.k); upDoc(i, { f: d.f.filter((_, j) => j !== k) }); }}>×</button>
                  </div>
                ))}
              </div>
              <div className="acts">
                {d.f.length < 14 && <button className="ghost sm" onClick={() => upDoc(i, { f: [...d.f, { k: nextId("f", d.f.map((x) => x.k)), l: "", v: "" }] })}>+ Alan ekle</button>}
                <button className="ghost sm danger" onClick={() => { dropRef((r) => r.startsWith(d.id + ".")); setDocs(docs.filter((_, j) => j !== i)); }}>Belgeyi kaldır</button>
              </div>
            </div>
          ))}
          {docs.length < 8 && <button className="ghost" onClick={() => setDocs([...docs, { id: nextId("d", docs.map((x) => x.id)), t: "", no: "", f: [{ k: "f1", l: "", v: "" }] }])}>+ Belge ekle</button>}
        </section>

        <section className="blk">
          <h2><span>4</span> Tutarsızlıklar</h2>
          <p className="small">Her tutarsızlık için birbiriyle çelişen alanları işaretleyin. Şoför bu alanları belgede bulursa evrak puanı alır.</p>
          {issues.map((x, i) => (
            <div className="doc" key={i}>
              <label className="field">Başlık<input value={x.title} onChange={(e) => upIssue(i, { title: e.target.value })} placeholder="ör. Fatura brüt 18.400 kg ↔ TIR karnesi 19.950 kg" maxLength={140} /></label>
              <fieldset className="pick">
                <legend className="small">Çelişen alanlar</legend>
                {docs.map((d) => d.f.filter((f) => f.l && f.v).map((f) => {
                  const ref = d.id + "." + f.k, on = x.fields.includes(ref);
                  return (
                    <label key={ref} className={"chip" + (on ? " on" : "")}>
                      <input type="checkbox" checked={on} onChange={() => upIssue(i, { fields: on ? x.fields.filter((y) => y !== ref) : [...x.fields, ref].slice(0, 4) })} />
                      {d.t || "Belge"} · {f.l}: <span className="mono">{f.v}</span>
                    </label>
                  );
                }))}
              </fieldset>
              <label className="field">Açıklama (puan kartında gösterilir)<textarea rows={2} value={x.explain} onChange={(e) => upIssue(i, { explain: e.target.value })} maxLength={500} /></label>
              <div className="acts"><button className="ghost sm danger" onClick={() => setIssues(issues.filter((_, j) => j !== i))}>Tutarsızlığı kaldır</button></div>
            </div>
          ))}
          {issues.length < 6 && <button className="ghost" onClick={() => setIssues([...issues, { fields: [], title: "", explain: "" }])}>+ Tutarsızlık ekle</button>}
        </section>

        <section className="blk">
          <h2><span>5</span> Doğru çözüm</h2>
          <p className="small">Memur bunu bilir ama söylemez; sorularla test eder. Değerlendirme de bu metne göre yapılır. Bir gümrük müşavirine onaylatın.</p>
          <label className="field">Doğru çözüm ve doğru tutum *<textarea rows={4} value={truth} onChange={(e) => setTruth(e.target.value)} maxLength={1500} placeholder="ör. Fark paletten kaynaklanır, çeki listesi kanıtlar. Doğru tutum: sakin kalmak, belge göstermek, tartım teklif etmek, mühre dokunmamak…" /></label>
          <label className="field">Şoför modunda beklenen davranış<textarea rows={3} value={driverFocus} onChange={(e) => setDriverFocus(e.target.value)} maxLength={600} placeholder="ör. Mühre dokunmamak, firmayı aramak, tutanak istemek, rüşvete girmemek." /></label>
          <details className="more">
            <summary>Yedek sorular (yapay zekâ anahtarı yokken kullanılır)</summary>
            <div className="g">
              <label className="field">Türkçe, her satıra bir soru<textarea rows={4} value={scriptTr} onChange={(e) => setScriptTr(e.target.value)} /></label>
              <label className="field">İngilizce, her satıra bir soru<textarea rows={4} value={scriptEn} onChange={(e) => setScriptEn(e.target.value)} /></label>
            </div>
          </details>
        </section>

        <div className="bar">
          {err && <p className="err" role="alert">{err}</p>}
          <button className="go" onClick={save} disabled={busy}>{busy ? "Kaydediliyor…" : "Senaryoyu kaydet"}</button>
          <Link className="ghost sm" href="/panel/senaryolar">Vazgeç</Link>
        </div>
      </div>
      <style>{`
.pt{font-size:clamp(30px,4.4vw,44px);font-weight:700}
.ed .wrap{max-width:920px}
.blk{border-top:1px solid var(--line);margin-top:26px;padding-top:18px;display:grid;gap:12px}
.blk h2{font-size:24px;font-weight:600;display:flex;gap:10px;align-items:center}
.blk h2 span{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--asph);color:var(--yel);font-size:17px}
.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px}
.wide{grid-column:1/-1}
.field textarea{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:11px 12px;font-size:16px;resize:vertical}
.doc{border:1px solid var(--line);border-radius:12px;padding:14px;background:var(--paper);display:grid;gap:10px}
.rows{display:grid;gap:6px}
.fr{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr) 44px;gap:6px}
.fr input{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px;font-size:16px}
.x{border:1px solid var(--line);background:var(--card);border-radius:8px;font-size:20px}
.acts{display:flex;gap:6px;flex-wrap:wrap}
.ghost{border-color:var(--line)}
.ghost.sm{padding:6px 12px;min-height:40px;text-decoration:none;color:var(--ink);display:inline-flex;align-items:center;font-size:15px}
.danger{color:var(--red)}
.pick{border:0;padding:0;margin:0;display:flex;flex-wrap:wrap;gap:6px}
.chip{display:inline-flex;gap:6px;align-items:center;border:1px solid var(--line);border-radius:20px;padding:6px 12px;font-size:14px;background:var(--card);cursor:pointer;min-height:40px}
.chip.on{border-color:var(--red);color:var(--red);background:light-dark(#fdecea,#3a1f1d)}
.chip input{width:16px;height:16px}
.more summary{cursor:pointer;min-height:40px;display:flex;align-items:center}
.bar{position:sticky;bottom:0;background:var(--bg);border-top:1px solid var(--line);margin-top:26px;padding:12px 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.bar .err{margin:0;flex-basis:100%}
@media(max-width:520px){.fr{grid-template-columns:minmax(0,1fr) 44px}.fr input.mono{grid-column:1}.fr .x{grid-row:1/span 2;grid-column:2}}
`}</style>
    </main>
  );
}
