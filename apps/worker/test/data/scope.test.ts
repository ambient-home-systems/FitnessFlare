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
import { POLICY } from "../../src/data/core/policy";
import { members, waterEntries } from "../../src/data/core/schema";
import { localDateIn } from "../../src/data/core/scope";
import { type Cast, FIXTURE_DATE, seedCast } from "../matrix/cast";

// The scope and `openProfile()` (implementation plan §4.3, §4.4), beyond what
// the matrix drives through repositories.

const database = appBindings(env).database;
let cast: Cast;

beforeAll(async () => {
  cast = await seedCast("scope", POLICY.water_entries);
});

async function setGrant(endsOn: string | null, timeZone: string) {
  await env.DB.batch([
    env.DB.prepare("UPDATE family_grants SET ends_on = ? WHERE grantee_member_id = ?").bind(
      endsOn,
      cast.writer.id,
    ),
    env.DB.prepare("UPDATE members SET time_zone = ? WHERE id = ?").bind(timeZone, cast.ownerId),
  ]);
}

describe("a grant's last day", () => {
  // Noon UTC on 30 Nov is already 1 Dec on Kiritimati (UTC+14), and still
  // 30 Nov in Honolulu (UTC-10).
  const noon = new Date("2026-11-30T12:00:00.000Z");

  it("is a day in the owner's time zone, not in UTC", async () => {
    await setGrant("2026-11-30", "Pacific/Kiritimati");
    await expect(
      openProfile(database, cast.writer.actor, cast.ownerId, noon),
    ).rejects.toBeInstanceOf(NotFound);

    await setGrant("2026-11-30", "Pacific/Honolulu");
    const scope = await openProfile(database, cast.writer.actor, cast.ownerId, noon);
    expect(scope.canWrite("water_entries")).toBe(true);
  });

  it("is included: the grant holds until that day ends", async () => {
    await setGrant("2026-12-01", "Pacific/Kiritimati");
    await expect(
      openProfile(database, cast.writer.actor, cast.ownerId, noon),
    ).resolves.toBeDefined();
  });

  it("is checked in UTC when the owner's time zone is not one", async () => {
    expect(localDateIn("Not/AZone", noon)).toBe("2026-11-30");
    await setGrant(null, "UTC");
  });
});

describe("a grant", () => {
  it("with no permission in it opens nothing", async () => {
    await env.DB.prepare("UPDATE family_grants SET permissions = '[]' WHERE grantee_member_id = ?")
      .bind(cast.otherArea.id)
      .run();
    await expect(openProfile(database, cast.otherArea.actor, cast.ownerId)).rejects.toBeInstanceOf(
      NotFound,
    );
  });

  it("that does not parse is a failure, not an open door", async () => {
    await env.DB.prepare(
      `UPDATE family_grants SET permissions = '["diary","everything"]' WHERE grantee_member_id = ?`,
    )
      .bind(cast.otherArea.id)
      .run();
    await expect(openProfile(database, cast.otherArea.actor, cast.ownerId)).rejects.toThrow();
    await expect(
      openProfile(database, cast.otherArea.actor, cast.ownerId),
    ).rejects.not.toBeInstanceOf(NotFound);
  });

  it("is from the owner to the actor, never the other way round", async () => {
    // The writer holds a grant from the owner; the owner holds none from the writer.
    await expect(openProfile(database, cast.owner.actor, cast.writer.id)).rejects.toBeInstanceOf(
      NotFound,
    );
  });
});

describe("the helpers", () => {
  it("refuse values that name an owner or a column they set", async () => {
    const scope = await openProfile(database, cast.owner.actor, "me");
    const base = { id: newId(), localDate: FIXTURE_DATE, amountMl: 1, loggedAt: "x" };

    for (const extra of [
      { memberId: cast.stranger.id },
      { createdByMemberId: cast.stranger.id },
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
    const writers = await openProfile(database, cast.writer.actor, cast.ownerId);
    const write = writers.remove(waterEntries, newId());

    await expect(own.write([write])).rejects.toThrow(/scope that made it/);
  });
});

describe("query()", () => {
  it("checks the right on every table named, and keeps each to the profile", async () => {
    const owners = await openProfile(database, cast.owner.actor, "me");
    const id = newId();
    await owners.write([
      owners.insert(waterEntries, { id, localDate: FIXTURE_DATE, amountMl: 1, loggedAt: "x" }),
    ]);

    const readers = await openProfile(database, cast.reader.actor, cast.ownerId);
    const total = await readers.query([waterEntries], (db, own) =>
      db.select({ n: count() }).from(waterEntries).where(own(waterEntries)).get(),
    );
    expect(total?.n).toBeGreaterThanOrEqual(1);

    expect(() => readers.query([members], () => null)).toThrow(Forbidden);
    expect(() => readers.query([waterEntries], (_, own) => own(members))).toThrow(/not named/);
    const strangers = await openProfile(database, cast.stranger.actor, "me");
    const theirs = await strangers.query([waterEntries], (db, own) =>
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
    const writers = await openProfile(database, cast.writer.actor, cast.ownerId);
    const key = newId();
    await owners.write([owners.remember(key, route, 200, { from: "owner" })]);

    expect(await writers.recall(key, route)).toBeNull();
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
