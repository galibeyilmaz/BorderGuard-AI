export type DocCategory = "cargo" | "driver";

export type DocType =
  | "invoice"
  | "cmr"
  | "tir"
  | "pref"
  | "packing_list"
  | "t1"
  | "license"
  | "src"
  | "passport"
  | "registration"
  | "permit";

export const DOC_META: Record<DocType, { label: string; category: DocCategory }> = {
  invoice: { label: "Ticari fatura", category: "cargo" },
  cmr: { label: "CMR hamule senedi", category: "cargo" },
  tir: { label: "TIR karnesi", category: "cargo" },
  pref: { label: "Dolaşım / menşe belgesi (A.TR / EUR.1)", category: "cargo" },
  packing_list: { label: "Çeki listesi", category: "cargo" },
  t1: { label: "Transit beyannamesi (T1)", category: "cargo" },
  license: { label: "Sürücü belgesi (Ehliyet)", category: "driver" },
  src: { label: "SRC belgesi", category: "driver" },
  passport: { label: "Pasaport / vize", category: "driver" },
  registration: { label: "Araç ruhsatı", category: "driver" },
  permit: { label: "Yetki belgesi", category: "driver" },
};

export const DOC_TYPE_LIST = Object.keys(DOC_META) as DocType[];

export type ExtractedDoc = {
  id: string;
  type: DocType;
  label?: string;
  docNo?: string;
  grossKg?: number | null;
  grossWithPalletKg?: number | null;
  netKg?: number | null;
  palletKg?: number | null;
  packages?: number | null;
  hsCode?: string;
  goodsDesc?: string;
  sealNo?: string;
  prefKind?: string;
  destination?: string;
  buyer?: string;
  seller?: string;
  driverName?: string;
  plates?: string[];
  expiryDate?: string;
  licenseClasses?: string[];
  srcType?: string;
  visaValidUntil?: string;
  // Yalnızca arayüz için: iki modelin farklı okuduğu alanlar (a = birincil, b = gölge model). Sunucuya gönderilince atılır.
  disagree?: { field: string; a: unknown; b: unknown }[];
};

export type Severity = "ok" | "warn" | "error";

export type DocRef = { docId: string; docType: DocType; label: string; value: string };

export type CheckFinding = {
  id: string;
  scope: "single" | "cross";
  severity: Severity;
  field: string;
  title: string;
  detail: string;
  docs: DocRef[];
};

export type DocCheckReport = {
  status: "ok" | "warn" | "fail";
  errorCount: number;
  warnCount: number;
  okCount: number;
  findings: CheckFinding[];
  comparisons: CheckFinding[];
};

const DAY = 864e5;
const EU_DEST_RE = /\b(de|nl|bg|hu|at|fr|it|be|pl|es|ro|cz|sk|si|hr|gr|se|dk|fi|pt|ie|lu|germany|almanya|düsseldorf|münchen|munich|berlin|rotterdam|netherlands|hollanda|bulgaria|bulgaristan|hungary|macaristan|austria|avusturya|vienna|viyana|france|fransa|italy|italya|belgium|belçika|poland|polonya)\b/i;
const TR_DEST_RE = /\b(tr|türkiye|turkey|istanbul|ankara|izmir|bursa|denizli|mersin|malatya)\b/i;

function foldTr(s: string): string {
  return s
    .replace(/İ/g, "i").replace(/I/g, "i").replace(/ı/g, "i")
    .replace(/Ş/g, "s").replace(/ş/g, "s")
    .replace(/Ğ/g, "g").replace(/ğ/g, "g")
    .replace(/Ü/g, "u").replace(/ü/g, "u")
    .replace(/Ö/g, "o").replace(/ö/g, "o")
    .replace(/Ç/g, "c").replace(/ç/g, "c")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normCode(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function normHs(s: string): string {
  return s.replace(/[^0-9]/g, "");
}

function isAdjacentTransposition(a: string, b: string): boolean {
  if (a.length !== b.length || a.length < 2) return false;
  const diffs: number[] = [];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diffs.push(i);
  return diffs.length === 2 && diffs[1] === diffs[0] + 1 && a[diffs[0]] === b[diffs[1]] && a[diffs[1]] === b[diffs[0]];
}

function docLabel(d: ExtractedDoc): string {
  return d.label?.trim() || DOC_META[d.type]?.label || d.type;
}

function parseIsoDate(s?: string): number | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s.trim())) return null;
  const ms = Date.parse(s.trim() + "T23:59:59Z");
  return Number.isFinite(ms) ? ms : null;
}

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString("tr-TR");
}

