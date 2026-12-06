# BorderGuard AI — sesli gümrük kapısı ve sınır krizi simülatörü

Uluslararası TIR şoförleri ve lojistik operasyon ekipleri için yapay zekâ memurlu, sesli tatbikat platformu.

**Seçilen kategori: A3 — Economy & Productivity** (Meta & YTU Startup House Student Hackathon 2026)

**Problem:** Sınır kapılarında evrak tutarsızlıkları (ağırlık farkı, yanlış GTİP, mühür sorunları) ve memurla yanlış iletişim, TIR'ların saatlerce hatta günlerce beklemesine, muayeneye ayrılmasına veya geri çevrilmesine yol açıyor. Her bekleme günü filo için doğrudan maliyet. Şoförler bu krizleri ancak gerçek sınırda, en pahalı anda öğreniyor.

**Çözüm:** Şoför, gerçek belgelerin kopyasını inceleyip tutarsızlıkları işaretler ve yapay zekâ gümrük memuruyla **sesli** konuşarak krizi çözmeye çalışır. Sonunda puan kartı, kaçırılan tutarsızlıklar ve örnek ideal cevap gelir. Filo yöneticisi tüm şoförlerin gelişimini panelden izler ve kendi vakalarını ekler.

- **Canlı memur avatarı:** Simli ile gerçek zamanlı, dudağı senkron video yüz. Anahtar yoksa çizim avatar.
- **Tamamen sesli:** Memur ElevenLabs ile Türkçe/İngilizce konuşur, şoför mikrofona cevap verir, susunca cevap gider.
- **Yapay zekâ memur:** OpenRouter üzerinden istediğiniz model. Doğru cevaplar senaryo verisinde **sunucuda** durur; tarayıcıya gitmez.
- **Şoför modu / Operasyon modu:** Şoförde davranış ve prosedür, uzmanda mevzuat derinliği ölçülür.
- **Senaryo editörü:** Yönetici, kendi sınır vakalarını kod yazmadan ekler (belgeler, çelişen alanlar, doğru çözüm). Hazır vakalar kopyalanıp uyarlanabilir.
- **Filo yöneticisi paneli:** Ortalama puan, geri çevrilme oranı, beceri alanları, şoför bazında gelişim ve zayıf alan, senaryo kırılımı, şoför ekleme.
- **Güvenlik:** Tüm API anahtarları sunucuda; giriş çerezle (httpOnly JWT); şifreler bcrypt; API'lerde hız sınırı.

## 1. Bilgisayarınızda çalıştırma (5 dakika)

```bash
npm install
cp .env.example .env.local     # anahtarları doldurun (hepsi isteğe bağlı)
npm run dev                    # http://localhost:3000
```

Hiç anahtar girmeseniz bile çalışır: örnek şirket verisiyle **demo modunda** açılır, memur hazır sorularla, tarayıcı sesiyle ve çizim avatarla konuşur. "Şoför olarak dene" / "Filo yöneticisi olarak dene" düğmeleriyle girin.

Demo hesapları: `yonetici@demo.borderguard` ve `sofor@demo.borderguard`, şifre `demo1234`.

## 2. Anahtarlar (hangisi ne işe yarar)

| Değişken | Nereden | Ne açar |
|---|---|---|
| `AUTH_SECRET` | `openssl rand -base64 32` | Oturum güvenliği (**canlıda zorunlu**) |
| `DATABASE_URL` | Vercel → Storage → Neon (ücretsiz başlar) | Kalıcı kayıt: şirketler, şoförler, tatbikatlar |
| `OPENROUTER_API_KEY` | openrouter.ai → Keys | Gerçek yapay zekâ memur ve değerlendirme. Varsayılan model: memur ve puanlama için Meta `meta/muse-ember` (`OPENROUTER_MODEL`, `OPENROUTER_EVAL_MODEL` ile değiştirilebilir) |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | elevenlabs.io → API Keys, Voice Library | Doğal Türkçe/İngilizce memur sesi (varsayılan: kadın ses "Sarah") |
| `SIMLI_API_KEY`, `SIMLI_FACE_ID` | simli.com → panel | Canlı video avatar (ElevenLabs da gerekir) |
| `DEMO_LOGIN` | `on` / `off` | Giriş sayfasındaki demo düğmeleri |
| `ALLOW_SIGNUP` | `on` / `off` | Herkesin şirket hesabı açabilmesi |

