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

const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

export function shouldHandleSpaceShortcut(e: { code: string; target: EventTarget | null }, live: boolean): boolean {
  if (e.code !== "Space" || !live) return false;
  const el = e.target as { tagName?: string; isContentEditable?: boolean } | null;
  if (!el) return true;
  if (el.isContentEditable) return false;
  if (typeof el.tagName === "string" && EDITABLE_TAGS.has(el.tagName.toUpperCase())) return false;
  return true;
}

export function createSpeechInput(deps: SpeechInputDeps) {
  const getCtor = deps.getCtor ?? defaultCtor;
  const silenceMs = deps.silenceMs ?? 1800;
  const idleMs = deps.idleMs ?? 12000;

  let rec: SR | null = null;
  let active = false;
  let heard = "";
  let interim = "";
  let silT: ReturnType<typeof setTimeout> | null = null;
  let stopT: ReturnType<typeof setTimeout> | null = null;

  function clearTimers() {
    if (silT) { clearTimeout(silT); silT = null; }
    if (stopT) { clearTimeout(stopT); stopT = null; }
  }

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
      interim = par.trim();
      deps.onPartial((heard + " " + interim).trim());
      armSilence(silenceMs);
    };
    r.onerror = (e) => deps.onError(e.error);
    r.onend = () => { if (active) finish(); };
    rec = r;
    return r;
  }

  function armSilence(ms: number) {
    if (silT) clearTimeout(silT);
    silT = setTimeout(() => { if (active && (heard || interim)) stop(); }, ms);
  }

  function finish() {
    clearTimers();
    if (!active) return;
    active = false;
    const x = (heard + " " + interim).trim();
    heard = "";
    interim = "";
    if (!x) { deps.onEmpty(); return; }
    deps.onFinal(x);
  }

  function start(lang: Lang): boolean {
    const r = getRec();
    if (!r) { deps.onUnsupported(); return false; }
    clearTimers();
    heard = "";
    interim = "";
    active = true;
    try { r.lang = lang === "en" ? "en-US" : "tr-TR"; r.start(); } catch { /* zaten açık */ }
    silT = setTimeout(() => { if (active && !heard && !interim) stop(); }, idleMs);
    return true;
  }

  function stop() {
    if (silT) { clearTimeout(silT); silT = null; }
    try { rec?.stop(); } catch {}
    if (active) {
      if (stopT) clearTimeout(stopT);
      stopT = setTimeout(() => { if (active) finish(); }, 800);
    }
  }

  function abort() {
    active = false;
    heard = "";
    interim = "";
    clearTimers();
    try { rec?.abort(); } catch {}
  }

  return { isSupported: () => !!getRec(), start, stop, abort };
}
