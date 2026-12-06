import type { SimliClient as SimliClientT } from "simli-client";
import type { Lang } from "@/lib/scenarios";

const FEMALE = /female|kad[ıi]n|emel|seda|yelda|filiz|zira|aria|jenny|sonia|libby|hazel|susan|samantha|serena|kate|moira|tessa|karen|catherine|natasha|clara|emma|ava|michelle|google uk english female|google us english/i;
const MALE = /\bmale\b|erkek|ahmet|tolga|david|guy|ryan|george|mark|daniel|thomas|james|alex|fred|oliver|arthur/i;

export function pickVoice(lang: Lang, voices?: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const list = voices ?? (typeof speechSynthesis !== "undefined" ? speechSynthesis.getVoices() : []);
  const vs = list.filter((x) => x.lang.toLowerCase().startsWith(lang));
  return vs.find((x) => FEMALE.test(x.name)) ?? vs.find((x) => !MALE.test(x.name)) ?? vs[0];
}

export type SimliLike = Pick<SimliClientT, "on" | "start" | "stop" | "sendAudioData" | "ClearBuffer">;

export type OfficerVoiceDeps = {
  createAudioContext?: () => AudioContext;
  fetchImpl?: typeof fetch;
  createSimli?: (token: string) => Promise<SimliLike | null>;
  setLevel: (v: number) => void;
  onVideoLive: (live: boolean) => void;
  onNotice: (msg: string) => void;
  raf?: typeof requestAnimationFrame;
  caf?: typeof cancelAnimationFrame;
  speechStartGraceMs?: number;
};

