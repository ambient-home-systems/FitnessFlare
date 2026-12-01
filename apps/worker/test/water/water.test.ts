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
import { type Cast, FIXTURE_DATE, MEMBER_ACTORS, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// Water entries through their routes (T0.8): the acceptance checks that the
// matrix does not cover by itself. A create sent twice makes one row; a stale
// version answers 409; no other member, whatever their role or an old grant
// says, reaches the owner's entries (T0.15). The tests in this file share one
// cast and run in order.

const database = appBindings(env).database;
let cast: Cast;
const water = (profile: string) => `/profiles/${profile}/water-entries`;

async function code(response: Response) {
  return ErrorBody.parse(await response.json()).error.code;
}

async function auditRows() {
  const row = await env.DB.prepare("SELECT count(*) AS n FROM audit_events").first<{ n: number }>();
  return row?.n ?? 0;
}

async function count(id: string) {
  const row = await env.DB.prepare("SELECT count(*) AS n FROM water_entries WHERE id = ?")
    .bind(id)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

beforeAll(async () => {
  cast = await seedCast("water");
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

  it("records no audit row: nothing writes audit_events since T0.15", async () => {
    expect(await auditRows()).toBe(0);
  });

  it("cannot name an owner in the body", async () => {
    const response = await asMember(cast.owner.email, "POST", water("me"), {
      id: newId(),
      localDate: FIXTURE_DATE,
      amountMl: 250,
      memberId: cast.otherMember.id,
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

describe("every other member, in the owner's profile", () => {
  const others = MEMBER_ACTORS.filter((name) => name !== "owner" && name !== "readOnlyOwner");
  let id: string;

  beforeAll(async () => {
    id = newId();
    const body = { id, localDate: FIXTURE_DATE, amountMl: 500 };
    expect((await asMember(cast.owner.email, "POST", water("me"), body)).status).toBe(201);
  });

  it.each(others)("gets 404 on every water route as %s, and changes nothing", async (name) => {
    const { email } = cast[name];
    const path = water(cast.ownerId);
    const answers = [
      await asMember(email, "GET", `${path}?date=${FIXTURE_DATE}`),
      await asMember(email, "POST", path, { id: newId(), localDate: FIXTURE_DATE, amountMl: 1 }),
      await asMember(email, "PATCH", `${path}/${id}`, { version: 1, amountMl: 1 }),
      await asMember(email, "DELETE", `${path}/${id}`),
    ];

    expect(answers.map((response) => response.status)).toEqual([404, 404, 404, 404]);
    const row = await env.DB.prepare("SELECT amount_ml, version FROM water_entries WHERE id = ?")
      .bind(id)
      .first();
    expect(row).toEqual({ amount_ml: 500, version: 1 });
    expect(await auditRows()).toBe(0);
  });
});

describe("an ID already taken in another profile", () => {
  it("answers 409 id_taken, says nothing of the other row, and leaves it alone", async () => {
    const id = newId();
    const body = { id, localDate: FIXTURE_DATE, amountMl: 250 };
    expect((await asMember(cast.owner.email, "POST", water("me"), body)).status).toBe(201);

    const response = await asMember(cast.otherMember.email, "POST", water("me"), {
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
    const others = await openProfile(database, cast.otherMember.actor, "me");
    expect(await updateWaterEntry(others, id, 2, { amountMl: 1 })).toBeNull();
  });
});

describe("GET /me", () => {
  it.each(MEMBER_ACTORS)("lists only their own profile for %s", async (name) => {
    const response = await asMember(cast[name].email, "GET", "/me");
    const { profiles } = MeResponse.parse(await response.json());
    expect(profiles).toEqual([{ id: cast[name].id, displayName: expect.any(String) }]);
  });
});
