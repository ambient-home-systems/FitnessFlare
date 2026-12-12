import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  EXPORT_FILES,
  ExportResponse,
  ExportView,
  MealTypesResponse,
  newId,
  readCsv,
  transferHeader,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { appBindings, openProfile, startExportObject, sweepAssets } from "../../src/data";
import { HANDLERS } from "../../src/jobs/handlers";
import { type JobMessage, type RunnerTools, runJob } from "../../src/jobs/runner";
import { crc32 } from "../../src/zip";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";

// The whole-profile export (T2.17), against the Phase 2 plan's acceptance
// checks (§12): the zip opens and holds every file of §7.5; photos only when
// ticked; nothing of another member's, a household food included; it is gone
// after seven days; memory stays flat on a profile of 100,000 entries. The
// queue is the test's own, run by the real runner and handlers.

const DAY = "2026-10-05";
const database = appBindings(env).database;

let cast: Cast;
const queue: JobMessage[] = [];
const tools: RunnerTools = {
  database,
  fetch,
  send: async (message) => {
    queue.push(message);
  },
};

async function as(who: MemberActorName, method: string, path: string, body?: unknown) {
  const headers: Record<string, string> = { "sec-fetch-site": "same-origin" };
  if (body !== undefined) headers["content-type"] = "application/json";
  return await createApp().request(
    `http://localhost:8787/api/v1/profiles/me${path}`,
    { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
    {
      ...appBindings(env),
      JOBS: tools as unknown as Queue,
      AUTH_MODE: "dev",
      DEV_MEMBER_EMAIL: cast[who].email,
      ...(who.startsWith("readOnly") ? { DEV_CREDENTIAL: "read-only" } : {}),
    },
    createExecutionContext(),
  );
}

async function ok(response: Response | Promise<Response>, status = 201) {
  const answer = await response;
  if (answer.status !== status) expect(answer.status, await answer.text()).toBe(status);
  return answer;
}

async function drain(options: { twice?: boolean } = {}) {
  for (let message = queue.shift(); message; message = queue.shift()) {
    expect(await runJob(message, HANDLERS, tools)).toEqual({ ack: true });
    if (options.twice) expect(await runJob(message, HANDLERS, tools)).toEqual({ ack: true });
  }
}

/** Makes an export and runs it to its end, answering where it stands. */
async function makeExport(
  who: MemberActorName,
  photos: boolean,
  options: { twice?: boolean } = {},
): Promise<ExportView> {
  const id = newId();
  await ok(as(who, "POST", "/exports", { id, photos }));
  await drain(options);
  return ExportView.parse(await (await ok(as(who, "GET", `/exports/${id}`), 200)).json());
}

/** A zip's entries, read from its central directory and checked against their CRCs. */
async function unzip(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.byteLength - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const out = new Map<string, Uint8Array>();
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const compressed = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const offset = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength;

    expect(view.getUint32(offset, true)).toBe(0x04034b50);
    const localName = view.getUint16(offset + 26, true);
    const localExtra = view.getUint16(offset + 28, true);
    const start = offset + 30 + localName + localExtra;
    const raw = bytes.subarray(start, start + compressed);
    const content =
      method === 0
        ? raw
        : new Uint8Array(
            await new Response(
              new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw")),
            ).arrayBuffer(),
          );
    expect(content.byteLength, name).toBe(size);
    expect(crc32(content), name).toBe(crc);
    out.set(name, content);
  }
  return out;
}

async function download(who: MemberActorName, id: string) {
  const answer = await ok(as(who, "GET", `/exports/${id}/file`), 200);
  expect(answer.headers.get("content-type")).toBe("application/zip");
  expect(answer.headers.get("content-disposition")).toMatch(
    /^attachment; filename="fitnessflare-export-\d{4}-\d{2}-\d{2}\.zip"$/,
  );
  return await unzip(new Uint8Array(await answer.arrayBuffer()));
}

const text = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes);

async function makeFood(who: MemberActorName, name: string, visibility: string) {
  const id = newId();
  await ok(
    as(who, "POST", "/foods", {
      id,
      name,
      brand: null,
      barcode: null,
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 120, protein: 4 },
      portions: [{ id: newId(), name: "bowl", plural: "bowls", size: 50, isDefault: true }],
      note: null,
      visibility,
      source: "custom",
      sourceId: null,
    }),
  );
  return id;
}

