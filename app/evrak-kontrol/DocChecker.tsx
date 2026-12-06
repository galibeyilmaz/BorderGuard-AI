"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DEMO_BUNDLES,
  DOC_META,
  DOC_TYPE_LIST,
  type CheckFinding,
  type DocType,
  type ExtractedDoc,
} from "@/lib/doc-check";
import type { DocCheckRow } from "@/lib/db";
import { apiJson } from "@/lib/client-fetch";

type CheckResponse = {
  id: string;
  status: "ok" | "warn" | "fail";
  docCount: number;
  errorCount: number;
  warnCount: number;
  okCount: number;
  docs: ExtractedDoc[];
  findings: CheckFinding[];
  comparisons: CheckFinding[];
  summary: string;
  createdAt: string;
};

const STATUS_UI: Record<"ok" | "warn" | "fail", [string, string]> = {
  ok: ["Geçişe hazır", "g"],
  warn: ["Dikkat gerekiyor", "y"],
  fail: ["Sınıra çıkmadan düzeltin", "r"],
};

const SEV_UI: Record<"ok" | "warn" | "error", [string, string]> = {
  ok: ["Uyumlu", "g"],
  warn: ["Uyarı / fark", "y"],
  error: ["Çelişki / hata", "r"],
};

const FIELD_LABEL: Record<string, string> = {
  type: "Belge türü", docNo: "Belge no", grossKg: "Brüt ağırlık", grossWithPalletKg: "Brüt paletli", netKg: "Net ağırlık",
  palletKg: "Palet ağırlığı", packages: "Koli / kap", hsCode: "GTİP", goodsDesc: "Mal tanımı", sealNo: "Mühür no",
  prefKind: "Dolaşım türü", destination: "Varış", buyer: "Alıcı", seller: "Satıcı", driverName: "Şoför adı", plates: "Plaka",
  expiryDate: "Bitiş tarihi", licenseClasses: "Ehliyet sınıfı", srcType: "SRC türü", visaValidUntil: "Vize bitişi",
};
const showVal = (v: unknown) => (v == null || v === "" || (Array.isArray(v) && !v.length) ? "(boş)" : Array.isArray(v) ? v.join(", ") : String(v));

