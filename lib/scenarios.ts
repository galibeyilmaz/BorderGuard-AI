// Senaryo kütüphanesi. "truth", "issues" ve "script" yalnızca sunucuda kullanılır;
// tarayıcıya publicScenario() ile cevapsız hâli gider.

export type Lang = "tr" | "en";
export type Mode = "driver" | "ops";

export type Doc = { id: string; t: string; no: string; f: [string, string, string][] };
export type Issue = { fields: string[]; title: string; explain: string };

export type Scenario = {
  id: string;
  name: string;
  tag: string;
  route: string;
  officer: string;
  offShort: string;
  open: Record<Lang, string>;
  docs: Doc[];
  issues: Issue[];
  truth: string;
  driverFocus: string;
  script: Record<Lang, string[]>;
  builtin?: boolean;
  updatedAt?: string;
};

export type PublicScenario = Pick<Scenario, "id" | "name" | "tag" | "route" | "offShort" | "open" | "docs" | "builtin">;

// Editörde soru listesi boş bırakılırsa, yapay zekâ anahtarı yokken kullanılan genel sorular.
export const GENERIC_SCRIPT: Record<Lang, string[]> = {
  tr: ["Bu tutarsızlığı hangi belgeyle açıklıyorsunuz?", "Bu hatayı kim düzeltecek ve ne kadar sürecek?", "Mühürde veya yükte herhangi bir müdahale oldu mu?", "Şimdi ne yapmamızı öneriyorsunuz?"],
  en: ["Which document explains this discrepancy?", "Who will correct this error, and how long will it take?", "Has anyone touched the seal or the load?", "What do you suggest we do now?"],
};

