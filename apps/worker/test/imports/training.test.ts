import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  addDays,
  buildTrack,
  csvRecord,
  ExportResponse,
  ExportView,
  type ImportAnswers,
  ImportDetail,
  type ImportsResponse,
  newId,
  type PutWorkoutRequest,
  readCsv,
  readGpx,
  type StartImportRequest,
  type TransferFile,
  transferHeader,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { appBindings } from "../../src/data";
import { HANDLERS } from "../../src/jobs/handlers";
import { type JobMessage, type RunnerTools, runJob } from "../../src/jobs/runner";
import { gpxOf, inventedRun } from "../activities/fixtures";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";

// Training's files in the importer and the export (T3.26), against the
// Phase 3 plan's acceptance checks (§14): a full invented profile exported
// and imported into an empty one reads equal, workouts and activities
// included; undo removes what the import wrote; an unmatched exercise is
// asked about, never guessed. And the feature spec's §74: names matched
// whatever the capitals or accents, "Make my own" private, "Leave these
// rows out", a set that does not fit its exercise refused, kinds of set and
// units asked, a workout past its caps refused whole, days that already have
// a workout skipped unless asked, a stage delivered twice writing once, and
// tracks in the export only when ticked. The queue is the test's own, run
// by the real runner and handlers.

const DAY = "2026-10-12";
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
    `http://localhost:8787/api/v1/profiles/me${path}`,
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