async function breakfast(who: MemberActorName) {
  const types = MealTypesResponse.parse(await (await as(who, "GET", "/meal-types")).json());
  return types.mealTypes.find((t) => t.systemKey === "breakfast")?.id ?? "";
}

async function eat(who: MemberActorName, foodId: string) {
  await ok(
    as(who, "POST", "/diary-entries", {
      id: newId(),
      localDate: DAY,
      mealTypeId: await breakfast(who),
      foodId,
      quantity: 60,
      measure: { kind: "unit", unit: "g" },
    }),
  );
}

const SMALL_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 0xff, 0xd9]);

/** A progress photo of the member's, seeded with its asset and object. */
async function seedPhoto(who: MemberActorName, pose: string) {
  const assetId = newId();
  const sha = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", SMALL_JPEG)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const at = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO assets (id, member_id, kind, content_type, bytes, sha256, status, version, created_at, updated_at)
       VALUES (?, ?, 'photo', 'image/jpeg', ?, ?, 'stored', 1, ?, ?)`,
    ).bind(assetId, cast[who].id, SMALL_JPEG.length, sha, at, at),
    env.DB.prepare(
      `INSERT INTO progress_photos (id, member_id, local_date, pose, asset_id, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
    ).bind(newId(), cast[who].id, DAY, pose, assetId, at, at),
  ]);
  await env.BLOBS.put(`assets/${cast[who].id}/${assetId}`, SMALL_JPEG);
}

let ownFood = "";
let theirFood = "";
let theirPrivate = "";
let ownMeal = "";

beforeAll(async () => {
  cast = await seedCast("exports");
  // The other member's household food, which the owner eats and puts in a meal.
  theirFood = await makeFood("otherMember", "Their oat bar", "household");
  theirPrivate = await makeFood("otherMember", "Their secret snack", "private");
  ownFood = await makeFood("owner", "Own porridge", "household");
  await eat("owner", ownFood);
  await eat("owner", theirFood);
  await eat("otherMember", theirFood);
  ownMeal = newId();
  await ok(
    as("owner", "POST", "/meals", {
      id: ownMeal,
      name: "Own breakfast",
      note: null,
      visibility: "household",
      items: [
        {
          id: newId(),
          kind: "food",
          foodId: ownFood,
          quantity: 50,
          measure: { kind: "unit", unit: "g" },
        },
        {
          id: newId(),
          kind: "food",
          foodId: theirFood,
          quantity: 30,
          measure: { kind: "unit", unit: "g" },
        },
      ],
    }),
  );
  await ok(
    as("otherMember", "POST", "/meals", {
      id: newId(),
      name: "Their lunch",
      note: null,
      visibility: "household",
      items: [],
    }),
  );
  await ok(as("owner", "POST", "/water-entries", { id: newId(), localDate: DAY, amountMl: 250 }));
  await ok(
    as("otherMember", "POST", "/water-entries", { id: newId(), localDate: DAY, amountMl: 777 }),
  );
  await ok(as("owner", "POST", "/weight-entries", { id: newId(), localDate: DAY, weightKg: 81.5 }));
  await seedPhoto("owner", "front");
  await seedPhoto("owner", "side");
  await seedPhoto("otherMember", "front");
});

