import { env } from "cloudflare:workers";
import {
  ErrorBody,
  MeResponse,
  newId,
  WaterEntriesResponse,
  WaterEntryResponse,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { appBindings, createWaterEntry, openProfile, updateWaterEntry } from "../../src/data";
import { POLICY } from "../../src/data/core/policy";
import { type Cast, FIXTURE_DATE, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// Water entries through their routes (T0.8): the acceptance checks that the
// matrix does not cover by itself. A family write leaves an audit row in the
// same batch; a create sent twice makes one row; a stale version answers 409.
// The tests in this file share one cast and run in order.

const database = appBindings(env).database;
let cast: Cast;
const water = (profile: string) => `/profiles/${profile}/water-entries`;

async function code(response: Response) {
  return ErrorBody.parse(await response.json()).error.code;
}

async function auditRows(rowId: string) {
  const { results } = await env.DB.prepare(
    "SELECT actor_member_id, profile_member_id, table_name, row_id, action FROM audit_events WHERE row_id = ? ORDER BY at, id",
  )
    .bind(rowId)
    .all();
  return results;
}

async function count(id: string) {
  const row = await env.DB.prepare("SELECT count(*) AS n FROM water_entries WHERE id = ?")
    .bind(id)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

beforeAll(async () => {
  cast = await seedCast("water", POLICY.water_entries);
});

describe("the owner, in their own profile", () => {
  const id = newId();

  it("logs water, and sending it again returns the same entry and makes no second row", async () => {
    const body = { id, localDate: FIXTURE_DATE, amountMl: 250 };

    const first = await asMember(cast.owner.email, "POST", water("me"), body);
    const again = await asMember(cast.owner.email, "POST", water("me"), body);

    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    const made = WaterEntryResponse.parse(await first.json()).entry;
    expect(WaterEntryResponse.parse(await again.json()).entry).toEqual(made);
    expect(made).toMatchObject({
      profileId: cast.ownerId,
      localDate: FIXTURE_DATE,
      amountMl: 250,
      containerId: null,
      createdByMemberId: cast.ownerId,
      version: 1,
    });
    expect(await count(id)).toBe(1);
  });

  it("lists the day's entries, by `me` or by ID", async () => {
    for (const profile of ["me", cast.ownerId]) {
      const response = await asMember(
        cast.owner.email,
        "GET",
        `${water(profile)}?date=${FIXTURE_DATE}`,
      );
      expect(response.status).toBe(200);
      const { entries } = WaterEntriesResponse.parse(await response.json());
      expect(entries.map((entry) => entry.id)).toContain(id);
    }
  });

  it("needs a day to list", async () => {
    const response = await asMember(cast.owner.email, "GET", water("me"));
    expect(response.status).toBe(400);
  });

  it("changes an entry at the version read, and a stale version answers 409 with the current entry", async () => {
    const changed = await asMember(cast.owner.email, "PATCH", `${water("me")}/${id}`, {
      version: 1,
      amountMl: 400,
    });
    expect(changed.status).toBe(200);
    expect(WaterEntryResponse.parse(await changed.json()).entry).toMatchObject({
      amountMl: 400,
      version: 2,
    });

    const stale = await asMember(cast.owner.email, "PATCH", `${water("me")}/${id}`, {
      version: 1,
      amountMl: 999,
    });
    expect(stale.status).toBe(409);
    const body = await stale.json();
    expect(ErrorBody.parse(body).error.code).toBe("version_conflict");
    expect(WaterEntryResponse.parse(body).entry).toMatchObject({ amountMl: 400, version: 2 });
  });

  it("records no audit row for their own writes", async () => {
    expect(await auditRows(id)).toEqual([]);
  });

  it("cannot name an owner in the body", async () => {
    const response = await asMember(cast.owner.email, "POST", water("me"), {
      id: newId(),
      localDate: FIXTURE_DATE,
      amountMl: 250,
      memberId: cast.stranger.id,
    });
    expect(response.status).toBe(400);
  });

  it("deletes an entry, and deleting it again answers 204", async () => {
    const first = await asMember(cast.owner.email, "DELETE", `${water("me")}/${id}`);
    const again = await asMember(cast.owner.email, "DELETE", `${water("me")}/${id}`);

    expect([first.status, again.status]).toEqual([204, 204]);
    expect(await count(id)).toBe(0);
  });

  it("answers 404 for an entry that is not there", async () => {
    const response = await asMember(cast.owner.email, "PATCH", `${water("me")}/${newId()}`, {
      version: 1,
      amountMl: 1,
    });
    expect(response.status).toBe(404);
  });
});

describe("a family member holding `diary`, in the owner's profile", () => {
  const id = newId();

  it("logs water that records who logged it, with one audit row in the same batch", async () => {
    const body = { id, localDate: FIXTURE_DATE, amountMl: 500 };

    const first = await asMember(cast.writer.email, "POST", water(cast.ownerId), body);
    const again = await asMember(cast.writer.email, "POST", water(cast.ownerId), body);

    expect([first.status, again.status]).toEqual([201, 200]);
    expect(WaterEntryResponse.parse(await first.json()).entry).toMatchObject({
      profileId: cast.ownerId,
      createdByMemberId: cast.writer.id,
    });
    expect(await count(id)).toBe(1);
    expect(await auditRows(id)).toEqual([
      {
        actor_member_id: cast.writer.id,
        profile_member_id: cast.ownerId,
        table_name: "water_entries",
        row_id: id,
        action: "create",
      },
    ]);
  });

  it("records an update, and not an update refused for a stale version", async () => {
    const path = `${water(cast.ownerId)}/${id}`;
    expect(
      (await asMember(cast.writer.email, "PATCH", path, { version: 1, amountMl: 600 })).status,
    ).toBe(200);
    expect(
      (await asMember(cast.writer.email, "PATCH", path, { version: 1, amountMl: 700 })).status,
    ).toBe(409);

    expect((await auditRows(id)).map((row) => row.action)).toEqual(["create", "update"]);
  });

  it("records a delete once", async () => {
    const path = `${water(cast.ownerId)}/${id}`;
    await asMember(cast.writer.email, "DELETE", path);
    await asMember(cast.writer.email, "DELETE", path);

    expect((await auditRows(id)).map((row) => row.action)).toEqual(["create", "update", "delete"]);
  });

  it("cannot write at all if the audit row cannot be written: the batch rolls back whole", async () => {
    const lost = newId();
    await env.DB.exec("ALTER TABLE audit_events RENAME TO audit_events_away");
    try {
      const scope = await openProfile(database, cast.writer.actor, cast.ownerId);
      await expect(
        createWaterEntry(scope, { id: lost, localDate: FIXTURE_DATE, amountMl: 100 }),
      ).rejects.toThrow();
      expect(await count(lost)).toBe(0);
    } finally {
      await env.DB.exec("ALTER TABLE audit_events_away RENAME TO audit_events");
    }
  });
});

describe("an ID already taken in another profile", () => {
  it("answers 409 id_taken, says nothing of the other row, and leaves it alone", async () => {
    const id = newId();
    const body = { id, localDate: FIXTURE_DATE, amountMl: 250 };
    expect((await asMember(cast.owner.email, "POST", water("me"), body)).status).toBe(201);

    const response = await asMember(cast.stranger.email, "POST", water("me"), {
      ...body,
      amountMl: 1,
    });

    expect(response.status).toBe(409);
    expect(Object.keys(await response.clone().json())).toEqual(["error"]);
    expect(await code(response)).toBe("id_taken");
    const row = await env.DB.prepare("SELECT member_id, amount_ml FROM water_entries WHERE id = ?")
      .bind(id)
      .first();
    expect(row).toEqual({ member_id: cast.ownerId, amount_ml: 250 });
  });
});

describe("a profile ID that is not one", () => {
  it("answers 404", async () => {
    const response = await asMember(
      cast.owner.email,
      "GET",
      `${water("someone")}?date=${FIXTURE_DATE}`,
    );
    expect(response.status).toBe(404);
  });
});

describe("the repository", () => {
  it("answers a stale update with the current entry, and an unseen one with null", async () => {
    const scope = await openProfile(database, cast.owner.actor, "me");
    const id = newId();
    await createWaterEntry(scope, { id, localDate: FIXTURE_DATE, amountMl: 250 });
    await updateWaterEntry(scope, id, 1, { amountMl: 300 });

    expect(await updateWaterEntry(scope, id, 1, { amountMl: 1 })).toMatchObject({
      stale: { amountMl: 300, version: 2 },
    });
    const strangers = await openProfile(database, cast.stranger.actor, "me");
    expect(await updateWaterEntry(strangers, id, 2, { amountMl: 1 })).toBeNull();
  });
});

describe("GET /me", () => {
  it("lists the profiles shared by a grant in force, with what each allows", async () => {
    const response = await asMember(cast.writer.email, "GET", "/me");
    const { profiles } = MeResponse.parse(await response.json());

    expect(profiles.map((profile) => [profile.id, profile.own, profile.permissions])).toEqual([
      [cast.writer.id, true, expect.arrayContaining(["diary", "reports", "checkin"])],
      [cast.ownerId, false, ["diary"]],
    ]);
  });

  it.each(["expired", "revoked", "stranger", "admin"] as const)(
    "lists only their own for %s",
    async (name) => {
      const response = await asMember(cast[name].email, "GET", "/me");
      const { profiles } = MeResponse.parse(await response.json());
      expect(profiles.map((profile) => profile.id)).toEqual([cast[name].id]);
    },
  );
});
