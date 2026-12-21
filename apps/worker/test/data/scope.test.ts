import { env } from "cloudflare:workers";
import { newId } from "@fitnessflare/schema";
import { count, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import {
  appBindings,
  Forbidden,
  IdempotencyKeyReused,
  NotFound,
  openProfile,
} from "../../src/data";
import { IdempotencyKeyTaken, IdTaken } from "../../src/data/core/errors";
import {
  members,
  waterEntries,
  workoutExercises,
  workoutSets,
  workouts,
} from "../../src/data/core/schema";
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

// T3.7 (Phase 3 plan §7.3): the two helpers a workout's write uses.
describe("upsertNewer()", () => {
  const workoutValues = (id: string, rev: number, name = "Scope workout") => ({
    id,
    rev,
    localDate: FIXTURE_DATE,
    startedAt: `${FIXTURE_DATE}T07:00:00.000Z`,
    name,
    kind: "strength",
  });

  it("inserts, then replaces only with a higher rev, and keeps the columns not sent", async () => {
    const scope = await openProfile(database, cast.owner.actor, "me");
    const id = newId();
    const [made] = await scope.write([...scope.upsertNewer(workouts, [workoutValues(id, 2)])] as [
      ReturnType<typeof scope.upsertNewer>[number],
    ]);
    expect(made).toEqual([{ id, rev: 2 }]);
    await env.DB.prepare("UPDATE workouts SET sets_done = 7, import_job_id = 'job' WHERE id = ?")
      .bind(id)
      .run();

    const [same] = await scope.write([
      ...scope.upsertNewer(workouts, [workoutValues(id, 2, "Same rev")]),
    ] as [ReturnType<typeof scope.upsertNewer>[number]]);
    expect(same).toEqual([]);
    const [newer] = await scope.write([
      ...scope.upsertNewer(workouts, [workoutValues(id, 3, "Newer")]),
    ] as [ReturnType<typeof scope.upsertNewer>[number]]);
    expect(newer).toEqual([{ id, rev: 3 }]);
    const row = await env.DB.prepare(
      "SELECT name, rev, sets_done, import_job_id, member_id FROM workouts WHERE id = ?",
    )
      .bind(id)
      .first();
    expect(row).toEqual({
      name: "Newer",
      rev: 3,
      sets_done: 7,
      import_job_id: "job",
      member_id: cast.owner.id,
    });
  });

  it("fails the whole batch on another member's ID, or the profile's own under another parent", async () => {
    const owners = await openProfile(database, cast.owner.actor, "me");
    const others = await openProfile(database, cast.otherMember.actor, "me");
    const id = newId();
    await owners.write([...owners.upsertNewer(workouts, [workoutValues(id, 1)])] as [
      ReturnType<typeof owners.upsertNewer>[number],
    ]);
    const alsoMade = newId();
    await expect(
      others.write([
        ...others.upsertNewer(workouts, [workoutValues(alsoMade, 1)]),
        ...others.upsertNewer(workouts, [workoutValues(id, 9, "Taken")]),
      ] as [ReturnType<typeof others.upsertNewer>[number]]),
    ).rejects.toBeInstanceOf(IdTaken);
    // Even with no higher rev, it fails: nothing tells whose a row is by its answer.
    await expect(
      others.write([...others.upsertNewer(workouts, [workoutValues(id, 1)])] as [
        ReturnType<typeof others.upsertNewer>[number],
      ]),
    ).rejects.toBeInstanceOf(IdTaken);
    const stored = await env.DB.prepare(
      "SELECT id, name, member_id FROM workouts WHERE id IN (?, ?)",
    )
      .bind(id, alsoMade)
      .all();
    expect(stored.results).toEqual([{ id, name: "Scope workout", member_id: cast.owner.id }]);

    // The profile's own exercise, sent under another of its workouts.
    const second = newId();
    const exercise = newId();
    const exerciseValues = (workoutId: string) => ({
      id: exercise,
      workoutId,
      rev: 5,
      sort: 0,
      exerciseRef: `catalog:${newId()}`,
      name: "Row",
      records: "weight_reps",
    });
    await owners.write([
      ...owners.upsertNewer(workouts, [workoutValues(second, 1)]),
      ...owners.upsertNewer(workoutExercises, [exerciseValues(id)], { parent: "workoutId" }),
    ] as [ReturnType<typeof owners.upsertNewer>[number]]);
    await expect(
      owners.write([
        ...owners.upsertNewer(workoutExercises, [{ ...exerciseValues(second), rev: 1 }], {
          parent: "workoutId",
        }),
      ] as [ReturnType<typeof owners.upsertNewer>[number]]),
    ).rejects.toBeInstanceOf(IdTaken);
  });

  it("refuses a table with no rev, an owner, and a read-only credential", async () => {
    const scope = await openProfile(database, cast.owner.actor, "me");
    expect(() =>
      scope.upsertNewer(waterEntries, [
        { id: newId(), localDate: FIXTURE_DATE, amountMl: 1, loggedAt: "x" },
      ]),
    ).toThrow(/no rev/);
    expect(() =>
      scope.upsertNewer(workouts, [{ ...workoutValues(newId(), 1), memberId: "x" } as never]),
    ).toThrow(/sets member_id itself/);
    const readOnly = await openProfile(database, cast.readOnlyOwner.actor, "me");
    expect(() => readOnly.upsertNewer(workouts, [workoutValues(newId(), 1)])).toThrow(Forbidden);
  });
});

describe("derive()", () => {
  it("checks the right on every table named, keeps each to the profile, and sets no owner", async () => {
    const scope = await openProfile(database, cast.owner.actor, "me");
    const id = newId();
    expect(() => scope.derive(workouts, eq(workouts.id, id), [members], () => ({}))).toThrow(
      Forbidden,
    );
    expect(() =>
      scope.derive(workouts, eq(workouts.id, id), [workoutSets], (own) => ({
        setsDone: own(waterEntries),
      })),
    ).toThrow(/not named/);
    expect(() =>
      scope.derive(
        workouts,
        eq(workouts.id, id),
        [],
        () => ({ memberId: eq(workouts.id, id) }) as never,
      ),
    ).toThrow(/sets member_id itself/);
    const readOnly = await openProfile(database, cast.readOnlyOwner.actor, "me");
    expect(() => readOnly.derive(workouts, eq(workouts.id, id), [], () => ({}))).toThrow(Forbidden);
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

  it("fail a second batch with a fresh key, which writes nothing (T1.23)", async () => {
    const scope = await openProfile(database, cast.owner.actor, "me");
    const key = newId();
    const id = newId();
    await scope.write([scope.remember(key, route, 200, { first: true })]);
    await expect(
      scope.write([
        scope.insert(waterEntries, { id, localDate: FIXTURE_DATE, amountMl: 1, loggedAt: "x" }),
        scope.remember(key, route, 200, { second: true }),
      ]),
    ).rejects.toBeInstanceOf(IdempotencyKeyTaken);
    expect((await stored(key))?.body).toBe('{"first":true}');
    expect(await scope.rows(waterEntries, eq(waterEntries.id, id)).get()).toBeUndefined();
  });
});
