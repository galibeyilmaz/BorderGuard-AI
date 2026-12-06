import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createSpeechInput, shouldHandleSpaceShortcut, type SR } from "@/app/sim/speech-input";

describe("#5 mikrofon ara metin kaybı, sessizlik zamanlayıcısı ve Boşluk kısayolu", () => {
  it("erken kapatıldığında henüz kesinleşmemiş (interim) konuşmayı silmeden gönderir", () => {
    let instance: SR | null = null;
    class FakeSR implements SR {
      lang = ""; continuous = false; interimResults = false;
      onresult: SR["onresult"] = null; onerror: SR["onerror"] = null; onend: SR["onend"] = null;
      constructor() { instance = this; }
      start() {}
      stop() { this.onend?.(); }
      abort() {}
    }
    const finals: string[] = [];
    let empties = 0;
    const mic = createSpeechInput({
      getCtor: () => FakeSR,
      onPartial: () => {},
      onFinal: (t) => finals.push(t),
      onEmpty: () => { empties++; },
      onError: () => {},
      onUnsupported: () => {},
    });

    mic.start("tr");
    instance!.onresult?.({
      resultIndex: 0,
      results: [{ isFinal: false, 0: { transcript: "Çeki listesine bakalım" } }],
    });
    mic.stop();
    assert.deepEqual(finals, ["Çeki listesine bakalım"]);
    assert.equal(empties, 0);
  });

  it("yalnızca interim metin geldiğinde sessizlik süresi dolunca mikrofonu otomatik bitirir", async () => {
    let instance: SR | null = null;
    class FakeSR implements SR {
      lang = ""; continuous = false; interimResults = false;
      onresult: SR["onresult"] = null; onerror: SR["onerror"] = null; onend: SR["onend"] = null;
      constructor() { instance = this; }
      start() {}
      stop() { this.onend?.(); }
      abort() {}
    }
    const finals: string[] = [];
    const mic = createSpeechInput({
      getCtor: () => FakeSR,
      onPartial: () => {},
      onFinal: (t) => finals.push(t),
      onEmpty: () => {},
      onError: () => {},
      onUnsupported: () => {},
      silenceMs: 25,
      idleMs: 200,
    });

    mic.start("tr");
    instance!.onresult?.({
      resultIndex: 0,
      results: [{ isFinal: false, 0: { transcript: "Kantar fişi mevcut" } }],
    });
    await new Promise((r) => setTimeout(r, 60));
    mic.abort();
    assert.deepEqual(finals, ["Kantar fişi mevcut"]);
  });

  it("Boşluk kısayolu düğme odaklıyken çalışır ama yazı kutusunda çalışmaz", () => {
    const buttonTarget = { tagName: "BUTTON", isContentEditable: false } as unknown as EventTarget;
    const inputTarget = { tagName: "INPUT", isContentEditable: false } as unknown as EventTarget;
    const textareaTarget = { tagName: "TEXTAREA", isContentEditable: false } as unknown as EventTarget;
    const editableTarget = { tagName: "DIV", isContentEditable: true } as unknown as EventTarget;

    assert.equal(shouldHandleSpaceShortcut({ code: "Space", target: buttonTarget }, true), true);
    assert.equal(shouldHandleSpaceShortcut({ code: "Space", target: buttonTarget }, false), false);
    assert.equal(shouldHandleSpaceShortcut({ code: "Space", target: inputTarget }, true), false);
    assert.equal(shouldHandleSpaceShortcut({ code: "Space", target: textareaTarget }, true), false);
    assert.equal(shouldHandleSpaceShortcut({ code: "Space", target: editableTarget }, true), false);
  });
});
