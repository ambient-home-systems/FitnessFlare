import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  CatalogExerciseResponse,
  CatalogExercisesResponse,
  CatalogImportsResponse,
  CatalogImportView,
  CatalogSourcesResponse,
  FREE_EXERCISE_DB_URL,
  newId,
  WGER_MEDIA,
} from "@fitnessflare/schema";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { appBindings } from "../../src/data";
import { HANDLERS } from "../../src/jobs/handlers";
import { type JobMessage, type RunnerTools, runJob } from "../../src/jobs/runner";
import { nameKey, stepsFromHtml } from "../../src/providers/exercises";
import { fromFreeExerciseDb } from "../../src/providers/freeExerciseDb";
import { fromWger, wgerPageUrl } from "../../src/providers/wger";
import { TINY_PNG } from "../matrix/cases";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";

// The exercise catalog (T3.5), against the Phase 3 plan's acceptance checks
// (§14): a member reads the catalog and cannot write it by any route; an
// admin's import run twice leaves each exercise once; an exercise gone from
// its source is retired, not deleted; an entry with a license outside the
// list is not imported; a picture that is not an image is refused. The
// sources are invented and answered by the test's own fetch: no real
// source's content is in this repository.

const database = appBindings(env).database;

// ---------------------------------------------------------------------------
// The invented sources.

type Raw = Record<string, unknown>;

const fedbEntry = (id: string, name: string, extra: Raw = {}): Raw => ({
  id,
  name,
  force: "push",
  level: "beginner",
  mechanic: "compound",
  equipment: "barbell",
  primaryMuscles: ["chest"],
  secondaryMuscles: ["triceps", "shoulders"],
  instructions: ["Lie on the bench.", "Press the bar up."],
  category: "strength",
  images: [`${id}/0.jpg`],
  ...extra,
});

/** wger's English text: language 2. */
const english = (name: string, description: string, license = 2) => ({
  id: 1,
  uuid: newId(),
  name,
  exercise: 1,
  description,
  language: 2,
  license,
  license_author: "Invented Author",
});

const image = (id: number, file: string, extra: Raw = {}) => ({
  id,
  uuid: `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`,
  exercise: 1,
  image: `${WGER_MEDIA}exercise-images/${file}`,
  is_main: false,
  license: 2,
  license_author: "Picture Author",
  is_ai_generated: false,
  ...extra,
});

const wgerEntry = (id: number, extra: Raw): Raw => ({
  id,
  uuid: newId(),
  category: { id: 11, name: "Chest" },
  muscles: [{ id: 4, name: "Pectoralis major", name_en: "Chest" }],
  muscles_secondary: [{ id: 5, name: "Triceps brachii", name_en: "Triceps" }],
  equipment: [{ id: 3, name: "Dumbbell" }],
  license: { id: 2, short_name: "CC-BY-SA 4" },
  license_author: "Invented Author",
  images: [],
  translations: [],
  ...extra,
});

let fedb: Raw[];
let wger: Raw[];
let pictures: Map<string, Response | (() => Response)>;
let fetched: string[];

