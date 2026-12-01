import { env } from "cloudflare:workers";
import { newId } from "@fitnessflare/schema";
import { count } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import {
  appBindings,
  Forbidden,
  IdempotencyKeyReused,
  NotFound,
  openProfile,
} from "../../src/data";
import { members, waterEntries } from "../../src/data/core/schema";
import { type Cast, FIXTURE_DATE, MEMBER_ACTORS, seedCast } from "../matrix/cast";

// The scope and `openProfile()` (implementation plan §4.3, §4.4), beyond what
// the matrix drives through repositories.

const database = appBindings(env).database;
let cast: Cast;

beforeAll(async () => {
  cast = await seedCast("scope");
});

describe("openProfile()", () => {
  it("opens the actor's own profile, by `me` or by their ID, and reads nothing to do it", async () => {
    for (const name of MEMBER_ACTORS) {
      const { actor, id } = cast[name];
      expect((await openProfile(database, actor, "me")).profileId).toBe(id);
      expect((await openProfile(database, actor, id)).profileId).toBe(id);
    }
  });

  it("opens no other profile, for anyone: the owner of the install and admins included", async () => {
    for (const name of MEMBER_ACTORS) {
      for (const other of MEMBER_ACTORS) {
        if (cast[other].id === cast[name].id) continue;
        await expect(
          openProfile(database, cast[name].actor, cast[other].id),
        ).rejects.toBeInstanceOf(NotFound);
      }
    }
  });

  it("answers NotFound for an ID that names nobody, and for one that is not an ID", async () => {
    for (const profileId of [newId(), "someone", "", "ME", " me"]) {
      await expect(openProfile(database, cast.owner.actor, profileId)).rejects.toBeInstanceOf(
        NotFound,
      );
    }
  });

  it("ignores a grant left in family_grants, whichever way it points", async () => {
    // The cast's grant runs from the owner to `grantHolder`, with every
    // permission there was, never revoked and never ending.
    const { n } = (await env.DB.prepare(
      "SELECT count(*) AS n FROM family_grants WHERE owner_member_id = ? AND grantee_member_id = ? AND revoked_at IS NULL",
    )
      .bind(cast.ownerId, cast.grantHolder.id)
      .first<{ n: number }>()) ?? { n: 0 };
    expect(n).toBe(1);

    await expect(
      openProfile(database, cast.grantHolder.actor, cast.ownerId),
    ).rejects.toBeInstanceOf(NotFound);
    await expect(
      openProfile(database, cast.owner.actor, cast.grantHolder.id),
    ).rejects.toBeInstanceOf(NotFound);
  });

  it("cuts a read-only credential down to reading", async () => {
    const scope = await openProfile(database, cast.readOnlyOwner.actor, "me");
    expect(scope.canRead("water_entries")).toBe(true);
    expect(scope.canWrite("water_entries")).toBe(false);
  });
});