Her servis için anahtarı oluştururken **harcama limiti** koyun.

## 3. Canlı demo olarak yayınlama (Vercel)

1. vercel.com → *Add New → Project* → bu GitHub deposunu seçin → *Deploy*.
2. *Storage → Create Database → Neon (Postgres)* → projeye bağlayın. `DATABASE_URL` kendiliğinden eklenir.
3. *Settings → Environment Variables*: `AUTH_SECRET` ve kullandığınız anahtarları ekleyin → *Redeploy*.
4. Tabloları ve demo verisini bir kez kurun (sonraki güncellemelerde de aynı komut yeni tabloları ekler) (bilgisayarınızdan):
   ```bash
   DATABASE_URL="vercel'deki değer" npm run db:setup
   ```
5. `https://projeniz.vercel.app` adresi canlı demo adresinizdir.

> Veritabanı bağlamadan yayınlarsanız uygulama demo modunda çalışır; ancak Vercel'de her sunucu örneğinin belleği ayrı olduğu için yeni tatbikatlar panelde görünmeyebilir. Müşteri demosu için Neon'u bağlayın.

## 4. Mimari

```
Tarayıcı (Next.js)                       Sunucu (Next.js API, anahtarlar burada)
 ├─ Mikrofon → tarayıcı konuşma tanıma ─→ /api/officer  → OpenRouter (memur cevabı, JSON)
 ├─ Memur sesi  ←──────────── PCM 16kHz ─ /api/tts      → ElevenLabs
 ├─ Simli WebRTC video ← oturum jetonu ── /api/simli-token → Simli
 └─ Puan kartı ←─────────────────────── /api/evaluate → OpenRouter + Postgres'e kayıt
```

- `lib/scenarios.ts` — hazır senaryo kütüphanesi. Şirkete özel senaryolar `company_scenarios` tablosunda; `/panel/senaryolar` ekranından yönetilir.
- `lib/llm.ts` — memur ve değerlendirme istemleri; anahtar yoksa hazır sorulara düşer.
- `lib/db.ts` — Postgres veya bellek (demo) veri katmanı.
- `app/sim` — simülatör; `app/panel` — filo yöneticisi paneli.

**Avatar sağlayıcısını değiştirmek:** Simli yalnızca `app/sim/Simulator.tsx` içindeki `connectSimli()` ve `speak()` fonksiyonlarında, bir de `app/api/simli-token` dosyasında kullanılıyor. HeyGen LiveAvatar (LITE) veya Anam'a geçmek için bu iki yer değiştirilir.

## 5. Model Usage (kullanılan yapay zekâ modelleri)

| Görev | Model / servis | Nerede | Nasıl kullanılıyor |
|---|---|---|---|
| Gümrük memuru (canlı diyalog) | Meta **Muse Ember** (`meta/muse-ember`), OpenRouter üzerinden (`OPENROUTER_MODEL`) | `lib/llm.ts` → `officerTurn()`, `/api/officer` | Her şoför cevabından sonra çağrılır. Konuşma sesli olduğu için düşünme seviyesi `low` (yaklaşık 2-3 saniyede cevap). Memur karakteri, senaryo belgeleri, **gizli doğru çözüm** ve henüz konuşulmamış tutarsızlıklar istemde verilir; model bunları söylemeden soru sorarak test eder. |
| Tatbikat sonu değerlendirme | Meta **Muse Ember** (`meta/muse-ember`), OpenRouter (`OPENROUTER_EVAL_MODEL`) | `lib/llm.ts` → `evaluate()`, `/api/evaluate` | Tatbikat başına bir kez çalışır, bu yüzden düşünme seviyesi `medium`. Konuşma dökümü, belgeler, doğru çözüm ve işaretlenen alanlarla İkna / Evrak / Mevzuat puanı, güçlü yönler, gelişim alanları ve örnek ideal cevap üretir. |
| Memurun sesi (TTS) | ElevenLabs `eleven_flash_v2_5` | `/api/tts` | Memur metnini Türkçe/İngilizce, 16 kHz PCM sese çevirir (Simli avatarın beklediği biçim). |
| Canlı video avatar | Simli | `/api/simli-token`, `app/sim/Simulator.tsx` | Ses akışına göre dudak senkronlu gerçek zamanlı yüz. |
| Konuşma tanıma (STT) | Tarayıcı Web Speech API | `app/sim/Simulator.tsx` | Şoförün mikrofon konuşması yazıya çevrilip memura gönderilir. |