function resetSources() {
  fedb = [
    fedbEntry("Invented_Press", "Invented Press"),
    fedbEntry("Invented_Plank", "Invented Plank", {
      equipment: "body only",
      primaryMuscles: ["abdominals"],
      secondaryMuscles: [],
    }),
    fedbEntry("Invented_Curl", "Invented Curl", {
      equipment: "dumbbell",
      primaryMuscles: ["biceps"],
      secondaryMuscles: ["forearms"],
      level: "expert",
    }),
    // No picture is ever taken from this source, so its muscles are the drawing.
    fedbEntry("Invented_Silent", "Invented Silent Hold", { secondaryMuscles: [] }),
    // Left out (the owner's decision of 25 Dec 2026): no steps, and no muscles to draw.
    fedbEntry("Invented_Blank", "Invented Blank", { instructions: [] }),
    fedbEntry("Invented_Nowhere", "Invented Nowhere", { primaryMuscles: [], secondaryMuscles: [] }),
  ];
  wger = [
    // The same exercise as one of Free Exercise DB's: its picture goes beside that one.
    wgerEntry(101, {
      translations: [english("Invented press", "<p>Other words, not shown.</p>")],
      images: [image(1, "101/a.png", { is_main: true })],
    }),
    // Its own: two steps, a picture, a file that is not one, a picture under ODbL.
    wgerEntry(102, {
      equipment: [{ id: 7, name: "none (bodyweight exercise)" }],
      translations: [
        english(
          "Made-up Row",
          "<ol><li>Hold the <strong>rings</strong>.</li><li>Pull &amp; lower.</li></ol>",
        ),
      ],
      images: [
        image(2, "102/b.png", { is_main: true, is_ai_generated: true }),
        image(3, "102/c.png"),
        image(4, "102/d.png", { license: 5 }),
      ],
    }),
    // Its words under ODbL: not imported.
    wgerEntry(103, { translations: [english("Licensed Away", "<p>Do it.</p>", 5)] }),
    // Nothing to show but a name.
    wgerEntry(104, { translations: [english("Empty One", "")] }),
    // Words, but no picture and no muscles: nothing to draw, so left out.
    wgerEntry(105, {
      translations: [english("Nothing To Draw", "<p>Do it.</p>")],
      muscles: [],
      muscles_secondary: [],
    }),
  ];
  pictures = new Map([
    ["101/a.png", () => new Response(TINY_PNG)],
    ["102/b.png", () => new Response(TINY_PNG)],
    ["102/c.png", () => new Response("<html>not a picture</html>")],
    ["102/d.png", () => new Response(TINY_PNG)],
  ]);
}

/** Answers as the two sources would, from the invented data above, two wger exercises a page. */
const sourceFetch: typeof fetch = async (input) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  fetched.push(url);
  if (url === FREE_EXERCISE_DB_URL) return Response.json(fedb);
  for (const offset of [0, 100]) {
    if (url === wgerPageUrl(offset)) {
      // The handler asks for pages of 100; the invented source has two pages of two.
      const page = offset === 0 ? wger.slice(0, 2) : wger.slice(2);
      return Response.json({
        count: wger.length,
        next: offset === 0 ? wgerPageUrl(100) : null,
        results: page,
      });
    }
  }
  if (url.startsWith(`${WGER_MEDIA}exercise-images/`)) {
    const answer = pictures.get(url.slice(`${WGER_MEDIA}exercise-images/`.length));
    if (answer === undefined) return new Response("gone", { status: 404 });
    return typeof answer === "function" ? answer() : answer;
  }
  return new Response("unexpected", { status: 418 });
};

// ---------------------------------------------------------------------------
// The test's queue and requests.

let cast: Cast;
const queue: JobMessage[] = [];
const tools: RunnerTools = {
  database,
  fetch: (input, init) => sourceFetch(input, init),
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

async function ok(response: Response | Promise<Response>, status = 200) {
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

/** Runs an import to its end as `who`, answering how it ended. */
async function runImport(
  who: MemberActorName = "admin",
  options: { twice?: boolean } = {},
): Promise<CatalogImportView> {
  const id = newId();
  await ok(as(who, "POST", "/catalog/imports", { id }), 201);
  await drain(options);
  return CatalogImportView.parse(await (await ok(as(who, "GET", `/catalog/imports/${id}`))).json());
}

async function catalog(who: MemberActorName = "owner") {
  return CatalogExercisesResponse.parse(
    await (await ok(as(who, "GET", "/catalog/exercises"))).json(),
  ).exercises;
}

const rowsOf = async (sql: string, ...bind: unknown[]) =>
  (
    await env.DB.prepare(sql)
      .bind(...bind)
      .all<Record<string, unknown>>()
  ).results;

beforeAll(async () => {
  cast = await seedCast("catalog");
});

beforeEach(async () => {
  resetSources();
  fetched = [];
  queue.length = 0;
  // Each test starts from an empty catalog: it is the install's, not a member's.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM catalog_exercise_images"),
    env.DB.prepare("DELETE FROM catalog_exercises"),
    env.DB.prepare("DELETE FROM jobs WHERE kind = 'catalog_import'"),
  ]);
  const objects = await env.BLOBS.list({ prefix: "catalog_exercise_images/" });
  if (objects.objects.length > 0) await env.BLOBS.delete(objects.objects.map((o) => o.key));
});

// ---------------------------------------------------------------------------

