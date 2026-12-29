import { env } from "cloudflare:workers";
import { newId } from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { insertFileActivity, insertFileReview } from "../activities/fixtures";
import { SMALL_JPEG } from "../photos/images";
import { type Cast, seedCast } from "./cast";
import { asMember } from "./request";

// T1.23 (issue #66): another member's row IDs, sent through the caller's own
// profile. Over HTTP, `routes.test.ts` calls every route on the owner's
// profile, where everyone else is refused by `openProfile()` before any
// handler runs; here the other member calls `/profiles/me/...` with the
// owner's IDs in the path, the body and the query, and must get exactly what
// an ID that does not exist gets, with the owner's rows unchanged.

const DATE = "2026-11-20";
const ENERGY = { kind: "typed", kcal: 2000 } as const;
const VALUES = {
  energy: ENERGY,
  macroMode: "percent",
  macros: { protein: 20, carbs: 50, fat: 30 },
  others: [],
  waterMl: 2000,
} as const;

let cast: Cast;
/** The owner's rows, each private to them. */
const own = {
  food: "",
  barcode: "4006381333931",
  meal: "",
  mealType: "",
  entry: "",
  weight: "",
  container: "",
  water: "",
  nutrient: "",
  preset: "",
  job: "",
  importJob: "",
  category: "",
  measurement: "",
  fast: "",
  mood: "",
  mindful: "",
  sleep: "",
  photo: "",
  photoAsset: "",
  exercise: "",
  routine: "",
  plan: "",
  catalogImport: "",
  workout: "",
  workoutExercise: "",
  workoutSet: "",
  activity: "",
  activityAsset: "",
  activityFile: "",
  shoe: "",
  fitnessTest: "",
  pushSubscription: "",
  timerAlert: "",
  program: "",
};

/** The other member's own program (T3.18): theirs, so not in `own`, which their lists must not show. */
let theirProgram = "";

/** The day the owner's open fast started: today by the server's clock, since a fast is never ahead. */
const FAST_DATE = new Date().toISOString().slice(0, 10);

const as = (
  who: "owner" | "otherMember" | "admin",
  method: string,
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
) => asMember(cast[who].email, method, `/profiles/me${path}`, body, { headers });

async function made(response: Promise<Response>): Promise<void> {
  const answer = await response;
  expect(answer.status, await answer.clone().text()).toBeLessThan(300);
}

/** An answer with every ID and time made the same, so two can be compared. */
async function shape(response: Response): Promise<{ status: number; body: string }> {
  const text = await response.text();
  return {
    status: response.status,
    body: text
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "ID")
      .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, "TIME"),
  };
}

/** An exercise's body, private (T3.6). */
const EXERCISE = {
  name: "Owner's bench",
  visibility: "private",
  category: "strength",
  equipment: "barbell",
  records: "weight_reps",
  primaryMuscles: ["chest"],
  secondaryMuscles: [],
  instructions: "",
} as const;
const SETTINGS = { starred: true, restSeconds: 90, stepKg: null, records: null, note: null };
const routineItem = (exerciseRef: string) => ({
  id: newId(),
  exerciseRef,
  name: "Bench",
  records: "weight_reps",
  superset: null,
  note: null,
  rule: { kind: "none" },
  sets: [],
});
const planWeek = (monday: string | null) => ({
  monday,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
});

/** A start of a run program (T3.18). */
const PROGRAM = {
  program: "first_5k",
  startsOn: DATE,
  weekdays: ["monday", "wednesday", "friday"],
  replaces: null,
};

/** A pair of shoes (T3.17). */
const SHOE = {
  name: "Owner's pair",
  startedOn: DATE,
  retiredOn: null,
  startDistanceM: 0,
  targetDistanceM: null,
  usual: null,
};

/** A phone's subscription (T3.32): Apple's push service, invented keys of the right size. */
const PUSH = {
  endpoint: "https://web.push.apple.com/owners-phone",
  keys: { p256dh: `B${"A".repeat(86)}`, auth: "A".repeat(22) },
  device: "iPhone",
};

/** An alert due in `seconds` (T3.32). */
const alertIn = (seconds: number) => ({
  dueAt: new Date(Date.now() + seconds * 1000).toISOString(),
  kind: "rest",
});

/** The owner's workout (T3.7), its every row at `rev`. */
const ownersWorkout = (rev: number) => ({
  workout: {
    id: own.workout,
    rev,
    deletedAt: null,
    localDate: DATE,
    startedAt: `${DATE}T17:00:00.000Z`,
    endedAt: `${DATE}T18:00:00.000Z`,
    name: "Owner's workout",
    kind: "strength",
    routineId: null,
    result: null,
    note: null,
  },
  exercises: [
    {
      id: own.workoutExercise,
      rev,
      deletedAt: null,
      sort: 0,
      exerciseRef: `own:${own.exercise}`,
      name: "Owner's bench",
      records: "weight_reps",
      superset: null,
      note: null,
    },
  ],
  sets: [
    {
      id: own.workoutSet,
      rev,
      deletedAt: null,
      workoutExerciseId: own.workoutExercise,
      sort: 0,
      kind: "work",
      weightKg: 100,
      reps: 5,
      durationS: null,
      distanceM: null,
      effort: null,
      doneAt: `${DATE}T17:10:00.000Z`,
    },
  ],
});

