import { currentUser } from "@/lib/auth";
import { bad, body, str } from "@/lib/http";
import { allow } from "@/lib/ratelimit";

// ElevenLabs ile metni 16 kHz, 16-bit, mono ham PCM sese çevirir (Simli'nin beklediği biçim).
export async function POST(req: Request) {
  const u = await currentUser(); if (!u) return bad("Giriş gerekli", 401);
  const key = process.env.ELEVENLABS_API_KEY; if (!key) return bad("Ses servisi yapılandırılmamış", 501);
  if (!allow("tts:" + u.id, 40, 10 * 60e3)) return bad("Çok fazla ses isteği.", 429);
  const b = await body(req);
  const text = str(b.text, 700); if (!text) return bad("Metin boş");
  const voice = process.env.ELEVENLABS_VOICE_ID || "EXAVITQu4vr4xnSDxMaL";
  const model = process.env.ELEVENLABS_MODEL || "eleven_flash_v2_5";
  // Dil zorlaması yalnızca v2.5 (flash/turbo) modellerinde destekleniyor.
  const lang = /v2_5/.test(model) ? { language_code: b.lang === "en" ? "en" : "tr" } : {};
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=pcm_16000`, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/pcm" },
    body: JSON.stringify({ text, model_id: model, ...lang, voice_settings: { stability: 0.55, similarity_boost: 0.75, style: 0.2 } }),
  });
  if (!r.ok) { console.error("ElevenLabs", r.status, (await r.text()).slice(0, 300)); return bad("Ses üretilemedi", 502); }
  return new Response(await r.arrayBuffer(), { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
}