describe("the export", () => {
  it("holds every file, each opening, and only the member's own", async () => {
    const made = await makeExport("owner", false);
    expect(made.status).toBe("ready");
    expect(made.withPhotos).toBe(false);
    expect(made.bytes).toBeGreaterThan(0);
    const files = await download("owner", made.id);
    expect([...files.keys()]).toEqual([...EXPORT_FILES]);

    // Every CSV begins with its own header.
    for (const name of EXPORT_FILES.filter((n) => n.endsWith(".csv"))) {
      const file = name.slice(0, -4) as Parameters<typeof transferHeader>[0];
      const rows = readCsv(text(files.get(name)));
      expect(rows[0], name).toEqual(transferHeader(file));
    }

    const diary = readCsv(text(files.get("diary.csv")));
    const header = diary[0] ?? [];
    const food = header.indexOf("food");
    const foodRef = header.indexOf("food_id");
    expect(diary.slice(1).map((row) => [row[food], row[foodRef]])).toEqual(
      expect.arrayContaining([
        ["Own porridge", ownFood],
        // A household food of another member is in the diary by name, never by reference.
        ["Their oat bar", ""],
      ]),
    );
    expect(diary).toHaveLength(3);

    const foods = text(files.get("foods.csv"));
    expect(foods).toContain("Own porridge");
    expect(foods).not.toContain("Their oat bar");
    expect(foods).not.toContain(theirFood);
    expect(foods).not.toContain(theirPrivate);

    const meals = JSON.parse(text(files.get("meals.json"))) as {
      id: string;
      items: { foodId: string | null; name: string | null }[];
    }[];
    expect(meals.map((m) => m.id)).toEqual([ownMeal]);
    expect(meals[0]?.items.map((i) => i.foodId)).toEqual([ownFood, null]);

    const water = readCsv(text(files.get("water.csv")));
    expect(water.slice(1).map((row) => row[1])).toEqual(["250"]);

    const settings = JSON.parse(text(files.get("settings.json"))) as Record<string, unknown>;
    expect(Object.keys(settings)).toEqual(
      expect.arrayContaining(["profile", "settings", "goals", "mealTypes"]),
    );

    // Nothing of the other member's, by ID or by value, anywhere in it.
    const all = [...files.values()].map(text).join("\n");
    expect(all).not.toContain(cast.otherMember.id);
    // The other member's 777 ml, as a value: a cell of any CSV, never a run of
    // digits inside an ID or a time, which can hold "777" by chance.
    for (const [name, bytes] of files) {
      if (!name.endsWith(".csv")) continue;
      expect(readCsv(text(bytes)).flat()).not.toContain("777");
    }
    expect(all).not.toContain("Their lunch");
    expect(all).not.toContain("Their secret snack");
  });

  it("holds the photos only when they are ticked, and only the member's", async () => {
    const without = await download("owner", (await makeExport("owner", false)).id);
    expect([...without.keys()].some((name) => name.startsWith("photos/"))).toBe(false);

    const made = await makeExport("owner", true);
    expect(made.withPhotos).toBe(true);
    const files = await download("owner", made.id);
    const photos = [...files.keys()].filter((name) => name.startsWith("photos/"));
    expect(photos.sort()).toEqual([`photos/${DAY}-front.jpg`, `photos/${DAY}-side.jpg`]);
    expect(files.get(`photos/${DAY}-front.jpg`)).toEqual(SMALL_JPEG);
  });

  it("writes once when every stage is delivered twice", async () => {
    const before = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM assets WHERE member_id = ? AND kind IN ('export', 'export_work')",
    )
      .bind(cast.owner.id)
      .first<{ n: number }>();
    const made = await makeExport("owner", false, { twice: true });
    expect(made.status).toBe("ready");
    await download("owner", made.id);
    // The earlier export was replaced: one zip, and no file left of the making.
    const after = await env.DB.prepare(
      "SELECT kind, COUNT(*) AS n FROM assets WHERE member_id = ? AND kind IN ('export', 'export_work') GROUP BY kind",
    )
      .bind(cast.owner.id)
      .all<{ kind: string; n: number }>();
    expect(after.results).toEqual([{ kind: "export", n: 1 }]);
    expect(before?.n).toBe(1);
  });

  it("makes one at a time: another is refused while one is being made, and replaces one ready", async () => {
    const first = await makeExport("owner", false);
    const making = newId();
    await ok(as("owner", "POST", "/exports", { id: making, photos: false }));
    const refused = await as("owner", "POST", "/exports", { id: newId(), photos: false });
    expect(refused.status).toBe(409);
    await drain();
    // The first is gone, with its file.
    expect((await as("owner", "GET", `/exports/${first.id}`)).status).toBe(404);
    const listed = ExportResponse.parse(await (await as("owner", "GET", "/exports")).json());
    expect(listed.export?.id).toBe(making);
    expect(listed.export?.status).toBe("ready");
    expect(listed.photos).toBe(2);
  });

  it("is deleted now when asked, file and all", async () => {
    const made = await makeExport("owner", false);
    expect((await as("owner", "DELETE", `/exports/${made.id}`)).status).toBe(204);
    expect((await as("owner", "GET", `/exports/${made.id}/file`)).status).toBe(404);
    const listed = ExportResponse.parse(await (await as("owner", "GET", "/exports")).json());
    expect(listed.export).toBeNull();
    const objects = await env.BLOBS.list({ prefix: `assets/${cast.owner.id}/` });
    const rows = await env.DB.prepare("SELECT id FROM assets WHERE member_id = ?")
      .bind(cast.owner.id)
      .all<{ id: string }>();
    const held = new Set(rows.results.map((row) => row.id));
    for (const object of objects.objects) {
      expect(held.has(object.key.split("/")[2] ?? "")).toBe(true);
    }
  });

  it("is gone after seven days", async () => {
    const made = await makeExport("owner", false);
    expect(made.removesAt).not.toBeNull();
    const scope = await openProfile(database, cast.owner.actor, cast.owner.id);
    await sweepAssets(scope, new Date(Date.now() + 6 * 24 * 60 * 60 * 1000));
    expect(
      ExportView.parse(await (await as("owner", "GET", `/exports/${made.id}`)).json()).status,
    ).toBe("ready");
    await sweepAssets(scope, new Date(Date.now() + 8 * 24 * 60 * 60 * 1000));
    const after = ExportView.parse(await (await as("owner", "GET", `/exports/${made.id}`)).json());
    expect(after.status).toBe("removed");
    expect(after.removesAt).not.toBeNull();
    expect((await as("owner", "GET", `/exports/${made.id}/file`)).status).toBe(404);
  });

  it("cannot be made with a read-only sign-in", async () => {
    const refused = await as("readOnlyOwner", "POST", "/exports", { id: newId(), photos: false });
    expect(refused.status).toBe(403);
  });
});