beforeAll(async () => {
  cast = await seedCast("cross");
  own.food = newId();
  await made(
    as("owner", "POST", "/foods", {
      id: own.food,
      name: "Owner's porridge",
      brand: null,
      barcode: own.barcode,
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 380 },
      portions: [],
      note: null,
      visibility: "private",
      source: "custom",
      sourceId: null,
    }),
  );
  own.meal = newId();
  await made(
    as("owner", "POST", "/meals", {
      id: own.meal,
      name: "Owner's bowl",
      note: null,
      visibility: "private",
      items: [
        {
          id: newId(),
          kind: "food",
          foodId: own.food,
          quantity: 40,
          measure: { kind: "unit", unit: "g" },
        },
      ],
    }),
  );
  own.mealType = newId();
  await made(
    as("owner", "POST", "/meal-types", {
      id: own.mealType,
      name: "Owner's supper",
      defaultTime: null,
      sort: 9,
    }),
  );
  own.entry = newId();
  await made(
    as("owner", "POST", "/diary-entries", {
      id: own.entry,
      localDate: DATE,
      mealTypeId: own.mealType,
      foodId: own.food,
      quantity: 40,
      measure: { kind: "unit", unit: "g" },
    }),
  );
  own.weight = newId();
  await made(
    as("owner", "POST", "/weight-entries", { id: own.weight, localDate: DATE, weightKg: 70 }),
  );
  own.container = newId();
  await made(
    as("owner", "POST", "/water-containers", {
      id: own.container,
      name: "Owner's flask",
      volumeMl: 500,
      sort: 0,
    }),
  );
  own.water = newId();
  await made(
    as("owner", "POST", "/water-entries", {
      id: own.water,
      localDate: DATE,
      containerId: own.container,
    }),
  );
  own.nutrient = newId();
  await made(
    as("owner", "POST", "/custom-nutrients", {
      id: own.nutrient,
      name: "Owner's nutrient",
      unit: "mg",
      sort: 0,
    }),
  );
  own.preset = newId();
  await made(
    as("owner", "PUT", `/goal-presets/${own.preset}`, {
      versionId: newId(),
      effectiveFrom: DATE,
      name: "Owner's preset",
      values: VALUES,
    }),
  );
  own.category = newId();
  await made(
    as("owner", "POST", "/measurement-categories", {
      id: own.category,
      name: "Owner's grip",
      unit: "kg",
      valueType: "number",
      perDay: "one",
      sort: 0,
    }),
  );
  own.measurement = newId();
  await made(
    as("owner", "POST", "/measurements", {
      id: own.measurement,
      localDate: DATE,
      kind: "waist",
      value: 86,
      note: "Owner's waist",
    }),
  );
  own.fast = newId();
  await made(
    as("owner", "POST", "/fasts", {
      id: own.fast,
      localDate: FAST_DATE,
      startedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
      targetHours: 16,
      note: "Owner's fast",
    }),
  );
  own.mood = newId();
  await made(
    as("owner", "POST", "/mood-entries", {
      id: own.mood,
      localDate: DATE,
      localTime: "08:00",
      mood: 4,
      tags: ["Owner's tag"],
      note: "Owner's mood",
    }),
  );
  own.mindful = newId();
  await made(
    as("owner", "POST", "/mindful-sessions", {
      id: own.mindful,
      localDate: DATE,
      localTime: "07:00",
      minutes: 10,
      kind: "meditation",
      note: "Owner's session",
    }),
  );
  own.sleep = newId();
  await made(
    as("owner", "POST", "/sleep-sessions", {
      id: own.sleep,
      localDate: DATE,
      startedAt: "2026-11-19T23:00:00.000Z",
      endedAt: `${DATE}T07:00:00.000Z`,
      note: "Owner's sleep",
    }),
  );
  // A progress photo, seeded with its asset and object: an upload's body is
  // not JSON, which this file's requests send.
  own.photoAsset = newId();
  own.photo = newId();
  const sha256 = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", SMALL_JPEG)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  const seededAt = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO assets (id, member_id, kind, content_type, bytes, sha256, status, version, created_at, updated_at)
       VALUES (?, ?, 'photo', 'image/jpeg', ?, ?, 'stored', 1, ?, ?)`,
    ).bind(own.photoAsset, cast.owner.id, SMALL_JPEG.length, sha256, seededAt, seededAt),
    env.DB.prepare(
      `INSERT INTO progress_photos (id, member_id, local_date, pose, asset_id, version, created_at, updated_at)
       VALUES (?, ?, ?, 'front', ?, 1, ?, ?)`,
    ).bind(own.photo, cast.owner.id, DATE, own.photoAsset, seededAt, seededAt),
  ]);
  await env.BLOBS.put(`assets/${cast.owner.id}/${own.photoAsset}`, SMALL_JPEG);
  // Jobs are made by the routes of their kinds (from T2.14): seeded here.
  own.job = newId();
  const at = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO jobs (id, member_id, kind, status, stage, input, work, attempts, version, created_at, updated_at)
     VALUES (?, ?, 'export', 'running', 'write', 'null', '{"cursor":null,"steps":0,"data":null}', 1, 1, ?, ?)`,
  )
    .bind(own.job, cast.owner.id, at, at)
    .run();
  // A finished import of the owner's (T2.14), which could be undone.
  own.importJob = newId();
  await env.DB.prepare(
    `INSERT INTO jobs (id, member_id, kind, status, stage, input, work, result, attempts, version, created_at, updated_at)
     VALUES (?, ?, 'import_csv', 'done', 'finish', ?, '{"cursor":null,"steps":5,"data":null}',
             '{"written":1,"skippedExisting":0,"skippedRange":0,"bad":0,"foodsMade":0,"first":null,"last":null}',
             1, 1, ?, ?)`,
  )
    .bind(
      own.importJob,
      cast.owner.id,
      JSON.stringify({ fileId: newId(), kind: "water", fileName: "water.csv", timeZone: "UTC" }),
      at,
      at,
    )
    .run();
  // T3.6: a private exercise of the owner's, their settings for it, a
  // routine holding it and a plan putting the routine on Mondays.
  own.exercise = newId();
  await made(as("owner", "POST", "/exercises", { id: own.exercise, ...EXERCISE }));
  await made(
    as("owner", "PUT", `/exercise-settings/own:${own.exercise}`, {
      version: null,
      ...SETTINGS,
    }),
  );
  own.routine = newId();
  await made(
    as("owner", "POST", "/routines", {
      id: own.routine,
      name: "Owner's routine",
      note: null,
      items: [routineItem(`own:${own.exercise}`)],
      timer: null,
    }),
  );
  own.plan = newId();
  await made(
    as("owner", "POST", "/training-plans", {
      id: own.plan,
      name: "Owner's plan",
      weeks: [planWeek(own.routine)],
      startsOn: DATE,
      endsOn: null,
    }),
  );
  // T3.7: a workout of the owner's, of their private exercise, with one set.
  own.workout = newId();
  own.workoutExercise = newId();
  own.workoutSet = newId();
  await made(as("owner", "PUT", `/workouts/${own.workout}`, ownersWorkout(1)));
  // T3.17: an activity of the owner's from a file, with its track; a file
  // of theirs waiting for review; and a pair of their shoes.
  own.activity = await insertFileActivity(cast.owner.id, DATE);
  own.activityFile = await insertFileReview(cast.owner.id, DATE);
  const fileJob = await env.DB.prepare("SELECT input FROM jobs WHERE id = ?")
    .bind(own.activityFile)
    .first<{ input: string }>();
  own.activityAsset = (JSON.parse(fileJob?.input ?? "{}") as { assetId: string }).assetId;
  own.shoe = newId();
  await made(as("owner", "POST", "/shoes", { id: own.shoe, ...SHOE }));
  // T3.32: a phone of the owner's that takes alerts, and an alert waiting.
  own.pushSubscription = newId();
  await made(as("owner", "PUT", `/push-subscriptions/${own.pushSubscription}`, PUSH));
  own.timerAlert = newId();
  await made(as("owner", "PUT", `/timer-alerts/${own.timerAlert}`, alertIn(30)));
  // T3.18: a test result of the owner's made from their activity, and a
  // program of theirs whose first session that activity did. The other
  // member has a program of their own, to name the owner's activity in.
  await env.DB.prepare("UPDATE activities SET max_hr = 181 WHERE id = ?").bind(own.activity).run();
  own.fitnessTest = newId();
  await made(
    as("owner", "POST", "/fitness-tests", {
      id: own.fitnessTest,
      kind: "max_heart_rate",
      activityId: own.activity,
      note: "Owner's test",
    }),
  );
  own.program = newId();
  await made(as("owner", "POST", "/program-enrolments", { id: own.program, ...PROGRAM }));
  await made(
    as("owner", "PUT", `/program-enrolments/${own.program}/sessions/1-1`, {
      version: 1,
      mark: { kind: "activity", activityId: own.activity },
    }),
  );
  theirProgram = newId();
  await made(as("otherMember", "POST", "/program-enrolments", { id: theirProgram, ...PROGRAM }));
  // T3.5: a catalog import of the owner's, failed, so that "Try again"
  // would take it. The routes are the owner's and admins': the probes ask as
  // the install's admin, through the admin's own profile.
  own.catalogImport = newId();
  await env.DB.prepare(
    `INSERT INTO jobs (id, member_id, kind, status, stage, input, work, attempts, error_code, error_message, version, created_at, updated_at)
     VALUES (?, ?, 'catalog_import', 'failed', 'wger', '{"sources":["free_exercise_db","wger"]}',
             '{"cursor":"0","steps":3,"data":null}', 1, 'source_unreadable', 'Owner''s failure', 1, ?, ?)`,
  )
    .bind(own.catalogImport, cast.owner.id, at, at)
    .run();
});

