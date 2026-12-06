import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createOfficerVoice } from "@/app/sim/officer-voice";

describe("#2 senaryo değişimi sonrası AudioContext yeniden açılma", () => {
  it("dispose() ile kapatılan AudioContext yerine bir sonraki speak() çağrısında yenisini açar", async () => {
    let created = 0;
    const makeCtx = () => {
      created++;
      const c = {
        state: "running" as AudioContextState,
        resume: async () => {},
        close: async () => { c.state = "closed"; },
        createBuffer: (_ch: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
        createAnalyser: () => ({ fftSize: 512, connect() {}, getByteTimeDomainData(a: Uint8Array) { a.fill(128); } }),
        createBufferSource: () => {
          const node = {
            buffer: null as unknown,
            onended: null as (() => void) | null,
            connect() {},
            start() {
              // Gerçek tarayıcıda kapalı AudioContext'te onended hiç tetiklenmez.
              if (c.state === "closed") throw new Error("closed AudioContext");
              queueMicrotask(() => node.onended?.());
            },
            stop() {},
          };
          return node;
        },
        destination: {},
      };
      return c as unknown as AudioContext;
    };

    const voice = createOfficerVoice({
      createAudioContext: makeCtx,
      fetchImpl: async () => new Response(new Int16Array([0, 500, -500, 0]).buffer, { status: 200 }),
      setLevel: () => {},
      onVideoLive: () => {},
      onNotice: () => {},
      raf: () => 1,
      caf: () => {},
    });

    voice.ensureAudio();
    voice.dispose();
    await voice.speak("İkinci senaryo açılışı", "tr", true);
    assert.equal(created, 2);
    assert.equal(voice.ensureAudio().state, "running");
  });
});
