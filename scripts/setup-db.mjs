// Kullanım: DATABASE_URL=... npm run db:setup
// Tabloları oluşturur ve (yoksa) satış demosu için örnek şirketi, kullanıcıları ve tatbikat geçmişini ekler.
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { readFileSync } from "fs";

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL tanımlı değil."); process.exit(1); }
const sql = postgres(url, { max: 1, prepare: false });

await sql.unsafe(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
console.log("Tablolar hazır.");

const exists = await sql`select 1 from users where lower(email) = 'yonetici@demo.borderguard'`;
if (exists.length) { console.log("Demo verisi zaten var."); await sql.end(); process.exit(0); }

const hash = bcrypt.hashSync("demo1234", 10);
const [c] = await sql`insert into companies (name) values ('Marmara Lojistik (Demo)') returning id`;
const people = [
  ["Ayşe Demir", "yonetici@demo.borderguard", "manager", 0],
  ["Mehmet Kaya", "sofor@demo.borderguard", "driver", 52],
  ["Hasan Yıldız", "hasan@demo.borderguard", "driver", 38],
  ["Emre Aksoy", "emre@demo.borderguard", "driver", 61],
  ["Murat Çelik", "murat@demo.borderguard", "driver", 45],
  ["Ali Şahin", "ali@demo.borderguard", "driver", 30],
  ["Zeynep Arslan", "zeynep@demo.borderguard", "driver", 70],
];
let seed = 42; const r = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const scen = ["agirlik", "gtip", "muhur"];
for (const [name, email, role, skill] of people) {
  const [u] = await sql`insert into users (company_id, name, email, password_hash, role) values (${c.id}, ${name}, ${email}, ${hash}, ${role}) returning id`;
  if (role !== "driver") continue;
  const n = 4 + Math.floor(r() * 7);
  for (let i = 0; i < n; i++) {
    const daysAgo = Math.floor(56 - (i / n) * 54 - r() * 3);
    const base = skill + i * (3 + r() * 3);
    const j = () => Math.max(5, Math.min(98, Math.round(base + (r() - 0.5) * 24)));
    const ikna = j(), evrak = Math.max(0, j() - 6), mevzuat = Math.max(0, j() - (name === "Ali Şahin" ? 15 : 3)), sure = Math.min(100, j() + 5);
    const total = Math.round(ikna * 0.3 + evrak * 0.25 + mevzuat * 0.25 + sure * 0.2);
    const verdict = total >= 70 ? "serbest" : total >= 45 ? "muayene" : "geri_cevirme";
    const delay = verdict === "serbest" ? Math.round(r() * 4) : verdict === "muayene" ? 8 + Math.round(r() * 12) : 24 + Math.round(r() * 24);
    const fb = { guclu: ["Belgelere dayanarak konuştu."], gelistir: [total < 60 ? "Mühür ve karne konusunda prosedürü netleştirmeli." : "Daha kısa ve net cevaplar verebilir."], ideal: "", issues: [] };
    await sql`insert into sessions (company_id, user_id, scenario_id, mode, lang, verdict, total, ikna, evrak, mevzuat, sure, minutes, turns, delay_hours, feedback, transcript, created_at)
      values (${c.id}, ${u.id}, ${scen[Math.floor(r() * 3)]}, ${name === "Zeynep Arslan" ? "ops" : "driver"}, ${r() > 0.6 ? "en" : "tr"}, ${verdict}, ${total}, ${ikna}, ${evrak}, ${mevzuat}, ${sure},
              ${Math.round((3 + r() * 6) * 10) / 10}, ${3 + Math.floor(r() * 5)}, ${delay}, ${sql.json(fb)}, ${sql.json([])}, now() - (${daysAgo} || ' days')::interval)`;
  }
}
console.log("Demo şirketi eklendi: yonetici@demo.borderguard / sofor@demo.borderguard (şifre: demo1234)");
await sql.end();