**Kullanılan teknikler**

- **Structured output:** Memur ve değerlendirme cevapları OpenRouter `response_format: json_schema` (strict) ile şemaya bağlı JSON olarak alınır (`OFFICER_SCHEMA`, `EVAL_SCHEMA`). Memur cevabı yalnızca metin değil, oyunu yöneten durumdur: `tension` (şüphe 0–100), `delay_hours` (bekleme cezası), `verdict` (`devam` / `serbest` / `muayene` / `geri_cevirme`) ve anlık `coach` notu. Seçilen model şemayı desteklemezse şemasız tekrar denenir; tüm sayılar sunucuda sınırlanır ve geçersiz alanlar düzeltilir.
- **Gizli bilgiyle rol yapma (grounded role-play):** Doğru çözüm ve tutarsızlık listesi yalnızca sunucuda istemde durur; tarayıcıya cevapsız senaryo gider (`publicScenario()`). Şirketlerin editörde yazdığı vakalar da aynı şekilde istemlere bağlanır.
- **İki modlu istem:** Şoför modunda davranış ve prosedür, operasyon modunda mevzuat derinliği (GTİP, A.TR, TIR karnesi) sorgulanır ve puanlanır.
- **Hibrit puanlama:** Evrak puanının yarısı deterministik (işaretlenen alanlar ve yanlış işaret cezası), yarısı modelden gelir. Toplam puan, moda göre ağırlıklı.
- **Güvenli geri düşüş:** Anahtar yoksa veya model hata verirse hazır soru akışı, tarayıcı sesi ve çizim avatar devreye girer; demo hiçbir zaman kopmaz.

**Model seçimi:** Muse Ember bir reasoning (düşünen) modeldir; düşünme kapatılamaz ve `max_tokens` gizli düşünme jetonlarını da kapsar. Bu yüzden istekler `reasoning.effort` ile gönderilir ve jeton bütçesi geniş tutulur (memur 2500, değerlendirme 8000). Model tek bir ortam değişkeniyle değişir. Diğer Meta modelleri (ör. `meta/muse-glimmer-30b`, Llama) dahil OpenRouter'daki herhangi bir model `OPENROUTER_MODEL` ve `OPENROUTER_EVAL_MODEL` ile kullanılabilir; kod değişikliği gerekmez.

## 6. Bilinen sınırlar ve sonraki adımlar

- Konuşma tanıma tarayıcıya dayanıyor: Chrome ve Edge'de en iyi çalışır; desteklenmeyen tarayıcıda yazı kutusu açılır. Üretimde Deepgram veya ElevenLabs konuşma tanıma ile değiştirilebilir.
- Hız sınırı sunucu örneği başına tutuluyor; çok kullanıcıda Upstash/Redis ile değiştirin.
- Şifre sıfırlama e-postası, KVKK aydınlatma metni ve ses kaydı onayı henüz yok.
- Her senaryonun "doğru çözüm" metnini bir gümrük müşavirine onaylatın; puanlama ona göre yapılır.
- AB'de kullanımda avatarın yapay zekâ olduğu ekranda belirtiliyor ("Yapay zekâ karakteri" etiketi); bu etiketi kaldırmayın.

## Lisans

MIT. Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.
