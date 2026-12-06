import type { Doc, Issue, Scenario } from "./scenarios";

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const t = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const lines = (v: unknown, max = 8) => (Array.isArray(v) ? v : typeof v === "string" ? v.split("\n") : []).map((x) => t(x, 300)).filter(Boolean).slice(0, max);

// Editörden gelen veriyi temizler ve doğrular. Hata varsa Türkçe mesaj döner.
export function normalizeScenario(input: Record<string, unknown>, id: string): { ok: true; sc: Scenario } | { ok: false; error: string } {
  const name = t(input.name, 80);
  if (!name) return { ok: false, error: "Senaryo adı gerekli." };
  const openIn = (input.open ?? {}) as Record<string, unknown>;
  const openTr = t(openIn.tr, 600), openEn = t(openIn.en, 600);
  if (!openTr) return { ok: false, error: "Memurun açılış sorusu (Türkçe) gerekli." };

  const docsIn = Array.isArray(input.docs) ? input.docs.filter(isObj).slice(0, 8) : [];
  const docs: Doc[] = [];
  for (let i = 0; i < docsIn.length; i++) {
    const d = docsIn[i];
    const title = t(d.t, 60);
    const no = t(d.no, 80);
    const fieldsIn = Array.isArray(d.f) ? d.f.slice(0, 14) : [];
    const f: [string, string, string][] = [];
    fieldsIn.forEach((x: unknown, j: number) => {
      const arr = Array.isArray(x) ? x : [];
      const key = t(arr[0], 20).replace(/[^a-z0-9_]/gi, "") || "f" + (j + 1);
      const label = t(arr[1], 40), value = t(arr[2], 120);
      if (label && value && !f.some((y) => y[0] === key)) f.push([key, label, value]);
    });
    if (!title) {
      if (f.length || no) return { ok: false, error: `${i + 1}. belgenin adı gerekli.` };
      continue;
    }
    const did = t(d.id, 20).replace(/[^a-z0-9_]/gi, "") || "d" + (i + 1);
    if (f.length && !docs.some((y) => y.id === did)) docs.push({ id: did, t: title, no, f });
  }
  if (!docs.length) return { ok: false, error: "En az bir belge ve içinde en az bir dolu alan gerekli." };

  const valid = new Set(docs.flatMap((d) => d.f.map((f) => d.id + "." + f[0])));
  const issues: Issue[] = (Array.isArray(input.issues) ? input.issues.filter(isObj).slice(0, 6) : [])
    .map((x: Record<string, unknown>) => ({
      fields: (Array.isArray(x.fields) ? x.fields : []).map(String).filter((f: string) => valid.has(f)).slice(0, 4),
      title: t(x.title, 140), explain: t(x.explain, 500),
    }))
    .filter((x: Issue) => x.title && x.fields.length);
  if (!issues.length) return { ok: false, error: "En az bir tutarsızlık tanımlayın: başlık yazın ve ilgili belge alanlarını seçin." };

  const truth = t(input.truth, 1500);
  if (truth.length < 20) return { ok: false, error: "Doğru çözüm metni gerekli (memur bunu bilir ama söylemez; puanlama buna göre yapılır)." };

  const officer = t(input.officer, 100) || "Sınır kapısı gümrük memuru";
  const scriptIn = (input.script ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    sc: {
      id, name, tag: t(input.tag, 80), route: t(input.route, 160), officer, offShort: t(input.offShort, 60) || officer,
      open: { tr: openTr, en: openEn || openTr }, docs, issues, truth, driverFocus: t(input.driverFocus, 600),
      script: { tr: lines(scriptIn.tr), en: lines(scriptIn.en) }, builtin: false,
    },
  };
}