function isInternationalRoute(docs: ExtractedDoc[]): boolean {
  if (docs.some((d) => d.type === "tir" || d.type === "pref" || d.type === "t1" || d.type === "passport")) return true;
  return docs.some((d) => d.destination && !TR_DEST_RE.test(d.destination.split(",").pop() ?? ""));
}

function isEuRoute(docs: ExtractedDoc[]): boolean {
  return docs.some((d) => d.destination && EU_DEST_RE.test(d.destination));
}

export function normalizeExtractedDoc(raw: unknown, idx: number): ExtractedDoc | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const type: DocType = DOC_TYPE_LIST.includes(r.type as DocType) ? (r.type as DocType) : "invoice";
  const str = (v: unknown, max = 140) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : undefined);
  const num = (v: unknown) => {
    if (v === "" || v === null || v === undefined) return null;
    const n = typeof v === "number" ? v : Number(String(v).replace(/\./g, "").replace(",", ".").replace(/[^0-9.-]/g, ""));
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  };
  const arr = (v: unknown, max = 6) =>
    (Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,/;]+/) : [])
      .map((x) => (typeof x === "string" ? x.trim().slice(0, 32) : ""))
      .filter(Boolean)
      .slice(0, max);

  const id = str(r.id, 32)?.replace(/[^a-z0-9_-]/gi, "") || `doc-${idx + 1}`;
  const plates = arr(r.plates);
  const licenseClasses = arr(r.licenseClasses, 10).map((x) => x.toUpperCase());

  return {
    id,
    type,
    label: str(r.label, 80),
    docNo: str(r.docNo, 60),
    grossKg: num(r.grossKg),
    grossWithPalletKg: num(r.grossWithPalletKg),
    netKg: num(r.netKg),
    palletKg: num(r.palletKg),
    packages: num(r.packages),
    hsCode: str(r.hsCode, 24),
    goodsDesc: str(r.goodsDesc, 160),
    sealNo: str(r.sealNo, 40),
    prefKind: str(r.prefKind, 20)?.toUpperCase(),
    destination: str(r.destination, 120),
    buyer: str(r.buyer, 120),
    seller: str(r.seller, 120),
    driverName: str(r.driverName, 100),
    plates: plates.length ? plates : undefined,
    expiryDate: str(r.expiryDate, 10),
    licenseClasses: licenseClasses.length ? licenseClasses : undefined,
    srcType: str(r.srcType, 20)?.toUpperCase().replace(/\s+/g, ""),
    visaValidUntil: str(r.visaValidUntil, 10),
  };
}

