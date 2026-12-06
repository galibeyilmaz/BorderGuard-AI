"use client";
import { useEffect, useReducer, useRef } from "react";
import { useRouter } from "next/navigation";
import Avatar, { type Phase } from "../components/Avatar";
import type { PublicScenario, Lang, Mode } from "@/lib/scenarios";
import { createOfficerVoice } from "./officer-voice";
import { createSpeechInput, shouldHandleSpaceShortcut } from "./speech-input";
import { finishDrillAction, scenarioName, shouldEnableKeyboardFallback } from "./sim-helpers";

type Cfg = { llm: boolean; model: string | null; tts: boolean; simli: boolean; db: string };
type LogItem = { who: "officer" | "user" | "coach" | "system"; text: string };
type Result = { total: number; ikna: number; evrak: number; mevzuat: number; sure: number; weights: number[]; falseFlags: number; issues: { title: string; explain: string; found: boolean; fields?: string[] }[]; guclu: string[]; gelistir: string[]; ideal: string; qa?: { q: string; a: string; ideal: string }[] };
type Recent = { id: string; scenarioId: string; total: number; verdict: string; createdAt: string; mode: string };

const VERDICT: Record<string, string> = { serbest: "Geçiş onaylandı", muayene: "Fiziki muayeneye ayrıldı", geri_cevirme: "Araç geri çevrildi", bitirildi: "Kullanıcı bitirdi" };
const PH: Record<Phase, [string, string]> = {
  idle: ["Hazır", "Senaryoyu seçip başlatın. Memur ilk soruyu soracak."],
  connecting: ["Memur kabine geliyor…", "Canlı görüntü bağlantısı kuruluyor."],
  speaking: ["Memur konuşuyor", "Sözünü kesmek için mikrofona dokunun."],
  listening: ["Dinliyorum…", "Konuşun. Sustuğunuzda cevabınız gider; erken bitirmek için dokunun."],
  thinking: ["Memur düşünüyor", "Belgelerinize bakıyor…"],
  tap: ["Sıra sizde", "Konuşmak için mikrofona dokunun (ya da boşluk tuşu)."],
  done: ["Görüşme bitti", "Puan kartı aşağıda."],
};

