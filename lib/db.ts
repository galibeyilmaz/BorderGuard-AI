import "server-only";
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import type { Scenario } from "./scenarios";

export type Role = "manager" | "driver";
export type UserRow = { id: string; companyId: string; name: string; email: string; role: Role; passwordHash: string; createdAt: string };
export type Feedback = { guclu: string[]; gelistir: string[]; ideal: string; issues: { title: string; explain: string; found: boolean }[] };
export type Turn = { who: "officer" | "user" | "coach" | "system"; text: string };
export type SessionRow = {
  id: string; companyId: string; userId: string; scenarioId: string; mode: string; lang: string; verdict: string;
  total: number; ikna: number; evrak: number; mevzuat: number; sure: number;
  minutes: number; turns: number; delayHours: number; feedback: Feedback; transcript: Turn[]; createdAt: string;
};
export type NewSession = Omit<SessionRow, "id" | "createdAt">;

export interface Repo {
  kind: "postgres" | "memory";
  getUserByEmail(email: string): Promise<UserRow | null>;
  getUserById(id: string): Promise<UserRow | null>;
  createCompanyWithManager(a: { company: string; name: string; email: string; passwordHash: string }): Promise<UserRow>;
  createUser(a: { companyId: string; name: string; email: string; passwordHash: string; role: Role }): Promise<UserRow>;
  listUsers(companyId: string): Promise<UserRow[]>;
  getCompanyName(companyId: string): Promise<string>;
  insertSession(s: NewSession): Promise<SessionRow>;
  listSessions(companyId: string, userId?: string): Promise<SessionRow[]>;
  listScenarios(companyId: string): Promise<Scenario[]>;
  saveScenario(companyId: string, sc: Scenario): Promise<void>;
  deleteScenario(companyId: string, id: string): Promise<boolean>;
}

export class DuplicateEmailError extends Error {
  code = "23505";
  constructor() { super("Bu e-posta zaten kayıtlı."); }
}
export function isDuplicateEmailError(e: unknown): boolean {
  return e instanceof DuplicateEmailError || (!!e && typeof e === "object" && (e as { code?: unknown }).code === "23505");
}

/* ------------------------------ Postgres ------------------------------ */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (id: string) => UUID_RE.test(id);

export function createPgRepo(sql: postgres.Sql): Repo {
  const u = (r: Record<string, unknown>): UserRow => ({ id: String(r.id), companyId: String(r.company_id), name: String(r.name), email: String(r.email), role: r.role as Role, passwordHash: String(r.password_hash), createdAt: new Date(r.created_at as string).toISOString() });
  const s = (r: Record<string, unknown>): SessionRow => ({
    id: String(r.id), companyId: String(r.company_id), userId: String(r.user_id), scenarioId: String(r.scenario_id), mode: String(r.mode), lang: String(r.lang), verdict: String(r.verdict),
    total: Number(r.total), ikna: Number(r.ikna), evrak: Number(r.evrak), mevzuat: Number(r.mevzuat), sure: Number(r.sure),
    minutes: Number(r.minutes), turns: Number(r.turns), delayHours: Number(r.delay_hours),
    feedback: r.feedback as Feedback, transcript: r.transcript as Turn[], createdAt: new Date(r.created_at as string).toISOString(),
  });
  return {
    kind: "postgres",
    async getUserByEmail(email) { const r = await sql`select * from users where lower(email) = lower(${email}) limit 1`; return r[0] ? u(r[0]) : null; },
    async getUserById(id) { if (!isUuid(id)) return null; const r = await sql`select * from users where id = ${id} limit 1`; return r[0] ? u(r[0]) : null; },
    async createCompanyWithManager({ company, name, email, passwordHash }) {
      return sql.begin(async (tx) => {
        const [c] = await tx`insert into companies (name) values (${company}) returning id`;
        const [row] = await tx`insert into users (company_id, name, email, password_hash, role) values (${c.id}, ${name}, ${email}, ${passwordHash}, 'manager') returning *`;
        return u(row);
      });
    },
    async createUser({ companyId, name, email, passwordHash, role }) {
      const [row] = await sql`insert into users (company_id, name, email, password_hash, role) values (${companyId}, ${name}, ${email}, ${passwordHash}, ${role}) returning *`;
      return u(row);
    },
    async listUsers(companyId) { return (await sql`select * from users where company_id = ${companyId} order by name`).map(u); },
    async getCompanyName(companyId) { const r = await sql`select name from companies where id = ${companyId}`; return r[0] ? String(r[0].name) : ""; },
    async insertSession(n) {
      const [row] = await sql`insert into sessions (company_id, user_id, scenario_id, mode, lang, verdict, total, ikna, evrak, mevzuat, sure, minutes, turns, delay_hours, feedback, transcript)
        values (${n.companyId}, ${n.userId}, ${n.scenarioId}, ${n.mode}, ${n.lang}, ${n.verdict}, ${n.total}, ${n.ikna}, ${n.evrak}, ${n.mevzuat}, ${n.sure}, ${n.minutes}, ${n.turns}, ${n.delayHours}, ${sql.json(n.feedback as never)}, ${sql.json(n.transcript as never)}) returning *`;
      return s(row);
    },
    async listSessions(companyId, userId) {
      const r = userId
        ? await sql`select * from sessions where company_id = ${companyId} and user_id = ${userId} order by created_at desc limit 1000`
        : await sql`select * from sessions where company_id = ${companyId} order by created_at desc limit 1000`;
      return r.map(s);
    },
    async listScenarios(companyId) {
      const r = await sql`select data, updated_at from company_scenarios where company_id = ${companyId} order by updated_at desc`;
      return r.map((x) => ({ ...(x.data as Scenario), builtin: false, updatedAt: new Date(x.updated_at as string).toISOString() }));
    },
    async saveScenario(companyId, sc) {
      await sql`insert into company_scenarios (id, company_id, data) values (${sc.id}, ${companyId}, ${sql.json(sc as never)})
        on conflict (id) do update set data = excluded.data, updated_at = now() where company_scenarios.company_id = ${companyId}`;
    },
    async deleteScenario(companyId, id) {
      const r = await sql`delete from company_scenarios where id = ${id} and company_id = ${companyId}`;
      return r.count > 0;
    },
  };
}

