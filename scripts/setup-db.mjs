// Kullanım: DATABASE_URL=... npm run db:setup
// Tabloları oluşturur ve (yoksa) satış demosu için örnek şirketi, kullanıcıları ve tatbikat geçmişini ekler.
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { readFileSync } from "fs";
import { buildDemoSeed, DEMO } from "../lib/demo-seed.mjs";

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL tanımlı değil."); process.exit(1); }
const sql = postgres(url, { max: 1, prepare: false });

await sql.unsafe(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
console.log("Tablolar hazır.");

const exists = await sql`select 1 from users where lower(email) = ${DEMO.managerEmail}`;
if (exists.length) { console.log("Demo verisi zaten var."); await sql.end(); process.exit(0); }

const hash = bcrypt.hashSync(DEMO.password, 10);
const seed = buildDemoSeed();
const [c] = await sql`insert into companies (name) values (${seed.companyName}) returning id`;
const byEmail = new Map();
for (const p of seed.people) {
  const [u] = await sql`insert into users (company_id, name, email, password_hash, role) values (${c.id}, ${p.name}, ${p.email}, ${hash}, ${p.role}) returning id`;
  byEmail.set(p.email, u.id);
}
for (const s of seed.sessions) {
  await sql`insert into sessions (company_id, user_id, scenario_id, mode, lang, verdict, total, ikna, evrak, mevzuat, sure, minutes, turns, delay_hours, feedback, transcript, created_at)
    values (${c.id}, ${byEmail.get(s.email)}, ${s.scenarioId}, ${s.mode}, ${s.lang}, ${s.verdict}, ${s.total}, ${s.ikna}, ${s.evrak}, ${s.mevzuat}, ${s.sure},
            ${s.minutes}, ${s.turns}, ${s.delayHours}, ${sql.json(s.feedback)}, ${sql.json([])}, ${s.createdAt}::timestamptz)`;
}
console.log(`Demo şirketi eklendi: ${DEMO.managerEmail} / ${DEMO.driverEmail} (şifre: ${DEMO.password})`);
await sql.end();
