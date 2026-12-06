import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createOfficerVoice, pickVoice } from "@/app/sim/officer-voice";
import { createSpeechInput, type SR } from "@/app/sim/speech-input";

describe("#17 simülatör ses ve mikrofon modüllerinin ayrılması", () => {
  it("pickVoice verilen dile uygun kadın sesi seçer", () => {
    const voices = [
      { name: "Ahmet", lang: "tr-TR" },
      { name: "Emel", lang: "tr-TR" },
      { name: "David", lang: "en-US" },
    ] as SpeechSynthesisVoice[];
    assert.equal(pickVoice("tr", voices)?.name, "Emel");
    assert.equal(pickVoice("en", voices)?.name, "David");
  });

  it("createOfficerVoice PCM ses verisini AudioContext üzerinden çalar ve bitince çözülür", async () => {
    let started = false;
    let level = 0;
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
          start() { started = true; queueMicrotask(() => node.onended?.()); },
          stop() {},
        };
        return node;
      },
      destination: {},
    };
    const voice = createOfficerVoice({
      createAudioContext: () => fakeCtx as unknown as AudioContext,
      fetchImpl: async () => new Response(new Int16Array([0, 1000, -1000, 0]).buffer, { status: 200 }),
      setLevel: (v) => { level = v; },
      onVideoLive: () => {},
      onNotice: () => {},
      raf: () => 1,
      caf: () => {},
    });
    await voice.speak("Merhaba", "tr", true);
    assert.equal(started, true);
    assert.equal(level, 0);
  });

  it("createSpeechInput kesinleşen konuşmayı onFinal ile iletir", () => {
    let instance: SR | null = null;
    class FakeSR implements SR {
      lang = ""; continuous = false; interimResults = false;
      onresult: SR["onresult"] = null; onerror: SR["onerror"] = null; onend: SR["onend"] = null;
      constructor() { instance = this; }
      start() {}
      stop() { this.onend?.(); }
      abort() {}
    }
    const partials: string[] = [];
    const finals: string[] = [];
    const mic = createSpeechInput({
      getCtor: () => FakeSR,
      onPartial: (t) => partials.push(t),
      onFinal: (t) => finals.push(t),
      onEmpty: () => {},
      onError: () => {},
      onUnsupported: () => {},
    });
    assert.equal(mic.start("tr"), true);
    instance!.onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "Çeki listesinde yazıyor" } }],
    });
    mic.stop();
    assert.deepEqual(partials, ["Çeki listesinde yazıyor"]);
    assert.deepEqual(finals, ["Çeki listesinde yazıyor"]);
  });
});