export function checkDocuments(docs: ExtractedDoc[], opts?: { now?: number }): DocCheckReport {
  const now = opts?.now ?? Date.now();
  const findings: CheckFinding[] = [];
  let seq = 1;
  const push = (f: Omit<CheckFinding, "id">) => findings.push({ id: `f-${seq++}`, ...f });

  const intl = isInternationalRoute(docs);
  const eu = isEuRoute(docs);

  /* --------------------- 1. Tekil belge kontrolleri --------------------- */
  for (const d of docs) {
    const lbl = docLabel(d);
    const ref = (value: string): DocRef[] => [{ docId: d.id, docType: d.type, label: lbl, value }];

    if (d.grossKg != null && d.netKg != null && d.grossKg < d.netKg) {
      push({
        scope: "single", severity: "error", field: "grossKg",
        title: `${lbl}: brüt ağırlık net ağırlıktan küçük`,
        detail: `Brüt (${fmtNum(d.grossKg)} kg) net ağırlıktan (${fmtNum(d.netKg)} kg) az olamaz. Belge değerlerini veya okuma sonucunu düzeltin.`,
        docs: ref(`Brüt ${fmtNum(d.grossKg)} kg / Net ${fmtNum(d.netKg)} kg`),
      });
    }

    if (d.hsCode && normHs(d.hsCode).length < 6) {
      push({
        scope: "single", severity: "warn", field: "hsCode",
        title: `${lbl}: eksik GTİP kodu`,
        detail: `GTİP kodu en az 6 haneli olmalıdır (mevcut: ${d.hsCode}).`,
        docs: ref(d.hsCode),
      });
    }

    const expMs = parseIsoDate(d.expiryDate);
    if (expMs != null) {
      const daysLeft = Math.floor((expMs - now) / DAY);
      if (daysLeft < 0) {
        push({
          scope: "single", severity: "error", field: "expiryDate",
          title: `${lbl}: geçerlilik süresi dolmuş`,
          detail: `Bitiş tarihi ${d.expiryDate}. Yenilenmeden yola çıkılmamalıdır.`,
          docs: ref(d.expiryDate!),
        });
      } else if (daysLeft <= 30) {
        push({
          scope: "single", severity: "warn", field: "expiryDate",
          title: `${lbl}: geçerlilik süresi ${daysLeft} gün içinde doluyor`,
          detail: `Bitiş tarihi ${d.expiryDate}. Uzun sefer öncesi yenileme planlayın.`,
          docs: ref(d.expiryDate!),
        });
      } else if (d.type === "passport" && intl && daysLeft < 90) {
        push({
          scope: "single", severity: "warn", field: "expiryDate",
          title: `${lbl}: pasaport geçerliliği 3 aydan az (${daysLeft} gün)`,
          detail: `Uluslararası geçişlerde pasaportun en az 3–6 ay geçerli olması istenir (${d.expiryDate}).`,
          docs: ref(d.expiryDate!),
        });
      }
    }

    if (d.type === "passport") {
      const visaMs = parseIsoDate(d.visaValidUntil);
      if (visaMs != null) {
        const vDays = Math.floor((visaMs - now) / DAY);
        if (vDays < 0) {
          push({
            scope: "single", severity: "error", field: "visaValidUntil",
            title: `${lbl}: vize süresi dolmuş`,
            detail: `Vize bitiş tarihi ${d.visaValidUntil}. Geçerli vize olmadan sınır kapısından geçiş yapılamaz.`,
            docs: ref(d.visaValidUntil!),
          });
        } else if (vDays <= 15) {
          push({
            scope: "single", severity: "warn", field: "visaValidUntil",
            title: `${lbl}: vize süresi ${vDays} gün içinde doluyor`,
            detail: `Vize bitiş tarihi ${d.visaValidUntil}. Dönüş tarihine yetiştiğinden emin olun.`,
            docs: ref(d.visaValidUntil!),
          });
        }
      }
    }

    if (d.type === "license" && d.licenseClasses?.length) {
      const hasCE = d.licenseClasses.some((c) => c === "CE" || c === "C+E");
      if (!hasCE) {
        push({
          scope: "single", severity: "error", field: "licenseClasses",
          title: `${lbl}: TIR için CE sınıfı eksik`,
          detail: `Belgede bulunan sınıflar: ${d.licenseClasses.join(", ")}. Çekici + yarı römork için CE sınıfı gerekir.`,
          docs: ref(d.licenseClasses.join(", ")),
        });
      }
    }

    if (d.type === "src" && d.srcType && intl) {
      const okSrc = d.srcType.includes("SRC3");
      if (!okSrc) {
        push({
          scope: "single", severity: "error", field: "srcType",
          title: `${lbl}: uluslararası yük için SRC3 gerekli`,
          detail: `Belge türü ${d.srcType} görünüyor. Uluslararası eşya taşımacılığında SRC3 zorunludur (SRC4 yalnızca yurt içi içindir).`,
          docs: ref(d.srcType),
        });
      }
    }
  }

  /* ------------------ 2. Belgeler arası çapraz kontrol ------------------ */

  // 2a. Brüt ağırlık (A↔A)
  const weightDocs = docs.filter((d) => d.type !== "packing_list" && d.grossKg != null);
  const plDocs = docs.filter((d) => d.type === "packing_list");
  if (weightDocs.length >= 2) {
    const vals = weightDocs.map((d) => Math.round(d.grossKg!));
    const unique = [...new Set(vals)];
    const refs: DocRef[] = weightDocs.map((d) => ({ docId: d.id, docType: d.type, label: docLabel(d), value: `${fmtNum(d.grossKg!)} kg` }));
    if (unique.length === 1) {
      push({
        scope: "cross", severity: "ok", field: "grossKg",
        title: "Brüt ağırlık belgelerde uyumlu",
        detail: `Tüm yük belgelerinde brüt ağırlık ${fmtNum(unique[0])} kg olarak eşleşiyor.`,
        docs: refs,
      });
    } else {
      const diff = Math.max(...unique) - Math.min(...unique);
      const explainedBy = plDocs.find((p) => {
        if (p.palletKg != null && Math.abs(Math.round(p.palletKg) - diff) <= 2) return true;
        if (p.grossKg != null && p.grossWithPalletKg != null) {
          const allowed = new Set([Math.round(p.grossKg), Math.round(p.grossWithPalletKg)]);
          return unique.every((v) => allowed.has(v));
        }
        return false;
      });
      if (explainedBy) {
        const plRef: DocRef = {
          docId: explainedBy.id, docType: "packing_list", label: docLabel(explainedBy),
          value: explainedBy.palletKg != null ? `Palet: ${fmtNum(explainedBy.palletKg)} kg` : `${fmtNum(explainedBy.grossKg!)} / ${fmtNum(explainedBy.grossWithPalletKg!)} kg`,
        };
        push({
          scope: "cross", severity: "warn", field: "grossKg",
          title: `Brüt ağırlık farkı (${fmtNum(diff)} kg) palet kaynaklı — çeki listesi açıklıyor`,
          detail: "Belge hatası değil, paletli/paletsiz kapsam farkı. Sınırda çeki listesini sunmaya ve gerekirse kantar tartımına hazır olun.",
          docs: [...refs, plRef],
        });
      } else {
        push({
          scope: "cross", severity: "error", field: "grossKg",
          title: `Brüt ağırlık çelişkisi (${fmtNum(diff)} kg fark)`,
          detail: "Yük belgelerindeki brüt ağırlıklar tutmuyor ve çeki listesinde palet açıklaması yok. Sınıra çıkmadan ihracatçı/müşavirle düzeltin.",
          docs: refs,
        });
      }
    }
  }

  // 2b. Koli / kap adedi (A↔A)
  const pkgDocs = docs.filter((d) => d.packages != null);
  if (pkgDocs.length >= 2) {
    const vals = pkgDocs.map((d) => Math.round(d.packages!));
    const unique = [...new Set(vals)];
    const refs: DocRef[] = pkgDocs.map((d) => ({ docId: d.id, docType: d.type, label: docLabel(d), value: `${fmtNum(d.packages!)} kap` }));
    if (unique.length === 1) {
      push({
        scope: "cross", severity: "ok", field: "packages",
        title: "Koli / kap adedi belgelerde uyumlu",
        detail: `Tüm belgelerde ${fmtNum(unique[0])} kap olarak eşleşiyor.`,
        docs: refs,
      });
    } else {
      const transposed = unique.length === 2 && isAdjacentTransposition(String(unique[0]), String(unique[1]));
      push({
        scope: "cross", severity: "error", field: "packages",
        title: "Koli / kap adedi çelişkisi",
        detail: transposed
          ? "Sayılar arasında bitişik hane yer değiştirmesi var (yazım hatası ihtimali). Belgeyi kendiniz düzeltmeyin, müşavir/düzenleyen kurumla teyit edin."
          : "Belgelerdeki koli sayıları eşleşmiyor; sınırda fiziki sayım ve muayene riski doğurur.",
        docs: refs,
      });
    }
  }

  // 2c. GTİP (HS Kodu) (A↔A)
  const hsDocs = docs.filter((d) => d.hsCode && normHs(d.hsCode).length >= 4);
  if (hsDocs.length >= 2) {
    const codes = hsDocs.map((d) => normHs(d.hsCode!));
    const minLen = Math.min(...codes.map((c) => c.length));
    const prefixes6 = new Set(codes.map((c) => c.slice(0, Math.min(6, minLen))));
    const prefixesMin = new Set(codes.map((c) => c.slice(0, minLen)));
    const refs: DocRef[] = hsDocs.map((d) => ({ docId: d.id, docType: d.type, label: docLabel(d), value: d.hsCode! }));
    if (prefixesMin.size === 1) {
      push({
        scope: "cross", severity: "ok", field: "hsCode",
        title: "GTİP kodları belgelerde uyumlu",
        detail: `Belgelerdeki GTİP kodları eşleşiyor (${hsDocs[0].hsCode}).`,
        docs: refs,
      });
    } else if (prefixes6.size === 1) {
      push({
        scope: "cross", severity: "warn", field: "hsCode",
        title: "GTİP alt kırılım farkı",
        detail: "İlk 6 hane aynı ancak 8+ haneli alt pozisyon farklı. Gümrük müşaviriyle teyit edin.",
        docs: refs,
      });
    } else {
      push({
        scope: "cross", severity: "error", field: "hsCode",
        title: "GTİP kodu çelişkisi",
        detail: "Belgelerde farklı tarife pozisyonları yer alıyor. Yanlış GTİP vergi/ceza ve muayene riskine yol açar; düzeltme talep edin.",
        docs: refs,
      });
    }
  }

  // 2d. Mühür numarası (A↔A)
  const sealDocs = docs.filter((d) => d.sealNo && normCode(d.sealNo).length >= 3);
  if (sealDocs.length >= 2) {
    const norms = [...new Set(sealDocs.map((d) => normCode(d.sealNo!)))];
    const refs: DocRef[] = sealDocs.map((d) => ({ docId: d.id, docType: d.type, label: docLabel(d), value: d.sealNo! }));
    if (norms.length === 1) {
      push({
        scope: "cross", severity: "ok", field: "sealNo",
        title: "Mühür numarası belgelerde uyumlu",
        detail: `Mühür numarası (${sealDocs[0].sealNo}) belgelerde eşleşiyor.`,
        docs: refs,
      });
    } else {
      const transposed = norms.length === 2 && isAdjacentTransposition(norms[0], norms[1]);
      push({
        scope: "cross", severity: "error", field: "sealNo",
        title: "Mühür numarası çelişkisi",
        detail: transposed
          ? "Mühür numarasında bitişik hane yer değiştirmesi tespit edildi. Mühüre kesinlikle dokunmayın; çıkış öncesi tutanak ve düzeltme alın."
          : "Belgelerdeki mühür numaraları uyuşmuyor. Mühüre müdahale etmeden yetkili gümrük idaresine bildirin.",
        docs: refs,
      });
    }
  }

  // 2e. Dolaşım belgesi (A.TR vs EUR.1) ↔ GTİP + AB varışı (A↔A)
  const prefDoc = docs.find((d) => d.type === "pref" && d.prefKind);
  const hsMain = hsDocs[0];
  if (prefDoc && hsMain && eu) {
    const chapter = Number(normHs(hsMain.hsCode!).slice(0, 2));
    const isIndustrial = chapter >= 25 && chapter <= 97;
    const refs: DocRef[] = [
      { docId: prefDoc.id, docType: prefDoc.type, label: docLabel(prefDoc), value: prefDoc.prefKind! },
      { docId: hsMain.id, docType: hsMain.type, label: docLabel(hsMain), value: `GTİP ${hsMain.hsCode}` },
    ];
    if (isIndustrial && prefDoc.prefKind!.includes("EUR")) {
      push({
        scope: "cross", severity: "error", field: "prefKind",
        title: "AB sanayi ürünü için EUR.1 yerine A.TR gerekli",
        detail: `Fasıl ${chapter} (sanayi ürünü) AB varışlı sevkiyatta Türkiye–AB Gümrük Birliği kapsamında A.TR dolaşım belgesi kullanılır.`,
        docs: refs,
      });
    } else if (isIndustrial && prefDoc.prefKind!.includes("A.TR")) {
      push({
        scope: "cross", severity: "ok", field: "prefKind",
        title: "Dolaşım belgesi (A.TR) sanayi ürünüyle uyumlu",
        detail: `AB varışlı sanayi ürünü (Fasıl ${chapter}) için A.TR kullanımı doğru.`,
        docs: refs,
      });
    }
  }

  // 2f. Plaka karşılaştırması (A↔B ve A↔A: Ruhsat/Yetki ↔ CMR/TIR)
  const plateDocs = docs.filter((d) => d.plates && d.plates.length > 0);
  if (plateDocs.length >= 2) {
    const sets = plateDocs.map((d) => ({ d, norm: new Set(d.plates!.map(normCode).filter(Boolean)) }));
    const refs: DocRef[] = plateDocs.map((d) => ({ docId: d.id, docType: d.type, label: docLabel(d), value: d.plates!.join(" / ") }));
    // Her belge diğer belgelerle en az bir ortak plaka paylaşmalı (çekici veya dorse plakası)
    let allOverlap = true;
    for (let i = 0; i < sets.length; i++) {
      for (let j = i + 1; j < sets.length; j++) {
        const shared = [...sets[i].norm].some((p) => sets[j].norm.has(p));
        if (!shared) allOverlap = false;
      }
    }
    if (allOverlap) {
      push({
        scope: "cross", severity: "ok", field: "plates",
        title: "Araç plakası belgeler arasında uyumlu",
        detail: "Ruhsat / yetki belgesi ile sefer belgelerindeki plaka bilgileri eşleşiyor.",
        docs: refs,
      });
    } else {
      push({
        scope: "cross", severity: "error", field: "plates",
        title: "Araç plakası çelişkisi",
        detail: "Araç belgeleri ile CMR/TIR üzerindeki plaka bilgileri uyuşmuyor. Sınırda araç kimlik uyumsuzluğu geçişi durdurur.",
        docs: refs,
      });
    }
  }

  // 2g. Şoför adı karşılaştırması (A↔B ve B↔B: Ehliyet/SRC/Pasaport ↔ CMR/TIR)
  const nameDocs = docs.filter((d) => d.driverName && foldTr(d.driverName).length >= 3);
  if (nameDocs.length >= 2) {
    const folded = [...new Set(nameDocs.map((d) => foldTr(d.driverName!)))];
    const refs: DocRef[] = nameDocs.map((d) => ({ docId: d.id, docType: d.type, label: docLabel(d), value: d.driverName! }));
    if (folded.length === 1) {
      push({
        scope: "cross", severity: "ok", field: "driverName",
        title: "Şoför adı tüm belgelerde uyumlu",
        detail: `Kimlik / mesleki belgeler ile sefer belgelerindeki şoför adı eşleşiyor (${nameDocs[0].driverName}).`,
        docs: refs,
      });
    } else {
      push({
        scope: "cross", severity: "error", field: "driverName",
        title: "Şoför adı çelişkisi",
        detail: "Yüklenen belgelerdeki şoför adları birbiriyle örtüşmüyor. Yanlış şoför belgesi yüklenmiş veya CMR/yetki belgesi güncellenmemiş olabilir.",
        docs: refs,
      });
    }
  }

  const errorCount = findings.filter((f) => f.severity === "error").length;
  const warnCount = findings.filter((f) => f.severity === "warn").length;
  const okCount = findings.filter((f) => f.severity === "ok").length;
  const status: DocCheckReport["status"] = errorCount > 0 ? "fail" : warnCount > 0 ? "warn" : "ok";

  return {
    status,
    errorCount,
    warnCount,
    okCount,
    findings,
    comparisons: findings.filter((f) => f.scope === "cross"),
  };
}

