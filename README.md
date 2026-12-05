# BorderGuard AI — sesli gümrük kapısı ve sınır krizi simülatörü

Uluslararası TIR şoförleri ve lojistik operasyon ekipleri için yapay zekâ memurlu, sesli tatbikat platformu.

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
| `OPENROUTER_API_KEY` | openrouter.ai → Keys | Gerçek yapay zekâ memur ve değerlendirme. Varsayılan modeller: memur için hızlı `anthropic/claude-haiku-4.5`, puanlama için `anthropic/claude-sonnet-4.5` (`OPENROUTER_MODEL`, `OPENROUTER_EVAL_MODEL` ile değiştirilebilir) |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | elevenlabs.io → API Keys, Voice Library | Doğal Türkçe/İngilizce memur sesi (varsayılan: kadın ses "Sarah") |
| `SIMLI_API_KEY`, `SIMLI_FACE_ID` | simli.com → panel | Canlı video avatar (ElevenLabs da gerekir) |
| `DEMO_LOGIN` | `on` / `off` | Giriş sayfasındaki demo düğmeleri |
| `ALLOW_SIGNUP` | `on` / `off` | Herkesin şirket hesabı açabilmesi |

Her servis için anahtarı oluştururken **harcama limiti** koyun.

## 3. Canlı demo olarak yayınlama (Vercel)

1. Bu klasörü GitHub'da yeni bir **özel** depoya yükleyin.
2. vercel.com → *Add New → Project* → depoyu seçin → *Deploy*.
3. *Storage → Create Database → Neon (Postgres)* → projeye bağlayın. `DATABASE_URL` kendiliğinden eklenir.
4. *Settings → Environment Variables*: `AUTH_SECRET` ve kullandığınız anahtarları ekleyin → *Redeploy*.
5. Tabloları ve demo verisini bir kez kurun (sonraki güncellemelerde de aynı komut yeni tabloları ekler) (bilgisayarınızdan):
   ```bash
   DATABASE_URL="vercel'deki değer" npm run db:setup
   ```
6. `https://projeniz.vercel.app` adresini müşterinize gönderin.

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

## 5. Bilinen sınırlar ve sonraki adımlar

- Konuşma tanıma tarayıcıya dayanıyor: Chrome ve Edge'de en iyi çalışır; desteklenmeyen tarayıcıda yazı kutusu açılır. Üretimde Deepgram veya ElevenLabs konuşma tanıma ile değiştirilebilir.
- Hız sınırı sunucu örneği başına tutuluyor; çok kullanıcıda Upstash/Redis ile değiştirin.
- Şifre sıfırlama e-postası, KVKK aydınlatma metni ve ses kaydı onayı henüz yok.
- Her senaryonun "doğru çözüm" metnini bir gümrük müşavirine onaylatın; puanlama ona göre yapılır.
- AB'de kullanımda avatarın yapay zekâ olduğu ekranda belirtiliyor ("Yapay zekâ karakteri" etiketi); bu etiketi kaldırmayın.