/** What the owner can read of their own rows: the same before the probes and after. */
async function ownersRows(): Promise<string[]> {
  const reads = [
    `/days/${DATE}`,
    `/foods/${own.food}`,
    `/meals/${own.meal}`,
    "/meal-types",
    "/weight-entries",
    "/water-containers",
    "/custom-nutrients",
    `/goal-presets?date=${DATE}`,
    "/foods/recent",
    "/meals/recent",
    `/jobs/${own.job}`,
    `/imports/${own.importJob}`,
    "/imports",
    `/exports/${own.job}`,
    "/exports",
    "/measurement-categories",
    `/check-in/${DATE}`,
    `/check-in/${FAST_DATE}`,
    "/push-subscriptions",
    `/fasts?from=2026-01-01&to=${FAST_DATE}`,
    `/mood-entries?from=${DATE}&to=${DATE}`,
    `/mindful-sessions?from=${DATE}&to=${DATE}`,
    `/sleep-sessions?from=${DATE}&to=${DATE}`,
    "/progress-photos",
    `/progress-photos/${own.photo}`,
    `/progress-photos/${own.photo}/image`,
    `/exercises/${own.exercise}`,
    "/exercise-settings",
    `/routines/${own.routine}`,
    `/training-plans/${own.plan}`,
    `/training-plans/on/${DATE}`,
    `/workouts/${own.workout}`,
    `/workouts?from=${DATE}&to=${DATE}`,
    `/exercise-history/own:${own.exercise}`,
    `/exercise-history/own:${own.exercise}/records`,
    `/exercise-history?refs=own:${own.exercise}`,
    `/activities/${own.activity}`,
    `/activities?from=${DATE}&to=${DATE}`,
    `/activities/${own.activity}/track`,
    `/activities/${own.activity}/track?copy=full`,
    "/activity-files",
    `/activity-files/${own.activityFile}`,
    `/activity-files/${own.activityFile}/track`,
    "/shoes",
    `/shoes/${own.shoe}`,
    `/shoes/${own.shoe}/activities`,
    "/fitness-tests/latest",
    "/fitness-tests?kind=max_heart_rate",
    `/fitness-tests?activityId=${own.activity}`,
    `/fitness-tests/${own.fitnessTest}`,
    "/program-enrolments",
    `/program-enrolments/${own.program}`,
  ];
  return await Promise.all(
    reads.map(async (path) => await (await as("owner", "GET", path)).text()),
  );
}

const day = (n: number) => `2026-11-${String(n).padStart(2, "0")}`;

/**
 * Each probe makes a request from an ID: the owner's, or one that does not
 * exist. Anything else it sends is new each time, so neither call is a
 * repeat of the other.
 */