async function compressPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 900_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export default function DocChecker({ recent }: { recent: DocCheckRow[] }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const resRef = useRef<HTMLElement | null>(null);

  const [docs, setDocs] = useState<ExtractedDoc[]>([]);
  const [hintType, setHintType] = useState<string>("auto");
  const [uploading, setUploading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [err, setErr] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [report, setReport] = useState<CheckResponse | null>(null);

  const updateDoc = (idx: number, patch: Partial<ExtractedDoc>) => {
    setDocs((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  };

  // İki modelin farklı okuduğu alanda kullanıcının seçtiği değeri uygular.
  const pickValue = (idx: number, field: string, value: unknown) => {
    setDocs((prev) => prev.map((d, i) => (i === idx
      ? { ...d, [field]: value ?? undefined, disagree: d.disagree?.filter((x) => x.field !== field) }
      : d)));
  };

  const removeDoc = (idx: number) => {
    setDocs((prev) => prev.filter((_, i) => i !== idx));
  };

  const addBlankDoc = (type: DocType = "invoice") => {
    setDocs((prev) => [
      ...prev,
      { id: "m-" + Date.now().toString(36) + "-" + prev.length, type, label: DOC_META[type].label },
    ]);
    setReport(null);
  };

  const loadPreset = (bundleId: string) => {
    const b = DEMO_BUNDLES.find((x) => x.id === bundleId);
    if (!b) return;
    setDocs(structuredClone(b.docs));
    setReport(null);
    setErr("");
    setNotes(["Örnek belge seti yüklendi. Alanları dilediğiniz gibi değiştirip kontrol edebilirsiniz."]);
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || !fileList.length) return;
    setUploading(true);
    setErr("");
    try {
      const fd = new FormData();
      if (hintType !== "auto") fd.append("hintType", hintType);
      const selected = Array.from(fileList).slice(0, 8);
      for (const f of selected) {
        const prepared = await compressPhoto(f);
        fd.append("files", prepared);
      }
      const res = await apiJson<{ docs: ExtractedDoc[]; notes?: string[]; errors?: string[] }>(
        "/api/doc-check/extract",
        { method: "POST", body: fd },
        fetch,
        "Belgeler okunamadı.",
      );
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      setDocs((prev) => [...prev, ...res.data.docs].slice(0, 12));
      setReport(null);
      const nextNotes = [...(res.data.notes ?? []), ...(res.data.errors ?? [])];
      if (nextNotes.length) setNotes(nextNotes);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const runCheck = async () => {
    if (!docs.length) {
      setErr("Kontrol için önce en az bir belge yükleyin veya örnek set seçin.");
      return;
    }
    setChecking(true);
    setErr("");
    try {
      const res = await apiJson<CheckResponse>(
        "/api/doc-check",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ docs }),
        },
        fetch,
        "Kontrol tamamlanamadı.",
      );
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      setReport(res.data);
      router.refresh();
      requestAnimationFrame(() => resRef.current?.scrollIntoView({ behavior: "smooth" }));
    } finally {
      setChecking(false);
    }
  };

  const singleFindings = (report?.findings ?? []).filter((f) => f.scope === "single");

  return (
    <main>
      <section className="dark band">
        <div className="wrap">
          <h1 className="t1">Sefer öncesi evrak kontrolü</h1>
          <p className="lead" style={{ maxWidth: "70ch", margin: "8px 0 18px" }}>
            Gümrük/yük belgelerinizi (Fatura, CMR, TIR, A.TR/EUR.1, Çeki listesi, T1) ve şoför/araç belgelerinizi (Ehliyet, SRC, Pasaport, Ruhsat, Yetki belgesi) fotoğraf veya PDF olarak yükleyin. Sistem hem tekil geçerliliği hem ilgili belgelerle çapraz uyumu kontrol eder.
          </p>

          <div className="upBox">
            <label className="field" style={{ minWidth: 220 }}>
              Belge türü (isteğe bağlı)
              <select value={hintType} onChange={(e) => setHintType(e.target.value)}>
                <option value="auto">Otomatik algıla</option>
                <optgroup label="(A) Gümrük ve yük belgeleri">
                  {DOC_TYPE_LIST.filter((k) => DOC_META[k].category === "cargo").map((k) => (
                    <option key={k} value={k}>{DOC_META[k].label}</option>
                  ))}
                </optgroup>
                <optgroup label="(B) Şoför ve araç belgeleri">
                  {DOC_TYPE_LIST.filter((k) => DOC_META[k].category === "driver").map((k) => (
                    <option key={k} value={k}>{DOC_META[k].label}</option>
                  ))}
                </optgroup>
              </select>
            </label>

            <div className="upBtns">
              <input
                ref={fileRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,application/pdf"
                style={{ display: "none" }}
                onChange={(e) => handleFiles(e.target.files)}
              />
              <button className="go" type="button" disabled={uploading} onClick={() => fileRef.current?.click()}>
                {uploading ? "Belgeler okunuyor…" : "Fotoğraf / PDF yükle"}
              </button>
              <button className="ghost" type="button" style={{ color: "#eef0f2" }} onClick={() => addBlankDoc("invoice")}>
                + Yük belgesi ekle
              </button>
              <button className="ghost" type="button" style={{ color: "#eef0f2" }} onClick={() => addBlankDoc("license")}>
                + Şoför/araç belgesi ekle
              </button>
            </div>
          </div>

          <div className="presets">
            <span className="small" style={{ color: "#aeb5be" }}>Hızlı test (örnek A+B setleri):</span>
            {DEMO_BUNDLES.map((b) => (
              <button key={b.id} type="button" className="pre" onClick={() => loadPreset(b.id)}>
                <b>{b.title}</b>
                <i>{b.subtitle}</i>
              </button>
            ))}
          </div>

          {err && <p className="err" role="alert" style={{ marginTop: 12, color: "#ff8c82" }}>{err}</p>}
          {notes.length > 0 && (
            <div style={{ marginTop: 10 }}>
              {notes.map((n, i) => <p key={i} className="small" style={{ color: "#ffd66b", margin: "2px 0" }}>{n}</p>)}
            </div>
          )}
          <p className="small" style={{ color: "#8e96a0", marginTop: 10 }}>
            Gizlilik notu: Yüklediğiniz fotoğraf ve PDF dosyaları sunucuda saklanmaz; yalnızca çıkarılan alanlar ve kontrol sonucu kaydedilir.
          </p>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <div className="headRow">
            <div>
              <h2 className="h2">Yüklenen belgeler ({docs.length})</h2>
              <p className="small">Otomatik okunan değerleri kontrol edip gerekirse düzeltebilirsiniz; ardından tüm belgeleri çapraz karşılaştırın.</p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {docs.length > 0 && (
                <button className="ghost" type="button" onClick={() => { setDocs([]); setReport(null); setNotes([]); }}>
                  Listeyi temizle
                </button>
              )}
              <button className="go" type="button" disabled={checking || !docs.length} onClick={runCheck}>
                {checking ? "Kontrol ediliyor…" : "Belgeleri kontrol et ve karşılaştır"}
              </button>
            </div>
          </div>

          {!docs.length ? (
            <div className="emptyBox">
              Henüz belge eklemediniz. Yukarıdan fotoğraf / PDF yükleyin veya tek tıkla örnek A+B sefer dosyalarından birini açın.
            </div>
          ) : (
            <div className="docGrid">
              {docs.map((d, idx) => {
                const cat = DOC_META[d.type].category;
                const isCargo = cat === "cargo";
                return (
                  <div key={d.id} className="docCard">
                    <div className="docTop">
                      <span className={"pill " + (isCargo ? "y" : "g")}>{isCargo ? "(A) Yük / Gümrük" : "(B) Şoför / Araç"}</span>
                      <button type="button" className="rm" onClick={() => removeDoc(idx)} aria-label="Belgeyi kaldır">Kaldır ×</button>
                    </div>
                    {d.disagree?.length ? (
                      <div className="disagree" role="group" aria-label="Modellerin farklı okuduğu alanlar">
                        <b>İki model bu alanları farklı okudu. Belgeye bakıp doğru olanı seçin:</b>
                        {d.disagree.map((x) => (
                          <div key={x.field} className="dRow">
                            <span>{FIELD_LABEL[x.field] ?? x.field}</span>
                            <button type="button" className="ghost" onClick={() => pickValue(idx, x.field, x.a)}>Birincil: <i className="mono">{showVal(x.a)}</i></button>
                            <button type="button" className="ghost" onClick={() => pickValue(idx, x.field, x.b)}>Glimmer: <i className="mono">{showVal(x.b)}</i></button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <div className="fg">
                      <label className="field">
                        Belge türü
                        <select value={d.type} onChange={(e) => updateDoc(idx, { type: e.target.value as DocType })}>
                          {DOC_TYPE_LIST.map((k) => <option key={k} value={k}>{DOC_META[k].label}</option>)}
                        </select>
                      </label>
                      <label className="field">
                        Etiket / dosya adı
                        <input value={d.label ?? ""} onChange={(e) => updateDoc(idx, { label: e.target.value })} placeholder={DOC_META[d.type].label} />
                      </label>
                      <label className="field">
                        Belge no
                        <input className="mono" value={d.docNo ?? ""} onChange={(e) => updateDoc(idx, { docNo: e.target.value })} placeholder="ör. EXP-2026-1187" />
                      </label>

                      {isCargo ? (
                        <>
                          <label className="field">
                            Brüt ağırlık (kg)
                            <input className="mono" type="number" value={d.grossKg ?? ""} onChange={(e) => updateDoc(idx, { grossKg: e.target.value === "" ? null : Number(e.target.value) })} />
                          </label>
                          <label className="field">
                            Net ağırlık (kg)
                            <input className="mono" type="number" value={d.netKg ?? ""} onChange={(e) => updateDoc(idx, { netKg: e.target.value === "" ? null : Number(e.target.value) })} />
                          </label>
                          {d.type === "packing_list" && (
                            <>
                              <label className="field">
                                Palet ağırlığı (kg)
                                <input className="mono" type="number" value={d.palletKg ?? ""} onChange={(e) => updateDoc(idx, { palletKg: e.target.value === "" ? null : Number(e.target.value) })} />
                              </label>
                              <label className="field">
                                Brüt paletli (kg)
                                <input className="mono" type="number" value={d.grossWithPalletKg ?? ""} onChange={(e) => updateDoc(idx, { grossWithPalletKg: e.target.value === "" ? null : Number(e.target.value) })} />
                              </label>
                            </>
                          )}
                          <label className="field">
                            Koli / kap adedi
                            <input className="mono" type="number" value={d.packages ?? ""} onChange={(e) => updateDoc(idx, { packages: e.target.value === "" ? null : Number(e.target.value) })} />
                          </label>
                          <label className="field">
                            GTİP (HS kodu)
                            <input className="mono" value={d.hsCode ?? ""} onChange={(e) => updateDoc(idx, { hsCode: e.target.value })} placeholder="ör. 6109.10.00" />
                          </label>
                          <label className="field">
                            Mühür no
                            <input className="mono" value={d.sealNo ?? ""} onChange={(e) => updateDoc(idx, { sealNo: e.target.value })} placeholder="ör. TR 0712456" />
                          </label>
                          {d.type === "pref" && (
                            <label className="field">
                              Dolaşım türü
                              <select value={d.prefKind ?? ""} onChange={(e) => updateDoc(idx, { prefKind: e.target.value || undefined })}>
                                <option value="">Seçin</option>
                                <option value="A.TR">A.TR</option>
                                <option value="EUR.1">EUR.1</option>
                              </select>
                            </label>
                          )}
                          <label className="field">
                            Varış yeri
                            <input value={d.destination ?? ""} onChange={(e) => updateDoc(idx, { destination: e.target.value })} placeholder="ör. Düsseldorf, DE" />
                          </label>
                          <label className="field">
                            Mal tanımı
                            <input value={d.goodsDesc ?? ""} onChange={(e) => updateDoc(idx, { goodsDesc: e.target.value })} placeholder="ör. Pamuklu tişört" />
                          </label>
                        </>
                      ) : (
                        <>
                          <label className="field">
                            Son geçerlilik (YYYY-AA-GG)
                            <input className="mono" type="date" value={d.expiryDate ?? ""} onChange={(e) => updateDoc(idx, { expiryDate: e.target.value })} />
                          </label>
                          {d.type === "license" && (
                            <label className="field">
                              Ehliyet sınıfları (virgülle)
                              <input className="mono" value={(d.licenseClasses ?? []).join(", ")} onChange={(e) => updateDoc(idx, { licenseClasses: e.target.value.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean) })} placeholder="B, C, CE" />
                            </label>
                          )}
                          {d.type === "src" && (
                            <label className="field">
                              SRC türü
                              <select value={d.srcType ?? ""} onChange={(e) => updateDoc(idx, { srcType: e.target.value || undefined })}>
                                <option value="">Seçin</option>
                                <option value="SRC1">SRC1</option>
                                <option value="SRC2">SRC2</option>
                                <option value="SRC3">SRC3 (Uluslararası yük)</option>
                                <option value="SRC4">SRC4 (Yurt içi yük)</option>
                                <option value="SRC5">SRC5 (ADR)</option>
                              </select>
                            </label>
                          )}
                          {d.type === "passport" && (
                            <label className="field">
                              Vize bitiş (YYYY-AA-GG)
                              <input className="mono" type="date" value={d.visaValidUntil ?? ""} onChange={(e) => updateDoc(idx, { visaValidUntil: e.target.value })} />
                            </label>
                          )}
                        </>
                      )}

                      <label className="field">
                        Şoför adı
                        <input value={d.driverName ?? ""} onChange={(e) => updateDoc(idx, { driverName: e.target.value })} placeholder="ör. Mehmet Kaya" />
                      </label>
                      <label className="field">
                        Plaka(lar) (virgül veya / ile)
                        <input className="mono" value={(d.plates ?? []).join(" / ")} onChange={(e) => updateDoc(idx, { plates: e.target.value.split(/[,/]+/).map((x) => x.trim()).filter(Boolean) })} placeholder="34 KBR 118 / 34 DR 4471" />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {report && (
        <section className="band res" ref={resRef}>
          <div className="wrap">
            <div className="repHead">
              <div>
                <span className={"pill " + STATUS_UI[report.status][1]}>{STATUS_UI[report.status][0]}</span>
                <h2 className="rt" style={{ marginTop: 8 }}>
                  {report.errorCount > 0
                    ? `${report.errorCount} kritik çelişki, ${report.warnCount} uyarı bulundu`
                    : report.warnCount > 0
                      ? `Kritik çelişki yok, ${report.warnCount} dikkat noktası var`
                      : "Tüm belgeler uyumlu"}
                </h2>
              </div>
              <div className="kpis" style={{ minWidth: 260 }}>
                <div className="kpi"><span>Çelişki</span><b className={report.errorCount ? "down" : ""}>{report.errorCount}</b></div>
                <div className="kpi"><span>Uyarı</span><b>{report.warnCount}</b></div>
                <div className="kpi"><span>Uyumlu</span><b className="up">{report.okCount}</b></div>
              </div>
            </div>
            <p className="sum">{report.summary}</p>
            <p className="small" style={{ marginBottom: 18 }}>Ön kontrol sonucudur ve filo yöneticisi paneline kaydedildi; kesin teyit için gümrük müşavirinizle doğrulayın.</p>

            <h3 className="sh">Belgeler arası çapraz karşılaştırma ({report.comparisons.length})</h3>
            {report.comparisons.length === 0 ? (
              <p className="small">Çapraz karşılaştırma için ortak alanı olan en az 2 belge gerekli (ör. Fatura + CMR, Ruhsat + TIR veya Ehliyet + SRC).</p>
            ) : (
              <div className="cmpList">
                {report.comparisons.map((c) => {
                  const [sevText, sevCls] = SEV_UI[c.severity];
                  return (
                    <div key={c.id} className={"cmpCard " + sevCls}>
                      <div className="cmpTop">
                        <b>{c.title}</b>
                        <span className={"pill " + sevCls}>{sevText}</span>
                      </div>
                      <p className="small" style={{ margin: "4px 0 8px" }}>{c.detail}</p>
                      <div className="pairRow">
                        {c.docs.map((ref, i) => (
                          <div key={ref.docId + "-" + i} className="pair">
                            <span>{ref.label}</span>
                            <b className="mono">{ref.value}</b>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {singleFindings.length > 0 && (
              <>
                <h3 className="sh" style={{ marginTop: 24 }}>Tekil belge kontrolleri ({singleFindings.length})</h3>
                <div className="cmpList">
                  {singleFindings.map((f) => {
                    const [sevText, sevCls] = SEV_UI[f.severity];
                    return (
                      <div key={f.id} className={"cmpCard " + sevCls}>
                        <div className="cmpTop">
                          <b>{f.title}</b>
                          <span className={"pill " + sevCls}>{sevText}</span>
                        </div>
                        <p className="small" style={{ margin: "4px 0 6px" }}>{f.detail}</p>
                        {f.docs.length > 0 && (
                          <div className="pairRow">
                            {f.docs.map((ref, i) => (
                              <div key={ref.docId + "-" + i} className="pair">
                                <span>{ref.label}</span>
                                <b className="mono">{ref.value}</b>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section className="band">
          <div className="wrap">
            <h2 className="h2">Son evrak kontrollerim</h2>
            <div className="scroll">
              <table className="stack">
                <thead>
                  <tr><th>Tarih</th><th>Durum</th><th className="n">Belge</th><th className="n">Çelişki</th><th className="n">Uyarı</th><th>Özet</th></tr>
                </thead>
                <tbody>
                  {recent.map((c) => {
                    const [lbl, cls] = STATUS_UI[c.status];
                    return (
                      <tr key={c.id}>
                        <td data-l="Tarih">{new Date(c.createdAt).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" })}</td>
                        <td data-l="Durum"><span className={"pill " + cls}>{lbl}</span></td>
                        <td className="n" data-l="Belge">{c.docCount}</td>
                        <td className="n" data-l="Çelişki">{c.errorCount}</td>
                        <td className="n" data-l="Uyarı">{c.warnCount}</td>
                        <td data-l="Özet">{c.summary}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <style>{`
.t1{font-size:clamp(28px,4vw,42px);font-weight:700;margin-bottom:6px}
.upBox{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;margin-top:12px}
.upBtns{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.presets{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:16px}
.pre{text-align:left;background:var(--asph2);border:1px solid #3c4450;border-radius:10px;padding:8px 12px;color:#eef0f2}
.pre:hover{border-color:var(--yel)}
.pre b{display:block;font-size:14px}
.pre i{font-style:normal;font-size:12px;color:#aeb5be}
.headRow{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:14px}
.h2{font-size:28px;font-weight:600;margin-bottom:4px}
.emptyBox{border:1px dashed var(--line);border-radius:12px;padding:24px;background:var(--paper);color:var(--mut)}
.docGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:14px}
.docCard{border:1px solid var(--line);border-radius:12px;padding:14px;background:var(--paper);display:grid;gap:10px;align-content:start}
.docTop{display:flex;justify-content:space-between;align-items:center;gap:8px}
.disagree{background:light-dark(#fff6d1,#3a3418);border:1px solid var(--yel);border-radius:8px;padding:10px;margin:8px 0;display:grid;gap:6px;font-size:14px}
.dRow{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.dRow span{min-width:110px;font-weight:600}
.dRow button{padding:4px 10px;font-size:13px}
.dRow i{font-style:normal}
.rm{background:none;border:0;color:var(--red);font-size:14px;padding:4px 8px}
.fg{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:8px}
.fg .field input,.fg .field select{padding:8px 10px;font-size:14px}
.res{background:var(--paper);border-top:1px solid var(--line)}
.repHead{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;margin-bottom:12px}
.rt{font-size:clamp(26px,3.6vw,38px);font-weight:700}
.sum{font-size:17px;margin:0 0 8px;max-width:80ch}
.sh{font-size:22px;font-weight:600;margin-bottom:10px}
.cmpList{display:grid;gap:10px}
.cmpCard{background:var(--card);border:1px solid var(--line);border-left:5px solid var(--line);border-radius:10px;padding:12px 14px}
.cmpCard.g{border-left-color:var(--ok)}.cmpCard.y{border-left-color:var(--yel)}.cmpCard.r{border-left-color:var(--red)}
.cmpTop{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.pairRow{display:flex;flex-wrap:wrap;gap:8px}
.pair{background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:6px 10px;display:flex;flex-direction:column;gap:2px}
.pair span{font-size:12px;color:var(--mut)}
.pair b{font-size:14px}
`}</style>
    </main>
  );
}
