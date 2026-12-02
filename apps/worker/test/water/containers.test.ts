import { env } from "cloudflare:workers";
import {
  DayResponse,
  ErrorBody,
  LIMITS,
  newId,
  type WaterContainer,
  WaterContainerResponse,
  WaterContainersResponse,
  WaterEntriesResponse,
  WaterEntryResponse,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// T1.12's acceptance checks: a container's share is applied once, when an
// entry is logged, and changing or deleting the container later changes no
// entry; Today's day view lists the member's containers in their order; a
// member keeps at most 20. The matrix covers who may reach which row.

let cast: Cast;
const as = (who: MemberActorName, method: string, path: string, body?: unknown) =>
  asMember(cast[who].email, method, `/profiles/me${path}`, body);

const code = async (response: Response) => ErrorBody.parse(await response.json()).error.code;

async function container(
  who: MemberActorName,
  name: string,
  volumeMl: number,
  hydrationFactor?: number,
  sort = 0,
): Promise<WaterContainer> {
  const made = await as(who, "POST", "/water-containers", {
    id: newId(),
    name,
    volumeMl,
    ...(hydrationFactor !== undefined ? { hydrationFactor } : {}),
    sort,
  });
  expect(made.status).toBe(201);
  return WaterContainerResponse.parse(await made.json()).container;
}

async function drink(who: MemberActorName, localDate: string, body: object) {
  return await as(who, "POST", "/water-entries", { id: newId(), localDate, ...body });
}

async function entries(who: MemberActorName, date: string) {
  const answer = await as(who, "GET", `/water-entries?date=${date}`);
  return WaterEntriesResponse.parse(await answer.json()).entries;
}

beforeAll(async () => {
  cast = await seedCast("water-containers");
});

describe("water containers", () => {
  it("logs one of a container at its volume times what it counts as, once", async () => {
    const coffee = await container("owner", "Coffee", 240, 0.8);
    const answer = await drink("owner", "2026-12-01", { containerId: coffee.id });
    expect(answer.status).toBe(201);
    const { entry } = WaterEntryResponse.parse(await answer.json());
    expect(entry.amountMl).toBe(192);
    expect(entry.containerId).toBe(coffee.id);

    // Sent again, the same entry, not a second share applied.
    const again = await as("owner", "POST", "/water-entries", {
      id: entry.id,
      localDate: "2026-12-01",
      containerId: coffee.id,
    });
    expect(again.status).toBe(200);
    expect(WaterEntryResponse.parse(await again.json()).entry.amountMl).toBe(192);

    // Undo sends the entry back with its amount: stored as given, not reduced again.
    const undone = await drink("owner", "2026-12-01", { amountMl: 192, containerId: coffee.id });
    expect(WaterEntryResponse.parse(await undone.json()).entry).toMatchObject({
      amountMl: 192,
      containerId: coffee.id,
    });

    const day = DayResponse.parse(await (await as("owner", "GET", "/days/2026-12-01")).json());
    expect(day.water.totalMl).toBe(384);
  });

  it("changes no entry when the container is changed or deleted", async () => {
    const bottle = await container("owner", "Bottle", 500, 1, 2);
    const logged = WaterEntryResponse.parse(
      await (await drink("owner", "2026-12-02", { containerId: bottle.id })).json(),
    ).entry;

    const changed = await as("owner", "PATCH", `/water-containers/${bottle.id}`, {
      version: bottle.version,
      volumeMl: 750,
      hydrationFactor: 0.5,
    });
    expect(changed.status).toBe(200);
    const after = WaterContainerResponse.parse(await changed.json()).container;
    expect(after).toMatchObject({ volumeMl: 750, hydrationFactor: 0.5, version: 2 });
    expect(await entries("owner", "2026-12-02")).toEqual([logged]);

    // A stale version is refused with the current container.
    const stale = await as("owner", "PATCH", `/water-containers/${bottle.id}`, {
      version: bottle.version,
      name: "Flask",
    });
    expect(stale.status).toBe(409);

    expect((await as("owner", "DELETE", `/water-containers/${bottle.id}`)).status).toBe(204);
    expect(await entries("owner", "2026-12-02")).toEqual([logged]);

    // Logging one of a container now gone is refused; an amount still goes in.
    const gone = await drink("owner", "2026-12-02", { containerId: bottle.id });
    expect(gone.status).toBe(422);
    expect(await code(gone)).toBe("no_container");
    const typed = WaterEntryResponse.parse(
      await (await drink("owner", "2026-12-02", { amountMl: 500, containerId: bottle.id })).json(),
    ).entry;
    expect(typed).toMatchObject({ amountMl: 500, containerId: null });
  });

  it("does not log with another member's container", async () => {
    const theirs = await container("otherMember", "Their cup", 300);
    const answer = await drink("owner", "2026-12-03", { containerId: theirs.id });
    expect(answer.status).toBe(422);
    expect(await code(answer)).toBe("no_container");
    expect(await entries("owner", "2026-12-03")).toEqual([]);
    expect((await as("owner", "DELETE", `/water-containers/${theirs.id}`)).status).toBe(204);
    const list = WaterContainersResponse.parse(
      await (await as("otherMember", "GET", "/water-containers")).json(),
    ).containers;
    expect(list.map((c) => c.id)).toContain(theirs.id);
  });

  it("refuses an entry with neither an amount nor a container, and a share out of range", async () => {
    const neither = await drink("owner", "2026-12-04", {});
    expect(neither.status).toBe(400);
    for (const hydrationFactor of [0, -0.5, 1.2]) {
      const answer = await as("owner", "POST", "/water-containers", {
        id: newId(),
        name: "Odd",
        volumeMl: 250,
        hydrationFactor,
        sort: 0,
      });
      expect(answer.status).toBe(400);
    }
  });

  it("lists the containers in the member's order on the day, a new one counting as all water", async () => {
    const glass = await container("admin", "Glass", 250, undefined, 1);
    expect(glass.hydrationFactor).toBe(1);
    const jug = await container("admin", "Jug", 1000, 1, 0);
    const day = DayResponse.parse(await (await as("admin", "GET", "/days/2026-12-05")).json());
    expect(day.water.containers.map((c) => c.id)).toEqual([jug.id, glass.id]);
    // Another member's are not among them.
    expect(day.water.containers.every((c) => c.id === jug.id || c.id === glass.id)).toBe(true);
  });

  it("keeps at most 20 a member", async () => {
    // Seeded straight into the database up to the cap.
    const memberId = cast.otherMember.id;
    const have = WaterContainersResponse.parse(
      await (await as("otherMember", "GET", "/water-containers")).json(),
    ).containers.length;
    const now = new Date().toISOString();
    await env.DB.batch(
      Array.from({ length: LIMITS.waterContainers - have }, (_, sort) =>
        env.DB.prepare(
          `INSERT INTO water_containers (id, member_id, name, volume_ml, hydration_factor, sort, version, created_at, updated_at)
           VALUES (?, ?, 'Cup', 200, 1, ?, 1, ?, ?)`,
        ).bind(newId(), memberId, sort, now, now),
      ),
    );
    const over = await as("otherMember", "POST", "/water-containers", {
      id: newId(),
      name: "One more",
      volumeMl: 200,
      sort: 30,
    });
    expect(over.status).toBe(422);
    expect(await code(over)).toBe("too_many");
  });
});