const PROBES: { name: string; ref: () => string; request: (id: string) => Promise<Response> }[] = [
  {
    name: "GET a food",
    ref: () => own.food,
    request: (id) => as("otherMember", "GET", `/foods/${id}`),
  },
  {
    name: "PUT a food",
    ref: () => own.food,
    request: (id) =>
      as("otherMember", "PUT", `/foods/${id}`, {
        version: 1,
        name: "Changed",
        brand: null,
        barcode: null,
        basis: { amount: 100, unit: "g" },
        nutrients: { energy: 1 },
        portions: [],
        note: null,
        visibility: "private",
      }),
  },
  {
    name: "DELETE a food",
    ref: () => own.food,
    request: (id) => as("otherMember", "DELETE", `/foods/${id}`),
  },
  {
    name: "star a food",
    ref: () => own.food,
    request: (id) => as("otherMember", "PUT", `/favorites/${id}`),
  },
  {
    name: "unstar a food",
    ref: () => own.food,
    request: (id) => as("otherMember", "DELETE", `/favorites/${id}`),
  },
  {
    name: "a barcode",
    ref: () => own.barcode,
    request: (code) => as("otherMember", "GET", `/foods/by-barcode/${code}`),
  },
  {
    name: "log a food",
    ref: () => own.food,
    request: async (id) => {
      const types = (await (await as("otherMember", "GET", "/meal-types")).json()) as {
        mealTypes: { id: string }[];
      };
      return as("otherMember", "POST", "/diary-entries", {
        id: newId(),
        localDate: day(21),
        mealTypeId: types.mealTypes[0]?.id,
        foodId: id,
        quantity: 10,
        measure: { kind: "unit", unit: "g" },
      });
    },
  },
  {
    name: "log into a meal type",
    ref: () => own.mealType,
    request: (id) =>
      as("otherMember", "POST", "/diary-entries", {
        id: newId(),
        localDate: day(21),
        mealTypeId: id,
        foodId: newId(),
        quantity: 10,
        measure: { kind: "unit", unit: "g" },
      }),
  },
  {
    name: "a meal type's entries",
    ref: () => own.mealType,
    request: (id) => as("otherMember", "GET", `/meal-types/${id}/entries`),
  },
  {
    name: "PATCH a meal type",
    ref: () => own.mealType,
    request: (id) =>
      as("otherMember", "PATCH", `/meal-types/${id}`, { version: 1, name: "Changed" }),
  },
  {
    name: "DELETE a meal type",
    ref: () => own.mealType,
    request: (id) => as("otherMember", "DELETE", `/meal-types/${id}?entries=delete`),
  },
  {
    name: "copy a day's meal types",
    ref: () => own.mealType,
    request: (id) =>
      as(
        "otherMember",
        "POST",
        `/days/${day(22)}/copy`,
        { from: DATE, mealTypeIds: [id] },
        { "Idempotency-Key": newId() },
      ),
  },
  {
    name: "PATCH an entry",
    ref: () => own.entry,
    request: (id) =>
      as("otherMember", "PATCH", `/diary-entries/${id}`, { version: 1, quantity: 1 }),
  },
  {
    name: "DELETE an entry",
    ref: () => own.entry,
    request: (id) => as("otherMember", "DELETE", `/diary-entries/${id}`),
  },
  {
    name: "GET a meal",
    ref: () => own.meal,
    request: (id) => as("otherMember", "GET", `/meals/${id}`),
  },
  {
    name: "PUT a meal",
    ref: () => own.meal,
    request: (id) =>
      as("otherMember", "PUT", `/meals/${id}`, {
        version: 1,
        name: "Changed",
        note: null,
        visibility: "private",
        items: [],
      }),
  },
  {
    name: "DELETE a meal",
    ref: () => own.meal,
    request: (id) => as("otherMember", "DELETE", `/meals/${id}`),
  },
  {
    name: "log a meal",
    ref: () => own.meal,
    request: async (id) => {
      const types = (await (await as("otherMember", "GET", "/meal-types")).json()) as {
        mealTypes: { id: string }[];
      };
      return as(
        "otherMember",
        "POST",
        `/meals/${id}/log`,
        { localDate: day(23), mealTypeId: types.mealTypes[0]?.id, servings: 1 },
        { "Idempotency-Key": newId() },
      );
    },
  },
  {
    name: "a meal in a meal",
    ref: () => own.meal,
    request: (id) =>
      as("otherMember", "POST", "/meals", {
        id: newId(),
        name: "Theirs",
        note: null,
        visibility: "private",
        items: [{ id: newId(), kind: "meal", mealId: id, quantity: 1 }],
      }),
  },
  {
    name: "star a meal",
    ref: () => own.meal,
    request: (id) => as("otherMember", "PUT", `/meal-favorites/${id}`),
  },
  {
    name: "unstar a meal",
    ref: () => own.meal,
    request: (id) => as("otherMember", "DELETE", `/meal-favorites/${id}`),
  },
  {
    name: "PATCH a weight",
    ref: () => own.weight,
    request: (id) =>
      as("otherMember", "PATCH", `/weight-entries/${id}`, { version: 1, weightKg: 99 }),
  },
  {
    name: "DELETE a weight",
    ref: () => own.weight,
    request: (id) => as("otherMember", "DELETE", `/weight-entries/${id}`),
  },
  {
    name: "water from a container",
    ref: () => own.container,
    request: (id) =>
      as("otherMember", "POST", "/water-entries", {
        id: newId(),
        localDate: day(24),
        containerId: id,
      }),
  },
  {
    name: "PATCH a container",
    ref: () => own.container,
    request: (id) =>
      as("otherMember", "PATCH", `/water-containers/${id}`, { version: 1, name: "Changed" }),
  },
  {
    name: "DELETE a container",
    ref: () => own.container,
    request: (id) => as("otherMember", "DELETE", `/water-containers/${id}`),
  },
  {
    name: "PATCH water",
    ref: () => own.water,
    request: (id) =>
      as("otherMember", "PATCH", `/water-entries/${id}`, { version: 1, amountMl: 1 }),
  },
  {
    name: "DELETE water",
    ref: () => own.water,
    request: (id) => as("otherMember", "DELETE", `/water-entries/${id}`),
  },
  {
    name: "PATCH a custom nutrient",
    ref: () => own.nutrient,
    request: (id) =>
      as("otherMember", "PATCH", `/custom-nutrients/${id}`, { version: 1, name: "Changed" }),
  },
  {
    name: "DELETE a custom nutrient",
    ref: () => own.nutrient,
    request: (id) => as("otherMember", "DELETE", `/custom-nutrients/${id}`),
  },
  {
    name: "a goal naming a preset",
    ref: () => own.preset,
    request: (id) =>
      as("otherMember", "PUT", "/goal", {
        id: newId(),
        effectiveFrom: day(25),
        presetId: id,
        values: VALUES,
      }),
  },
  {
    name: "a plan naming a preset",
    ref: () => own.preset,
    request: (id) =>
      as("otherMember", "PUT", "/weekly-plan", {
        id: newId(),
        effectiveFrom: day(25),
        startDate: day(25),
        days: {
          monday: id,
          tuesday: null,
          wednesday: null,
          thursday: null,
          friday: null,
          saturday: null,
          sunday: null,
        },
        active: true,
      }),
  },
  {
    name: "DELETE a preset",
    ref: () => own.preset,
    request: (id) => as("otherMember", "DELETE", `/goal-presets/${id}?date=${day(26)}`),
  },
  {
    name: "GET a job",
    ref: () => own.job,
    request: (id) => as("otherMember", "GET", `/jobs/${id}`),
  },
  {
    name: "cancel a job",
    ref: () => own.job,
    request: (id) => as("otherMember", "POST", `/jobs/${id}/cancel`),
  },
  {
    name: "GET an import",
    ref: () => own.importJob,
    request: (id) => as("otherMember", "GET", `/imports/${id}`),
  },
  {
    name: "map an import",
    ref: () => own.importJob,
    request: (id) =>
      as("otherMember", "POST", `/imports/${id}/mapping`, {
        columns: ["date", "amount_ml"],
        dateOrder: null,
        decimal: null,
        units: {},
        mealTypes: {},
      }),
  },
  {
    name: "answer an import's exercise names",
    ref: () => own.importJob,
    request: (id) => as("otherMember", "POST", `/imports/${id}/exercises`, { names: {} }),
  },
  {
    name: "start an import",
    ref: () => own.importJob,
    request: (id) =>
      as("otherMember", "POST", `/imports/${id}/start`, {
        addToExisting: false,
        from: null,
        to: null,
        makeFoods: false,
      }),
  },
  {
    name: "cancel an import",
    ref: () => own.importJob,
    request: (id) => as("otherMember", "POST", `/imports/${id}/cancel`),
  },
  {
    name: "try an import again",
    ref: () => own.importJob,
    request: (id) => as("otherMember", "POST", `/imports/${id}/retry`),
  },
  {
    name: "undo an import",
    ref: () => own.importJob,
    request: (id) => as("otherMember", "POST", `/imports/${id}/undo`, { id: newId() }),
  },
  {
    name: "download an import's bad rows",
    ref: () => own.importJob,
    request: (id) => as("otherMember", "GET", `/imports/${id}/bad-rows`),
  },
  {
    name: "GET an export",
    ref: () => own.job,
    request: (id) => as("otherMember", "GET", `/exports/${id}`),
  },
  {
    name: "download an export",
    ref: () => own.job,
    request: (id) => as("otherMember", "GET", `/exports/${id}/file`),
  },
  {
    name: "delete an export",
    ref: () => own.job,
    request: (id) => as("otherMember", "DELETE", `/exports/${id}`),
  },
  {
    name: "PATCH a measurement category",
    ref: () => own.category,
    request: (id) =>
      as("otherMember", "PATCH", `/measurement-categories/${id}`, { version: 1, archived: true }),
  },
  {
    name: "DELETE a measurement category",
    ref: () => own.category,
    request: (id) => as("otherMember", "DELETE", `/measurement-categories/${id}`),
  },
  {
    name: "a category's readings",
    ref: () => own.category,
    request: (id) => as("otherMember", "GET", `/measurement-categories/${id}/readings`),
  },
  {
    name: "log into a category",
    ref: () => own.category,
    request: (id) =>
      as("otherMember", "POST", "/measurements", {
        id: newId(),
        localDate: day(27),
        kind: `custom:${id}`,
        value: 40,
      }),
  },
  {
    name: "a category's history",
    ref: () => own.category,
    request: (id) =>
      as("otherMember", "GET", `/measurements?kind=custom:${id}&from=2026-01-01&to=2026-12-31`),
  },
  {
    name: "PATCH a measurement",
    ref: () => own.measurement,
    request: (id) =>
      as("otherMember", "PATCH", `/measurements/${id}`, { version: 1, values: { value: 99 } }),
  },
  {
    name: "DELETE a measurement",
    ref: () => own.measurement,
    request: (id) => as("otherMember", "DELETE", `/measurements/${id}`),
  },
  {
    name: "remove a measurement from a day",
    ref: () => own.measurement,
    request: (id) =>
      as(
        "otherMember",
        "POST",
        `/measurements/days/${DATE}`,
        { set: [], remove: [id] },
        { "Idempotency-Key": newId() },
      ),
  },
  {
    name: "end a fast",
    ref: () => own.fast,
    request: (id) =>
      as("otherMember", "PATCH", `/fasts/${id}`, {
        version: 1,
        endedAt: new Date().toISOString(),
      }),
  },
  {
    name: "DELETE a fast",
    ref: () => own.fast,
    request: (id) => as("otherMember", "DELETE", `/fasts/${id}`),
  },
  {
    name: "PATCH a mood entry",
    ref: () => own.mood,
    request: (id) => as("otherMember", "PATCH", `/mood-entries/${id}`, { version: 1, mood: 1 }),
  },
  {
    name: "DELETE a mood entry",
    ref: () => own.mood,
    request: (id) => as("otherMember", "DELETE", `/mood-entries/${id}`),
  },
  {
    name: "PATCH a mindfulness session",
    ref: () => own.mindful,
    request: (id) =>
      as("otherMember", "PATCH", `/mindful-sessions/${id}`, { version: 1, minutes: 30 }),
  },
  {
    name: "DELETE a mindfulness session",
    ref: () => own.mindful,
    request: (id) => as("otherMember", "DELETE", `/mindful-sessions/${id}`),
  },
  {
    name: "PATCH a sleep session",
    ref: () => own.sleep,
    request: (id) =>
      as("otherMember", "PATCH", `/sleep-sessions/${id}`, { version: 1, note: "Taken" }),
  },
  {
    name: "DELETE a sleep session",
    ref: () => own.sleep,
    request: (id) => as("otherMember", "DELETE", `/sleep-sessions/${id}`),
  },
  {
    name: "GET a progress photo",
    ref: () => own.photo,
    request: (id) => as("otherMember", "GET", `/progress-photos/${id}`),
  },
  {
    name: "GET a progress photo's image",
    ref: () => own.photo,
    request: (id) => as("otherMember", "GET", `/progress-photos/${id}/image?size=original`),
  },
  {
    name: "make a progress photo's copies",
    ref: () => own.photo,
    request: (id) => as("otherMember", "POST", `/progress-photos/${id}/copies`),
  },
  {
    name: "DELETE a progress photo",
    ref: () => own.photo,
    request: (id) => as("otherMember", "DELETE", `/progress-photos/${id}`),
  },
  {
    name: "place a progress photo from another member's asset",
    ref: () => own.photoAsset,
    request: (assetId) =>
      as("otherMember", "POST", "/progress-photos", {
        id: newId(),
        localDate: DATE,
        pose: "back",
        assetId,
      }),
  },
  {
    name: "GET a photo's asset",
    ref: () => own.photoAsset,
    request: (id) => as("otherMember", "GET", `/assets/${id}/content`),
  },
  // T2.23: IDs the Phase 2 routes take in a query or a body.
  {
    name: "DELETE a photo's asset",
    ref: () => own.photoAsset,
    request: (id) => as("otherMember", "DELETE", `/assets/${id}`),
  },
  {
    name: "start an import from another member's file",
    ref: () => own.photoAsset,
    request: (assetId) =>
      as("otherMember", "POST", "/imports", {
        id: newId(),
        assetId,
        kind: "water",
        fileName: "water.csv",
      }),
  },
  {
    name: "a category's trend",
    ref: () => own.category,
    request: (id) =>
      as(
        "otherMember",
        "GET",
        `/trends/measurements?from=${day(1)}&to=${day(30)}&kind=custom:${id}`,
      ),
  },
  {
    name: "a custom nutrient's trend",
    ref: () => own.nutrient,
    request: (id) =>
      as(
        "otherMember",
        "GET",
        `/trends/nutrients?from=${day(1)}&to=${day(30)}&nutrient=custom:${id}`,
      ),
  },
  // T3.6: own exercises, exercise settings, routines and plans.
  {
    name: "GET an exercise",
    ref: () => own.exercise,
    request: (id) => as("otherMember", "GET", `/exercises/${id}`),
  },
  {
    name: "PUT an exercise",
    ref: () => own.exercise,
    request: (id) =>
      as("otherMember", "PUT", `/exercises/${id}`, { version: 1, ...EXERCISE, archived: false }),
  },
  {
    name: "DELETE an exercise",
    ref: () => own.exercise,
    request: (id) => as("otherMember", "DELETE", `/exercises/${id}`),
  },
  {
    name: "settings for another member's exercise",
    ref: () => own.exercise,
    request: (id) =>
      as("otherMember", "PUT", `/exercise-settings/own:${id}`, { version: null, ...SETTINGS }),
  },
  {
    name: "a routine naming another member's exercise",
    ref: () => own.exercise,
    request: (id) =>
      as("otherMember", "POST", "/routines", {
        id: newId(),
        name: "Theirs",
        note: null,
        items: [routineItem(`own:${id}`)],
        timer: null,
      }),
  },
  {
    name: "GET a routine",
    ref: () => own.routine,
    request: (id) => as("otherMember", "GET", `/routines/${id}`),
  },
  {
    name: "PUT a routine",
    ref: () => own.routine,
    request: (id) =>
      as("otherMember", "PUT", `/routines/${id}`, {
        version: 1,
        name: "Changed",
        note: null,
        items: [],
        timer: null,
        archived: false,
      }),
  },
  {
    name: "DELETE a routine",
    ref: () => own.routine,
    request: (id) => as("otherMember", "DELETE", `/routines/${id}`),
  },
  {
    name: "a plan naming another member's routine",
    ref: () => own.routine,
    request: (id) =>
      as("otherMember", "POST", "/training-plans", {
        id: newId(),
        name: "Theirs",
        weeks: [planWeek(id)],
        startsOn: DATE,
        endsOn: null,
      }),
  },
  {
    name: "GET a plan",
    ref: () => own.plan,
    request: (id) => as("otherMember", "GET", `/training-plans/${id}`),
  },
  {
    name: "PUT a plan",
    ref: () => own.plan,
    request: (id) =>
      as("otherMember", "PUT", `/training-plans/${id}`, {
        version: 1,
        name: "Changed",
        weeks: [planWeek(null)],
        startsOn: DATE,
        endsOn: DATE,
      }),
  },
  {
    name: "DELETE a plan",
    ref: () => own.plan,
    request: (id) => as("otherMember", "DELETE", `/training-plans/${id}`),
  },
  // T3.7: workouts, and an exercise's history by another member's exercise.
  {
    name: "GET a workout",
    ref: () => own.workout,
    request: (id) => as("otherMember", "GET", `/workouts/${id}`),
  },
  {
    name: "an exercise's history",
    ref: () => own.exercise,
    request: (id) => as("otherMember", "GET", `/exercise-history/own:${id}`),
  },
  {
    name: "an exercise's records",
    ref: () => own.exercise,
    request: (id) => as("otherMember", "GET", `/exercise-history/own:${id}/records`),
  },
  {
    name: "an exercise's last workouts",
    ref: () => own.exercise,
    request: (id) => as("otherMember", "GET", `/exercise-history?refs=own:${id}`),
  },
  // T3.30: a set of the caller's own workout put under the owner's exercise
  // in a workout, which the write does not send. Refused as a set under an
  // exercise nobody has, and nothing is written.
  {
    name: "a set of one's own under another member's exercise in a workout",
    ref: () => own.workoutExercise,
    request: (id) => {
      const body = ownersWorkout(1);
      const workoutId = newId();
      return as("otherMember", "PUT", `/workouts/${workoutId}`, {
        workout: { ...body.workout, id: workoutId, name: "Mine" },
        exercises: [],
        sets: [{ ...(body.sets[0] as object), id: newId(), workoutExerciseId: id }],
      });
    },
  },
  // T3.19: Strength in Trends, picking another member's exercise.
  {
    name: "Strength in Trends for an exercise",
    ref: () => own.exercise,
    request: (id) =>
      as("otherMember", "GET", `/trends/strength?from=${day(1)}&to=${day(30)}&exercise=own:${id}`),
  },
  // T3.17: activities, their tracks, files waiting for review, and shoes.
  {
    name: "GET an activity",
    ref: () => own.activity,
    request: (id) => as("otherMember", "GET", `/activities/${id}`),
  },
  {
    name: "PUT an activity",
    ref: () => own.activity,
    request: (id) =>
      as("otherMember", "PUT", `/activities/${id}`, {
        version: 1,
        sport: "walk",
        localDate: DATE,
        startedAt: `${DATE}T07:00:00.000Z`,
        name: "Changed",
        shoeId: null,
        note: null,
        energyKcal: null,
      }),
  },
  {
    name: "DELETE an activity",
    ref: () => own.activity,
    request: (id) => as("otherMember", "DELETE", `/activities/${id}`),
  },
  {
    name: "an activity's track",
    ref: () => own.activity,
    request: (id) => as("otherMember", "GET", `/activities/${id}/track`),
  },
  {
    name: "an activity's whole track",
    ref: () => own.activity,
    request: (id) => as("otherMember", "GET", `/activities/${id}/track?copy=full`),
  },
  {
    name: "an activity's zones worked out again",
    ref: () => own.activity,
    request: (id) => as("otherMember", "POST", `/activities/${id}/zones`, { id: newId() }),
  },
  {
    name: "a typed activity naming another member's shoes",
    ref: () => own.shoe,
    request: (id) =>
      as("otherMember", "POST", "/activities", {
        id: newId(),
        sport: "run",
        localDate: DATE,
        startedAt: `${DATE}T07:00:00.000Z`,
        movingS: 600,
        distanceM: 2000,
        name: null,
        avgHr: null,
        ascentM: null,
        energyKcal: null,
        shoeId: id,
        note: null,
      }),
  },
  {
    name: "reading another member's activity file",
    ref: () => own.activityAsset,
    request: (id) =>
      as("otherMember", "POST", "/activity-files", { id: newId(), assetId: id, fileName: "x.gpx" }),
  },
  {
    name: "GET a file waiting for review",
    ref: () => own.activityFile,
    request: (id) => as("otherMember", "GET", `/activity-files/${id}`),
  },
  {
    name: "a file's track before review",
    ref: () => own.activityFile,
    request: (id) => as("otherMember", "GET", `/activity-files/${id}/track`),
  },
  {
    name: "save a file's review",
    ref: () => own.activityFile,
    request: (id) =>
      as("otherMember", "POST", `/activity-files/${id}/save`, {
        sport: "run",
        localDate: DATE,
        startedAt: `${DATE}T07:00:00.000Z`,
        name: null,
        shoeId: null,
        note: null,
      }),
  },
  {
    name: "remove a file",
    ref: () => own.activityFile,
    request: (id) => as("otherMember", "POST", `/activity-files/${id}/remove`),
  },
  {
    name: "try a file again",
    ref: () => own.activityFile,
    request: (id) => as("otherMember", "POST", `/activity-files/${id}/retry`),
  },
  {
    name: "GET a pair of shoes",
    ref: () => own.shoe,
    request: (id) => as("otherMember", "GET", `/shoes/${id}`),
  },
  {
    name: "PUT a pair of shoes",
    ref: () => own.shoe,
    request: (id) =>
      as("otherMember", "PUT", `/shoes/${id}`, { version: 1, ...SHOE, name: "Changed" }),
  },
  {
    name: "DELETE a pair of shoes",
    ref: () => own.shoe,
    request: (id) => as("otherMember", "DELETE", `/shoes/${id}`),
  },
  // T3.32: a phone that takes alerts, and an alert. Putting either under
  // the owner's ID is a create with a taken ID: its own test, below.
  {
    name: "DELETE a phone that takes alerts",
    ref: () => own.pushSubscription,
    request: (id) => as("otherMember", "DELETE", `/push-subscriptions/${id}`),
  },
  {
    name: "DELETE an alert",
    ref: () => own.timerAlert,
    request: (id) => as("otherMember", "DELETE", `/timer-alerts/${id}`),
  },
  {
    name: "a pair's activities",
    ref: () => own.shoe,
    request: (id) => as("otherMember", "GET", `/shoes/${id}/activities`),
  },
  // T3.18: fitness tests and run programs, and the owner's activity named
  // in the other member's own test result and program.
  {
    name: "GET a test result",
    ref: () => own.fitnessTest,
    request: (id) => as("otherMember", "GET", `/fitness-tests/${id}`),
  },
  {
    name: "PUT a test result",
    ref: () => own.fitnessTest,
    request: (id) =>
      as("otherMember", "PUT", `/fitness-tests/${id}`, {
        version: 1,
        localDate: DATE,
        value: 190,
        exerciseRef: null,
        note: null,
      }),
  },
  {
    name: "DELETE a test result",
    ref: () => own.fitnessTest,
    request: (id) => as("otherMember", "DELETE", `/fitness-tests/${id}`),
  },
  {
    name: "the results made from an activity",
    ref: () => own.activity,
    request: (id) => as("otherMember", "GET", `/fitness-tests?activityId=${id}`),
  },
  {
    name: "a test result from another member's activity",
    ref: () => own.activity,
    request: (id) =>
      as("otherMember", "POST", "/fitness-tests", {
        id: newId(),
        kind: "max_heart_rate",
        activityId: id,
        note: null,
      }),
  },
  {
    name: "GET a program",
    ref: () => own.program,
    request: (id) => as("otherMember", "GET", `/program-enrolments/${id}`),
  },
  {
    name: "PUT a program's weekdays",
    ref: () => own.program,
    request: (id) =>
      as("otherMember", "PUT", `/program-enrolments/${id}`, {
        version: 2,
        weekdays: ["tuesday", "thursday", "saturday"],
      }),
  },
  {
    name: "stop a program",
    ref: () => own.program,
    request: (id) =>
      as("otherMember", "POST", `/program-enrolments/${id}/stop`, { version: 2, endedOn: DATE }),
  },
  {
    name: "repeat a program's week",
    ref: () => own.program,
    request: (id) =>
      as("otherMember", "POST", `/program-enrolments/${id}/repeat-week`, { version: 2 }),
  },
  {
    name: "move a program to another week",
    ref: () => own.program,
    request: (id) =>
      as("otherMember", "POST", `/program-enrolments/${id}/move-week`, {
        version: 2,
        week: 2,
        day: DATE,
      }),
  },
  {
    name: "mark a program's session",
    ref: () => own.program,
    request: (id) =>
      as("otherMember", "PUT", `/program-enrolments/${id}/sessions/1-2`, {
        version: 2,
        mark: { kind: "tick", day: DATE },
      }),
  },
  {
    name: "take a program's mark away",
    ref: () => own.program,
    request: (id) =>
      as("otherMember", "DELETE", `/program-enrolments/${id}/sessions/1-1?version=2`),
  },
  {
    name: "a session of one's own done by another member's activity",
    ref: () => own.activity,
    request: (id) =>
      as("otherMember", "PUT", `/program-enrolments/${theirProgram}/sessions/1-1`, {
        version: 1,
        mark: { kind: "activity", activityId: id },
      }),
  },
  // T3.5: the catalog. An own exercise's ID is no catalog exercise's or
  // picture's, and another member's catalog import is not the admin's.
  {
    name: "a catalog exercise by an own exercise's ID",
    ref: () => own.exercise,
    request: (id) => as("otherMember", "GET", `/catalog/exercises/${id}`),
  },
  {
    name: "a catalog picture by a progress photo's ID",
    ref: () => own.photoAsset,
    request: (id) => as("otherMember", "GET", `/catalog/images/${id}`),
  },
  {
    name: "GET another member's catalog import",
    ref: () => own.catalogImport,
    request: (id) => as("admin", "GET", `/catalog/imports/${id}`),
  },
  {
    name: "try another member's catalog import again",
    ref: () => own.catalogImport,
    request: (id) => as("admin", "POST", `/catalog/imports/${id}/retry`),
  },
];