describe("reading the sources", () => {
  it("maps a Free Exercise DB entry onto this project's lists", () => {
    const mapped = fromFreeExerciseDb(
      fedbEntry("Some_Thing", " Some Thing ", {
        equipment: "e-z curl bar",
        category: "olympic weightlifting",
        level: "expert",
        primaryMuscles: ["lower back", "middle back", "not a muscle"],
        secondaryMuscles: ["lower back", "neck"],
        instructions: [" One. ", "", "Two."],
      }),
    );
    expect(mapped).toMatchObject({
      source: "free_exercise_db",
      sourceId: "Some_Thing",
      name: "Some Thing",
      equipment: "ez_bar",
      category: "olympic",
      level: "advanced",
      records: "weight_reps",
      primaryMuscles: ["lower_back", "middle_back"],
      secondaryMuscles: ["neck"],
      instructions: ["One.", "Two."],
      license: "unlicense",
      author: null,
      pictures: [],
    });
    expect(fromFreeExerciseDb({ name: "no ID" })).toBeNull();
    expect(
      fromFreeExerciseDb(fedbEntry("Long", "Long", { instructions: Array(41).fill("Step.") })),
    ).toBe("too_long");
    // Nothing to show: no steps, or no muscles for the diagram that stands in for a picture.
    expect(fromFreeExerciseDb(fedbEntry("Blank", "Blank", { instructions: [] }))).toBe(
      "no_instructions",
    );
    expect(
      fromFreeExerciseDb(
        fedbEntry("Nowhere", "Nowhere", { primaryMuscles: ["not a muscle"], secondaryMuscles: [] }),
      ),
    ).toBe("nothing_to_draw");
  });

  it("maps a wger entry: the English words' license and author, each picture's own", () => {
    const [, own] = wger;
    const mapped = fromWger(own);
    expect(mapped?.leftOut).toEqual({ license: 1 });
    expect(mapped?.exercise).toMatchObject({
      source: "wger",
      sourceId: "102",
      name: "Made-up Row",
      equipment: "bodyweight",
      records: "reps",
      primaryMuscles: ["chest"],
      secondaryMuscles: ["triceps"],
      instructions: ["Hold the rings.", "Pull & lower."],
      license: "cc-by-sa-4.0",
      author: "Invented Author",
      sourceUrl: "https://wger.de/en/exercise/102/view-base",
    });
    // The main picture first; the one under ODbL left out; an AI-marked one kept.
    expect(mapped?.exercise?.pictures.map((p) => p.sourceUrl)).toEqual([
      `${WGER_MEDIA}exercise-images/102/b.png`,
      `${WGER_MEDIA}exercise-images/102/c.png`,
    ]);
    expect(fromWger(wger[2])).toEqual({ exercise: null, leftOut: { license: 1 } });
  });

  it("fetches a picture only from wger's own media", () => {
    const elsewhere = fromWger(
      wgerEntry(9, {
        translations: [english("Elsewhere", "<p>Go.</p>")],
        images: [{ ...image(9, "x.png"), image: "https://example.com/x.png" }],
      }),
    );
    expect(elsewhere?.exercise?.pictures).toEqual([]);
    expect(elsewhere?.leftOut).toEqual({ picture_missing: 1 });
  });

  it("reads HTML instructions as plain steps, their words unchanged", () => {
    expect(
      stepsFromHtml("<p>First &amp; <em>second</em>.</p>\n<ul><li>A</li><li>B&nbsp;C</li></ul>"),
    ).toEqual(["First & second.", "A", "B C"]);
    expect(stepsFromHtml("Just text<br>on two lines")).toEqual(["Just text on two lines"]);
    expect(stepsFromHtml("")).toEqual([]);
    expect(nameKey("Barbell  Bench-Press (Flat)")).toBe(nameKey("barbell bench press flat"));
  });
});

