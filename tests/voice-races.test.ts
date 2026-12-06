import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createOfficerVoice, type SimliLike } from "@/app/sim/officer-voice";

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

describe("#4 ses/video zamanlayıcı ve yarım kalan istek yarış durumları", () => {
  it("scheduleDisconnect sonrası yeni oyun başlayınca eski zamanlayıcı aktif Simli videosunu kesmez", async () => {
    let stopCalls = 0;
    const fakeSimli: SimliLike = {
      on() { return fakeSimli as never; },
      start: async () => {},
      stop: async () => { stopCalls++; },
      sendAudioData() {},
      ClearBuffer() {},
    };
    const voice = createOfficerVoice({
      fetchImpl: async () => new Response(JSON.stringify({ session_token: "tok" }), { status: 200 }),
      createSimli: async () => fakeSimli,
      setLevel: () => {},
      onVideoLive: () => {},
      onNotice: () => {},
      raf: () => 1,
      caf: () => {},
    });

    assert.equal(await voice.connectSimli(), true);
    voice.scheduleDisconnect(25);
    // Kullanıcı 25ms dolmadan tekrar oyna dedi
    voice.cancelDisconnect();
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(stopCalls, 0);
    assert.equal(voice.hasSimli(), true);
  });

  it("TTS isteği sürerken stopSpeaking çağrılınca geç gelen ses çalınmaz", async () => {
    const ttsRes = deferred<Response>();
    let played = false;
    let aborted = false;
    const fakeCtx = {
      state: "running",
      resume: async () => {},
      close: async () => { fakeCtx.state = "closed"; },
      createBuffer: (_ch: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
      createAnalyser: () => ({ fftSize: 512, connect() {}, getByteTimeDomainData(a: Uint8Array) { a.fill(128); } }),
      createBufferSource: () => {
        const node = {
          buffer: null as unknown,
          onended: null as (() => void) | null,
          connect() {},
          start() { played = true; queueMicrotask(() => node.onended?.()); },
          stop() {},
        };
        return node;
      },
      destination: {},
    };
    const voice = createOfficerVoice({
      createAudioContext: () => fakeCtx as unknown as AudioContext,
      fetchImpl: async (_url, init) => {
        init?.signal?.addEventListener("abort", () => { aborted = true; });
        return ttsRes.promise;
      },
      setLevel: () => {},
      onVideoLive: () => {},
      onNotice: () => {},
      raf: () => 1,
      caf: () => {},
    });

    const p = voice.speak("Eski senaryo", "tr", true);
    await new Promise((r) => setTimeout(r, 5));
    voice.stopSpeaking();
    ttsRes.resolve(new Response(new Int16Array([0, 1000, -1000, 0]).buffer, { status: 200 }));
    await p;
    assert.equal(aborted, true);
    assert.equal(played, false);
  });

  it("connectSimli beklerken dispose çağrılınca canlı video açılmaz", async () => {
    const tokRes = deferred<Response>();
    const liveEvents: boolean[] = [];
    const fakeSimli: SimliLike = {
      on() { return fakeSimli as never; },
      start: async () => {},
      stop: async () => {},
      sendAudioData() {},
      ClearBuffer() {},
    };
    const voice = createOfficerVoice({
      fetchImpl: async () => tokRes.promise,
      createSimli: async () => fakeSimli,
      setLevel: () => {},
      onVideoLive: (v) => liveEvents.push(v),
      onNotice: () => {},
      raf: () => 1,
      caf: () => {},
    });

    const p = voice.connectSimli();
    await new Promise((r) => setTimeout(r, 5));
    voice.dispose();
    tokRes.resolve(new Response(JSON.stringify({ session_token: "tok" }), { status: 200 }));
    const ok = await p;
    assert.equal(ok, false);
    assert.equal(voice.hasSimli(), false);
    assert.equal(liveEvents.includes(true), false);
  });

  it("tarayıcı speechSynthesis hiç konuşmaya başlamazsa (ör. Linux ses yok) 25 sn beklemeden hızlıca biter", async () => {
    const prevSS = (globalThis as Record<string, unknown>).speechSynthesis;
    const prevUtt = (globalThis as Record<string, unknown>).SpeechSynthesisUtterance;
    (globalThis as Record<string, unknown>).speechSynthesis = {
      speaking: false,
      pending: false,
      cancel() {},
      speak() {},
      getVoices() { return []; },
    };
    (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = class {
      text: string;
      lang = "";
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(t: string) { this.text = t; }
    };
    try {
      const voice = createOfficerVoice({
        setLevel: () => {},
        onVideoLive: () => {},
        onNotice: () => {},
        raf: () => 1,
        caf: () => {},
        speechStartGraceMs: 40,
      });
      const t0 = Date.now();
      await voice.speak("Çok uzun bir açılış cümlesi ki normalde yirmi saniyeden uzun sürerdi.", "tr", false);
      assert.ok(Date.now() - t0 < 300, "sessiz speechSynthesis 300ms altında çözülmeli");
    } finally {
      (globalThis as Record<string, unknown>).speechSynthesis = prevSS;
      (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = prevUtt;
    }
  });
});