const RANGE = `from=${day(1)}&to=${day(30)}`;
const TREND_SECTIONS = [
  "weight",
  "sleep",
  "mood",
  "mindfulness",
  "measurements",
  // T3.19: the owner's workout and run are on DATE.
  "training-days",
  "strength",
  "distance",
] as const;
/** Trends over the owner's day, and each section's download (T2.23). */
const TREND_READS = [
  "/trends",
  ...["energy", "water", "fasting", "zones", ...TREND_SECTIONS].flatMap((section) => [
    `/trends/${section}?${RANGE}`,
    `/trends/${section}/csv?${RANGE}`,
  ]),
  `/trends/nutrients?${RANGE}&nutrient=protein`,
  `/trends/nutrients/csv?${RANGE}`,
  `/trends/training-days/csv?${RANGE}&file=activities`,
];

describe("another member's row IDs, through the caller's own profile (T1.23)", () => {
  let before: string[];

  beforeAll(async () => {
    before = await ownersRows();
  });

  it.each(PROBES.map((probe) => [probe.name, probe] as const))(
    "%s answers as for an ID that does not exist",
    async (_name, probe) => {
      const theirs = await shape(await probe.request(probe.ref()));
      const nobodys = await shape(
        await probe.request(probe.ref() === own.barcode ? "4006381333948" : newId()),
      );
      expect(theirs).toEqual(nobodys);
      // A well-formed request: the handler, not validation, gave this answer.
      expect(nobodys.status, nobodys.body).not.toBe(400);
    },
  );

  // A workout's write makes a row of an ID nobody has, so the owner's IDs
  // cannot answer as one: they answer as a create with a taken ID does
  // everywhere, 409, and say nothing of the row (Phase 3 plan §7.3, T3.7).
  it("refuses a workout's write naming the owner's workout, exercise or set, changing nothing", async () => {
    const body = ownersWorkout(99);
    const fresh = newId();
    const attempts = [
      body,
      { ...body, workout: { ...body.workout, id: fresh }, sets: [] },
      {
        workout: { ...body.workout, id: fresh },
        exercises: [{ ...(body.exercises[0] as object), id: newId() }],
        sets: [],
      },
    ];
    // The third names the owner's set under a new exercise of the caller's.
    const third = attempts[2] as { exercises: { id: string }[]; sets: unknown[] };
    third.sets = [{ ...(body.sets[0] as object), workoutExerciseId: third.exercises[0]?.id }];
    for (const attempt of attempts) {
      const answer = await as("otherMember", "PUT", `/workouts/${attempt.workout.id}`, attempt);
      expect(answer.status).toBe(409);
      expect(await answer.text()).not.toContain("Owner's");
    }
    const mine = await as("otherMember", "GET", `/workouts/${fresh}`);
    expect(mine.status).toBe(404);
  });

  // A phone's subscription and an alert are put under the phone's own ID, so
  // the owner's IDs answer as a create with a taken ID does, 409, as a
  // workout's do (T3.32), and the owner's rows are not changed.
  it("refuses a phone or an alert put under the owner's ID, changing nothing", async () => {
    const before = await env.DB.prepare(
      "SELECT (SELECT endpoint FROM push_subscriptions WHERE id = ?) AS endpoint, (SELECT due_at FROM timer_alerts WHERE id = ?) AS due",
    )
      .bind(own.pushSubscription, own.timerAlert)
      .first();
    const phone = await as("otherMember", "PUT", `/push-subscriptions/${own.pushSubscription}`, {
      ...PUSH,
      endpoint: "https://web.push.apple.com/someone-else",
    });
    expect(phone.status).toBe(409);
    const alert = await as("otherMember", "PUT", `/timer-alerts/${own.timerAlert}`, alertIn(90));
    expect(alert.status).toBe(409);
    const after = await env.DB.prepare(
      "SELECT (SELECT endpoint FROM push_subscriptions WHERE id = ?) AS endpoint, (SELECT due_at FROM timer_alerts WHERE id = ?) AS due",
    )
      .bind(own.pushSubscription, own.timerAlert)
      .first();
    expect(after).toEqual(before);
    const listed = (await (await as("otherMember", "GET", "/push-subscriptions")).json()) as {
      subscriptions: unknown[];
    };
    expect(listed.subscriptions).toEqual([]);
  });

  it("leaves the owner's rows as they were", async () => {
    expect(await ownersRows()).toEqual(before);
  });

  it("gives the other member no day of the owner's in Trends (T2.23)", async () => {
    // The owner has a weight, a night, a mood, a session, a waist, a workout
    // and a run on DATE; the other member has logged none of these.
    for (const section of TREND_SECTIONS) {
      const mine = await as("owner", "GET", `/trends/${section}?${RANGE}`);
      expect(await mine.text(), section).toContain(DATE);
      const theirs = await as("otherMember", "GET", `/trends/${section}?${RANGE}`);
      expect(theirs.status, section).toBe(200);
      expect(await theirs.text(), section).not.toContain(DATE);
      const file = await as("otherMember", "GET", `/trends/${section}/csv?${RANGE}`);
      expect(file.status, section).toBe(200);
      // The header alone: no row.
      expect((await file.text()).trim().split("\n"), section).toHaveLength(1);
    }
  });

  it("finds nothing of the owner's in the other member's lists", async () => {
    const reads = [
      "/foods",
      "/foods?q=porridge",
      "/foods/recent",
      "/meals",
      "/meals/recent",
      "/meal-types",
      `/days/${DATE}`,
      "/weight-entries",
      "/water-containers",
      "/custom-nutrients",
      `/goal-presets?date=${DATE}`,
      "/jobs",
      "/imports",
      "/exports",
      "/measurement-categories",
      `/check-in/${DATE}`,
      `/check-in/${day(28)}`,
      `/measurements?kind=waist&from=2026-01-01&to=2026-12-31`,
      `/check-in/${FAST_DATE}`,
      `/fasts?from=2026-01-01&to=${FAST_DATE}`,
      `/mood-entries?from=${DATE}&to=${DATE}`,
      `/mindful-sessions?from=${DATE}&to=${DATE}`,
      `/sleep-sessions?from=${DATE}&to=${DATE}`,
      "/progress-photos",
      "/exercises",
      "/exercise-settings",
      "/routines",
      "/training-plans",
      `/training-plans/on/${DATE}`,
      `/workouts?from=${DATE}&to=${DATE}`,
      `/activities?from=${DATE}&to=${DATE}`,
      "/activity-files",
      "/shoes",
      "/push-subscriptions",
      "/fitness-tests/latest",
      "/fitness-tests?kind=max_heart_rate",
      "/program-enrolments",
      // An exercise's history echoes the reference asked: its probes are above.
      "/catalog/exercises",
      "/catalog/sources",
      // T2.23: Trends and its downloads read sums, which hold no ID to look for.
      ...TREND_READS,
    ];
    for (const path of reads) {
      const text = await (await as("otherMember", "GET", path)).text();
      for (const id of Object.values(own)) expect(text, path).not.toContain(id);
      expect(text, path).not.toContain("Owner's");
    }
  });
});
