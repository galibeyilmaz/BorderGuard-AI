// Ortak demo şirket/tatbikat üreticisi (bellek modu ve `npm run db:setup` tarafından paylaşılır).
export const DEMO = {
  managerEmail: "yonetici@demo.borderguard",
  driverEmail: "sofor@demo.borderguard",
  password: "demo1234",
};

export const SCORE_WEIGHTS = {
  driver: [0.35, 0.15, 0.3, 0.2],
  ops: [0.3, 0.25, 0.25, 0.2],
};

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export function buildDemoSeed(now = Date.now()) {
  const people = [
    { name: "Ayşe Demir", email: DEMO.managerEmail, role: "manager", skill: 0, daysAgo: 70 },
    { name: "Mehmet Kaya", email: DEMO.driverEmail, role: "driver", skill: 52, daysAgo: 60 },
    { name: "Hasan Yıldız", email: "hasan@demo.borderguard", role: "driver", skill: 38, daysAgo: 58 },
    { name: "Emre Aksoy", email: "emre@demo.borderguard", role: "driver", skill: 61, daysAgo: 55 },
    { name: "Murat Çelik", email: "murat@demo.borderguard", role: "driver", skill: 45, daysAgo: 50 },
    { name: "Ali Şahin", email: "ali@demo.borderguard", role: "driver", skill: 30, daysAgo: 40 },
    { name: "Zeynep Arslan", email: "zeynep@demo.borderguard", role: "driver", skill: 70, daysAgo: 45 },
  ];
  const r = rng(42);
  const scen = ["agirlik", "gtip", "muhur"];
  const sessions = [];
  for (const p of people) {
    if (p.role !== "driver") continue;
    const n = 4 + Math.floor(r() * 7);
    for (let i = 0; i < n; i++) {
      const daysAgo = Math.floor(56 - (i / n) * 54 - r() * 3);
      const base = p.skill + i * (3 + r() * 3);
      const j = () => Math.max(5, Math.min(98, Math.round(base + (r() - 0.5) * 24)));
      const ikna = j();
      const evrak = Math.max(0, j() - 6);
      const mevzuat = Math.max(0, j() - (p.name === "Ali Şahin" ? 15 : 3));
      const sure = Math.min(100, j() + 5);
      const mode = p.name === "Zeynep Arslan" ? "ops" : "driver";
      const w = SCORE_WEIGHTS[mode];
      const total = Math.round(ikna * w[0] + evrak * w[1] + mevzuat * w[2] + sure * w[3]);
      const verdict = total >= 70 ? "serbest" : total >= 45 ? "muayene" : "geri_cevirme";
      const delayHours = verdict === "serbest" ? Math.round(r() * 4) : verdict === "muayene" ? 8 + Math.round(r() * 12) : 24 + Math.round(r() * 24);
      sessions.push({
        email: p.email,
        scenarioId: scen[Math.floor(r() * 3)],
        mode,
        lang: r() > 0.6 ? "en" : "tr",
        verdict,
        total,
        ikna,
        evrak,
        mevzuat,
        sure,
        minutes: Math.round((3 + r() * 6) * 10) / 10,
        turns: 3 + Math.floor(r() * 5),
        delayHours,
        feedback: {
          guclu: ["Belgelere dayanarak konuştu."],
          gelistir: [total < 60 ? "Mühür ve karne konusunda prosedürü netleştirmeli." : "Daha kısa ve net cevaplar verebilir."],
          ideal: "",
          issues: [],
        },
        createdAt: new Date(now - daysAgo * 864e5 - r() * 36e6).toISOString(),
      });
    }
  }
  return { companyName: "Marmara Lojistik (Demo)", people, sessions };
}