export const DEMO_BUNDLES: { id: string; title: string; subtitle: string; docs: ExtractedDoc[] }[] = [
  {
    id: "pallet-and-plate",
    title: "Örnek 1: Palet ağırlığı + plaka çelişkisi (A+B)",
    subtitle: "Fatura, TIR, Çeki listesi, Ruhsat, Ehliyet ve SRC",
    docs: [
      { id: "d1", type: "invoice", label: "Ticari fatura (EXP-2026-1187.pdf)", docNo: "EXP-2026-1187", grossKg: 18400, netKg: 16850, packages: 1180, hsCode: "6109.10.00", goodsDesc: "Pamuklu örme tişört", destination: "Düsseldorf, DE" },
      { id: "d2", type: "tir", label: "TIR karnesi (tir-foto.jpg)", docNo: "XG 81.442.907", grossKg: 19950, packages: 1180, sealNo: "TR 0712456", plates: ["34 KBR 118", "34 DR 4471"], driverName: "Mehmet Kaya" },
      { id: "d3", type: "packing_list", label: "Çeki listesi (packing-list.pdf)", docNo: "PL-1187", grossKg: 18400, grossWithPalletKg: 19950, palletKg: 1550, packages: 1180 },
      { id: "d4", type: "registration", label: "Araç ruhsatı (ruhsat.jpg)", docNo: "RUH-34891", plates: ["34 KBR 181"], expiryDate: "2027-08-15" },
      { id: "d5", type: "license", label: "Ehliyet (ehliyet.jpg)", docNo: "TR-884120", driverName: "MEHMET KAYA", licenseClasses: ["B", "C", "CE"], expiryDate: "2029-06-01" },
      { id: "d6", type: "src", label: "SRC belgesi (src3.pdf)", docNo: "SRC-2024-771", driverName: "Mehmet Kaya", srcType: "SRC3", expiryDate: "2028-04-20" },
    ],
  },
  {
    id: "expired-src-eur1",
    title: "Örnek 2: Süresi dolmuş SRC4 + yanlış EUR.1 (A+B)",
    subtitle: "Fatura, T1, EUR.1, SRC ve Pasaport",
    docs: [
      { id: "d1", type: "invoice", label: "Ticari fatura (BRS-77310.pdf)", docNo: "BRS-77310", grossKg: 9120, netKg: 8400, packages: 24, hsCode: "8413.70.81", goodsDesc: "Santrifüj pompa", destination: "München, DE" },
      { id: "d2", type: "t1", label: "Transit beyannamesi T1 (t1.pdf)", docNo: "26TR160300000412X7", grossKg: 9120, packages: 24, hsCode: "8481.80", goodsDesc: "Valves", destination: "München, DE" },
      { id: "d3", type: "pref", label: "EUR.1 belgesi (eur1.jpg)", docNo: "C 1 448 207", prefKind: "EUR.1", packages: 24 },
      { id: "d4", type: "src", label: "SRC belgesi (src.jpg)", docNo: "SRC-2021-109", driverName: "Hasan Yıldız", srcType: "SRC4", expiryDate: "2026-10-15" },
      { id: "d5", type: "passport", label: "Pasaport (pasaport.jpg)", docNo: "U2291044", driverName: "HASAN YILDIZ", expiryDate: "2028-09-01", visaValidUntil: "2026-12-15" },
    ],
  },
  {
    id: "all-clean",
    title: "Örnek 3: Sorunsuz sefer dosyası (A+B)",
    subtitle: "Tüm yük ve şoför belgeleri tam uyumlu",
    docs: [
      { id: "d1", type: "invoice", label: "Ticari fatura (EXP-2026-2050.pdf)", docNo: "EXP-2026-2050", grossKg: 14200, netKg: 13100, packages: 800, hsCode: "6109.10.00", goodsDesc: "Pamuklu tişört", destination: "Düsseldorf, DE" },
      { id: "d2", type: "cmr", label: "CMR (cmr-00912.pdf)", docNo: "00912", grossKg: 14200, packages: 800, plates: ["34 ZYN 550", "34 DR 9901"], driverName: "Zeynep Arslan", destination: "Düsseldorf, DE" },
      { id: "d3", type: "pref", label: "A.TR belgesi (atr.jpg)", docNo: "A 3 918 001", prefKind: "A.TR", hsCode: "6109.10.00", packages: 800 },
      { id: "d4", type: "registration", label: "Araç ruhsatı (ruhsat.jpg)", docNo: "RUH-99102", plates: ["34 ZYN 550"], expiryDate: "2028-05-01" },
      { id: "d5", type: "license", label: "Ehliyet (ehliyet.jpg)", docNo: "TR-554100", driverName: "ZEYNEP ARSLAN", licenseClasses: ["B", "C", "CE"], expiryDate: "2030-01-01" },
      { id: "d6", type: "src", label: "SRC3 belgesi (src3.pdf)", docNo: "SRC-2025-882", driverName: "Zeynep Arslan", srcType: "SRC3", expiryDate: "2029-01-01" },
    ],
  },
];