function pgRepo(url: string): Repo {
  const g = globalThis as unknown as { __bgSql?: postgres.Sql };
  const sql = g.__bgSql ?? (g.__bgSql = postgres(url, { max: 5, idle_timeout: 20, prepare: false }));
  return createPgRepo(sql);
}

/* ------------------------- Bellek (demo modu) ------------------------- */
type Mem = { companies: { id: string; name: string }[]; users: UserRow[]; sessions: SessionRow[]; scenarios: (Scenario & { companyId: string })[] };

export const DEMO = { managerEmail: "yonetici@demo.borderguard", driverEmail: "sofor@demo.borderguard", password: "demo1234" };

function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }

function seedMemory(): Mem {
  const hash = bcrypt.hashSync(DEMO.password, 10);
  const companyId = randomUUID();
  const now = Date.now();
  const mk = (name: string, email: string, role: Role, daysAgo: number): UserRow => ({ id: randomUUID(), companyId, name, email, role, passwordHash: hash, createdAt: new Date(now - daysAgo * 864e5).toISOString() });
  const users = [
    mk("Ayşe Demir", DEMO.managerEmail, "manager", 70),
    mk("Mehmet Kaya", DEMO.driverEmail, "driver", 60),
    mk("Hasan Yıldız", "hasan@demo.borderguard", "driver", 58),
    mk("Emre Aksoy", "emre@demo.borderguard", "driver", 55),
    mk("Murat Çelik", "murat@demo.borderguard", "driver", 50),
    mk("Ali Şahin", "ali@demo.borderguard", "driver", 40),
    mk("Zeynep Arslan", "zeynep@demo.borderguard", "driver", 45),
  ];
  const r = rng(42);
  const scen = ["agirlik", "gtip", "muhur"];
  const skill: Record<string, number> = { "Mehmet Kaya": 52, "Hasan Yıldız": 38, "Emre Aksoy": 61, "Murat Çelik": 45, "Ali Şahin": 30, "Zeynep Arslan": 70 };
  const sessions: SessionRow[] = [];
  for (const d of users.filter((x) => x.role === "driver")) {
    const n = 4 + Math.floor(r() * 7);
    for (let i = 0; i < n; i++) {
      const daysAgo = Math.floor(56 - (i / n) * 54 - r() * 3);
      const base = skill[d.name] + i * (3 + r() * 3);
      const j = () => Math.max(5, Math.min(98, Math.round(base + (r() - 0.5) * 24)));
      const ikna = j(), evrak = j() - 6, mevzuat = j() - (d.name === "Ali Şahin" ? 15 : 3), sure = j() + 5;
      const total = Math.round(ikna * 0.3 + evrak * 0.25 + mevzuat * 0.25 + sure * 0.2);
      const verdict = total >= 70 ? "serbest" : total >= 45 ? "muayene" : "geri_cevirme";
      const mode = d.name === "Zeynep Arslan" ? "ops" : "driver";
      sessions.push({
        id: randomUUID(), companyId, userId: d.id, scenarioId: scen[Math.floor(r() * 3)], mode, lang: r() > 0.6 ? "en" : "tr", verdict,
        total, ikna, evrak: Math.max(0, evrak), mevzuat: Math.max(0, mevzuat), sure: Math.min(100, sure),
        minutes: Math.round((3 + r() * 6) * 10) / 10, turns: 3 + Math.floor(r() * 5), delayHours: verdict === "serbest" ? Math.round(r() * 4) : verdict === "muayene" ? 8 + Math.round(r() * 12) : 24 + Math.round(r() * 24),
        feedback: { guclu: ["Belgelere dayanarak konuştu."], gelistir: total < 60 ? ["Mühür ve karne konusunda prosedürü netleştirmeli."] : ["Daha kısa ve net cevaplar verebilir."], ideal: "", issues: [] },
        transcript: [], createdAt: new Date(now - daysAgo * 864e5 - r() * 36e6).toISOString(),
      });
    }
  }
  return { companies: [{ id: companyId, name: "Marmara Lojistik (Demo)" }], users, sessions, scenarios: [] };
}

