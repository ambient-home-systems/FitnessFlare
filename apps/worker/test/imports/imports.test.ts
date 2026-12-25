import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  addDays,
  csvRecord,
  type ImportAnswers,
  ImportDetail,
  type ImportsResponse,
  LIMITS,
  newId,
  readCsv,
  type SavedMapping,
  type StartImportRequest,
  TREND_FILES,
  type TransferFile,
  type TrendSection,
  transferHeader,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { appBindings, existingKeys, importedCounts, loadJobRun, openProfile } from "../../src/data";
import { HANDLERS } from "../../src/jobs/handlers";
import { type ImportData, READ_BYTES } from "../../src/jobs/imports";
import { type JobMessage, type RunnerTools, runJob } from "../../src/jobs/runner";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";

// The importers (T2.14), against the Phase 2 plan's acceptance checks (§12):
// an export of a full invented profile imports into an empty one and the two
// read equal; a 25 MB file is read without being held whole; nothing is
// written before review is accepted; a write stage delivered twice writes
// once; an import delivered whole twice makes no second row; undo removes
// what the import wrote and keeps an edited row; a day with entries is
// skipped unless asked; hostile cells are stored as text or refused, never
// run. The queue is the test's own: each message it is sent is run here by
// the real runner and handlers, as the Worker's queue handler would.

const DAY = "2026-10-05";
const database = appBindings(env).database;

let cast: Cast;
/** Messages sent and not yet run. */
const queue: JobMessage[] = [];

const tools: RunnerTools = {
  database,
  fetch,
  send: async (message) => {
    queue.push(message);
  },
};

/** A request to the API as a member, with this test's queue as the jobs binding. */
async function as(
  who: MemberActorName,
  method: string,
  path: string,
  body?: unknown,
  raw?: { bytes: Uint8Array },
): Promise<Response> {
  const headers: Record<string, string> = { "sec-fetch-site": "same-origin" };
  let sent: BodyInit | undefined;
  if (raw) {
    headers["content-length"] = String(raw.bytes.byteLength);
    sent = raw.bytes;
  } else if (body !== undefined) {
    headers["content-type"] = "application/json";
    sent = JSON.stringify(body);
  }
  return await createApp().request(
    `http://localhost:8787/api/v1${path.startsWith("/import-mappings") || path.startsWith("/admin") ? "" : "/profiles/me"}${path}`,
    { method, headers, ...(sent === undefined ? {} : { body: sent }) },
    {
      ...appBindings(env),
      JOBS: tools as unknown as Queue,
      AUTH_MODE: "dev",
      DEV_MEMBER_EMAIL: cast[who].email,
    },
    createExecutionContext(),
  );
}

async function ok(response: Response | Promise<Response>, status = 201) {
  const answer = await response;
  expect(answer.status, await answer.clone().text()).toBe(status);
  return answer;
}

/**
 * Runs every message the queue has, and those they send, as the queue
 * would. `twice` delivers each message a second time after it ran.
 */
