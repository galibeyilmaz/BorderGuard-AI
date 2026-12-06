import type { Lang } from "@/lib/scenarios";

// Tarayıcı konuşma tanıma (Chrome / Edge / Safari)
export type SRResultEvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

export type SR = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SRResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export type SRCtor = new () => SR;

export type SpeechInputDeps = {
  getCtor?: () => SRCtor | null;
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  onEmpty: () => void;
  onError: (err: string) => void;
  onUnsupported: () => void;
  silenceMs?: number;
  idleMs?: number;
};

function defaultCtor(): SRCtor | null {
  if (typeof window === "undefined") return null;
  const W = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return W.SpeechRecognition || W.webkitSpeechRecognition || null;
}

export function shouldHandleSpaceShortcut(e: { code: string; target: EventTarget | null }, live: boolean): boolean {
  return e.code === "Space" && live && (typeof document !== "undefined" ? e.target === document.body : false);
}

export function createSpeechInput(deps: SpeechInputDeps) {
  const getCtor = deps.getCtor ?? defaultCtor;
  const silenceMs = deps.silenceMs ?? 1800;
  const idleMs = deps.idleMs ?? 12000;

  let rec: SR | null = null;
  let active = false;
  let heard = "";
  let silT: ReturnType<typeof setTimeout> | null = null;

  function getRec(): SR | null {
    if (rec) return rec;
    const C = getCtor();
    if (!C) return null;
    const r = new C();
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let fin = "", par = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const x = e.results[i];
        if (x.isFinal) fin += x[0].transcript;
        else par += x[0].transcript;
      }
      if (fin) heard = (heard + " " + fin).trim();
      deps.onPartial((heard + " " + par).trim());
      armSilence(silenceMs);
    };
    r.onerror = (e) => deps.onError(e.error);
    r.onend = () => { if (active) finish(); };
    rec = r;
    return r;
  }

  function armSilence(ms: number) {
    if (silT) clearTimeout(silT);
    silT = setTimeout(() => { if (active && heard) stop(); }, ms);
  }

  function finish() {
    if (silT) clearTimeout(silT);
    if (!active) return;
    active = false;
    const x = heard.trim();
    heard = "";
    if (!x) { deps.onEmpty(); return; }
    deps.onFinal(x);
  }

  function start(lang: Lang): boolean {
    const r = getRec();
    if (!r) { deps.onUnsupported(); return false; }
    heard = "";
    active = true;
    try { r.lang = lang === "en" ? "en-US" : "tr-TR"; r.start(); } catch { /* zaten açık */ }
    if (silT) clearTimeout(silT);
    silT = setTimeout(() => { if (active && !heard) stop(); }, idleMs);
    return true;
  }

  function stop() {
    if (silT) clearTimeout(silT);
    try { rec?.stop(); } catch {}
    setTimeout(() => { if (active) finish(); }, 800);
  }

  function abort() {
    active = false;
    heard = "";
    if (silT) clearTimeout(silT);
    try { rec?.abort(); } catch {}
  }

  return { isSupported: () => !!getRec(), start, stop, abort };
}
