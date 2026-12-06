import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createPgRepo, isDuplicateEmailError, repo } from "@/lib/db";

describe("#11 eşzamanlı kayıt ve şoför ekleme yarış durumu", () => {
  it("bellek deposu aynı e-posta ile ikinci şirket/yönetici veya şoför eklenmesini reddeder", async () => {
    const prevDb = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    delete (globalThis as { __bgMem?: unknown }).__bgMem;
    try {
      const r = repo();
      const email = "yaris@firma.test";
      const first = await r.createCompanyWithManager({ company: "A Lojistik", name: "Ali", email, passwordHash: "h" });
      await assert.rejects(
        () => r.createCompanyWithManager({ company: "B Lojistik", name: "Veli", email: email.toUpperCase(), passwordHash: "h" }),
        (err) => isDuplicateEmailError(err),
      );
      await assert.rejects(
        () => r.createUser({ companyId: first.companyId, name: "Can", email, passwordHash: "h", role: "driver" }),
        (err) => isDuplicateEmailError(err),
      );
    } finally {
      delete (globalThis as { __bgMem?: unknown }).__bgMem;
      if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    }
  });

  it("Postgres 23505 unique_violation hatası isDuplicateEmailError ile yakalanır", async () => {
    const pgErr = Object.assign(new Error("duplicate key value violates unique constraint"), { code: "23505" });
    const fakeSql = Object.assign(
      async () => { throw pgErr; },
      { json: (v: unknown) => v, begin: async <T>(fn: (tx: unknown) => Promise<T>) => fn(fakeSql) },
    );
    const r = createPgRepo(fakeSql as never);
    await assert.rejects(
      () => r.createUser({ companyId: "550e8400-e29b-41d4-a716-446655440000", name: "A", email: "a@b.co", passwordHash: "h", role: "driver" }),
      (err) => isDuplicateEmailError(err),
    );
  });
});