async function drain(options: { twice?: boolean } = {}): Promise<JobMessage[]> {
  const ran: JobMessage[] = [];
  for (let message = queue.shift(); message; message = queue.shift()) {
    const outcome = await runJob(message, HANDLERS, tools);
    expect(outcome, JSON.stringify(message)).toEqual({ ack: true });
    if (options.twice) {
      expect(await runJob(message, HANDLERS, tools)).toEqual({ ack: true });
    }
    ran.push(message);
  }
  return ran;
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Uploads a file to import as an asset of kind `import`, and gives its ID. */
async function upload(who: MemberActorName, content: string | Uint8Array): Promise<string> {
  const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
  const id = newId();
  await ok(
    as(who, "POST", "/assets", {
      id,
      kind: "import",
      bytes: bytes.byteLength,
      sha256: await sha256(bytes),
    }),
  );
  await ok(as(who, "PUT", `/assets/${id}/content`, undefined, { bytes }), 200);
  return id;
}

async function detail(who: MemberActorName, id: string): Promise<ImportDetail> {
  const answer = await ok(as(who, "GET", `/imports/${id}`), 200);
  // Every answer is read through the shape the app parses it with (T2.21).
  return ImportDetail.parse(await answer.json());
}

/** Starts an import of a file and runs it to where it waits: its mapping, its review, or its end. */
async function begin(
  who: MemberActorName,
  kind: TransferFile,
  content: string | Uint8Array,
  options: { twice?: boolean } = {},
): Promise<ImportDetail> {
  const assetId = await upload(who, content);
  const id = newId();
  await ok(as(who, "POST", "/imports", { id, assetId, kind, fileName: `${kind}.csv` }));
  await drain(options);
  return await detail(who, id);
}

async function map(
  who: MemberActorName,
  id: string,
  answers: ImportAnswers,
  options: { twice?: boolean } = {},
) {
  await ok(as(who, "POST", `/imports/${id}/mapping`, answers), 200);
  await drain(options);
  return await detail(who, id);
}

/** Cancels a member's import left open by a test that failed, so the next can start. */
async function cancelOpen(who: MemberActorName) {
  const list = (await (await as(who, "GET", "/imports")).json()) as ImportsResponse;
  for (const item of list.imports) {
    if (["reading", "mapping", "review"].includes(item.status)) {
      await as(who, "POST", `/imports/${item.id}/cancel`);
    }
  }
}

const ALL_DAYS: StartImportRequest = {
  addToExisting: false,
  from: null,
  to: null,
  makeFoods: false,
};

async function start(
  who: MemberActorName,
  id: string,
  choices: Partial<typeof ALL_DAYS> = {},
  options: { twice?: boolean } = {},
) {
  await ok(as(who, "POST", `/imports/${id}/start`, { ...ALL_DAYS, ...choices }), 200);
  await drain(options);
  return await detail(who, id);
}

/** A file in this app's own format. */
const ownFile = (kind: TransferFile, rows: string[][]) =>
  [transferHeader(kind), ...rows].map((cells) => csvRecord(cells)).join("");

async function rowsOf(who: MemberActorName, path: string, key: string): Promise<unknown[]> {
  const answer = await ok(as(who, "GET", path), 200);
  return ((await answer.json()) as Record<string, unknown[]>)[key] ?? [];
}

const water = (who: MemberActorName, day = DAY) =>
  rowsOf(who, `/water-entries?date=${day}`, "entries");

/** A Trends section's CSV download, as text. */
async function download(who: MemberActorName, section: TrendSection, from: string, to: string) {
  const answer = await ok(as(who, "GET", `/trends/${section}/csv?from=${from}&to=${to}`), 200);
  return await answer.text();
}

beforeAll(async () => {
  cast = await seedCast("imports");
});

describe("an export imports into an empty profile and reads back equal", () => {
  const from = addDays(DAY, -3);
  const to = addDays(DAY, 3);
  const exported: Partial<Record<TrendSection, string>> = {};
  const sections = [
    "energy",
    "water",
    "weight",
    "measurements",
    "sleep",
    "mood",
    "fasting",
    "mindfulness",
  ] as const satisfies TrendSection[];

  beforeAll(async () => {
    // The owner's full invented profile. The admin is the empty one.
    const who = "owner";
    await ok(
      as(who, "PUT", "/profile", {
        id: newId(),
        effectiveFrom: "2026-01-01",
        birthDate: "1984-03-03",
        sex: "female",
        heightCm: 168,
        goalWeightKg: null,
      }),
    );
    const types = (await rowsOf(who, "/meal-types", "mealTypes")) as {
      id: string;
      systemKey: string | null;
    }[];
    const typeOf = (key: string) => types.find((t) => t.systemKey === key)?.id ?? "";
    const oats = newId();
    const scoop = newId();
    await ok(
      as(who, "POST", "/foods", {
        id: oats,
        name: "Porridge oats",
        brand: "Invented Mills",
        barcode: null,
        basis: { amount: 100, unit: "g" },
        nutrients: { energy: 380, protein: 13, carbs: 60, fat: 7, fiber: 10, sodium: 6 },
        portions: [{ id: scoop, name: "scoop", plural: "scoops", size: 40, isDefault: true }],
        note: null,
        visibility: "private",
        source: "custom",
        sourceId: null,
      }),
    );
    const apple = newId();
    await ok(
      as(who, "POST", "/foods", {
        id: apple,
        name: 'Apple, "crisp", red',
        brand: null,
        barcode: null,
        basis: { amount: 1, unit: "count", label: "apple", plural: "apples" },
        nutrients: { energy: 95, carbs: 25, fiber: 4.4 },
        portions: [],
        note: null,
        visibility: "household",
        source: "custom",
        sourceId: null,
      }),
    );
    const eat = (
      localDate: string,
      meal: string,
      foodId: string,
      quantity: number,
      measure: unknown,
      note: string | null = null,
    ) =>
      ok(
        as(who, "POST", "/diary-entries", {
          id: newId(),
          localDate,
          mealTypeId: typeOf(meal),
          foodId,
          quantity,
          measure,
          note,
        }),
      );
    await eat(DAY, "breakfast", oats, 55.5, { kind: "unit", unit: "g" }, "=1+1");
    await eat(DAY, "breakfast", oats, 1.5, { kind: "portion", id: scoop });
    await eat(DAY, "snack", apple, 2, { kind: "count" });
    await eat(addDays(DAY, 1), "lunch", oats, 2, { kind: "unit", unit: "oz" });
    const meal = newId();
    await ok(
      as(who, "POST", "/meals", {
        id: meal,
        name: "Apple oats",
        note: null,
        visibility: "private",
        items: [
          {
            id: newId(),
            kind: "food",
            foodId: oats,
            quantity: 40,
            measure: { kind: "unit", unit: "g" },
          },
          { id: newId(), kind: "food", foodId: apple, quantity: 1, measure: { kind: "count" } },
        ],
      }),
    );
    const logged = await createApp().request(
      `http://localhost:8787/api/v1/profiles/me/meals/${meal}/log`,
      {
        method: "POST",
        headers: {
          "sec-fetch-site": "same-origin",
          "content-type": "application/json",
          "idempotency-key": newId(),
        },
        body: JSON.stringify({
          localDate: addDays(DAY, 2),
          mealTypeId: typeOf("dinner"),
          servings: 1.5,
        }),
      },
      { ...appBindings(env), AUTH_MODE: "dev", DEV_MEMBER_EMAIL: cast[who].email },
      createExecutionContext(),
    );
    expect(logged.status, await logged.clone().text()).toBe(201);

    for (const [day, ml] of [
      [DAY, 250],
      [DAY, 333.5],
      [addDays(DAY, 1), 500],
    ] as const) {
      await ok(as(who, "POST", "/water-entries", { id: newId(), localDate: day, amountMl: ml }));
    }
    await ok(as(who, "POST", "/weight-entries", { id: newId(), localDate: DAY, weightKg: 70.25 }));
    await ok(
      as(who, "POST", "/weight-entries", {
        id: newId(),
        localDate: addDays(DAY, 2),
        weightKg: 69.9,
      }),
    );

    const category = newId();
    await ok(
      as(who, "POST", "/measurement-categories", {
        id: category,
        name: "Grip strength",
        unit: "kg",
        valueType: "number",
        perDay: "many",
        sort: 0,
      }),
    );
    const notes = newId();
    await ok(
      as(who, "POST", "/measurement-categories", {
        id: notes,
        name: "How my knee feels",
        unit: "",
        valueType: "text",
        perDay: "many",
        sort: 1,
      }),
    );
    const reading = (localDate: string, kind: string, more: Record<string, unknown>) =>
      ok(as(who, "POST", "/measurements", { id: newId(), localDate, kind, ...more }));
    await reading(DAY, "bloodPressure", { value: 120, value2: 80, localTime: "07:00" });
    await reading(DAY, "bodyFat", { value: 24.5, method: "deurenberg" });
    await reading(addDays(DAY, 1), "bodyFat", { value: 24.1 });
    await reading(DAY, "waist", { value: 81.25, note: "@SUM(A1)" });
    await reading(DAY, `custom:${category}`, { value: 41 });
    await reading(DAY, `custom:${category}`, { value: 45 });
    await reading(DAY, `custom:${notes}`, { text: "Stiff, better by noon", localTime: "09:00" });

    await ok(
      as(who, "POST", "/sleep-sessions", {
        id: newId(),
        localDate: DAY,
        startedAt: `${addDays(DAY, -1)}T22:30:00.000Z`,
        endedAt: `${DAY}T06:45:00.000Z`,
        asleepMinutes: 460,
        awakeMinutes: 35,
        lightMinutes: 250,
        deepMinutes: 90,
        remMinutes: 120,
        stages: [{ stage: "light", startedAt: `${addDays(DAY, -1)}T22:40:00.000Z`, minutes: 60 }],
        note: "Late night\nand a second line",
      }),
    );
    await ok(
      as(who, "POST", "/mood-entries", {
        id: newId(),
        localDate: DAY,
        localTime: "08:00",
        mood: 4,
        energy: 3,
        tags: ["work", "slept well"],
      }),
    );
    await ok(
      as(who, "POST", "/mood-entries", {
        id: newId(),
        localDate: addDays(DAY, 1),
        localTime: "21:15",
        note: "-just a note",
      }),
    );
    await ok(
      as(who, "POST", "/fasts", {
        id: newId(),
        localDate: addDays(DAY, -1),
        startedAt: `${addDays(DAY, -1)}T20:00:00.000Z`,
        endedAt: `${DAY}T12:30:00.000Z`,
        targetHours: 16,
        note: null,
      }),
    );
    await ok(
      as(who, "POST", "/mindful-sessions", {
        id: newId(),
        localDate: DAY,
        localTime: "07:30",
        minutes: 12.5,
        kind: "breathing",
        note: "+outside",
      }),
    );

    for (const section of sections) exported[section] = await download(who, section, from, to);
    // The empty profile is an adult's, so a body fat estimate may be imported (feature spec §22.3).
    await ok(
      as("admin", "PUT", "/profile", {
        id: newId(),
        effectiveFrom: "2026-01-01",
        birthDate: "1990-06-06",
        sex: "male",
        heightCm: 180,
        goalWeightKg: null,
      }),
    );
  });

  it.each(sections)("%s", async (section) => {
    await cancelOpen("admin");
    const text = exported[section] ?? "";
    expect(readCsv(text).length, text).toBeGreaterThan(1);
    const kind = TREND_FILES[section];
    // The admin's profile is empty: the same meal types a new member is given, nothing else.
    const waiting = await begin("admin", kind, text);
    // A file in this app's own format goes straight to review (feature spec §31.3).
    expect(waiting.import.status, JSON.stringify(waiting)).toBe("review");
    expect(waiting.review?.bad, JSON.stringify(waiting.review)).toMatchObject({ count: 0 });
    const done = await start("admin", waiting.import.id, { makeFoods: kind === "diary" });
    expect(done.import.status, JSON.stringify(done)).toBe("done");
    expect(done.job).toMatchObject({ state: "done", bad: 0, skippedExisting: 0 });
    const again = await download("admin", section, from, to);
    // Rows of one day in the order they were made: an imported row's ID is made as it is read.
    const lines = (csv: string) =>
      readCsv(csv)
        .map((cells) => JSON.stringify(cells))
        .sort();
    expect(lines(again)).toEqual(lines(text));
  });
});

describe("reading a file", () => {
  it("reads a 25 MB file a piece at a time, through a member's mapping", async () => {
    // A generic file: semicolons, day-month-year, a decimal comma, pounds, and
    // a long column nobody maps, so the file is large and its rows few.
    const filler = "x".repeat(19_990);
    const lines = ["Datum;Gewicht (lb);Kommentar\r\n"];
    let bytes = lines[0]?.length ?? 0;
    let day = "2001-01-01";
    let rows = 0;
    while (bytes < LIMITS.importFileBytes - 25_000) {
      const [y, m, d] = day.split("-");
      const line = `${d}/${m}/${y};154,5;${filler}\r\n`;
      lines.push(line);
      bytes += line.length;
      day = addDays(day, 1);
      rows++;
    }
    const content = lines.join("");
    expect(content.length).toBeGreaterThan(24_900_000);
    expect(content.length).toBeLessThanOrEqual(LIMITS.importFileBytes);

    const mapping = await begin("otherMember", "weight", content);
    expect(mapping.import.status).toBe("mapping");
    expect(mapping.mapping?.columns.map((c) => c.header)).toEqual([
      "Datum",
      "Gewicht (lb)",
      "Kommentar",
    ]);
    const id = mapping.import.id;
    const review = await map("otherMember", id, {
      columns: ["date", "weight_kg", null],
      dateOrder: "dmy",
      decimal: "comma",
      units: { weight_kg: "lb" },
      mealTypes: {},
      setKinds: {},
    });
    expect(review.import.status, JSON.stringify(review.import)).toBe("review");
    expect(review.review?.counts).toEqual([{ label: "weight", rows }]);
    expect(review.review?.first).toBe("2001-01-01");
    expect(review.review?.bad.count).toBe(0);

    // The file was read in pieces of at most READ_BYTES, never whole.
    const scope = await openProfile(database, cast.otherMember.actor, "me");
    const run = await loadJobRun(scope, id);
    const data = run?.work.data as ImportData;
    expect(data.parts.length).toBeGreaterThanOrEqual(Math.floor(content.length / READ_BYTES));
    expect(data.parts.reduce((sum, p) => sum + p.rows, 0)).toBe(rows);

    // Nothing is written before review is accepted.
    expect(
      await rowsOf("otherMember", "/weight-entries?from=2000-01-01&to=2026-12-31", "entries"),
    ).toEqual([]);

    const done = await start("otherMember", id, { from: "2001-01-01", to: "2001-01-03" });
    expect(done.job).toMatchObject({ state: "done", written: 3, skippedRange: rows - 3 });
    const entries = (await rowsOf(
      "otherMember",
      "/weight-entries?from=2000-01-01&to=2026-12-31",
      "entries",
    )) as {
      localDate: string;
      weightKg: number;
    }[];
    expect(entries.map((e) => e.localDate).sort()).toEqual([
      "2001-01-01",
      "2001-01-02",
      "2001-01-03",
    ]);
    // 154.5 lb, stored in kilograms, unrounded.
    expect(entries[0]?.weightKg).toBeCloseTo(154.5 * 0.45359237, 9);
  }, 120_000);

  it("refuses a file that is not UTF-8, and one with a cell too long to be read", async () => {
    // "Café" in Latin-1: its é is one byte that UTF-8 cannot read.
    const latin1 = new Uint8Array([
      ...new TextEncoder().encode("date,amount_ml,note\r\n2026-10-01,250,Caf"),
      0xe9,
      0x0d,
      0x0a,
    ]);
    const notText = await begin("installOwner", "water", latin1);
    expect(notText.import.status).toBe("failed");
    expect(notText.job).toMatchObject({ state: "failed", failure: "unreadable", written: 0 });

    const long = await begin(
      "installOwner",
      "water",
      `date,amount_ml\r\n2026-10-01,${"9".repeat(LIMITS.csvCellLength + 10)}\r\n`,
    );
    expect(long.job).toMatchObject({ state: "failed", failure: "unreadable" });
  });

  it("stores a formula as text, and refuses a note too long as a bad row", async () => {
    const who = "installOwner";
    const day = "2026-09-01";
    const formula = '=HYPERLINK("http://example.com","x")';
    const waiting = await begin(
      who,
      "mood",
      ownFile("mood", [
        [day, "08:00", "3", "", '["=cmd|calc"]', formula],
        [day, "09:00", "4", "", "", "a".repeat(LIMITS.noteLength + 1)],
        [day, "25:00", "4", "", "", "a bad time"],
      ]),
    );
    expect(waiting.import.status).toBe("review");
    expect(waiting.review?.bad.count).toBe(2);
    const done = await start(who, waiting.import.id);
    expect(done.job).toMatchObject({ state: "done", written: 1, bad: 2 });
    const entries = (await rowsOf(who, `/check-in/${day}`, "mood")) as {
      note: string | null;
      tags: string[];
    }[];
    expect(entries).toHaveLength(1);
    expect(entries[0]?.note).toBe(formula);
    expect(entries[0]?.tags).toEqual(["=cmd|calc"]);

    // The rows not imported come back with each cell guarded, so a spreadsheet runs none.
    const bad = await ok(as(who, "GET", `/imports/${waiting.import.id}/bad-rows`), 200);
    const records = readCsv(await bad.text());
    expect(records[0]).toEqual(["line", ...transferHeader("mood"), "problem"]);
    expect(records.map((r) => r[0])).toEqual(["line", "3", "4"]);
  });
});

describe("rules a row is held to", () => {
  it("refuses a body fat estimate without an adult's birth date", async () => {
    // The other member has no birth date in their profile.
    const who = "otherMember";
    const waiting = await begin(
      who,
      "measurements",
      ownFile("measurements", [
        ["2025-01-01", "", "bodyFat", "", "percent", "22", "", "", "deurenberg", ""],
        ["2025-01-01", "", "waist", "", "cm", "80", "", "", "", ""],
      ]),
    );
    expect(waiting.review?.bad).toEqual({
      count: 1,
      first: [{ line: 2, reason: { why: "estimate" } }],
    });
    await ok(as(who, "POST", `/imports/${waiting.import.id}/cancel`), 200);
  });
});

describe("writing", () => {
  it("writes nothing twice when every message is delivered twice", async () => {
    const who = "owner";
    const day = "2025-05-05";
    const rows = Array.from({ length: 600 }, (_, i) => [day, String(10 + i), ""]);
    const waiting = await begin(who, "water", ownFile("water", rows), { twice: true });
    expect(waiting.import.status).toBe("review");
    expect(await water(who, day)).toEqual([]);
    // POST /imports sent again with the same ID is the same import.
    const done = await start(who, waiting.import.id, {}, { twice: true });
    expect(done.job).toMatchObject({ state: "done", written: 600 });
    expect(await water(who, day)).toHaveLength(600);
  });

  it("writes once when a write stage is delivered twice at once", async () => {
    const who = "owner";
    const day = "2025-06-06";
    const rows = Array.from({ length: 300 }, (_, i) => [day, String(10 + i), ""]);
    const waiting = await begin(who, "water", ownFile("water", rows));
    await ok(as(who, "POST", `/imports/${waiting.import.id}/start`, ALL_DAYS), 200);
    // The first write stage, delivered twice at the same moment.
    const first = queue.shift() as JobMessage;
    expect(first.stage).toBe("write");
    await Promise.all([runJob(first, HANDLERS, tools), runJob(first, HANDLERS, tools)]);
    // Only one of them carried on.
    expect(queue).toHaveLength(1);
    await drain();
    expect(await water(who, day)).toHaveLength(300);
    expect((await detail(who, waiting.import.id)).job).toMatchObject({ written: 300 });
  });

  it("skips a day that already has entries, unless asked to add to it", async () => {
    const who = "owner";
    const day = "2025-07-07";
    const other = addDays(day, 1);
    await ok(as(who, "POST", "/water-entries", { id: newId(), localDate: day, amountMl: 100 }));
    const file = ownFile("water", [
      [day, "200", ""],
      [other, "300", ""],
    ]);
    const first = await begin(who, "water", file);
    expect(first.review?.existingDays).toBe(1);
    const done = await start(who, first.import.id);
    expect(done.job).toMatchObject({ state: "done", written: 1, skippedExisting: 1 });
    expect(await water(who, day)).toHaveLength(1);
    expect(await water(who, other)).toHaveLength(1);

    // The same file again, adding to days that have entries: both days now have this import's own.
    const second = await begin(who, "water", file);
    const added = await start(who, second.import.id, { addToExisting: true });
    expect(added.job).toMatchObject({ state: "done", written: 2, skippedExisting: 0 });
    expect(await water(who, day)).toHaveLength(2);
    expect(await water(who, other)).toHaveLength(2);
  });

  it("allows one import at a time", async () => {
    const who = "admin";
    const open = await begin(who, "water", ownFile("water", [["2025-08-08", "200", ""]]));
    expect(open.import.status).toBe("review");
    const assetId = await upload(who, ownFile("water", [["2025-08-09", "200", ""]]));
    const refused = await as(who, "POST", "/imports", {
      id: newId(),
      assetId,
      kind: "water",
      fileName: "water.csv",
    });
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({
      error: { code: "import_open" },
      importId: open.import.id,
    });
    // Cancelled before writing: its files are let go, and it wrote nothing.
    await ok(as(who, "POST", `/imports/${open.import.id}/cancel`), 200);
    expect((await detail(who, open.import.id)).import.status).toBe("cancelled");
    expect(await water(who, "2025-08-08")).toEqual([]);
    const list = (await (await as(who, "GET", "/imports")).json()) as ImportsResponse;
    expect(list.imports.map((i) => i.id)).toContain(open.import.id);
  });
});

describe("undo", () => {
  it("removes what the import wrote and keeps a row changed since", async () => {
    const who = "otherMember";
    const day = "2025-03-03";
    await ok(
      as(who, "POST", "/water-entries", { id: newId(), localDate: addDays(day, -1), amountMl: 75 }),
    );
    const waiting = await begin(
      who,
      "water",
      ownFile(
        "water",
        Array.from({ length: 520 }, (_, i) => [day, String(i + 1), ""]),
      ),
    );
    await start(who, waiting.import.id);
    const entries = (await water(who, day)) as { id: string; version: number }[];
    expect(entries).toHaveLength(520);
    const changed = entries[0] as { id: string; version: number };
    await ok(
      as(who, "PATCH", `/water-entries/${changed.id}`, { version: changed.version, amountMl: 999 }),
      200,
    );

    const undoId = newId();
    await ok(as(who, "POST", `/imports/${waiting.import.id}/undo`, { id: undoId }), 200);
    // Asked again with the same ID, it is the same undo.
    await ok(as(who, "POST", `/imports/${waiting.import.id}/undo`, { id: undoId }), 200);
    await drain({ twice: true });
    const after = await detail(who, waiting.import.id);
    expect(after.import.status).toBe("undone");
    expect(after.job).toMatchObject({ state: "undone", removed: 519, kept: 1 });
    expect(((await water(who, day)) as { id: string }[]).map((e) => e.id)).toEqual([changed.id]);
    // A row the import did not write is not touched.
    expect(await water(who, addDays(day, -1))).toHaveLength(1);
  });
});

describe("undoing a diary import", () => {
  it("keeps a food it made that the member has used or starred since", async () => {
    const who = "installOwner";
    const day = "2024-03-01";
    const waiting = await begin(
      who,
      "diary",
      "Day,Meal,Food,Calories\r\n" +
        `${day},Breakfast,Toast,100\r\n${day},Breakfast,Eggs,150\r\n${day},Breakfast,Jam,50\r\n`,
    );
    expect(waiting.import.status).toBe("mapping");
    const review = await map(who, waiting.import.id, {
      columns: ["date", "meal", "food", "energy_kcal"],
      dateOrder: null,
      decimal: null,
      units: { energy_kcal: "kcal" },
      mealTypes: {},
      setKinds: {},
    });
    expect(review.review).toMatchObject({ distinctFoods: 3, bad: { count: 0 } });
    const done = await start(who, waiting.import.id, { makeFoods: true });
    expect(done.job).toMatchObject({ state: "done", written: 3, foodsMade: 3 });
    const foods = (await rowsOf(who, "/foods?whose=mine", "foods")) as {
      id: string;
      name: string;
      visibility: string;
    }[];
    const named = (name: string) =>
      foods.find((f) => f.name === name) as { id: string; visibility: string };
    // Imported foods are private (decision 5).
    expect(named("Toast").visibility).toBe("private");
    const types = (await rowsOf(who, "/meal-types", "mealTypes")) as { id: string }[];
    await ok(
      as(who, "POST", "/diary-entries", {
        id: newId(),
        localDate: "2024-03-02",
        mealTypeId: types[0]?.id,
        foodId: named("Toast").id,
        quantity: 1,
        measure: { kind: "count" },
        note: null,
      }),
    );
    await ok(as(who, "PUT", `/favorites/${named("Eggs").id}`), 204);

    await ok(as(who, "POST", `/imports/${waiting.import.id}/undo`, { id: newId() }), 200);
    await drain();
    expect((await detail(who, waiting.import.id)).job).toMatchObject({
      state: "undone",
      removed: 4,
      kept: 2,
    });
    const left = ((await rowsOf(who, "/foods?whose=mine", "foods")) as { name: string }[]).map(
      (f) => f.name,
    );
    expect(left).toContain("Toast");
    expect(left).toContain("Eggs");
    expect(left).not.toContain("Jam");
    // The import's three entries are gone; the one logged since stays.
    expect(await rowsOf(who, `/days/${day}`, "entries")).toEqual([]);
  });
});

describe("saved mappings", () => {
  const mapping = (id: string): SavedMapping => ({
    id,
    name: "Bathroom scale",
    kind: "weight",
    columns: [
      ["Datum", "date"],
      ["Gewicht (lb)", "weight_kg"],
    ],
    dateOrder: "dmy",
    decimal: "comma",
    units: { weight_kg: "lb" },
  });

  it("are made by an admin and read by any member, with no value from a file", async () => {
    const id = newId();
    await ok(as("admin", "PUT", `/admin/import-mappings/${id}`, mapping(id)), 200);
    const refused = await as(
      "otherMember",
      "PUT",
      `/admin/import-mappings/${newId()}`,
      mapping(id),
    );
    expect(refused.status).toBe(403);
    const read = (await (await as("otherMember", "GET", "/import-mappings")).json()) as {
      mappings: SavedMapping[];
    };
    expect(read.mappings).toContainEqual(mapping(id));
    await ok(as("admin", "PATCH", `/admin/import-mappings/${id}`, { name: "Scale" }), 200);
    await ok(as("admin", "DELETE", `/admin/import-mappings/${id}`), 204);
    const gone = (await (await as("otherMember", "GET", "/import-mappings")).json()) as {
      mappings: SavedMapping[];
    };
    expect(gone.mappings.map((m) => m.id)).not.toContain(id);
  });
});

describe("the matrix cases of each scope.query()", () => {
  // `existingKeys()` (the days that already have something) and
  // `importedCounts()` (what an import wrote) are scope.query()s: through
  // another member's scope they find nothing of the owner's.
  it("finds only the member's own rows", async () => {
    const day = "2024-02-02";
    const waiting = await begin("owner", "water", ownFile("water", [[day, "250", ""]]));
    await start("owner", waiting.import.id);
    const owner = await openProfile(database, cast.owner.actor, "me");
    const other = await openProfile(database, cast.otherMember.actor, "me");
    expect(await importedCounts(owner, "water", waiting.import.id)).toMatchObject({ rows: 1 });
    expect(await importedCounts(other, "water", waiting.import.id)).toEqual({
      rows: 0,
      foods: 0,
      edited: 0,
    });
    expect([...(await existingKeys(owner, "water", [day], newId()))]).toHaveLength(1);
    expect([...(await existingKeys(other, "water", [day], newId()))]).toEqual([]);
    // The import's own rows are not "already there" for itself.
    expect([...(await existingKeys(owner, "water", [day], waiting.import.id))]).toEqual([]);
  });
});
