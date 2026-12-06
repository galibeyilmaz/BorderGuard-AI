import { redirect } from "next/navigation";
import { currentUser, flag } from "@/lib/auth";
import LoginCard from "./components/LoginCard";
import Avatar from "./components/Avatar";

export default async function Home() {
  const u = await currentUser();
  if (u) redirect(u.role === "manager" ? "/panel" : "/sim");
  return (
    <main>
      <section className="dark band">
        <div className="wrap hero">
          <div>
            <h1>Sınırda kaybedilen her gün, kabinde kazanılır.</h1>
            <p className="lead">BorderGuard AI, şoförlerinizi ve operasyon ekibinizi şüpheci bir yapay zekâ gümrük memuruyla yüz yüze, sesli olarak çalıştırır. Eksik evrak, yanlış GTİP, mühür ve karne tutarsızlığı: hepsi gerçek bir kabin baskısı altında.</p>
            <ul className="vals">
              <li><b>Canlı memur</b> Konuşan, kaşını çatan, belge soran yapay zekâ karakteri. Türkçe ya da İngilizce.</li>
              <li><b>Gerçek evrak</b> CMR, TIR karnesi, A.TR / EUR.1, fatura, T1. Tutarsızlığı bulan kazanır.</li>
              <li><b>Ölçülen sonuç</b> İkna, evrak tespiti, prosedür ve kriz süresi puanı; filo panelinde şoför bazında.</li>
            </ul>
            <p style={{ marginTop: 22, display: "flex", gap: 10, flexWrap: "wrap" }}><a className="go cta" href="#giris">Canlı demoyu dene</a>{flag("DEV_PANEL") && <a className="ghost cta" href="/dev">Geliştirici paneli</a>}</p>
          </div>
          <div className="heroPic"><Avatar phase="idle" mood={60} caption={{ officer: "Faturadaki ağırlık ile karnedeki tutmuyor. Açıklamanız nedir?" }} /></div>
        </div>
      </section>
      <section className="band">
        <div className="wrap loginWrap" id="giris">
          <LoginCard demo={flag("DEMO_LOGIN")} signup={flag("ALLOW_SIGNUP")} />
          <div className="how">
            <h2>Nasıl çalışır?</h2>
            <ol>
              <li>Filo yöneticisi şirket hesabını açar, şoförlerini ekler.</li>
              <li>Şoför telefon ya da tabletten giriş yapar, bir sınır senaryosu seçer.</li>
              <li>Evrakı inceler, tutarsızlıkları işaretler, memura sesli cevap verir.</li>
              <li>Sonunda puan kartı ve örnek ideal cevap gelir; yönetici paneli zayıf alanları gösterir.</li>
            </ol>
            <p className="small">Senaryolardaki firmalar ve belgeler kurgusaldır. Yapay zekâ yanıtları eğitim amaçlıdır; mevzuatı resmî kaynaktan ve gümrük müşavirinizden doğrulayın.</p>
          </div>
        </div>
      </section>
      <style>{`
.hero{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:clamp(24px,4vw,56px);align-items:center;padding-bottom:16px}
.hero h1{font-size:clamp(36px,5.2vw,56px);font-weight:700}
.hero .lead{font-size:18px;max-width:60ch;margin:14px 0 18px}
.vals{list-style:none;padding:0;margin:0;display:grid;gap:12px}
.vals li{color:#c4c9d0;padding-left:16px;border-left:3px solid var(--yel)}
.vals b{display:block;color:#fff;font-family:var(--f-head);font-size:20px;font-weight:600}
.heroPic{max-width:520px;width:100%;justify-self:end}
.heroPic .cap p{background:#2a3038}
.loginWrap{display:grid;grid-template-columns:minmax(0,420px) minmax(0,1fr);gap:clamp(24px,5vw,72px);align-items:start}
.cta{display:inline-flex;align-items:center;text-decoration:none}
html{scroll-behavior:smooth}
.how h2{font-size:30px;font-weight:600;margin-bottom:8px}
.how ol{padding-left:1.2em;margin:0 0 14px;display:grid;gap:8px;font-size:17px}
@media(max-width:860px){.hero,.loginWrap{grid-template-columns:minmax(0,1fr)}.heroPic{justify-self:stretch;max-width:none}}
`}</style>
    </main>
  );
}