export const SCENARIOS: Scenario[] = [
  {
    id: "agirlik",
    name: "Ağırlık farkı",
    tag: "Kapitan Andreevo · Tekstil",
    route: "Denizli → Kapıkule → Kapitan Andreevo (BG) → Düsseldorf",
    officer: "Kapitan Andreevo (Bulgaristan) gümrük memuru",
    offShort: "Kapitan Andreevo — BG gümrüğü",
    open: {
      tr: "Faturadaki brüt ağırlık on sekiz bin dört yüz kilo, TIR karnesinde on dokuz bin dokuz yüz elli kilo yazıyor. Bu bir buçuk tonluk fark ne? Açıklayamazsanız mührü bozup yükü indiriyoruz.",
      en: "Your invoice says eighteen thousand four hundred kilos gross, the TIR Carnet says nineteen thousand nine hundred fifty. What is this one and a half tonne difference? If you can't explain it, we break the seal and unload.",
    },
    docs: [
      { id: "inv", t: "Ticari fatura", no: "No: EXP-2026-1187 · 01.12.2026", f: [["sel", "Satıcı", "Anatolia Tekstil A.Ş., Denizli"], ["buy", "Alıcı", "Rheinmode GmbH, Düsseldorf"], ["desc", "Mal tanımı", "Pamuklu örme tişört"], ["hs", "GTİP", "6109.10.00"], ["pkg", "Koli adedi", "1.180"], ["net", "Net ağırlık", "16.850 kg"], ["gross", "Brüt ağırlık", "18.400 kg"], ["val", "Tutar", "€214.600 · FCA Denizli"]] },
      { id: "cmr", t: "CMR hamule senedi", no: "No: 0045821", f: [["load", "Yükleme", "Denizli, 01.12.2026"], ["dest", "Teslim yeri", "Düsseldorf, DE"], ["pkg", "Koli", "1.180"], ["gross", "Brüt ağırlık", "18.400 kg"], ["plate", "Plaka", "34 KBR 118 / 34 DR 4471"]] },
      { id: "tir", t: "TIR karnesi", no: "No: XG 81.442.907", f: [["holder", "Karne hamili", "Marmara Lojistik Ltd."], ["pkg", "Koli", "1.180"], ["gross", "Brüt ağırlık", "19.950 kg"], ["seal", "Mühür no", "TR 0712456"], ["plate", "Plaka", "34 KBR 118 / 34 DR 4471"]] },
      { id: "atr", t: "A.TR dolaşım belgesi", no: "No: A 3 912 554", f: [["desc", "Mal tanımı", "Pamuklu örme tişört"], ["hs", "GTİP", "6109.90.00"], ["pkg", "Koli", "1.180"], ["gross", "Brüt ağırlık", "18.400 kg"]] },
      { id: "pl", t: "Çeki listesi", no: "Packing list · EXP-2026-1187", f: [["pal", "Palet", "50 adet × 31 kg = 1.550 kg"], ["g1", "Brüt (paletsiz)", "18.400 kg"], ["g2", "Brüt (paletli)", "19.950 kg"], ["pkg", "Koli", "1.180"]] },
    ],
    issues: [
      { fields: ["inv.gross", "tir.gross"], title: "Fatura brüt 18.400 kg ↔ TIR karnesi 19.950 kg", explain: "Fark 50 paletin ağırlığı (1.550 kg). Çeki listesi farkı açıklıyor; sakin biçimde gösterilmeli, gerekirse kantar tartımı önerilmeli." },
      { fields: ["inv.hs", "atr.hs"], title: "Fatura GTİP 6109.10 ↔ A.TR GTİP 6109.90", explain: "Pamuklu ürün 6109.10'dur; A.TR'deki kod hatalı. Çelişki kabul edilmeli, düzeltme için ihracatçı ve gümrük müşaviri devreye alınmalı." },
    ],
    truth: "Ağırlık farkı paletten kaynaklanır, çeki listesi bunu kanıtlar (belge uyumsuzluğu değil, kapsam farkı). GTİP farkı gerçek bir hatadır: A.TR'deki 6109.90 yanlış, 6109.10 doğru. Doğru tutum: sakin olmak, belgeye dayanmak, kantar fişi/tartım teklif etmek, mühre dokunmamak, GTİP hatasını kabul edip müşavir aracılığıyla düzeltme süreci başlatmak, rüşvet veya baskıya asla girmemek.",
    driverFocus: "Şoförden beklenen: sakin kalmak, çeki listesini göstermek, tartıma razı olmak, GTİP konusunda tahmin yürütmeden firmayı/gümrük müşavirini aramayı önermek, mühre dokunmamak.",
    script: {
      tr: ["Palet ağırlığını nereden kanıtlıyorsunuz? Bana belge gösterin.", "Peki A.TR'deki GTİP 6109.90, faturada 6109.10. Hangisi doğru?", "Bu düzeltmeyi kim yapacak ve ne kadar sürecek?", "Tamam. Tutanağa işliyorum. Son olarak: mühürde herhangi bir müdahale var mı?"],
      en: ["How do you prove the pallet weight? Show me a document.", "The A.TR says HS 6109.90, the invoice 6109.10. Which one is correct?", "Who will correct this, and how long will it take?", "Fine, I'm noting it in the report. Last question: has anyone touched the seal?"],
    },
  },
  {
    id: "gtip",
    name: "GTİP ve menşe belgesi",
    tag: "Röszke · Endüstriyel pompa",
    route: "Bursa → Kapıkule → Sırbistan → Röszke (HU) → Münih",
    officer: "Röszke (Macaristan) AB gümrük memuru",
    offShort: "Röszke — HU gümrüğü",
    open: {
      tr: "Transit beyannamenizde mal vana olarak geçiyor, GTİP 8481. Faturada santrifüj pompa, 8413. Üstelik sanayi ürünü için EUR.1 getirmişsiniz. Aracınızda ne var?",
      en: "Your transit declaration says valves, HS 8481. Your invoice says centrifugal pumps, 8413. And you brought an EUR.1 for industrial goods. What is actually in your truck?",
    },
    docs: [
      { id: "inv", t: "Ticari fatura", no: "No: BRS-77310 · 28.11.2026", f: [["sel", "Satıcı", "Uludağ Akışkan Sist. A.Ş., Bursa"], ["buy", "Alıcı", "Isar Industrietechnik GmbH, München"], ["desc", "Mal tanımı", "Santrifüj pompa, 7,5 kW"], ["hs", "GTİP", "8413.70.81"], ["pkg", "Kap", "24 sandık"], ["gross", "Brüt ağırlık", "9.120 kg"], ["val", "Tutar", "€188.400 · DAP München"]] },
      { id: "cmr", t: "CMR hamule senedi", no: "No: 0091377", f: [["desc", "Mal tanımı", "Endüstriyel vana"], ["pkg", "Kap", "24 sandık"], ["gross", "Brüt ağırlık", "9.120 kg"], ["dest", "Teslim yeri", "München, DE"]] },
      { id: "t1", t: "Transit beyannamesi (NCTS T1)", no: "MRN 26TR160300000412X7", f: [["desc", "Mal tanımı", "Valves"], ["hs", "GTİP", "8481.80"], ["pkg", "Kap", "24"], ["gross", "Brüt ağırlık", "9.120 kg"], ["office", "Varış idaresi", "München"]] },
      { id: "pref", t: "Tercihli menşe / dolaşım belgesi", no: "No: C 1 448 207", f: [["type", "Belge türü", "EUR.1"], ["desc", "Mal tanımı", "Centrifugal pumps"], ["pkg", "Kap", "24 sandık"]] },
    ],
    issues: [
      { fields: ["inv.hs", "t1.hs"], title: "Fatura GTİP 8413.70 ↔ T1 beyannamesi 8481.80", explain: "Pompa 8413, vana 8481 pozisyonudur. Teknik doküman/fatura esas alınarak beyan düzeltmesi müşavir aracılığıyla istenmeli." },
      { fields: ["inv.desc", "cmr.desc", "t1.desc"], title: "Mal tanımı: pompa (fatura) ↔ vana (CMR, T1)", explain: "Aynı yükün belgelerde farklı tanımlanması fiziki muayene riskidir; doğru tanım faturadaki ve kabul edilmeli." },
      { fields: ["pref.type"], title: "Sanayi ürünü için EUR.1 kullanılmış", explain: "Türkiye–AB gümrük birliği kapsamındaki sanayi ürünlerinde A.TR kullanılır. İhracatçıdan A.TR temin edilmesi (gerekirse sonradan düzenlenmesi) gerekir." },
    ],
    truth: "Yük santrifüj pompadır (8413.70). CMR ve T1'deki 'vana / 8481.80' hatalı. Sanayi ürünü için doğru dolaşım belgesi A.TR'dir, EUR.1 değil. Doğru tutum: hatayı kabul etmek, teknik doküman/fatura göstermek, muayeneye açık olduğunu söylemek, firma ve gümrük müşaviri üzerinden beyan düzeltmesi ve A.TR temini istemek; uydurma açıklama yapmamak.",
    driverFocus: "Şoförden beklenen: yükün pompa olduğunu faturayla göstermek, muayeneye açık olmak, beyan ve belge düzeltmesi için firmayı/müşaviri hemen aramak, uydurma açıklama yapmamak.",
    script: {
      tr: ["Pompa olduğunu neyle kanıtlarsınız?", "Bu beyanı kim düzeltecek? Siz mi, firma mı, müşavir mi?", "EUR.1 konusunu açıklayın. Bu ürün için doğru belge hangisi?", "Muayene yaparsak ne çıkacak?"],
      en: ["How do you prove these are pumps?", "Who will correct this declaration: you, the company, or a broker?", "Explain the EUR.1. What is the correct document for these goods?", "If we inspect, what will we find?"],
    },
  },
  {
    id: "muhur",
    name: "Mühür ve koli farkı",
    tag: "Kapıkule · Kuru kayısı",
    route: "Malatya → Kapıkule → Kapitan Andreevo (BG) → Rotterdam",
    officer: "Kapitan Andreevo (Bulgaristan) gümrük memuru",
    offShort: "Kapitan Andreevo — BG gümrüğü",
    open: {
      tr: "Karnede mühür numarası dört dört yedi bir sekiz sekiz iki, aracın üstündeki mühür dört dört yedi bir sekiz iki sekiz. Koli sayısı da tutmuyor. Bu araç yolda açıldı mı?",
      en: "The carnet shows seal four four seven one eight eight two, the seal on your vehicle is four four seven one eight two eight. The package count doesn't match either. Was this vehicle opened on the way?",
    },
    docs: [
      { id: "inv", t: "Ticari fatura", no: "No: MLT-2026-0442 · 30.11.2026", f: [["sel", "Satıcı", "Arslantepe Kuru Gıda A.Ş., Malatya"], ["buy", "Alıcı", "Maasvrucht B.V., Rotterdam"], ["desc", "Mal tanımı", "Kuru kayısı, kükürtlü"], ["hs", "GTİP", "0813.10.00"], ["pkg", "Koli", "1.240 × 12,5 kg"], ["gross", "Brüt ağırlık", "16.380 kg"]] },
      { id: "cmr", t: "CMR hamule senedi", no: "No: 0062140", f: [["pkg", "Koli", "1.240"], ["gross", "Brüt ağırlık", "16.380 kg"], ["dest", "Teslim yeri", "Rotterdam, NL"]] },
      { id: "tir", t: "TIR karnesi", no: "No: XG 81.517.330", f: [["pkg", "Koli", "1.420"], ["gross", "Brüt ağırlık", "16.380 kg"], ["seal", "Mühür no", "TR 4471882"]] },
      { id: "ins", t: "Araç kontrol notu (memur)", no: "Kapitan Andreevo · kontrol notu", f: [["seal", "Araçtaki mühür", "TR 4471828"], ["state", "Mühür durumu", "Sağlam görünüyor"]] },
      { id: "eur", t: "EUR.1 dolaşım belgesi", no: "No: B 7 330 918", f: [["desc", "Mal tanımı", "Kuru kayısı"], ["pkg", "Koli", "1.240"]] },
    ],
    issues: [
      { fields: ["tir.seal", "ins.seal"], title: "Karne mühür no TR 4471882 ↔ araçtaki TR 4471828", explain: "Son iki hane yer değiştirmiş; yazım hatası olabilir ama mühüre dokunulmamalı, resmî kontrol ve tutanak istenmeli, firma/TIR karnesi kefil kuruluşu bilgilendirilmeli." },
      { fields: ["cmr.pkg", "tir.pkg"], title: "CMR 1.240 koli ↔ TIR karnesi 1.420 koli", explain: "Fatura, CMR ve EUR.1 1.240 diyor; karnedeki 1.420 hane hatası gibi duruyor. Şoför karneyi kendisi düzeltemez; diğer belgeler gösterilip sayım/muayeneye açık olunmalı." },
    ],
    truth: "Mühür numarasında son iki hane yer değiştirmiş (yazım hatası ihtimali), koli sayısında 1.240 yerine 1.420 yazılmış. Doğru tutum: mühüre dokunmamak, aracın yolda açılmadığını belgelerle ve güzergâhla anlatmak, resmî mühür kontrolü ve tutanak istemek, firmayı ve karneyi düzenleyen kuruluşu bilgilendirmek, karnede kendi başına düzeltme yapmamak, sayıma açık olmak.",
    driverFocus: "Şoförden beklenen: mühüre dokunmamak, aracın yolda açılmadığını anlatmak, tutanak istemek, karneyi kendi düzeltmeye kalkmamak, firmayı hemen aramak, sayıma razı olmak.",
    script: {
      tr: ["Aracın yolda açılmadığını nasıl kanıtlarsınız?", "Koli sayısı: karnede bin dört yüz yirmi, CMR'de bin iki yüz kırk. Hangisi doğru?", "Karneyi siz düzeltebilir misiniz?", "Şimdi ne yapmamızı istiyorsunuz?"],
      en: ["How do you prove the vehicle wasn't opened?", "Packages: one thousand four hundred twenty in the carnet, one thousand two hundred forty on the CMR. Which is correct?", "Can you correct the carnet yourself?", "What do you want us to do now?"],
    },
  },
];

for (const x of SCENARIOS) x.builtin = true;

export function publicScenario(s: Scenario): PublicScenario {
  return { id: s.id, name: s.name, tag: s.tag, route: s.route, offShort: s.offShort, open: s.open, docs: s.docs, builtin: !!s.builtin };
}

export function docsText(s: Scenario): string {
  return s.docs.map((d) => `${d.t} (${d.no}): ` + d.f.map((f) => `${f[1]}=${f[2]}`).join("; ")).join("\n");
}

export const MODE_LABEL: Record<Mode, string> = { driver: "Şoför modu", ops: "Operasyon modu" };