export default function Simulator({ scenarios, recent, defaultMode }: { scenarios: PublicScenario[]; recent: Recent[]; defaultMode: Mode }) {
  const router = useRouter();
  const [, render] = useReducer((x: number) => x + 1, 0);
  const s = useRef({
    cfg: null as Cfg | null,
    sc: scenarios[0], mode: defaultMode, lang: "tr" as Lang, tab: 0, flags: [] as string[],
    runId: "", runGen: 0,
    log: [] as LogItem[], tension: null as number | null, delayH: 0, t0: 0, turns: 0, live: false,
    phase: "idle" as Phase, cap: { officer: "", user: "" }, result: null as Result | null, evaluating: false, verdict: "",
    kb: false, notice: "", videoLive: false, capOn: true,
  }).current;
  const set = (p: Partial<typeof s>) => { Object.assign(s, p); render(); };

  const levelRef = useRef(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const clock = useRef<ReturnType<typeof setInterval> | null>(null);
  const resRef = useRef<HTMLElement | null>(null);
  const kbInputRef = useRef<HTMLInputElement | null>(null);

  const voice = useRef(createOfficerVoice({
    createSimli: async (token) => {
      const { SimliClient } = await import("simli-client");
      if (!videoRef.current || !audioRef.current) return null;
      return new SimliClient(token, videoRef.current, audioRef.current, null);
    },
    setLevel: (v) => { levelRef.current = v; },
    onVideoLive: (live) => set({ videoLive: live }),
    onNotice: (msg) => set({ notice: msg }),
  })).current;

  const mic = useRef(createSpeechInput({
    onPartial: (user) => set({ cap: { officer: s.cap.officer, user } }),
    onFinal: (text) => send(text),
    onEmpty: () => set({ phase: "tap", cap: { officer: s.cap.officer, user: "" } }),
    onError: (err) => {
      if (shouldEnableKeyboardFallback(err)) set({ kb: true, notice: "Mikrofon veya konuşma tanıma kullanılamadı. Cevapları aşağıdan yazarak verebilirsiniz." });
      if (s.phase === "listening" && err !== "no-speech" && err !== "aborted") set({ phase: "tap" });
    },
    onUnsupported: () => set({ kb: true, phase: "tap" }),
  })).current;

  useEffect(() => {
    try { speechSynthesis.getVoices(); } catch {}
    fetch("/api/config").then((r) => r.json()).then((c: Cfg) => set({ cfg: c })).catch(() => set({ cfg: { llm: false, model: null, tts: false, simli: false, db: "?" } }));
    const onKey = (e: KeyboardEvent) => { if (shouldHandleSpaceShortcut(e, s.live)) { e.preventDefault(); talkButton(); } };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); teardown(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function listen() {
    if (!s.live) return;
    voice.stopSpeaking();
    set({ phase: "listening", cap: { officer: s.cap.officer, user: "" } });
    mic.start(s.lang);
  }
  function talkButton() {
    if (!s.live) return;
    if (s.phase === "listening") mic.stop();
    else if (s.phase === "speaking" || s.phase === "tap") listen();
  }

  /* ------------------------------- Akış ------------------------------- */
  async function officerSay(text: string, gen: number) {
    if (s.runGen !== gen) return;
    s.log.push({ who: "officer", text }); render();
    set({ phase: "speaking", cap: { officer: text, user: "" } });
    await voice.speak(text, s.lang, !!s.cfg?.tts);
    if (s.runGen === gen && s.live) { if (mic.isSupported()) listen(); else set({ phase: "tap" }); }
  }

  async function start() {
    const gen = ++s.runGen;
    voice.cancelDisconnect();
    voice.ensureAudio();
    voice.stopSpeaking();
    mic.abort();
    Object.assign(s, { runId: "", flags: [], log: [], tension: 55, delayH: 0, turns: 0, live: true, result: null, evaluating: false, verdict: "", tab: 0, notice: "", kb: !mic.isSupported() });
    set({ phase: "connecting", cap: { officer: "", user: "" } });
    if (window.innerWidth < 900) document.querySelector(".booth")?.scrollIntoView({ behavior: "smooth", block: "start" });
    let opening = s.sc.open[s.lang];
    try {
      const res = await fetch("/api/sim/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scenarioId: s.sc.id, mode: s.mode, lang: s.lang }) });
      if (s.runGen !== gen) return;
      const j = await res.json().catch(() => ({}));
      if (s.runGen !== gen) return;
      if (!res.ok || !j.runId) { set({ live: false, phase: "idle", notice: j.error || "Tatbikat başlatılamadı." }); return; }
      s.runId = j.runId; s.tension = typeof j.tension === "number" ? j.tension : 55;
      if (typeof j.opening === "string" && j.opening) opening = j.opening;
    } catch {
      if (s.runGen === gen) set({ live: false, phase: "idle", notice: "Bağlantı sorunu. Tekrar deneyin." });
      return;
    }
    if (s.cfg?.simli && s.cfg?.tts && !voice.hasSimli()) await voice.connectSimli();
    if (s.runGen !== gen || !s.live) return;
    s.t0 = Date.now();
    if (clock.current) clearInterval(clock.current);
    clock.current = setInterval(render, 1000);
    s.log.push({ who: "system", text: "Araç kabine yanaştı. Belgeler memurda." });
    await officerSay(opening, gen);
  }

  async function send(text: string) {
    if (!s.live || s.phase === "thinking" || !s.runId) return;
    const gen = s.runGen;
    voice.stopSpeaking();
    s.log.push({ who: "user", text });
    set({ phase: "thinking", cap: { officer: "", user: text } });
    let r: { say: string; tension: number; delay_hours: number; verdict: string; coach: string } | null = null;
    try {
      const res = await fetch("/api/officer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ runId: s.runId, text }) });
      if (s.runGen !== gen) return;
      if (res.ok) r = await res.json(); else set({ notice: (await res.json().catch(() => ({}))).error || "Memur yanıt veremedi." });
    } catch { if (s.runGen === gen) set({ notice: "Bağlantı sorunu. Tekrar deneyin." }); }
    if (s.runGen !== gen || !s.live) return;
    if (!r) { set({ phase: "tap" }); return; }
    s.turns++;
    s.tension = r.tension; s.delayH += r.delay_hours;
    if (r.coach) s.log.push({ who: "coach", text: r.coach });
    const end = r.verdict !== "devam" || s.turns >= 8;
    if (end) s.live = false;
    await officerSay(r.say, gen);
    if (s.runGen !== gen) return;
    if (end) { s.log.push({ who: "system", text: VERDICT[r.verdict] ?? "Tur sınırına ulaşıldı." }); finish(r.verdict === "devam" ? "bitirildi" : r.verdict); }
  }

  async function finish(verdict: string) {
    const gen = s.runGen;
    s.live = false;
    if (clock.current) clearInterval(clock.current);
    mic.abort();
    set({ phase: "done", evaluating: true, verdict, kb: false });
    try {
      const r = await fetch("/api/evaluate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ runId: s.runId, flags: s.flags }) });
      if (s.runGen !== gen) return;
      if (r.ok) { set({ result: await r.json() }); router.refresh(); } else set({ notice: (await r.json().catch(() => ({}))).error || "Değerlendirme alınamadı." });
    } catch {
      if (s.runGen === gen) set({ notice: "Bağlantı sorunu. Değerlendirme alınamadı." });
    } finally {
      if (s.runGen === gen) {
        set({ evaluating: false });
        resRef.current?.scrollIntoView({ behavior: "smooth" });
        voice.scheduleDisconnect(4000);
      }
    }
  }

  function endByUser() {
    const action = finishDrillAction(s);
    if (action === "disabled") return;
    if (action === "need_answer") {
      set({ kb: true, notice: "Bitirip puanlamak için önce memura en az bir cevap verin (mikrofonla veya aşağıdan yazarak)." });
      requestAnimationFrame(() => { kbInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); kbInputRef.current?.focus(); });
      return;
    }
    voice.stopSpeaking();
    s.log.push({ who: "system", text: "Kullanıcı simülasyonu bitirdi." });
    finish("bitirildi");
  }

  function teardown() {
    s.runGen++;
    s.live = false;
    if (clock.current) clearInterval(clock.current);
    mic.abort();
    voice.dispose();
  }

  function pickScenario(i: number) {
    if (s.live) teardown();
    set({ sc: scenarios[i], tab: 0, flags: [], log: [], tension: null, delayH: 0, result: null, phase: "idle", cap: { officer: "", user: "" }, t0: 0, live: false });
  }

  /* ------------------------------- Görünüm ------------------------------- */
  const elapsed = s.t0 ? Math.floor(((s.phase === "done" ? s.t0 : Date.now()) - s.t0) / 1000) : 0;
  const clockTxt = s.t0 && s.phase !== "done" ? `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}` : s.phase === "done" ? "Bitti" : "0:00";
  const doc = s.sc.docs[s.tab];
  const issueFields = new Set((s.result?.issues ?? []).flatMap((i) => i.fields ?? []));
  const cfg = s.cfg;
  const engine = cfg ? [
    cfg.llm ? `Yapay zekâ: ${cfg.model}` : "Yapay zekâ anahtarı yok: hazır sorular",
    cfg.tts ? "Ses: ElevenLabs" : "Ses: tarayıcı",
    cfg.simli && cfg.tts ? "Avatar: canlı video (Simli)" : "Avatar: çizim",
  ].join(" · ") : "Yükleniyor…";

  return (
    <main>
      <section className="dark band">
        <div className="wrap">
          <h1 className="t1">Gümrük kapısı tatbikatı</h1>
          <div className="scs">
            {scenarios.map((x, i) => (
              <button key={x.id} className="sc" aria-pressed={x.id === s.sc.id} onClick={() => pickScenario(i)}><b>{x.name}</b><i>{x.builtin ? x.tag : `Şirketinize özel${x.tag ? " · " + x.tag : ""}`}</i></button>
            ))}
          </div>
          <div className="ctl">
            <div className="seg" role="group" aria-label="Mod">
              <button aria-pressed={s.mode === "driver"} disabled={s.live} onClick={() => set({ mode: "driver" })}>Şoför modu</button>
              <button aria-pressed={s.mode === "ops"} disabled={s.live} onClick={() => set({ mode: "ops" })}>Operasyon modu</button>
            </div>
            <div className="seg" role="group" aria-label="Memurun dili">
              <button aria-pressed={s.lang === "tr"} disabled={s.live} onClick={() => set({ lang: "tr" })}>Türkçe</button>
              <button aria-pressed={s.lang === "en"} disabled={s.live} onClick={() => set({ lang: "en" })}>English</button>
            </div>
            <button className="go" onClick={start} disabled={!cfg || s.phase === "connecting" || s.phase === "thinking"}>{s.t0 ? "Yeniden başlat" : "Simülasyonu başlat"}</button>
            <button className="ghost" onClick={endByUser} disabled={finishDrillAction(s) === "disabled"} title={finishDrillAction(s) === "need_answer" ? "Önce memura en az bir cevap verin" : undefined}>Bitir ve puanla</button>
          </div>
          {s.notice && <p className="note" role="alert" style={{ marginTop: 10 }}>{s.notice}</p>}
          <p className="small eng">{engine}</p>
        </div>
      </section>

      <section className="band">
        <div className="wrap simgrid">
          <div>
            <h2 className="h2">Araçtaki evrak</h2>
            <p className="small">Güzergâh: {s.sc.route}</p>
            <div className="tabs" role="tablist">
              {s.sc.docs.map((d, i) => <button key={d.id} role="tab" className="tab" aria-selected={i === s.tab} onClick={() => set({ tab: i })}>{d.t}</button>)}
            </div>
            <div className="paper">
              <div className="stamp">{doc.id === "ins" ? "KONTROL" : "ASLI"}</div>
              <h3>{doc.t}</h3>
              <div className="no mono">{doc.no}</div>
              {doc.f.map(([k, l, v]) => {
                const id = doc.id + "." + k, on = s.flags.includes(id);
                const hit = issueFields.has(id);
                return (
                  <div className="fld" key={id}>
                    <span>{l}</span>
                    <button className={"val mono" + (on ? " f" : "") + (hit ? " hit" : "")} aria-pressed={on} disabled={!!s.result}
                      onClick={() => set({ flags: on ? s.flags.filter((f) => f !== id) : [...s.flags, id] })}>{v}</button>
                  </div>
                );
              })}
            </div>
            <div className="hint"><span className="small">Bir değere dokunarak onu “tutarsız” diye işaretleyin. Belgeler ve firmalar kurgusaldır.</span><span className="small">İşaretli alan: {s.flags.length}{issueFields.size ? " · yeşil çerçeve: gerçek tutarsızlık" : ""}</span></div>
          </div>

          <div className="booth" aria-live="polite">
            <div className="bh"><h2>{s.t0 ? s.sc.offShort : "Gümrük kabini"}</h2></div>
            <Avatar phase={s.phase} mood={s.tension ?? 50} levelRef={levelRef} videoRef={videoRef} audioRef={audioRef} live={s.videoLive}
              caption={s.capOn ? s.cap : undefined} />
            <div className="meters">
              <div className="m"><span>Memur şüphesi</span><b>{s.tension == null ? "—" : Math.round(s.tension) + "%"}</b><div className="mbar"><i style={{ width: (s.tension ?? 0) + "%", background: (s.tension ?? 0) > 70 ? "var(--red)" : "var(--yel)" }} /></div></div>
              <div className="m"><span>Kriz süresi</span><b>{clockTxt}</b></div>
              <div className="m"><span>Bekleme maliyeti*</span><b>€{Math.round((s.delayH / 24) * 400).toLocaleString("tr-TR")}</b></div>
            </div>
            <div className="talk">
              <button className={"ptt" + (s.phase === "listening" ? " on" : "")} onClick={talkButton} disabled={!s.live || s.phase === "thinking" || s.phase === "connecting"} aria-label={s.phase === "listening" ? "Cevabı gönder" : "Konuş"}>{s.phase === "listening" ? "■" : "🎙"}</button>
              <div className="st"><b>{PH[s.phase][0]}</b><span>{PH[s.phase][1]}</span></div>
            </div>
            {s.kb && s.live && (
              <form className="kb" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget.elements.namedItem("t") as HTMLInputElement; const x = f.value.trim(); if (x) { f.value = ""; send(x); } }}>
                <input ref={kbInputRef} name="t" placeholder="Cevabınızı yazın" autoComplete="off" /><button className="go">Gönder</button>
              </form>
            )}
            {s.notice && <p className="note" role="status">{s.notice}</p>}
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <label className="small capt"><input type="checkbox" checked={s.capOn} onChange={(e) => set({ capOn: e.target.checked })} /> Altyazı</label>
              {s.live && <label className="small capt"><input type="checkbox" checked={s.kb} onChange={(e) => set({ kb: e.target.checked })} /> Yazarak cevapla</label>}
            </div>
            <details className="dk"><summary>Konuşma dökümü ve koç notları</summary>
              <div className="log">
                {s.log.length ? s.log.map((l, i) => <div key={i} className={"l-" + l.who}>{l.who === "officer" ? "Memur: " : l.who === "user" ? "Siz: " : l.who === "coach" ? "Koç: " : ""}{l.text}</div>) : <div className="l-system">Henüz konuşma yok.</div>}
              </div>
            </details>
            <p className="small fine">*Her simüle bekleme günü için €400 varsayılmıştır (örnek değer). Yapay zekâ yanıtları hata yapabilir; mevzuatı resmî kaynaktan doğrulayın.</p>
          </div>
        </div>
      </section>

      {(s.evaluating || s.result) && (
        <section className="band res" ref={resRef}>
          <div className="wrap">
            {s.evaluating || !s.result ? <h2 className="rt">Değerlendiriliyor…</h2> : (() => {
              const r = s.result!;
              const rows: [string, number, number][] = [["İkna başarısı", r.ikna, r.weights[0]], ["Evrak tutarlılığı tespiti", r.evrak, r.weights[1]], ["Mevzuat ve prosedür", r.mevzuat, r.weights[2]], ["Kriz süresi", r.sure, r.weights[3]]];
              return (<>
                <h2 className="rt">{r.total >= 75 ? "Sınırı geçtiniz" : r.total >= 50 ? "Geçtiniz, ama pahalıya mal oldu" : "Bu tutumla araç sınırda bekler"}</h2>
                <p className="small">{VERDICT[s.verdict] ?? s.verdict} · {s.mode === "driver" ? "Şoför modu" : "Operasyon modu"} · {s.turns} tur · simüle bekleme {Math.round(s.delayH)} saat · kayda geçti</p>
                <div className="score">
                  <div className="big"><div><b>{r.total}</b><div className="small">/ 100 genel puan</div></div></div>
                  <div>
                    {rows.map(([l, v, w]) => <div className="row" key={l}><span>{l} <i className="small">%{Math.round(w * 100)}</i></span><div className="hbar"><i style={{ width: Math.max(0, Math.min(100, v)) + "%" }} /></div><b>{Math.round(v)}</b></div>)}
                    <p className="small">Evrak puanının yarısı işaretlediğiniz alanlardan (yanlış işaret −10), yarısı konuşmadan gelir. Yanlış işaretli alan: {r.falseFlags}.</p>
                  </div>
                </div>
                <div className="cols">
                  <div><h3>Evraktaki tutarsızlıklar</h3>{r.issues.map((i) => <div key={i.title} className={"iss " + (i.found ? "y" : "n")}><b>{i.found ? "✓ Buldunuz" : "✗ Kaçırdınız"} — {i.title}</b><br /><span className="small">{i.explain}</span></div>)}</div>
                  <div><h3>Güçlü yönler</h3><ul>{r.guclu.map((x) => <li key={x}>{x}</li>)}</ul><h3 style={{ marginTop: 14 }}>Geliştirilecekler</h3><ul>{r.gelistir.map((x) => <li key={x}>{x}</li>)}</ul></div>
                </div>
                {r.qa?.length ? (
                  <details className="ideal qa">
                    <summary><h3>Soru soru karşılaştırma</h3><span className="small">Memurun sorusu, sizin cevabınız ve örnek ideal cevap. Senaryoyu tekrar oynayacaksanız kapalı bırakın.</span></summary>
                    <ol>{r.qa.map((x, i) => (
                      <li key={i}>
                        <p><b>Memur:</b> {x.q}</p>
                        <p className="you"><b>Sizin cevabınız:</b> {x.a}</p>
                        {x.ideal && <p className="best"><b>İdeal cevap:</b> {x.ideal}</p>}
                      </li>
                    ))}</ol>
                  </details>
                ) : r.ideal ? <details className="ideal qa"><summary><h3>Örnek ideal cevap</h3></summary><p>{r.ideal}</p></details> : null}
                <p style={{ marginTop: 16 }}><button className="go" onClick={() => { window.scrollTo({ top: 0, behavior: "smooth" }); start(); }}>Aynı senaryoyu tekrar oyna</button></p>
              </>);
            })()}
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section className="band">
          <div className="wrap">
            <h2 className="h2">Son tatbikatlarım</h2>
            <div className="scroll"><table>
              <thead><tr><th>Tarih</th><th>Senaryo</th><th>Mod</th><th>Sonuç</th><th className="n">Puan</th></tr></thead>
              <tbody>{recent.map((r) => <tr key={r.id}><td>{new Date(r.createdAt).toLocaleDateString("tr-TR")}</td><td>{scenarioName(scenarios, r.scenarioId)}</td><td>{r.mode === "ops" ? "Operasyon" : "Şoför"}</td><td>{VERDICT[r.verdict] ?? r.verdict}</td><td className="n">{r.total}</td></tr>)}</tbody>
            </table></div>
          </div>
        </section>
      )}

      <style>{`
.t1{font-size:clamp(28px,4vw,42px);font-weight:700;margin-bottom:12px}
.scs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px}
.sc{text-align:left;background:var(--asph2);border:2px solid #333a43;border-radius:10px;padding:12px 14px;color:#eef0f2;min-height:44px}
.sc[aria-pressed=true]{border-color:var(--yel);background:#2c3139}
.sc b{display:block;font-family:var(--f-head);font-size:21px;font-weight:600}
.sc i{font-style:normal;font-size:14px;color:#aeb5be}
.ctl{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:16px}
.ctl .ghost{color:#eef0f2}
.seg button:disabled{opacity:.6;cursor:default}
.eng{color:#aeb5be!important;margin:12px 0 10px}
.h2{font-size:28px;font-weight:600;margin-bottom:4px}
.simgrid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:24px;align-items:start}
@media(max-width:900px){.simgrid{grid-template-columns:minmax(0,1fr)}.booth{order:-1}}
.tabs{display:flex;gap:6px;overflow-x:auto;margin:12px 0 0;padding-bottom:2px}
.tab{flex:none;border:1px solid var(--line);border-bottom:0;background:var(--card);border-radius:8px 8px 0 0;padding:10px 14px;min-height:44px;font-weight:500}
.tab[aria-selected=true]{background:var(--paper);border-color:var(--ink);font-weight:600}
.paper{background:var(--paper);border:1px solid var(--ink);border-radius:0 8px 8px 8px;padding:18px 20px 20px;position:relative;box-shadow:0 10px 0 -4px var(--line)}
.paper h3{font-size:24px;font-weight:600}
.paper .no{font-size:14px;color:var(--mut);margin:2px 0 12px}
.stamp{position:absolute;right:16px;top:14px;border:3px solid var(--red);color:var(--red);font-family:var(--f-head);font-weight:700;font-size:15px;padding:2px 10px;border-radius:6px;transform:rotate(-8deg);opacity:.8}
.fld{display:grid;grid-template-columns:minmax(0,10em) minmax(0,1fr);gap:4px 12px;border-top:1px dashed var(--line);padding:6px 0;align-items:center}
.fld span{font-size:14px;color:var(--mut)}
.val{font-size:16px;text-align:left;background:transparent;border:1px solid transparent;border-radius:6px;padding:8px;min-height:40px;overflow-wrap:anywhere}
.val:hover{border-color:var(--line)}
.val.f{border-color:var(--red);background:light-dark(#fdecea,#3a1f1d);color:var(--red);font-weight:700}
.val.f::after{content:" ⚑"}
.val.hit{outline:2px solid var(--ok);outline-offset:1px}
.val:disabled{cursor:default}
@media(max-width:520px){.fld{grid-template-columns:minmax(0,1fr)}.stamp{display:none}}
.hint{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:10px}
.booth{background:var(--asph);color:#eef0f2;border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:12px;--stage-max:min(48vh,440px)}
.booth .stage{aspect-ratio:auto;height:min(48vh,440px)}
.booth h2{font-size:26px;font-weight:600}
.meters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.m{background:var(--asph2);border-radius:8px;padding:8px 10px}
.m span{display:block;font-size:13px;color:#aeb5be}
.m b{font-family:var(--f-head);font-size:26px;font-weight:600;white-space:nowrap}
.mbar{height:6px;background:#3a414b;border-radius:3px;margin-top:4px;overflow:hidden}.mbar i{display:block;height:100%;transition:width .4s}
.talk{display:flex;align-items:center;gap:16px;justify-content:center;padding:4px 0}
.ptt{width:88px;height:88px;border-radius:50%;border:0;background:#2b3240;color:#eef0f2;font-size:34px;flex:none;position:relative}
.ptt:disabled{opacity:.4;cursor:default}
.ptt.on{background:var(--red);color:#fff}
.ptt.on::after{content:"";position:absolute;inset:-8px;border-radius:50%;border:3px solid var(--red);animation:pulse 1.2s infinite}
@keyframes pulse{from{transform:scale(.9);opacity:1}to{transform:scale(1.25);opacity:0}}
.st b{display:block;font-family:var(--f-head);font-size:22px;font-weight:600}
.st span{font-size:14px;color:#aeb5be}
.kb{display:flex;gap:8px}.kb input{flex:1;background:#101317;border:1px solid #444c56;border-radius:8px;padding:10px;font-size:16px;color:#eef0f2}
.note{margin:0;font-size:14px;color:#ffd66b}
.capt{color:#aeb5be!important;display:flex;gap:6px;align-items:center}
.dk summary{cursor:pointer;color:#aeb5be;font-size:14px;min-height:36px;display:flex;align-items:center}
.log{background:#101317;border-radius:10px;padding:10px;max-height:260px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;font-size:15px}
.l-officer{color:#b9cbff}.l-user{color:#ffe08a}.l-system{color:#aeb5be;font-size:13px}.l-coach{color:#ffd66b;font-size:14px;border-left:3px dashed #6b5a1c;padding-left:8px}
.fine{color:#8e96a0!important;margin:0}
@media(max-width:520px){.m b{font-size:21px}}
.res{background:var(--paper);border-top:1px solid var(--line)}
.rt{font-size:clamp(30px,4vw,44px);font-weight:700}
.score{display:grid;grid-template-columns:minmax(0,220px) minmax(0,1fr);gap:28px;margin-top:18px;align-items:start}
@media(max-width:700px){.score{grid-template-columns:minmax(0,1fr)}}
.big{border:4px solid var(--blue);border-radius:50%;aspect-ratio:1;display:grid;place-items:center;text-align:center;max-width:220px}
.big b{font-family:var(--f-head);font-size:clamp(56px,9vw,80px);line-height:1;color:var(--blue)}
.row{display:grid;grid-template-columns:minmax(0,13em) minmax(0,1fr) 3em;gap:12px;align-items:center;margin:8px 0}
.row b{text-align:right}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:20px;margin-top:22px}
.cols h3,.ideal h3{font-size:22px;font-weight:600;margin-bottom:6px}
.cols ul{margin:0;padding-left:1.2em}
.iss{border-left:4px solid var(--line);padding:4px 0 4px 12px;margin:8px 0}
.iss.y{border-color:var(--ok)}.iss.n{border-color:var(--red)}
.ideal{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin-top:18px}.ideal p{margin:0}
.qa summary{cursor:pointer;min-height:44px;display:flex;flex-direction:column;justify-content:center;gap:2px}
.qa summary h3{margin:0}
.qa ol{margin:12px 0 0;padding-left:1.4em;display:grid;gap:14px}
.qa li p{margin:2px 0}
.qa .you{border-left:3px solid var(--yel);padding-left:8px}
.qa .best{border-left:3px solid var(--ok);padding-left:8px}
@media(max-width:600px){.scs{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:4px}.scs .sc{flex:0 0 78%;scroll-snap-align:start}.booth .stage{height:min(40vh,320px)}}
`}</style>
    </main>
  );

}
