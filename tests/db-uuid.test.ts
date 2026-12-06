import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createPgRepo } from "@/lib/db";

describe("#9 Postgres getUserById geçersiz UUID kontrolü", () => {
  it("geçersiz UUID verildiğinde veritabanını çağırmadan null döner", async () => {
    let queried = false;
    const fakeSql = Object.assign(
      async () => {
        queried = true;
        throw new Error('invalid input syntax for type uuid: "not-a-uuid"');
      },
      { json: (v: unknown) => v, begin: async <T>(fn: (tx: unknown) => Promise<T>) => fn(fakeSql) },
    );

    const r = createPgRepo(fakeSql as never);
    const u = await r.getUserById("not-a-uuid");
    assert.equal(u, null);
    assert.equal(queried, false);
  });

  it("geçerli UUID verildiğinde veritabanını sorgular", async () => {
    let queried = false;
    const validId = "550e8400-e29b-41d4-a716-446655440000";
    const fakeSql = Object.assign(
      async () => {
        queried = true;
        return [{
          id: validId, company_id: validId, name: "Mehmet", email: "m@x.co",
          role: "driver", password_hash: "h", created_at: "2026-01-01T00:00:00Z",
        }];
      },
      { json: (v: unknown) => v, begin: async <T>(fn: (tx: unknown) => Promise<T>) => fn(fakeSql) },
    );

    const r = createPgRepo(fakeSql as never);
    const u = await r.getUserById(validId);
    assert.equal(queried, true);
    assert.equal(u?.id, validId);
  });
});
