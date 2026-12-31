// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createUser, testDb } from "./db";

let db: PGlite;
beforeAll(async () => { db = await testDb(); }, 60_000);

const KEY_A = "02" + "a1".repeat(32);
const KEY_B = "03" + "b2".repeat(32);
const add = (user: string, key: string, backup: string | null = null) =>
  asUser(db, user, (tx) => tx.query("insert into wallet_email_links (public_key, account_id, backup) values ($1, '0.0.1001', $2)", [key, backup]));

describe("A wallet can be verified with an email and restored from its email backup", () => {
  it("An owner who verified a wallet sees it, with its backup, under their own email", async () => {
    const owner = await createUser(db, "owner-sees@test.dev");
    await add(owner, KEY_A, "encrypted-copy");
    const { rows } = await asUser(db, owner, (tx) => tx.query("select public_key, backup from wallet_email_links"));
    expect(rows).toEqual([{ public_key: KEY_A, backup: "encrypted-copy" }]);
  });

  it("Another signed-in person cannot see, change or delete someone else's verified wallet or backup", async () => {
    const owner = await createUser(db, "owner-private@test.dev");
    const other = await createUser(db, "other-person@test.dev");
    await add(owner, KEY_B, "encrypted-copy");
    const seen = await asUser(db, other, (tx) => tx.query("select backup from wallet_email_links"));
    expect(seen.rows).toEqual([]);
    await asUser(db, other, (tx) => tx.query("update wallet_email_links set backup = 'tampered'"));
    await asUser(db, other, (tx) => tx.query("delete from wallet_email_links"));
    const kept = await asUser(db, owner, (tx) => tx.query("select backup from wallet_email_links"));
    expect(kept.rows).toEqual([{ backup: "encrypted-copy" }]);
  });

  it("A signed-in person cannot file a verified wallet under someone else's email", async () => {
    const owner = await createUser(db, "owner-target@test.dev");
    const other = await createUser(db, "other-forger@test.dev");
    await expect(asUser(db, other, (tx) => tx.query("insert into wallet_email_links (user_id, public_key) values ($1, $2)", [owner, KEY_A]))).rejects.toThrow(/row-level security/);
  });

  it("A visitor who has not confirmed an email cannot read any verified wallet or backup", async () => {
    const owner = await createUser(db, "owner-hidden@test.dev");
    await add(owner, KEY_A, "encrypted-copy");
    await expect(asUser(db, null, (tx) => tx.query("select backup from wallet_email_links"))).rejects.toThrow(/permission denied/);
  });
});