describe("the zip's arithmetic", () => {
  it("counts CRC-32 as the format does", () => {
    // The check value of CRC-32/ISO-HDLC.
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    const whole = crc32(new TextEncoder().encode("123456789"));
    const pieces = crc32(
      new TextEncoder().encode("6789"),
      crc32(new TextEncoder().encode("12345")),
    );
    expect(pieces).toBe(whole);
  });
});

describe("an object written in parts", () => {
  it("sends each part as it fills, holding one part, and gives the whole", async () => {
    const scope = await openProfile(database, cast.otherMember.actor, cast.otherMember.id);
    const id = newId();
    const writer = await startExportObject(scope, id);
    expect(writer.heldBytes).toBe(8 * 1024 * 1024);
    // 12 MiB in pieces of 1 MiB: one full part, then the rest.
    const piece = new Uint8Array(1024 * 1024).map((_, i) => i % 251);
    for (let i = 0; i < 12; i++) await writer.write(piece);
    const stored = await writer.close();
    expect(stored.bytes).toBe(12 * 1024 * 1024);
    const object = await env.BLOBS.head(`assets/${cast.otherMember.id}/${id}`);
    expect(object?.size).toBe(12 * 1024 * 1024);
  });
});

describe("a profile of 100,000 entries", () => {
  it("is exported a page at a time, every entry in its file", async () => {
    // Seeded in one statement: the API would take an age.
    const typeId = await breakfast("admin");
    const at = new Date().toISOString();
    await env.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 100000)
       INSERT INTO diary_entries (id, member_id, local_date, meal_type_id, sort, quantity, unit_label,
         factor, name, basis, energy_kcal, logged_at, version, created_at, updated_at)
       SELECT printf('01900000-0000-7000-8000-%012d', i), ?, date('2020-01-01', '+' || (i / 30) || ' days'),
         ?, i % 30, 1, 'g', 1, 'Entry ' || i, '{"nutrients":{"energy":100}}', 100, ?, 1, ?, ?
       FROM n`,
    )
      .bind(cast.admin.id, typeId, at, at, at)
      .run();
    const made = await makeExport("admin", false);
    expect(made.status).toBe("ready");
    const files = await download("admin", made.id);
    const diary = text(files.get("diary.csv"));
    // A header and 100,000 rows.
    expect(diary.split("\r\n").filter((line) => line !== "")).toHaveLength(100_001);
  }, 120_000);
});