describe("the import", () => {
  it("brings in both sources: the words of one, the licensed pictures of the other beside them", async () => {
    const view = await runImport();
    expect(view.failure).toBeNull();
    expect(view.status).toBe("done");
    expect(view.counts).toMatchObject({
      added: 5,
      updated: 0,
      unchanged: 0,
      retired: 0,
      picturesAdded: 2,
      picturesRemoved: 0,
    });
    // ODbL: one text, one picture; a file that is not a picture; a name with no words.
    expect(view.counts.leftOut).toMatchObject({
      license: 2,
      not_image: 1,
      no_instructions: 2,
      nothing_to_draw: 2,
    });

    const exercises = await catalog();
    expect(exercises.map((e) => e.name)).toEqual([
      "Invented Curl",
      "Invented Plank",
      "Invented Press",
      "Invented Silent Hold",
      "Made-up Row",
    ]);
    const press = exercises.find((e) => e.name === "Invented Press");
    expect(press).toMatchObject({ hasPicture: true, retired: false, equipment: "barbell" });
    expect(exercises.find((e) => e.name === "Invented Plank")?.hasPicture).toBe(false);

    const whole = CatalogExerciseResponse.parse(
      await (await ok(as("otherMember", "GET", `/catalog/exercises/${press?.id}`))).json(),
    ).exercise;
    // Free Exercise DB's words, with wger's picture and its own credit.
    expect(whole).toMatchObject({
      source: "free_exercise_db",
      instructions: ["Lie on the bench.", "Press the bar up."],
      license: "unlicense",
      author: null,
    });
    expect(whole.sourceUrl).toContain("/exercises/Invented_Press.json");
    expect(whole.images).toHaveLength(1);
    expect(whole.images[0]).toMatchObject({
      contentType: "image/png",
      license: "cc-by-sa-4.0",
      author: "Picture Author",
      sourceUrl: `${WGER_MEDIA}exercise-images/101/a.png`,
    });

    // The picture is served, with the stored-file headers, to any member.
    const picture = await ok(as("otherMember", "GET", `/catalog/images/${whole.images[0]?.id}`));
    expect(picture.headers.get("content-type")).toBe("image/png");
    expect(picture.headers.get("x-content-type-options")).toBe("nosniff");
    expect(picture.headers.get("cache-control")).toBe("private, no-cache");
    expect(new Uint8Array(await picture.arrayBuffer())).toEqual(TINY_PNG);
    const etag = picture.headers.get("etag") ?? "";
    const again = await as("otherMember", "GET", `/catalog/images/${whole.images[0]?.id}`);
    expect(again.status).toBe(200);
    const held = await createApp().request(
      `http://localhost:8787/api/v1/profiles/me/catalog/images/${whole.images[0]?.id}`,
      { headers: { "sec-fetch-site": "same-origin", "if-none-match": etag } },
      { ...appBindings(env), AUTH_MODE: "dev", DEV_MEMBER_EMAIL: cast.owner.email },
      createExecutionContext(),
    );
    expect(held.status).toBe(304);

    // Its own wger exercise: its words, its license and author, an AI-marked picture kept.
    const row = exercises.find((e) => e.name === "Made-up Row");
    const own = CatalogExerciseResponse.parse(
      await (await ok(as("owner", "GET", `/catalog/exercises/${row?.id}`))).json(),
    ).exercise;
    expect(own).toMatchObject({
      source: "wger",
      license: "cc-by-sa-4.0",
      author: "Invented Author",
    });
    expect(own.images.map((i) => i.sourceUrl)).toEqual([`${WGER_MEDIA}exercise-images/102/b.png`]);

    // Nothing left of the refused picture: no row, no object.
    expect(
      await rowsOf("SELECT id FROM catalog_exercise_images WHERE source_url LIKE '%/c.png'"),
    ).toEqual([]);
    expect((await env.BLOBS.list({ prefix: "catalog_exercise_images/" })).objects).toHaveLength(2);

    // The license outside the list is not imported at all.
    expect(await rowsOf("SELECT id FROM catalog_exercises WHERE name = 'Licensed Away'")).toEqual(
      [],
    );
    expect(
      await rowsOf("SELECT id FROM catalog_exercise_images WHERE source_url LIKE '%/d.png'"),
    ).toEqual([]);
    expect(fetched.filter((url) => url.endsWith("/d.png"))).toEqual([]);
  });

  it("run twice, and each stage delivered twice, leaves each exercise and picture once", async () => {
    await runImport("admin", { twice: true });
    const first = await rowsOf(
      "SELECT id, source, source_id, version FROM catalog_exercises ORDER BY id",
    );
    const firstPictures = await rowsOf(
      "SELECT id, sha256 FROM catalog_exercise_images ORDER BY id",
    );

    const second = await runImport("installOwner", { twice: true });
    expect(second.status).toBe("done");
    expect(second.counts).toMatchObject({ added: 0, updated: 0, unchanged: 5, picturesAdded: 0 });
    expect(
      await rowsOf("SELECT id, source, source_id, version FROM catalog_exercises ORDER BY id"),
    ).toEqual(first);
    expect(await rowsOf("SELECT id, sha256 FROM catalog_exercise_images ORDER BY id")).toEqual(
      firstPictures,
    );
    expect(first).toHaveLength(5);
  });

  it("retires an exercise gone from its source, never deletes it, and brings it back", async () => {
    await runImport();
    const curl = (await catalog()).find((e) => e.name === "Invented Curl");
    // A routine of the member's names it (T3.6 keeps the reference as sent).
    await ok(
      as("owner", "POST", "/routines", {
        id: newId(),
        name: "Arms",
        note: null,
        items: [
          {
            id: newId(),
            exerciseRef: curl?.ref,
            name: "Invented Curl",
            records: "weight_reps",
            superset: null,
            note: null,
            rule: { kind: "none" },
            sets: [],
          },
        ],
        timer: null,
      }),
      201,
    );

    fedb = fedb.filter((entry) => entry.id !== "Invented_Curl");
    // And a picture gone from wger: removed with its object.
    wger[0] = { ...wger[0], images: [] };
    const view = await runImport();
    expect(view.counts).toMatchObject({ retired: 1, picturesRemoved: 1 });

    const after = await catalog();
    expect(after.find((e) => e.id === curl?.id)).toMatchObject({ retired: true });
    expect(after.find((e) => e.name === "Invented Press")?.hasPicture).toBe(false);
    const whole = await ok(as("owner", "GET", `/catalog/exercises/${curl?.id}`));
    expect(CatalogExerciseResponse.parse(await whole.json()).exercise.retired).toBe(true);
    expect((await env.BLOBS.list({ prefix: "catalog_exercise_images/" })).objects).toHaveLength(1);

    resetSources();
    const back = await runImport();
    expect(back.counts).toMatchObject({ updated: 1, retired: 0 });
    expect((await catalog()).find((e) => e.id === curl?.id)?.retired).toBe(false);
  });

  it("changes a row in place when its source changes it", async () => {
    await runImport();
    const before = (await catalog()).find((e) => e.name === "Invented Plank");
    fedb[1] = { ...fedb[1], name: "Invented Plank Hold", instructions: ["Hold it."] };
    const view = await runImport();
    expect(view.counts).toMatchObject({ added: 0, updated: 1, unchanged: 4 });
    const after = (await catalog()).find((e) => e.id === before?.id);
    expect(after?.name).toBe("Invented Plank Hold");
    expect(await rowsOf("SELECT version FROM catalog_exercises WHERE id = ?", before?.id)).toEqual([
      { version: 2 },
    ]);
  });

  it("says where each source stands, for Credits", async () => {
    const empty = CatalogSourcesResponse.parse(
      await (await ok(as("otherMember", "GET", "/catalog/sources"))).json(),
    );
    expect(empty.sources).toEqual([
      { source: "free_exercise_db", exercises: 0, retired: 0, pictures: 0, lastImportedAt: null },
      { source: "wger", exercises: 0, retired: 0, pictures: 0, lastImportedAt: null },
    ]);
    const view = await runImport();
    const after = CatalogImportsResponse.parse(
      await (await ok(as("admin", "GET", "/catalog/imports"))).json(),
    );
    expect(after.import?.id).toBe(view.id);
    expect(after.sources).toMatchObject([
      { source: "free_exercise_db", exercises: 4, retired: 0, pictures: 0 },
      { source: "wger", exercises: 1, retired: 0, pictures: 2 },
    ]);
    expect(after.sources[0]?.lastImportedAt).not.toBeNull();
  });

  it("shows how far it has got while it works", async () => {
    const id = newId();
    await ok(as("admin", "POST", "/catalog/imports", { id }), 201);
    const message = queue.shift() as JobMessage;
    await runJob(message, HANDLERS, tools);
    const working = CatalogImportView.parse(
      await (await ok(as("admin", "GET", `/catalog/imports/${id}`))).json(),
    );
    expect(working.status).toBe("working");
    expect(working.progress).toEqual({ phase: "exercises", source: "wger", done: 0, total: null });
    expect(working.counts.added).toBe(4);
    // One at a time.
    await ok(as("admin", "POST", "/catalog/imports", { id: newId() }), 409);
    // The same ID again answers the one made.
    await ok(as("admin", "POST", "/catalog/imports", { id }), 200);
    await drain();
  });

  it("fails saying why when a source cannot be read, and goes on from there when tried again", async () => {
    const broken = wger;
    wger = [];
    const original = tools.fetch;
    // wger answers with something that is not a page of exercises.
    (tools as { fetch: typeof fetch }).fetch = async (input, init) => {
      const url = typeof input === "string" ? input : (input as Request).url;
      if (url.startsWith("https://wger.de/api/")) return new Response("<html>bot check</html>");
      return await sourceFetch(input, init);
    };
    try {
      const failed = await runImport();
      expect(failed.status).toBe("failed");
      expect(failed.failure).toBe("source_unreadable");
      expect(await catalog()).toHaveLength(4);
    } finally {
      (tools as { fetch: typeof fetch }).fetch = original;
    }
    wger = broken;
    const [latest] = await rowsOf("SELECT id FROM jobs WHERE kind = 'catalog_import'");
    fetched = [];
    const again = await ok(as("admin", "POST", `/catalog/imports/${latest?.id}/retry`));
    expect(CatalogImportView.parse(await again.json()).status).toBe("working");
    await drain();
    const done = CatalogImportView.parse(
      await (await ok(as("admin", "GET", `/catalog/imports/${latest?.id}`))).json(),
    );
    expect(done.status).toBe("done");
    // It went on from wger: Free Exercise DB was not read again.
    expect(fetched).not.toContain(FREE_EXERCISE_DB_URL);
    expect(done.counts.added).toBe(5);
    expect(await catalog()).toHaveLength(5);
  });

  it("stops an import whose member is no longer an admin when a stage runs", async () => {
    const id = newId();
    await ok(as("admin", "POST", "/catalog/imports", { id }), 201);
    await env.DB.prepare("UPDATE members SET role = 'member' WHERE id = ?")
      .bind(cast.admin.id)
      .run();
    try {
      await drain();
      const [job] = await rowsOf("SELECT status, error_code FROM jobs WHERE id = ?", id);
      expect(job).toEqual({ status: "failed", error_code: "not_admin" });
      expect(await rowsOf("SELECT id FROM catalog_exercises")).toEqual([]);
      expect(fetched).toEqual([]);
    } finally {
      await env.DB.prepare("UPDATE members SET role = 'admin' WHERE id = ?")
        .bind(cast.admin.id)
        .run();
    }
  });
});