export function createOfficerVoice(deps: OfficerVoiceDeps) {
  const fetchImpl: typeof fetch = deps.fetchImpl ?? ((u, i) => fetch(u, i));
  const raf = deps.raf ?? ((cb: FrameRequestCallback) => requestAnimationFrame(cb));
  const caf = deps.caf ?? ((id: number) => cancelAnimationFrame(id));
  const mkAudio = deps.createAudioContext ?? (() => new AudioContext());
  const speechStartGraceMs = deps.speechStartGraceMs ?? 1200;

  let ctx: AudioContext | null = null;
  let simli: SimliLike | null = null;
  let silentWaiter: (() => void) | null = null;
  let endSpeak: (() => void) | null = null;
  let speakGen = 0;
  let speakAbort: AbortController | null = null;
  let connGen = 0;
  let connAbort: AbortController | null = null;
  let disconnectTimer: ReturnType<typeof setTimeout> | null = null;

  function cancelDisconnect() {
    if (disconnectTimer) { clearTimeout(disconnectTimer); disconnectTimer = null; }
  }

  function ensureAudio() {
    cancelDisconnect();
    if (!ctx || ctx.state === "closed") ctx = mkAudio();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  async function connectSimli(): Promise<boolean> {
    cancelDisconnect();
    if (simli) return true;
    const myGen = ++connGen;
    connAbort?.abort();
    const ctrl = new AbortController();
    connAbort = ctrl;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    try {
      const r = await fetchImpl("/api/simli-token", { method: "POST", signal: ctrl.signal });
      if (myGen !== connGen) return false;
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "jeton alınamadı");
      const { session_token } = await r.json();
      if (myGen !== connGen) return false;
      const c = deps.createSimli ? await deps.createSimli(session_token) : null;
      if (!c || myGen !== connGen) { c?.stop().catch(() => {}); return false; }
      c.on("silent", () => { const w = silentWaiter; silentWaiter = null; w?.(); });
      c.on("error", (d) => deps.onNotice("Avatar hatası: " + d));
      c.on("stop", () => { if (simli === c) { simli = null; deps.onVideoLive(false); } });
      await Promise.race([
        c.start(),
        new Promise((_, rej) => { timeoutId = setTimeout(() => rej(new Error("zaman aşımı")), 20000); }),
      ]);
      if (myGen !== connGen) { c.stop().catch(() => {}); return false; }
      simli = c;
      deps.onVideoLive(true);
      return true;
    } catch (e) {
      if (myGen !== connGen) return false;
      deps.onNotice("Canlı video avatar açılamadı, çizim avatarla devam ediliyor (" + (e as Error).message + ").");
      return false;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      if (connAbort === ctrl) connAbort = null;
    }
  }

  function scheduleDisconnect(ms: number) {
    cancelDisconnect();
    disconnectTimer = setTimeout(() => {
      disconnectTimer = null;
      simli?.stop().catch(() => {});
      simli = null;
      deps.onVideoLive(false);
    }, ms);
  }

  async function speak(text: string, lang: Lang, ttsEnabled: boolean): Promise<void> {
    const myGen = ++speakGen;
    speakAbort?.abort();
    const ctrl = new AbortController();
    speakAbort = ctrl;
    let pcm: ArrayBuffer | null = null;
    if (ttsEnabled) {
      try {
        const r = await fetchImpl("/api/tts", {
          method: "POST",
          signal: ctrl.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, lang }),
        });
        if (r.ok) pcm = await r.arrayBuffer();
      } catch { /* iptal veya ağ hatası */ }
    }
    if (speakAbort === ctrl) speakAbort = null;
    if (myGen !== speakGen) return;

    if (pcm && pcm.byteLength > 0 && simli) {
      const c = simli, bytes = new Uint8Array(pcm);
      const dur = bytes.length / 32000; // 16 kHz × 2 bayt
      await new Promise<void>((res) => {
        let done = false;
        let armT: ReturnType<typeof setTimeout> | null = null;
        let maxT: ReturnType<typeof setTimeout> | null = null;
        const fin = () => {
          if (done) return;
          done = true;
          if (armT) clearTimeout(armT);
          if (maxT) clearTimeout(maxT);
          if (silentWaiter === fin) silentWaiter = null;
          if (endSpeak === fin) endSpeak = null;
          res();
        };
        endSpeak = fin;
        armT = setTimeout(() => { if (!done) silentWaiter = fin; }, 600);
        maxT = setTimeout(fin, dur * 1000 + 2500);
        for (let i = 0; i < bytes.length; i += 6000) c.sendAudioData(bytes.slice(i, i + 6000));
      });
      return;
    }
    if (pcm && pcm.byteLength > 0) {
      const ac = ensureAudio();
      const i16 = new Int16Array(pcm.slice(0, pcm.byteLength - (pcm.byteLength % 2)));
      const buf = ac.createBuffer(1, i16.length, 16000), ch = buf.getChannelData(0);
      for (let i = 0; i < i16.length; i++) ch[i] = i16[i] / 32768;
      const node = ac.createBufferSource(); node.buffer = buf;
      const an = ac.createAnalyser(); an.fftSize = 512; node.connect(an); an.connect(ac.destination);
      const data = new Uint8Array(an.fftSize);
      let rafId = 0;
      const meter = () => {
        an.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += ((v - 128) / 128) ** 2;
        deps.setLevel(Math.sqrt(sum / data.length) * 3);
        rafId = raf(meter);
      };
      await new Promise<void>((res) => {
        let done = false;
        const fin = () => { if (done) return; done = true; caf(rafId); deps.setLevel(0); endSpeak = null; res(); };
        endSpeak = () => { try { node.stop(); } catch {} fin(); };
        node.onended = fin; node.start(); meter();
      });
      return;
    }
    // Son çare: tarayıcının kendi sesi
    await new Promise<void>((res) => {
      let done = false;
      let rafId = 0;
      let startT: ReturnType<typeof setTimeout> | null = null;
      let fbT: ReturnType<typeof setTimeout> | null = null;
      const t0 = performance.now();
      const fin = () => {
        if (done) return;
        done = true;
        if (startT) clearTimeout(startT);
        if (fbT) clearTimeout(fbT);
        caf(rafId); deps.setLevel(0); endSpeak = null; res();
      };
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang === "en" ? "en-GB" : "tr-TR";
        const v = pickVoice(lang); if (v) u.voice = v;
        u.onend = fin; u.onerror = fin;
        const wob = () => {
          const t = performance.now() - t0;
          deps.setLevel(0.25 + 0.5 * Math.abs(Math.sin(t / 85)) * Math.abs(Math.sin(t / 230 + 1)));
          rafId = raf(wob);
        };
        endSpeak = () => { speechSynthesis.cancel(); fin(); };
        speechSynthesis.speak(u); wob();
        // Linux gibi tarayıcı sesi olmayan ortamlarda konuşma hiç başlamazsa 25 sn bekleme.
        startT = setTimeout(() => { if (!done && !speechSynthesis.speaking && !speechSynthesis.pending) fin(); }, speechStartGraceMs);
        fbT = setTimeout(() => { if (endSpeak && !speechSynthesis.speaking) fin(); }, text.length * 110 + 4000);
      } catch { fbT = setTimeout(fin, text.length * 60); }
    });
  }

  function stopSpeaking() {
    speakGen++;
    speakAbort?.abort();
    speakAbort = null;
    try { simli?.ClearBuffer(); } catch {}
    endSpeak?.();
  }

  function dispose() {
    cancelDisconnect();
    connGen++;
    connAbort?.abort();
    connAbort = null;
    stopSpeaking();
    simli?.stop().catch(() => {}); simli = null;
    deps.onVideoLive(false);
    ctx?.close().catch(() => {}); ctx = null;
  }

  return { ensureAudio, connectSimli, scheduleDisconnect, cancelDisconnect, speak, stopSpeaking, dispose, hasSimli: () => !!simli };
}