function memRepo(): Repo {
  const g = globalThis as unknown as { __bgMem?: Mem };
  const m = g.__bgMem ?? (g.__bgMem = seedMemory());
  return {
    kind: "memory",
    async getUserByEmail(email) { return m.users.find((x) => x.email.toLowerCase() === email.toLowerCase()) ?? null; },
    async getUserById(id) { return m.users.find((x) => x.id === id) ?? null; },
    async createCompanyWithManager({ company, name, email, passwordHash }) {
      if (m.users.some((x) => x.email.toLowerCase() === email.toLowerCase())) throw new DuplicateEmailError();
      const c = { id: randomUUID(), name: company }; m.companies.push(c);
      const row: UserRow = { id: randomUUID(), companyId: c.id, name, email, role: "manager", passwordHash, createdAt: new Date().toISOString() };
      m.users.push(row); return row;
    },
    async createUser(a) {
      if (m.users.some((x) => x.email.toLowerCase() === a.email.toLowerCase())) throw new DuplicateEmailError();
      const row: UserRow = { id: randomUUID(), ...a, createdAt: new Date().toISOString() }; m.users.push(row); return row;
    },
    async listUsers(companyId) { return m.users.filter((x) => x.companyId === companyId).sort((a, b) => a.name.localeCompare(b.name, "tr")); },
    async getCompanyName(companyId) { return m.companies.find((c) => c.id === companyId)?.name ?? ""; },
    async insertSession(n) { const row: SessionRow = { ...n, id: randomUUID(), createdAt: new Date().toISOString() }; m.sessions.push(row); return row; },
    async listSessions(companyId, userId) {
      return m.sessions.filter((x) => x.companyId === companyId && (!userId || x.userId === userId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async listScenarios(companyId) {
      return m.scenarios.filter((x) => x.companyId === companyId).map(({ companyId: _c, ...sc }) => ({ ...sc, builtin: false })).sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
    },
    async saveScenario(companyId, sc) {
      const row = { ...sc, companyId, builtin: false, updatedAt: new Date().toISOString() };
      const i = m.scenarios.findIndex((x) => x.id === sc.id && x.companyId === companyId);
      if (i >= 0) m.scenarios[i] = row; else m.scenarios.push(row);
    },
    async deleteScenario(companyId, id) {
      const n = m.scenarios.length; m.scenarios = m.scenarios.filter((x) => !(x.id === id && x.companyId === companyId)); return m.scenarios.length < n;
    },
  };
}

export function repo(): Repo {
  const url = process.env.DATABASE_URL;
  return url ? pgRepo(url) : memRepo();
}