describe("who may do what", () => {
  it("lets every member read the catalog, and no member write it by any route", async () => {
    await runImport();
    const [first] = await catalog("otherMember");
    expect(first).toBeDefined();
    for (const who of ["owner", "otherMember", "readOnlyOwner"] as const) {
      expect((await catalog(who)).length).toBe(5);
      // There is no route that writes the catalog; these reach none.
      for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
        const answer = await as(who, method, `/catalog/exercises/${first?.id}`, { name: "Mine" });
        expect([403, 404, 405]).toContain(answer.status);
      }
      // Starting an import is the owner's and admins' alone.
      expect((await as(who, "POST", "/catalog/imports", { id: newId() })).status).toBe(403);
      expect((await as(who, "GET", "/catalog/imports")).status).toBe(403);
    }
    expect((await catalog()).find((e) => e.id === first?.id)?.name).toBe(first?.name);
  });

  it("lets a read-only admin see the import and not start one", async () => {
    await ok(as("readOnlyAdmin", "GET", "/catalog/imports"));
    expect((await as("readOnlyAdmin", "POST", "/catalog/imports", { id: newId() })).status).toBe(
      403,
    );
  });

  it("serves no picture that is not stored", async () => {
    const id = newId();
    await ok(as("owner", "GET", `/catalog/images/${id}`), 404);
    await ok(as("owner", "GET", "/catalog/images/not-an-id"), 404);
    await ok(as("owner", "GET", `/catalog/exercises/${id}`), 404);
  });
});
