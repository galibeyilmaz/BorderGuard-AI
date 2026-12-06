import "server-only";
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import type { Scenario } from "./scenarios";
import { checkDocuments, DEMO_BUNDLES, type CheckFinding, type ExtractedDoc } from "./doc-check";
import { buildDemoSeed, DEMO } from "./demo-seed.mjs";

export { DEMO };

export type Role = "manager" | "driver";
export type UserRow = { id: string; companyId: string; name: string; email: string; role: Role; passwordHash: string; createdAt: string };
export type Feedback = { guclu: string[]; gelistir: string[]; ideal: string; issues: { title: string; explain: string; found: boolean }[] };
export type Turn = { who: "officer" | "user" | "coach" | "system"; text: string };
export type SessionRow = {
  id: string; companyId: string; userId: string; scenarioId: string; mode: string; lang: string; verdict: string;
  total: number; ikna: number; evrak: number; mevzuat: number; sure: number;
  minutes: number; turns: number; delayHours: number; feedback: Feedback; transcript: Turn[]; createdAt: string;
};
export type SessionSummary = Omit<SessionRow, "feedback" | "transcript">;
export type NewSession = Omit<SessionRow, "id" | "createdAt">;
export type SimTurn = { who: "officer" | "user"; text: string };
export type SimRun = {
  id: string; companyId: string; userId: string; scenarioId: string;
  mode: "driver" | "ops"; lang: "tr" | "en";
  tension: number; delayHours: number; verdict: string; turns: number;
  history: SimTurn[]; startedAt: string; finishedAt: string | null;
};
export type DocCheckRow = {
  id: string; companyId: string; userId: string;
  status: "ok" | "warn" | "fail";
  docCount: number; errorCount: number; warnCount: number;
  docs: ExtractedDoc[]; findings: CheckFinding[]; summary: string;
  createdAt: string;
};
export type NewDocCheck = Omit<DocCheckRow, "id" | "createdAt">;
export type ModelTask = "officer" | "evaluate" | "extract" | "summary";
export type ModelSide = { model: string; ms: number; error: string | null; out: unknown };
// a = birincil model (kullanıcıya gösterilen), b = gölge model (Glimmer). verdict: geliştiricinin elle seçtiği daha iyi çıktı.
export type ModelRun = {
  id: string; task: ModelTask; input: unknown; a: ModelSide; b: ModelSide;
  agreement: { compared: number; agreed: number; fields: string[] } | null;
  verdict: "a" | "b" | "tie" | null; createdAt: string;
};
export type NewModelRun = Omit<ModelRun, "id" | "createdAt" | "verdict">;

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
  listSessionSummaries(companyId: string, opts?: { userId?: string; limit?: number }): Promise<SessionSummary[]>;
  countSessionsByScenario(companyId: string): Promise<Record<string, number>>;
  listScenarios(companyId: string): Promise<Scenario[]>;
  saveScenario(companyId: string, sc: Scenario): Promise<void>;
  deleteScenario(companyId: string, id: string): Promise<boolean>;
  createSimRun(a: { companyId: string; userId: string; scenarioId: string; mode: "driver" | "ops"; lang: "tr" | "en"; openingText: string }): Promise<SimRun>;
  getSimRun(id: string, userId: string): Promise<SimRun | null>;
  updateSimRun(id: string, userId: string, patch: { tension: number; delayHours: number; verdict: string; turns: number; history: SimTurn[] }): Promise<boolean>;
  finishSimRun(id: string, userId: string): Promise<SimRun | null>;
  insertDocCheck(c: NewDocCheck): Promise<DocCheckRow>;
  listDocChecks(companyId: string, opts?: { userId?: string; limit?: number }): Promise<DocCheckRow[]>;
  insertModelRun(r: NewModelRun): Promise<void>;
  listModelRuns(limit: number): Promise<ModelRun[]>;
  setModelRunVerdict(id: string, verdict: "a" | "b" | "tie"): Promise<boolean>;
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
  const sum = (r: Record<string, unknown>): SessionSummary => ({
    id: String(r.id), companyId: String(r.company_id), userId: String(r.user_id), scenarioId: String(r.scenario_id), mode: String(r.mode), lang: String(r.lang), verdict: String(r.verdict),
    total: Number(r.total), ikna: Number(r.ikna), evrak: Number(r.evrak), mevzuat: Number(r.mevzuat), sure: Number(r.sure),
    minutes: Number(r.minutes), turns: Number(r.turns), delayHours: Number(r.delay_hours),
    createdAt: new Date(r.created_at as string).toISOString(),
  });
  const s = (r: Record<string, unknown>): SessionRow => ({ ...sum(r), feedback: r.feedback as Feedback, transcript: r.transcript as Turn[] });
  const runRow = (r: Record<string, unknown>): SimRun => ({
    id: String(r.id), companyId: String(r.company_id), userId: String(r.user_id), scenarioId: String(r.scenario_id),
    mode: r.mode === "ops" ? "ops" : "driver", lang: r.lang === "en" ? "en" : "tr",
    tension: Number(r.tension), delayHours: Number(r.delay_hours), verdict: String(r.verdict), turns: Number(r.turns),
    history: Array.isArray(r.history) ? (r.history as SimTurn[]) : [],
    startedAt: new Date(r.started_at as string).toISOString(),
    finishedAt: r.finished_at ? new Date(r.finished_at as string).toISOString() : null,
  });
  const checkRow = (r: Record<string, unknown>): DocCheckRow => ({
    id: String(r.id), companyId: String(r.company_id), userId: String(r.user_id),
    status: r.status === "ok" || r.status === "warn" ? r.status : "fail",
    docCount: Number(r.doc_count), errorCount: Number(r.error_count), warnCount: Number(r.warn_count),
    docs: Array.isArray(r.docs) ? (r.docs as ExtractedDoc[]) : [],
    findings: Array.isArray(r.findings) ? (r.findings as CheckFinding[]) : [],
    summary: String(r.summary ?? ""),
    createdAt: new Date(r.created_at as string).toISOString(),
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
      if (userId && !isUuid(userId)) return [];
      const r = userId
        ? await sql`select * from sessions where company_id = ${companyId} and user_id = ${userId} order by created_at desc limit 500`
        : await sql`select * from sessions where company_id = ${companyId} order by created_at desc limit 500`;
      return r.map(s);
    },
    async listSessionSummaries(companyId, opts) {
      const uid = opts?.userId;
      if (uid && !isUuid(uid)) return [];
      const lim = opts?.limit;
      const r = await sql`select id, company_id, user_id, scenario_id, mode, lang, verdict, total, ikna, evrak, mevzuat, sure, minutes, turns, delay_hours, created_at
        from sessions where company_id = ${companyId} ${uid ? sql`and user_id = ${uid}` : sql``}
        order by created_at desc ${lim != null ? sql`limit ${lim}` : sql``}`;
      return r.map(sum);
    },
    async countSessionsByScenario(companyId) {
      const r = await sql`select scenario_id, count(*)::int as n from sessions where company_id = ${companyId} group by scenario_id`;
      const out: Record<string, number> = {};
      for (const row of r) out[String(row.scenario_id)] = Number(row.n);
      return out;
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
    async createSimRun({ companyId, userId, scenarioId, mode, lang, openingText }) {
      const history: SimTurn[] = [{ who: "officer", text: openingText }];
      const [row] = await sql`insert into sim_runs (company_id, user_id, scenario_id, mode, lang, history)
        values (${companyId}, ${userId}, ${scenarioId}, ${mode}, ${lang}, ${sql.json(history as never)}) returning *`;
      return runRow(row);
    },
    async getSimRun(id, userId) {
      if (!isUuid(id) || !isUuid(userId)) return null;
      const r = await sql`select * from sim_runs where id = ${id} and user_id = ${userId} limit 1`;
      return r[0] ? runRow(r[0]) : null;
    },
    async updateSimRun(id, userId, patch) {
      if (!isUuid(id) || !isUuid(userId)) return false;
      const r = await sql`update sim_runs set tension = ${patch.tension}, delay_hours = ${patch.delayHours}, verdict = ${patch.verdict}, turns = ${patch.turns}, history = ${sql.json(patch.history as never)}
        where id = ${id} and user_id = ${userId} and finished_at is null`;
      return r.count > 0;
    },
    async finishSimRun(id, userId) {
      if (!isUuid(id) || !isUuid(userId)) return null;
      const r = await sql`update sim_runs set finished_at = now() where id = ${id} and user_id = ${userId} and finished_at is null returning *`;
      return r[0] ? runRow(r[0]) : null;
    },
    async insertDocCheck(c) {
      const [row] = await sql`insert into doc_checks (company_id, user_id, status, doc_count, error_count, warn_count, docs, findings, summary)
        values (${c.companyId}, ${c.userId}, ${c.status}, ${c.docCount}, ${c.errorCount}, ${c.warnCount}, ${sql.json(c.docs as never)}, ${sql.json(c.findings as never)}, ${c.summary}) returning *`;
      return checkRow(row);
    },
    async listDocChecks(companyId, opts) {
      const uid = opts?.userId;
      if (uid && !isUuid(uid)) return [];
      const lim = Math.max(1, Math.min(200, opts?.limit ?? 50));
      const r = uid
        ? await sql`select * from doc_checks where company_id = ${companyId} and user_id = ${uid} order by created_at desc limit ${lim}`
        : await sql`select * from doc_checks where company_id = ${companyId} order by created_at desc limit ${lim}`;
      return r.map(checkRow);
    },
    async insertModelRun(x) {
      await sql`insert into model_runs (task, input, a, b, agreement)
        values (${x.task}, ${sql.json(x.input as never)}, ${sql.json(x.a as never)}, ${sql.json(x.b as never)}, ${x.agreement ? sql.json(x.agreement as never) : null})`;
    },
    async listModelRuns(limit) {
      const r = await sql`select * from model_runs order by created_at desc limit ${Math.max(1, Math.min(500, limit))}`;
      return r.map((x) => ({
        id: String(x.id), task: x.task as ModelTask, input: x.input, a: x.a as ModelSide, b: x.b as ModelSide,
        agreement: (x.agreement as ModelRun["agreement"]) ?? null,
        verdict: x.verdict === "a" || x.verdict === "b" || x.verdict === "tie" ? x.verdict : null,
        createdAt: new Date(x.created_at as string).toISOString(),
      }));
    },
    async setModelRunVerdict(id, verdict) {
      if (!isUuid(id)) return false;
      const r = await sql`update model_runs set verdict = ${verdict} where id = ${id}`;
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
type Mem = { companies: { id: string; name: string }[]; users: UserRow[]; sessions: SessionRow[]; scenarios: (Scenario & { companyId: string })[]; runs: SimRun[]; docChecks: DocCheckRow[]; modelRuns: ModelRun[] };

function seedMemory(): Mem {
  const hash = bcrypt.hashSync(DEMO.password, 10);
  const companyId = randomUUID();
  const now = Date.now();
  const seed = buildDemoSeed(now);
  const users: UserRow[] = seed.people.map((p) => ({
    id: randomUUID(), companyId, name: p.name, email: p.email, role: p.role,
    passwordHash: hash, createdAt: new Date(now - p.daysAgo * 864e5).toISOString(),
  }));
  const byEmail = new Map(users.map((u) => [u.email, u.id]));
  const sessions: SessionRow[] = seed.sessions.map(({ email, ...s }) => ({
    ...s, id: randomUUID(), companyId, userId: byEmail.get(email)!, transcript: [],
  }));
  const seedChecks: [string, number, number][] = [
    [DEMO.driverEmail, 0, 1],
    ["hasan@demo.borderguard", 1, 3],
    ["zeynep@demo.borderguard", 2, 5],
  ];
  const docChecks: DocCheckRow[] = seedChecks.flatMap(([email, bIdx, daysAgo]) => {
    const uid = byEmail.get(email);
    const bundle = DEMO_BUNDLES[bIdx];
    if (!uid || !bundle) return [];
    const rep = checkDocuments(bundle.docs, { now });
    return [{
      id: randomUUID(), companyId, userId: uid,
      status: rep.status, docCount: bundle.docs.length, errorCount: rep.errorCount, warnCount: rep.warnCount,
      docs: bundle.docs, findings: rep.findings,
      summary: rep.errorCount === 0 && rep.warnCount === 0
        ? `${bundle.docs.length} belge tam uyumlu; sefer öncesi evrak kontrolünden geçti.`
        : `${bundle.docs.length} belgede ${rep.errorCount} kritik çelişki ve ${rep.warnCount} uyarı tespit edildi.`,
      createdAt: new Date(now - daysAgo * 864e5).toISOString(),
    }];
  });
  return { companies: [{ id: companyId, name: seed.companyName }], users, sessions, scenarios: [], runs: [], docChecks, modelRuns: [] };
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
    async listSessionSummaries(companyId, opts) {
      const rows = m.sessions
        .filter((x) => x.companyId === companyId && (!opts?.userId || x.userId === opts.userId))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(({ feedback: _f, transcript: _t, ...rest }) => rest);
      return opts?.limit != null ? rows.slice(0, opts.limit) : rows;
    },
    async countSessionsByScenario(companyId) {
      const out: Record<string, number> = {};
      for (const x of m.sessions) {
        if (x.companyId === companyId) out[x.scenarioId] = (out[x.scenarioId] ?? 0) + 1;
      }
      return out;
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
    async createSimRun({ companyId, userId, scenarioId, mode, lang, openingText }) {
      const run: SimRun = {
        id: randomUUID(), companyId, userId, scenarioId, mode, lang,
        tension: 55, delayHours: 0, verdict: "devam", turns: 0,
        history: [{ who: "officer", text: openingText }],
        startedAt: new Date().toISOString(), finishedAt: null,
      };
      m.runs.push(run);
      if (m.runs.length > 500) m.runs.shift();
      return { ...run, history: [...run.history] };
    },
    async getSimRun(id, userId) {
      const r = m.runs.find((x) => x.id === id && x.userId === userId);
      return r ? { ...r, history: [...r.history] } : null;
    },
    async updateSimRun(id, userId, patch) {
      const r = m.runs.find((x) => x.id === id && x.userId === userId && x.finishedAt === null);
      if (!r) return false;
      Object.assign(r, { ...patch, history: [...patch.history] });
      return true;
    },
    async finishSimRun(id, userId) {
      const r = m.runs.find((x) => x.id === id && x.userId === userId && x.finishedAt === null);
      if (!r) return null;
      r.finishedAt = new Date().toISOString();
      return { ...r, history: [...r.history] };
    },
    async insertDocCheck(c) {
      const row: DocCheckRow = { ...c, id: randomUUID(), createdAt: new Date().toISOString() };
      m.docChecks.push(row);
      return row;
    },
    async listDocChecks(companyId, opts) {
      const lim = Math.max(1, Math.min(200, opts?.limit ?? 50));
      return m.docChecks
        .filter((x) => x.companyId === companyId && (!opts?.userId || x.userId === opts.userId))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, lim);
    },
    async insertModelRun(x) {
      m.modelRuns.unshift({ ...x, id: randomUUID(), verdict: null, createdAt: new Date().toISOString() });
      if (m.modelRuns.length > 500) m.modelRuns.pop();
    },
    async listModelRuns(limit) { return m.modelRuns.slice(0, Math.max(1, Math.min(500, limit))); },
    async setModelRunVerdict(id, verdict) {
      const r = m.modelRuns.find((x) => x.id === id);
      if (!r) return false;
      r.verdict = verdict;
      return true;
    },
  };
}

export function repo(): Repo {
  const url = process.env.DATABASE_URL;
  return url ? pgRepo(url) : memRepo();
}