async function drain(options: { twice?: boolean } = {}) {
  for (let message = queue.shift(); message; message = queue.shift()) {
    expect(await runJob(message, HANDLERS, tools), JSON.stringify(message)).toEqual({ ack: true });
    if (options.twice) expect(await runJob(message, HANDLERS, tools)).toEqual({ ack: true });
  }
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function upload(
  who: MemberActorName,
  content: string | Uint8Array,
  kind = "import",
): Promise<string> {
  const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
  const id = newId();
  await ok(
    as(who, "POST", "/assets", { id, kind, bytes: bytes.byteLength, sha256: await sha256(bytes) }),
  );
  await ok(as(who, "PUT", `/assets/${id}/content`, undefined, { bytes }), 200);
  return id;
}

async function detail(who: MemberActorName, id: string): Promise<ImportDetail> {
  const answer = await ok(as(who, "GET", `/imports/${id}`), 200);
  return ImportDetail.parse(await answer.json());
}

async function begin(
  who: MemberActorName,
  kind: TransferFile,
  content: string,
  options: { twice?: boolean } = {},
): Promise<ImportDetail> {
  const assetId = await upload(who, content);
  const id = newId();
  await ok(as(who, "POST", "/imports", { id, assetId, kind, fileName: `${kind}.csv` }));
  await drain(options);
  return await detail(who, id);
}

async function map(who: MemberActorName, id: string, answers: Partial<ImportAnswers>) {
  await ok(
    as(who, "POST", `/imports/${id}/mapping`, {
      dateOrder: "ymd",
      decimal: "point",
      units: {},
      mealTypes: {},
      setKinds: {},
      ...answers,
    }),
    200,
  );
  await drain();
  return await detail(who, id);
}

async function name(who: MemberActorName, id: string, names: Record<string, unknown>) {
  const answer = await as(who, "POST", `/imports/${id}/exercises`, { names });
  if (answer.status !== 200) return answer;
  await drain();
  return await detail(who, id);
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
  choices: Partial<StartImportRequest> = {},
  options: { twice?: boolean } = {},
) {
  await ok(as(who, "POST", `/imports/${id}/start`, { ...ALL_DAYS, ...choices }), 200);
  await drain(options);
  return await detail(who, id);
}

async function undo(who: MemberActorName, id: string) {
  await ok(as(who, "POST", `/imports/${id}/undo`, { id: newId() }), 200);
  await drain();
  return await detail(who, id);
}

async function cancelOpen(who: MemberActorName) {
  const list = (await (await as(who, "GET", "/imports")).json()) as ImportsResponse;
  for (const item of list.imports) {
    if (["reading", "mapping", "review"].includes(item.status)) {
      await as(who, "POST", `/imports/${item.id}/cancel`);
    }
  }
}

const file = (header: string[], rows: string[][]) =>
  [header, ...rows].map((cells) => csvRecord(cells)).join("");

async function count(sql: string, ...bind: unknown[]): Promise<number> {
  const row = await env.DB.prepare(sql)
    .bind(...bind)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

// ---------------------------------------------------------------------------
// The export.

async function makeExport(who: MemberActorName, tracks = false): Promise<ExportView> {
  const id = newId();
  await ok(as(who, "POST", "/exports", { id, photos: false, tracks }));
  await drain();
  return ExportView.parse(await (await ok(as(who, "GET", `/exports/${id}`), 200)).json());
}

/** A zip's entries, read from its central directory. */
async function unzip(bytes: Uint8Array): Promise<Map<string, string>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.byteLength - 22;
  const entries = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const out = new Map<string, string>();
  for (let i = 0; i < entries; i++) {
    const method = view.getUint16(at + 10, true);
    const compressed = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const offset = view.getUint32(at + 42, true);
    const entry = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength;
    const start =
      offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
    const raw = bytes.subarray(start, start + compressed);
    const content =
      method === 0
        ? raw
        : new Uint8Array(
            await new Response(
              new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw")),
            ).arrayBuffer(),
          );
    out.set(entry, new TextDecoder().decode(content));
  }
  return out;
}

async function exported(who: MemberActorName, tracks = false): Promise<Map<string, string>> {
  const made = await makeExport(who, tracks);
  expect(made.status).toBe("ready");
  expect(made.withTracks).toBe(tracks);
  const answer = await ok(as(who, "GET", `/exports/${made.id}/file`), 200);
  return await unzip(new Uint8Array(await answer.arrayBuffer()));
}

/**
 * A training file's rows with each member's own references put back to the
 * names they stand for, so two members' files can be compared.
 */
function comparable(files: Map<string, string>, name: "workouts" | "exercises" | "activities") {
  const exercises = readCsv(files.get("exercises.csv") ?? "");
  const nameOf = new Map(exercises.slice(1).map((row) => [row[0], row[1]]));
  const rows = readCsv(files.get(`${name}.csv`) ?? "");
  const header = rows[0] ?? [];
  const refAt = header.indexOf(name === "exercises" ? "id" : "exercise_id");
  const named = rows.map((row, i) =>
    i === 0 || refAt < 0
      ? row
      : row.map((cell, j) =>
          j === refAt && cell.startsWith("own:") ? `own ${nameOf.get(cell)}` : cell,
        ),
  );
  // The exercises file is in the order of its IDs, which each member's are made in.
  return name === "exercises" ? [named[0], ...named.slice(1).sort()] : named;
}

// ---------------------------------------------------------------------------
// The owner's invented training.

async function makeExercise(
  who: MemberActorName,
  exercise: { name: string; records: string; category?: string; equipment?: string },
  visibility = "private",
): Promise<string> {
  const id = newId();
  await ok(
    as(who, "POST", "/exercises", {
      id,
      name: exercise.name,
      visibility,
      category: exercise.category ?? "strength",
      equipment: exercise.equipment ?? "barbell",
      records: exercise.records,
      primaryMuscles: ["chest"],
      secondaryMuscles: [],
      instructions: "Lower it under control.",
    }),
  );
  return id;
}

type SetSpec = {
  kind?: "warmup" | "work" | "drop";
  weightKg?: number | null;
  reps?: number | null;
  durationS?: number | null;
  distanceM?: number | null;
  effort?: number | null;
};

async function logWorkout(
  who: MemberActorName,
  day: string,
  name: string,
  exercises: {
    ref: string;
    name: string;
    records: string;
    superset?: string;
    note?: string;
    sets: SetSpec[];
  }[],
  over: Partial<PutWorkoutRequest["workout"]> = {},
): Promise<string> {
  const id = newId();
  const body: PutWorkoutRequest = {
    workout: {
      id,
      rev: 1,
      deletedAt: null,
      localDate: day,
      startedAt: `${day}T17:00:00.000Z`,
      endedAt: `${day}T17:45:30.000Z`,
      name,
      kind: "strength",
      routineId: null,
      result: null,
      note: null,
      ...over,
    },
    exercises: [],
    sets: [],
  };
  exercises.forEach((exercise, sort) => {
    const exerciseId = newId();
    body.exercises.push({
      id: exerciseId,
      rev: 1,
      deletedAt: null,
      sort,
      exerciseRef: exercise.ref,
      name: exercise.name,
      records: exercise.records as never,
      superset: exercise.superset ?? null,
      note: exercise.note ?? null,
    });
    exercise.sets.forEach((set, place) => {
      body.sets.push({
        id: newId(),
        rev: 1,
        deletedAt: null,
        workoutExerciseId: exerciseId,
        sort: place,
        kind: set.kind ?? "work",
        weightKg: set.weightKg ?? null,
        reps: set.reps ?? null,
        durationS: set.durationS ?? null,
        distanceM: set.distanceM ?? null,
        effort: set.effort ?? null,
        doneAt: `${day}T17:20:00.000Z`,
      });
    });
  });
  await ok(as(who, "PUT", `/workouts/${id}`, body), 200);
  return id;
}

beforeAll(async () => {
  cast = await seedCast("training-imports");
});

describe("a full invented profile exported and imported into an empty one", () => {
  let owner: Map<string, string>;

  beforeAll(async () => {
    const who = "owner";
    const bench = await makeExercise(who, { name: "Bench press", records: "weight_reps" });
    const dips = await makeExercise(who, {
      name: "Assisted dip",
      records: "weighted_reps",
      equipment: "bodyweight",
    });
    const plank = await makeExercise(who, {
      name: 'Plank, "long"',
      records: "time",
      equipment: "bodyweight",
    });
    const row = await makeExercise(who, {
      name: "Rowing machine",
      records: "distance_time",
      category: "cardio",
      equipment: "machine",
    });
    await logWorkout(
      who,
      DAY,
      "Upper body",
      [
        {
          ref: `own:${bench}`,
          name: "Bench press",
          records: "weight_reps",
          superset: "A",
          note: "=SUM(1,2)",
          sets: [
            { kind: "warmup", weightKg: 40, reps: 10 },
            { weightKg: 82.5, reps: 5, effort: 8 },
            { weightKg: 82.5, reps: 5 },
            { kind: "drop", weightKg: 60, reps: 8 },
          ],
        },
        {
          ref: `own:${dips}`,
          name: "Assisted dip",
          records: "weighted_reps",
          superset: "A",
          sets: [{ weightKg: -15, reps: 8 }, { reps: 6 }],
        },
        {
          ref: `own:${plank}`,
          name: 'Plank, "long"',
          records: "time",
          sets: [{ durationS: 75 }],
        },
      ],
      { note: "Felt strong" },
    );
    await logWorkout(who, addDays(DAY, 1), "Cardio", [
      {
        ref: `own:${row}`,
        name: "Rowing machine",
        records: "distance_time",
        sets: [{ distanceM: 2000, durationS: 480.5 }],
      },
    ]);
    // A timer logged from Timers: a workout with no sets.
    await logWorkout(who, addDays(DAY, 2), "Rounds of five", [], {
      kind: "timed",
      result: { kind: "rounds", rounds: 7, reps: 3 },
      startedAt: `${addDays(DAY, 2)}T07:00:00.000Z`,
      endedAt: `${addDays(DAY, 2)}T07:20:00.000Z`,
    });
    for (const [day, sport, name, energy] of [
      [DAY, "run", "Easy run", 410],
      [addDays(DAY, 1), "ride", null, null],
    ] as const) {
      await ok(
        as(who, "POST", "/activities", {
          id: newId(),
          sport,
          localDate: day,
          startedAt: `${day}T06:30:00.000Z`,
          movingS: 2400,
          distanceM: 6200,
          name,
          avgHr: 150,
          ascentM: 40,
          energyKcal: energy,
          shoeId: null,
          note: null,
        }),
      );
    }
    owner = await exported(who);
  });

  it("holds training's three files, and its lists in settings.json", () => {
    expect(readCsv(owner.get("exercises.csv") ?? "")).toHaveLength(5);
    // Done sets of each exercise, and the timer's one row.
    expect(readCsv(owner.get("workouts.csv") ?? "")).toHaveLength(1 + 4 + 2 + 1 + 1 + 1);
    expect(readCsv(owner.get("activities.csv") ?? "")).toHaveLength(3);
    const settings = JSON.parse(owner.get("settings.json") ?? "{}") as Record<string, unknown>;
    expect(Object.keys(settings)).toEqual(
      expect.arrayContaining([
        "routines",
        "trainingPlans",
        "exerciseSettings",
        "shoes",
        "fitnessTests",
        "programs",
      ]),
    );
    // A workout's own exercise is named by the reference the exercises file gives it.
    const workouts = readCsv(owner.get("workouts.csv") ?? "");
    const ids = new Set(
      readCsv(owner.get("exercises.csv") ?? "")
        .slice(1)
        .map((r) => r[0]),
    );
    const refAt = (workouts[0] ?? []).indexOf("exercise_id");
    for (const row of workouts.slice(1)) {
      if (row[refAt] !== "") expect(ids.has(row[refAt] as string)).toBe(true);
    }
  });

  it("imports into the empty one, file by file, and reads back equal", async () => {
    const who = "admin";
    for (const kind of ["exercises", "workouts", "activities"] as const) {
      const begun = await begin(who, kind, owner.get(`${kind}.csv`) ?? "");
      // This app's own format: no mapping, and every name its own exercises file made.
      expect(begun.import.status, kind).toBe("review");
      const done = await start(who, begun.import.id);
      expect(done.job?.state, kind).toBe("done");
      if (done.job?.state === "done") expect(done.job.bad, kind).toBe(0);
    }
    const theirs = await exported(who);
    for (const name of ["exercises", "workouts", "activities"] as const) {
      expect(comparable(theirs, name), name).toEqual(comparable(owner, name));
    }
    // The exercises are the admin's own, private, as imported foods are.
    expect(
      await count(
        "SELECT COUNT(*) AS n FROM exercises WHERE member_id = ? AND visibility = 'private'",
        cast.admin.id,
      ),
    ).toBe(4);
    // The workouts' summaries are worked out as the phone's are.
    const volumes = await env.DB.prepare(
      "SELECT member_id, sets_done, volume_kg FROM workouts WHERE member_id IN (?, ?) ORDER BY local_date, member_id",
    )
      .bind(cast.owner.id, cast.admin.id)
      .all<{ member_id: string; sets_done: number; volume_kg: number }>();
    const of = (member: string) =>
      volumes.results.filter((r) => r.member_id === member).map((r) => [r.sets_done, r.volume_kg]);
    expect(of(cast.admin.id)).toEqual(of(cast.owner.id));
  });
});

describe("a workout file from elsewhere", () => {
  const header = ["Date", "Exercise", "Set Type", "Weight", "Reps", "Duration", "Distance"];
  let squat: string;
  let hold: string;

  beforeAll(async () => {
    squat = await makeExercise("otherMember", { name: "Back Squat", records: "weight_reps" });
    hold = await makeExercise("otherMember", {
      name: "Wall sit",
      records: "time",
      equipment: "bodyweight",
    });
  });

  it("asks about every name the library does not hold, never guessing, and makes the member's own private", async () => {
    await cancelOpen("otherMember");
    const day = addDays(DAY, -20);
    const begun = await begin(
      "otherMember",
      "workouts",
      file(header, [
        [day, "back squat", "Warm Up", "95", "8", "", ""],
        [day, "BACK SQUÁT", "Normal", "185", "5", "", ""],
        [day, "Back squat", "Heavy", "205", "3", "", ""],
        [day, "Cable fly", "Normal", "30", "12", "", ""],
        [day, "Mystery move", "Normal", "10", "10", "", ""],
        [day, "Wall sit", "Normal", "", "12", "", ""],
        [day, "Wall sit", "Normal", "", "", "60", ""],
        [day, "Bike", "Normal", "", "", "600", "5"],
      ]),
    );
    expect(begun.import.status).toBe("mapping");
    const mapping = begun.mapping;
    expect(mapping?.columns.map((c) => c.field)).toEqual([
      "date",
      "exercise",
      "set_kind",
      "weight_kg",
      "reps",
      "seconds",
      "distance_m",
    ]);
    // The weight's and the distance's units are asked; a word for a set's kind this app lacks too.
    expect(mapping?.questions.filter((q) => q.kind === "unit").map((q) => q.field)).toEqual([
      "weight_kg",
      "distance_m",
    ]);
    expect(mapping?.setKindNames).toEqual([{ name: "Heavy", rows: 1 }]);

    const named = await map("otherMember", begun.import.id, {
      columns: mapping?.columns.map((c) => c.field) ?? [],
      units: { weight_kg: "lb", distance_m: "km" },
      setKinds: { Heavy: "work" },
    });
    expect(named.import.status).toBe("mapping");
    const names = named.exerciseNames ?? [];
    const byName = new Map(names.map((n) => [n.name, n]));
    // Matched whatever the capitals or accents, to the member's own exercise.
    expect(byName.get("back squat")?.match?.ref).toBe(`own:${squat}`);
    expect(byName.get("BACK SQUÁT")?.match?.ref).toBe(`own:${squat}`);
    // Every other name is asked about, with nothing chosen for it.
    expect(byName.get("Cable fly")?.match).toBeNull();
    expect(byName.get("Mystery move")?.match).toBeNull();
    expect(byName.get("Bike")?.match).toBeNull();
    expect(byName.get("Bike")?.records).toBe("distance_time");
    expect(byName.get("Wall sit")?.match?.ref).toBe(`own:${hold}`);

    // Continue waits for every name.
    const short = await name("otherMember", begun.import.id, { "Cable fly": "own" });
    expect((short as Response).status).toBe(422);
    // An exercise the member cannot name is refused.
    const foreign = await name("otherMember", begun.import.id, {
      ...Object.fromEntries(names.map((n) => [n.name, "skip"])),
      "Cable fly": { ref: `own:${newId()}` },
    });
    expect((foreign as Response).status).toBe(422);

    const answers: Record<string, unknown> = {};
    for (const n of names) answers[n.name] = n.match ? { ref: n.match.ref } : "own";
    answers["Mystery move"] = "skip";
    const review = (await name("otherMember", begun.import.id, answers)) as ImportDetail;
    expect(review.import.status).toBe("review");
    expect(review.review?.counts).toEqual([
      { label: "workouts", rows: 1 },
      { label: "sets", rows: 6 },
    ]);
    // Left out by the member, and a set with reps for a timed exercise.
    expect(review.review?.bad.count).toBe(2);
    expect(review.review?.bad.first.map((b) => b.reason.why).sort()).toEqual([
      "leftOut",
      "records",
    ]);

    const done = await start("otherMember", review.import.id);
    expect(done.job?.state).toBe("done");
    if (done.job?.state === "done") {
      expect(done.job.written).toBe(6);
      expect(done.job.exercisesMade).toBe(2);
    }
    const made = await env.DB.prepare(
      "SELECT name, records, visibility FROM exercises WHERE member_id = ? AND import_job_id = ? ORDER BY name",
    )
      .bind(cast.otherMember.id, review.import.id)
      .all();
    expect(made.results).toEqual([
      { name: "Bike", records: "distance_time", visibility: "private" },
      { name: "Cable fly", records: "weight_reps", visibility: "private" },
    ]);
    // Pounds and kilometres stored in kilograms and metres; a day's rows are one workout.
    const sets = await env.DB.prepare(
      "SELECT kind, weight_kg, reps, duration_s, distance_m, exercise_ref FROM workout_sets WHERE member_id = ? AND import_job_id = ? ORDER BY sort",
    )
      .bind(cast.otherMember.id, review.import.id)
      .all<{ kind: string; weight_kg: number | null; distance_m: number | null }>();
    expect(sets.results.map((s) => s.kind)).toEqual([
      "warmup",
      "work",
      "work",
      "work",
      "work",
      "work",
    ]);
    expect(sets.results[1]?.weight_kg).toBeCloseTo(185 * 0.45359237, 9);
    expect(sets.results.find((s) => s.distance_m !== null)?.distance_m).toBeCloseTo(5000, 6);
    expect(
      await count(
        "SELECT COUNT(*) AS n FROM workouts WHERE member_id = ? AND import_job_id = ? AND ended_at IS NOT NULL AND name = ?",
        cast.otherMember.id,
        review.import.id,
        `Workout ${day}`,
      ),
    ).toBe(1);

    // Undo removes the workout it wrote, as deleted at a higher rev, and the exercises it made.
    const undone = await undo("otherMember", review.import.id);
    expect(undone.job?.state).toBe("undone");
    expect(
      await count(
        "SELECT COUNT(*) AS n FROM workouts WHERE member_id = ? AND import_job_id = ? AND deleted_at IS NOT NULL AND rev = 2",
        cast.otherMember.id,
        review.import.id,
      ),
    ).toBe(1);
    expect(
      await count(
        "SELECT COUNT(*) AS n FROM workout_sets WHERE member_id = ? AND import_job_id = ? AND deleted_at IS NULL",
        cast.otherMember.id,
        review.import.id,
      ),
    ).toBe(0);
    expect(
      await count(
        "SELECT COUNT(*) AS n FROM exercises WHERE member_id = ? AND import_job_id = ?",
        cast.otherMember.id,
        review.import.id,
      ),
    ).toBe(0);
  });

  it("writes once when every stage is delivered twice, skips a day that has a workout unless asked, and keeps a changed workout at undo", async () => {
    await cancelOpen("otherMember");
    const a = addDays(DAY, -30);
    const b = addDays(DAY, -29);
    await logWorkout("otherMember", b, "Already there", [
      {
        ref: `own:${squat}`,
        name: "Back Squat",
        records: "weight_reps",
        sets: [{ weightKg: 100, reps: 5 }],
      },
    ]);
    const content = file(
      ["date", "workout", "exercise", "weight_kg", "reps"],
      [
        [a, "Legs", "Back Squat", "100", "5"],
        [a, "Legs", "Back Squat", "105", "5"],
        [b, "Legs", "Back Squat", "110", "5"],
      ],
    );
    const begun = await begin("otherMember", "workouts", content, { twice: true });
    expect(begun.import.status).toBe("review");
    expect(begun.review?.existingDays).toBe(1);
    const done = await start("otherMember", begun.import.id, {}, { twice: true });
    expect(done.job?.state).toBe("done");
    if (done.job?.state === "done") {
      expect(done.job.written).toBe(2);
      expect(done.job.skippedExisting).toBe(1);
    }
    expect(
      await count(
        "SELECT COUNT(*) AS n FROM workout_sets WHERE member_id = ? AND import_job_id = ?",
        cast.otherMember.id,
        begun.import.id,
      ),
    ).toBe(2);
    // The member changes a set of the imported workout: undo keeps it.
    const workout = await env.DB.prepare(
      "SELECT id FROM workouts WHERE member_id = ? AND import_job_id = ?",
    )
      .bind(cast.otherMember.id, begun.import.id)
      .first<{ id: string }>();
    const stored = (await (
      await ok(as("otherMember", "GET", `/workouts/${workout?.id}`), 200)
    ).json()) as {
      workout: PutWorkoutRequest["workout"];
      exercises: PutWorkoutRequest["exercises"];
      sets: PutWorkoutRequest["sets"];
    };
    const set = stored.sets[0] as PutWorkoutRequest["sets"][number];
    const {
      setsDone: _s,
      volumeKg: _v,
      durationS: _d,
      ...row
    } = stored.workout as Record<string, unknown>;
    await ok(
      as("otherMember", "PUT", `/workouts/${workout?.id}`, {
        workout: row,
        exercises: [],
        sets: [{ ...set, rev: set.rev + 1, reps: 6 }],
      }),
      200,
    );
    const undone = await undo("otherMember", begun.import.id);
    expect(undone.job?.state).toBe("undone");
    if (undone.job?.state === "undone") expect(undone.job.kept).toBe(2);
    expect(
      await count(
        "SELECT COUNT(*) AS n FROM workouts WHERE id = ? AND deleted_at IS NULL",
        workout?.id,
      ),
    ).toBe(1);
  });

  it("refuses a workout past 400 sets whole", async () => {
    await cancelOpen("otherMember");
    const day = addDays(DAY, -40);
    const rows = Array.from({ length: 401 }, () => [day, "Back Squat", "60", "5"]);
    const begun = await begin(
      "otherMember",
      "workouts",
      file(["date", "exercise", "weight_kg", "reps"], rows),
    );
    expect(begun.import.status).toBe("review");
    expect(begun.review?.counts).toEqual([
      { label: "workouts", rows: 0 },
      { label: "sets", rows: 0 },
    ]);
    expect(begun.review?.bad.count).toBe(401);
    expect(begun.review?.bad.first[0]?.reason).toEqual({ why: "workout" });
    await ok(as("otherMember", "POST", `/imports/${begun.import.id}/cancel`), 200);
  });
});

describe("an activities file", () => {
  it("is imported as typed activities, a pair matched by name, and undone", async () => {
    await cancelOpen("otherMember");
    const pair = newId();
    await ok(
      as("otherMember", "POST", "/shoes", {
        id: pair,
        name: "Blue trainers",
        startedOn: "2026-01-01",
        retiredOn: null,
        startDistanceM: 0,
        targetDistanceM: null,
        usual: null,
      }),
    );
    const day = addDays(DAY, -10);
    const begun = await begin(
      "otherMember",
      "activities",
      file(
        ["Date", "Start time", "Activity type", "Moving time", "Distance", "Calories", "Gear"],
        [
          [day, `${day} 07:15`, "Trail Running", "0:45:30", "8.2", "520", "blue trainers"],
          [day, `${day} 18:00`, "Cycling", "3600", "", "", ""],
        ],
      ),
    );
    expect(begun.import.status).toBe("mapping");
    const review = await map("otherMember", begun.import.id, {
      columns: begun.mapping?.columns.map((c) => c.field) ?? [],
      units: { distance_m: "km", energy_kcal: "kcal" },
    });
    expect(review.import.status).toBe("review");
    const done = await start("otherMember", review.import.id);
    expect(done.job?.state).toBe("done");
    const rows = await env.DB.prepare(
      "SELECT sport, moving_s, distance_m, energy_kcal, energy_source, shoe_id, source FROM activities WHERE member_id = ? AND import_job_id = ? ORDER BY started_at",
    )
      .bind(cast.otherMember.id, review.import.id)
      .all();
    expect(rows.results).toEqual([
      {
        sport: "run",
        moving_s: 2730,
        distance_m: expect.closeTo(8200, 6),
        energy_kcal: 520,
        energy_source: "typed",
        shoe_id: pair,
        source: "typed",
      },
      {
        sport: "ride",
        moving_s: 3600,
        distance_m: null,
        energy_kcal: null,
        energy_source: "estimate",
        shoe_id: null,
        source: "typed",
      },
    ]);
    const undone = await undo("otherMember", review.import.id);
    expect(undone.job?.state).toBe("undone");
    expect(
      await count(
        "SELECT COUNT(*) AS n FROM activities WHERE member_id = ? AND import_job_id = ?",
        cast.otherMember.id,
        review.import.id,
      ),
    ).toBe(0);
  });
});

describe("tracks in the export", () => {
  it("are in it only when ticked, a GPX file an activity, and only the member's", async () => {
    const run = inventedRun(300, `${addDays(DAY, -5)}T06:00:00.000Z`);
    const assetId = await upload("installOwner", gpxOf(run, "Track run"), "activity_file");
    const fileId = newId();
    await ok(
      as("installOwner", "POST", "/activity-files", { id: fileId, assetId, fileName: "run" }),
    );
    await drain();
    const read = (await (
      await ok(as("installOwner", "GET", `/activity-files/${fileId}`), 200)
    ).json()) as {
      file: {
        review: { sport: string; localDate: string; startedAt: string; shoeId: string | null };
      };
    };
    const review = read.file.review;
    await ok(
      as("installOwner", "POST", `/activity-files/${fileId}/save`, {
        sport: review.sport,
        localDate: review.localDate,
        startedAt: review.startedAt,
        name: "Track run",
        shoeId: review.shoeId,
        note: null,
      }),
    );
    const counts = ExportResponse.parse(
      await (await ok(as("installOwner", "GET", "/exports"), 200)).json(),
    );
    expect(counts.tracks).toBe(1);

    const without = await exported("installOwner", false);
    expect([...without.keys()].some((k) => k.startsWith("tracks/"))).toBe(false);
    const withTracks = await exported("installOwner", true);
    const tracks = [...withTracks.keys()].filter((k) => k.startsWith("tracks/"));
    expect(tracks).toEqual([`tracks/${addDays(DAY, -5)}-track-run.gpx`]);
    const gpx = readGpx(withTracks.get(tracks[0] as string) ?? "");
    expect(gpx.ok).toBe(true);
    const built = buildTrack(run, Date.now());
    if (gpx.ok && built.ok) expect(gpx.points).toHaveLength(built.track.t.length);

    // Another member's export holds none of it.
    const theirs = await exported("otherMember", true);
    expect([...theirs.keys()].some((k) => k.startsWith("tracks/"))).toBe(false);
  });
});