describe("the helpers", () => {
  it("refuse values that name an owner or a column they set", async () => {
    const scope = await openProfile(database, cast.owner.actor, "me");
    const base = { id: newId(), localDate: FIXTURE_DATE, amountMl: 1, loggedAt: "x" };

    for (const extra of [
      { memberId: cast.otherMember.id },
      { createdByMemberId: cast.otherMember.id },
      { version: 7 },
      { createdAt: "x" },
    ]) {
      expect(() => scope.insert(waterEntries, { ...base, ...extra } as never)).toThrow(/sets/);
      expect(() => scope.update(waterEntries, base.id, 1, extra as never)).toThrow(/sets/);
    }
  });

  it("need the client's ID to create", async () => {
    const scope = await openProfile(database, cast.owner.actor, "me");
    const { id: _, ...withoutId } = { id: "", localDate: FIXTURE_DATE, amountMl: 1, loggedAt: "x" };
    expect(() => scope.insert(waterEntries, withoutId as never)).toThrow(/client's ID/);
  });

  it("run only the writes their own scope made", async () => {
    const own = await openProfile(database, cast.owner.actor, "me");
    const others = await openProfile(database, cast.otherMember.actor, "me");
    const again = await openProfile(database, cast.owner.actor, "me");

    await expect(own.write([others.remove(waterEntries, newId())])).rejects.toThrow(
      /scope that made it/,
    );
    await expect(own.write([again.remove(waterEntries, newId())])).rejects.toThrow(
      /scope that made it/,
    );
  });

  it("record the profile's own member as the one who made a row", async () => {
    const scope = await openProfile(database, cast.owner.actor, "me");
    const id = newId();
    await scope.write([
      scope.insert(waterEntries, { id, localDate: FIXTURE_DATE, amountMl: 1, loggedAt: "x" }),
    ]);
    const row = await env.DB.prepare(
      "SELECT member_id, created_by_member_id FROM water_entries WHERE id = ?",
    )
      .bind(id)
      .first();
    expect(row).toEqual({ member_id: cast.ownerId, created_by_member_id: cast.ownerId });
  });
});

describe("query()", () => {
  it("checks the right on every table named, and keeps each to the profile", async () => {
    const owners = await openProfile(database, cast.owner.actor, "me");
    const id = newId();
    await owners.write([
      owners.insert(waterEntries, { id, localDate: FIXTURE_DATE, amountMl: 1, loggedAt: "x" }),
    ]);

    const total = await owners.query([waterEntries], (db, own) =>
      db.select({ n: count() }).from(waterEntries).where(own(waterEntries)).get(),
    );
    expect(total?.n).toBeGreaterThanOrEqual(1);

    expect(() => owners.query([members], () => null)).toThrow(Forbidden);
    expect(() => owners.query([waterEntries], (_, own) => own(members))).toThrow(/not named/);
    const others = await openProfile(database, cast.otherMember.actor, "me");
    const theirs = await others.query([waterEntries], (db, own) =>
      db.select().from(waterEntries).where(own(waterEntries)).all(),
    );
    expect(theirs.map((row) => row.id)).not.toContain(id);
  });
});

describe("idempotency keys", () => {
  const route = "POST /profiles/me/example";

  async function stored(key: string) {
    return env.DB.prepare("SELECT route, status, body FROM idempotency_keys WHERE key = ?")
      .bind(key)
      .first();
  }

  it("store an answer in the same batch as the command, and give it back", async () => {
    const scope = await openProfile(database, cast.owner.actor, "me");
    const key = newId();
    const id = newId();

    expect(await scope.recall(key, route)).toBeNull();
    await scope.write([
      scope.insert(waterEntries, { id, localDate: FIXTURE_DATE, amountMl: 1, loggedAt: "x" }),
      scope.remember(key, route, 201, { made: id }),
    ]);

    expect(await scope.recall(key, route)).toEqual({ status: 201, body: { made: id } });
    await expect(scope.recall(key, "POST /somewhere/else")).rejects.toBeInstanceOf(
      IdempotencyKeyReused,
    );
  });

  it("belong to the member who sent them", async () => {
    const owners = await openProfile(database, cast.owner.actor, "me");
    const others = await openProfile(database, cast.otherMember.actor, "me");
    const key = newId();
    await owners.write([owners.remember(key, route, 200, { from: "owner" })]);

    expect(await others.recall(key, route)).toBeNull();
  });

  it("are forgotten after a day, and the key can then be used again", async () => {
    const scope = await openProfile(database, cast.owner.actor, "me");
    const key = newId();
    await scope.write([scope.remember(key, route, 200, { first: true })]);
    await env.DB.prepare("UPDATE idempotency_keys SET created_at = ? WHERE key = ?")
      .bind(new Date(Date.now() - 25 * 3_600_000).toISOString(), key)
      .run();

    expect(await scope.recall(key, "POST /a/different/route")).toBeNull();
    await scope.write([scope.remember(key, "POST /a/different/route", 201, { second: true })]);
    expect(await stored(key)).toEqual({
      route: "POST /a/different/route",
      status: 201,
      body: '{"second":true}',
    });
  });

  it("are not stored by a read-only credential", async () => {
    const scope = await openProfile(database, cast.readOnlyOwner.actor, "me");
    expect(() => scope.remember(newId(), route, 200, {})).toThrow(Forbidden);
  });

  it("leave a repeat that came too early unchanged", async () => {
    const scope = await openProfile(database, cast.owner.actor, "me");
    const key = newId();
    await scope.write([scope.remember(key, route, 200, { first: true })]);
    await scope.write([scope.remember(key, route, 200, { second: true })]);
    expect((await stored(key))?.body).toBe('{"first":true}');
  });
});
