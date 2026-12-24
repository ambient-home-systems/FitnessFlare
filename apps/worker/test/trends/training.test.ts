import { env } from "cloudflare:workers";
import {
  DistanceTrendResponse,
  matchHeader,
  newId,
  type PutWorkoutRequest,
  readCsv,
  readRow,
  StrengthTrendResponse,
  TRAINING_TREND_PATHS,
  TRAINING_TREND_SECTIONS,
  TrainingDaysTrendResponse,
  type TrainingFile,
  type TransferRow,
  TrendsStartResponse,
  type WorkoutExerciseRow,
  type WorkoutSetRow,
  ZonesTrendResponse,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// T3.19's acceptance checks (Phase 3 plan §14): each of Training's four
// sections in Trends gives the sums worked by hand from the workouts and
// activities logged below; deleted rows, an open workout, a planned set, a
// warm-up and the sets of a deleted exercise are in none; each
// `scope.query()` has its matrix case (another member reading the same days
// gets nothing); and each download reads back equal through this app's own
// format, as the importer will read it (T3.26). The owner logs everything;
// the other member logs nothing and must see nothing.

let cast: Cast;
const as = (who: MemberActorName, method: string, path: string, body?: unknown) =>
  asMember(cast[who].email, method, `/profiles/me${path}`, body);

async function ok(response: Response | Promise<Response>, status = 200) {
  const answer = await response;
  expect(answer.status, await answer.clone().text()).toBe(status);
  return answer;
}

async function read<T>(who: MemberActorName, path: string, schema: { parse: (v: unknown) => T }) {
  return schema.parse(await (await ok(as(who, "GET", path))).json());
}

const RANGE = "from=2026-11-01&to=2026-11-30";
const at = (day: string, hhmm: string) => `${day}T${hhmm}:00.000Z`;
const now = () => new Date().toISOString();

/** A catalog exercise, straight into the database as the catalog import leaves one. */
async function catalogExercise(name: string, primary: string[]): Promise<string> {
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO catalog_exercises (id, source, source_id, name, category, equipment, level, records,
       primary_muscles, secondary_muscles, instructions, license, author, source_url, retired, seen_at,
       version, created_at, updated_at)
     VALUES (?, 'free_exercise_db', ?, ?, 'strength', 'barbell', 'beginner', 'weight_reps',
       ?, '["triceps"]', '["Press it."]', 'unlicense', NULL, NULL, 0, ?, 1, ?, ?)`,
  )
    .bind(id, `trends-${id}`, name, JSON.stringify(primary), now(), now(), now())
    .run();
  return `catalog:${id}`;
}

function workout(
  id: string,
  localDate: string,
  over: Partial<PutWorkoutRequest["workout"]> = {},
): PutWorkoutRequest["workout"] {
  return {
    id,
    rev: 1,
    deletedAt: null,
    localDate,
    startedAt: at(localDate, "17:00"),
    endedAt: at(localDate, "18:00"),
    name: "Upper body",
    kind: "strength",
    routineId: null,
    result: null,
    note: null,
    ...over,
  };
}

function move(
  ref: string,
  name: string,
  over: Partial<WorkoutExerciseRow> = {},
): WorkoutExerciseRow {
  return {
    id: newId(),
    rev: 1,
    deletedAt: null,
    sort: 0,
    exerciseRef: ref,
    name,
    records: "weight_reps",
    superset: null,
    note: null,
    ...over,
  };
}

function set(
  exercise: WorkoutExerciseRow,
  day: string,
  sort: number,
  weightKg: number,
  reps: number,
  over: Partial<WorkoutSetRow> = {},
): WorkoutSetRow {
  return {
    id: newId(),
    rev: 1,
    deletedAt: null,
    workoutExerciseId: exercise.id,
    sort,
    kind: "work",
    weightKg,
    reps,
    durationS: null,
    distanceM: null,
    effort: null,
    doneAt: at(day, `17:${String(10 + sort).padStart(2, "0")}`),
    ...over,
  };
}

async function put(body: PutWorkoutRequest, who: MemberActorName = "owner") {
  await ok(as(who, "PUT", `/workouts/${body.workout.id}`, body));
}

async function typedActivity(extra: Record<string, unknown>): Promise<string> {
  const id = newId();
  await ok(
    as("owner", "POST", "/activities", {
      id,
      sport: "run",
      localDate: "2026-11-02",
      startedAt: at("2026-11-02", "07:00"),
      movingS: 1500,
      distanceM: 5000,
      name: null,
      avgHr: null,
      ascentM: null,
      energyKcal: null,
      shoeId: null,
      note: null,
      ...extra,
    }),
    201,
  );
  return id;
}

async function keepZones(id: string, zones: number[], below: number) {
  const kept = {
    zones,
    below,
    bounds: [100, 120, 140, 160, 180],
    day: "2026-11-03",
  };
  await env.DB.prepare("UPDATE activities SET zone_seconds = ? WHERE id = ?")
    .bind(JSON.stringify(kept), id)
    .run();
}

/** A download's rows, read back through this app's own format. */
async function download<F extends TrainingFile>(
  who: MemberActorName,
  path: string,
  file: F,
): Promise<{ rows: TransferRow<F>[]; answer: Response }> {
  const answer = await ok(as(who, "GET", path));
  const [header, ...records] = readCsv(await answer.clone().text());
  const match = matchHeader(file, header ?? []);
  expect(match.ok).toBe(true);
  expect(match.unknown).toEqual([]);
  const rows = records.map((cells) => {
    const result = readRow(match as typeof match & { file: F }, cells);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    return result.row;
  });
  return { rows, answer };
}

let bench: string;
let squat: string;
let run: string;
let ride: string;
let shoeId: string;

beforeAll(async () => {
  cast = await seedCast("training-trends");
  bench = await catalogExercise("Bench press", ["chest"]);
  const own = await ok(
    as("owner", "POST", "/exercises", {
      id: newId(),
      name: "Goblet squat",
      visibility: "private",
      category: "strength",
      equipment: "dumbbell",
      records: "weight_reps",
      primaryMuscles: ["quadriceps", "glutes"],
      secondaryMuscles: ["hamstrings"],
      instructions: "Sit down.",
    }),
    201,
  );
  squat = `own:${((await own.json()) as { exercise: { id: string } }).exercise.id}`;

  // 2 Nov: a finished strength workout. Bench: a warm-up, two work sets and
  // a drop set done, a planned set, and a set deleted. Squat: two work sets.
  const day = "2026-11-02";
  const benchMove = move(bench, "Bench press");
  const squatMove = move(squat, "Goblet squat", { sort: 1, superset: "A", note: "Slow down" });
  await put({
    workout: workout(newId(), day, { note: "Felt strong" }),
    exercises: [benchMove, squatMove],
    sets: [
      set(benchMove, day, 0, 20, 10, { kind: "warmup" }),
      set(benchMove, day, 1, 60, 8, { effort: 7 }),
      set(benchMove, day, 2, 70, 5),
      set(benchMove, day, 3, 50, 10, { kind: "drop" }),
      set(benchMove, day, 4, 90, 1, { doneAt: null }),
      set(benchMove, day, 5, 100, 1, { deletedAt: at(day, "17:30") }),
      set(squatMove, day, 0, 100, 5),
      set(squatMove, day, 1, 100, 5),
    ],
  });
  // 2 Nov, morning: a timer logged, a timed workout with no sets.
  await put({
    workout: workout(newId(), day, {
      name: "Intervals",
      kind: "timed",
      startedAt: at(day, "06:00"),
      endedAt: at(day, "06:20"),
      result: { kind: "rounds", rounds: 8, reps: null },
    }),
    exercises: [],
    sets: [],
  });
  // 1 Nov: a workout deleted after it was logged.
  const gone = newId();
  const goneMove = move(bench, "Bench press");
  const goneBody: PutWorkoutRequest = {
    workout: workout(gone, "2026-11-01"),
    exercises: [goneMove],
    sets: [set(goneMove, "2026-11-01", 0, 200, 1)],
  };
  await put(goneBody);
  await put({
    ...goneBody,
    workout: { ...goneBody.workout, rev: 2, deletedAt: at("2026-11-01", "19:00") },
  });
  // 5 Nov: a workout still open.
  const openMove = move(bench, "Bench press");
  await put({
    workout: workout(newId(), "2026-11-05", { endedAt: null }),
    exercises: [openMove],
    sets: [set(openMove, "2026-11-05", 0, 150, 1)],
  });
  // 9 Nov: bench once, and an exercise deleted with a set that was not.
  const later = "2026-11-09";
  const benchAgain = move(bench, "Bench press (flat)");
  const dropped = move(squat, "Goblet squat", { sort: 1, deletedAt: at(later, "17:40") });
  await put({
    workout: workout(newId(), later, {
      startedAt: at(later, "17:00"),
      endedAt: at(later, "17:45"),
    }),
    exercises: [benchAgain, dropped],
    sets: [set(benchAgain, later, 0, 75, 5), set(dropped, later, 0, 120, 5)],
  });

  // Activities.
  shoeId = newId();
  await ok(
    as("owner", "POST", "/shoes", {
      id: shoeId,
      name: "Blue pair",
      startedOn: "2026-10-01",
      retiredOn: null,
      startDistanceM: 0,
      targetDistanceM: 800_000,
      usual: null,
    }),
    201,
  );
  run = await typedActivity({ avgHr: 150, shoeId, note: "Easy", energyKcal: 410 });
  ride = await typedActivity({
    sport: "ride",
    localDate: "2026-11-03",
    startedAt: at("2026-11-03", "12:00"),
    movingS: 3600,
    distanceM: 20_000,
    name: "Lunch ride",
  });
  const zoned = await typedActivity({
    localDate: "2026-11-03",
    startedAt: at("2026-11-03", "18:00"),
    movingS: 1800,
    distanceM: 6000,
    avgHr: 160,
  });
  await keepZones(zoned, [60, 120, 300, 600, 120], 30);
  await keepZones(ride, [600, 1200, 1200, 300, 0], 300);
  // A walk with no distance: a day trained, and nothing for Distance.
  await typedActivity({
    sport: "walk",
    localDate: "2026-11-04",
    startedAt: at("2026-11-04", "08:00"),
    movingS: 2400,
    distanceM: null,
  });
  // An activity deleted.
  const deleted = await typedActivity({
    localDate: "2026-11-06",
    startedAt: at("2026-11-06", "07:00"),
  });
  await ok(as("owner", "DELETE", `/activities/${deleted}`), 204);
});

describe("training days", () => {
  it("counts each day's finished workouts and activities and their minutes", async () => {
    const { days } = await read(
      "owner",
      `/trends/training-days?${RANGE}`,
      TrainingDaysTrendResponse,
    );
    expect(days).toEqual([
      // 60 min of lifting, 20 of intervals, a 25 min run.
      { date: "2026-11-02", workouts: 2, activities: 1, minutes: 105 },
      // A 60 min ride and a 30 min run.
      { date: "2026-11-03", workouts: 0, activities: 2, minutes: 90 },
      { date: "2026-11-04", workouts: 0, activities: 1, minutes: 40 },
      { date: "2026-11-09", workouts: 1, activities: 0, minutes: 45 },
    ]);
  });

  it("starts All on the first day trained, not on a deleted workout's", async () => {
    expect((await read("owner", "/trends", TrendsStartResponse)).first).toBe("2026-11-02");
  });
});

describe("strength", () => {
  it("gives workouts, work sets, volume and muscles a day, as worked by hand", async () => {
    const body = await read("owner", `/trends/strength?${RANGE}`, StrengthTrendResponse);
    // Bench has four work sets in the range, squat two: bench first, by its latest name.
    expect(body.exercises).toEqual([
      { ref: bench, name: "Bench press (flat)" },
      { ref: squat, name: "Goblet squat" },
    ]);
    expect(body.exercise).toBe(bench);
    expect(body.days).toEqual([
      {
        date: "2026-11-02",
        workouts: 1,
        // 60×8, 70×5 and the drop set 50×10 of bench; 100×5 twice of squat. No warm-up, planned or deleted set.
        workSets: 5,
        volumeKg: 480 + 350 + 500 + 500 + 500,
        muscles: { chest: 3, quadriceps: 2, glutes: 2 },
        // Epley, the default: 70 × (1 + 5/30) beats 60 × (1 + 8/30) = 76 and 50 × (1 + 10/30).
        best: { oneRepKg: 70 * (1 + 5 / 30), heaviestKg: 70 },
      },
      {
        date: "2026-11-09",
        workouts: 1,
        // The deleted exercise's 120×5 counts nowhere.
        workSets: 1,
        volumeKg: 375,
        muscles: { chest: 1 },
        best: { oneRepKg: 75 * (1 + 5 / 30), heaviestKg: 75 },
      },
    ]);
  });

  it("reads the exercise picked, and the first for one not done in the range", async () => {
    const picked = await read(
      "owner",
      `/trends/strength?${RANGE}&exercise=${encodeURIComponent(squat)}`,
      StrengthTrendResponse,
    );
    expect(picked.exercise).toBe(squat);
    expect(picked.days.map((d) => d.best)).toEqual([
      { oneRepKg: 100 * (1 + 5 / 30), heaviestKg: 100 },
      null,
    ]);
    const elsewhere = await read(
      "owner",
      `/trends/strength?${RANGE}&exercise=catalog:${newId()}`,
      StrengthTrendResponse,
    );
    expect(elsewhere.exercise).toBe(bench);
    expect((await as("owner", "GET", `/trends/strength?${RANGE}&exercise=bench`)).status).toBe(400);
  });
});

describe("distance", () => {
  it("opens on running, with each run's distance, time and heart rate", async () => {
    const body = await read("owner", `/trends/distance?${RANGE}`, DistanceTrendResponse);
    expect(body.sports).toEqual(["run", "ride"]);
    expect(body.sport).toBe("run");
    expect(
      body.rows.map(({ date, name, metres, seconds, avgHr }) => [
        date,
        name,
        metres,
        seconds,
        avgHr,
      ]),
    ).toEqual([
      ["2026-11-02", null, 5000, 1500, 150],
      ["2026-11-03", null, 6000, 1800, 160],
    ]);
    expect(body.rows[0]?.id).toBe(run);
  });

  it("reads the sport picked, and running for one with nothing in the range", async () => {
    const rides = await read(
      "owner",
      `/trends/distance?${RANGE}&sport=ride`,
      DistanceTrendResponse,
    );
    expect(rides.rows.map((r) => [r.id, r.name, r.metres])).toEqual([[ride, "Lunch ride", 20_000]]);
    const swims = await read(
      "owner",
      `/trends/distance?${RANGE}&sport=swim`,
      DistanceTrendResponse,
    );
    expect(swims.sport).toBe("run");
    expect((await as("owner", "GET", `/trends/distance?${RANGE}&sport=row`)).status).toBe(400);
  });
});

describe("heart-rate zones", () => {
  it("sums each day's time in zones as each activity kept them", async () => {
    const { days } = await read("owner", `/trends/zones?${RANGE}`, ZonesTrendResponse);
    expect(days).toEqual([
      { date: "2026-11-03", seconds: [660, 1320, 1500, 900, 120], below: 330 },
    ]);
  });
});

describe("the downloads", () => {
  it("download the workouts, which read back equal", async () => {
    const { rows, answer } = await download("owner", `/trends/strength/csv?${RANGE}`, "workouts");
    expect(answer.headers.get("Content-Disposition")).toBe(
      'attachment; filename="fitnessflare-strength-2026-11-01-to-2026-11-30.csv"',
    );
    expect(answer.headers.get("Cache-Control")).toBe("no-store");
    const lifting = {
      date: "2026-11-02",
      workout: "Upper body",
      workoutKind: "strength",
      startedAt: at("2026-11-02", "17:00"),
      workoutSeconds: 3600,
      result: null,
      note: "Felt strong",
    };
    const benchSet = {
      ...lifting,
      exercise: "Bench press",
      exerciseId: bench,
      superset: null,
      exerciseNote: null,
      seconds: null,
      distanceM: null,
    };
    const squatSet = {
      ...lifting,
      exercise: "Goblet squat",
      // The member's own exercise has no `exercises` file to name in a download alone.
      exerciseId: null,
      superset: "A",
      exerciseNote: "Slow down",
      setKind: "work",
      weightKg: 100,
      reps: 5,
      seconds: null,
      distanceM: null,
      effort: null,
    };
    expect(rows).toEqual([
      {
        date: "2026-11-02",
        workout: "Intervals",
        workoutKind: "timed",
        startedAt: at("2026-11-02", "06:00"),
        workoutSeconds: 1200,
        result: { kind: "rounds", rounds: 8, reps: null },
        note: null,
        exercise: null,
        exerciseId: null,
        superset: null,
        exerciseNote: null,
        set: null,
        setKind: null,
        weightKg: null,
        reps: null,
        seconds: null,
        distanceM: null,
        effort: null,
      },
      { ...benchSet, set: 1, setKind: "warmup", weightKg: 20, reps: 10, effort: null },
      { ...benchSet, set: 2, setKind: "work", weightKg: 60, reps: 8, effort: 7 },
      { ...benchSet, set: 3, setKind: "work", weightKg: 70, reps: 5, effort: null },
      { ...benchSet, set: 4, setKind: "drop", weightKg: 50, reps: 10, effort: null },
      { ...squatSet, set: 1 },
      { ...squatSet, set: 2 },
      {
        ...benchSet,
        date: "2026-11-09",
        note: null,
        workoutSeconds: 2700,
        startedAt: at("2026-11-09", "17:00"),
        exercise: "Bench press (flat)",
        set: 1,
        setKind: "work",
        weightKg: 75,
        reps: 5,
        effort: null,
      },
    ]);
    const days = await download("owner", `/trends/training-days/csv?${RANGE}`, "workouts");
    expect(days.rows).toEqual(rows);
    expect(days.answer.headers.get("Content-Disposition")).toContain(
      "fitnessflare-training-days-workouts-2026-11-01-to-2026-11-30.csv",
    );
  });

  it("download the activities, which read back equal", async () => {
    const { rows } = await download("owner", `/trends/distance/csv?${RANGE}`, "activities");
    const typed = {
      ascentM: null,
      descentM: null,
      maxHr: null,
      avgCadence: null,
      avgPower: null,
      // No weight is logged, so no estimate: an activity with no figure has none.
      energyKcal: null,
      energySource: null,
      shoes: null,
      note: null,
      avgHr: null,
      name: null,
    };
    expect(rows).toEqual([
      {
        ...typed,
        date: "2026-11-02",
        startedAt: at("2026-11-02", "07:00"),
        sport: "run",
        movingSeconds: 1500,
        elapsedSeconds: 1500,
        distanceM: 5000,
        avgHr: 150,
        energyKcal: 410,
        energySource: "typed",
        shoes: "Blue pair",
        note: "Easy",
      },
      // The same day in order of ID: the ride was made first.
      {
        ...typed,
        date: "2026-11-03",
        startedAt: at("2026-11-03", "12:00"),
        sport: "ride",
        movingSeconds: 3600,
        elapsedSeconds: 3600,
        distanceM: 20_000,
        name: "Lunch ride",
      },
      {
        ...typed,
        date: "2026-11-03",
        startedAt: at("2026-11-03", "18:00"),
        sport: "run",
        movingSeconds: 1800,
        elapsedSeconds: 1800,
        distanceM: 6000,
        avgHr: 160,
      },
      {
        ...typed,
        date: "2026-11-04",
        startedAt: at("2026-11-04", "08:00"),
        sport: "walk",
        movingSeconds: 2400,
        elapsedSeconds: 2400,
        distanceM: null,
      },
    ]);
    for (const path of [
      `/trends/zones/csv?${RANGE}`,
      `/trends/training-days/csv?${RANGE}&file=activities`,
    ]) {
      expect((await download("owner", path, "activities")).rows).toEqual(rows);
    }
  });
});

describe("a download of many workouts", () => {
  it("reads them a page at a time, in order, each set once", async () => {
    // Sixty days of two sets each: past one page of fifty workouts.
    const days = Array.from({ length: 60 }, (_, i) => {
      const date = new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10);
      return date;
    });
    for (const day of days) {
      const lift = move(bench, "Bench press");
      await put(
        {
          workout: workout(newId(), day),
          exercises: [lift],
          sets: [set(lift, day, 0, 40, 10), set(lift, day, 1, 45, 8)],
        },
        "admin",
      );
    }
    const range = `from=${days[0]}&to=${days[59]}`;
    const { rows } = await download("admin", `/trends/strength/csv?${range}`, "workouts");
    expect(rows).toHaveLength(120);
    expect(rows.map((r) => `${r.date} ${r.set}`)).toEqual(
      days.flatMap((d) => [`${d} 1`, `${d} 2`]),
    );
    const trained = await read(
      "admin",
      `/trends/training-days?${range}`,
      TrainingDaysTrendResponse,
    );
    expect(trained.days).toHaveLength(60);
    expect(trained.days.every((d) => d.workouts === 1 && d.minutes === 60)).toBe(true);
  });
});

describe("the matrix cases of each scope.query()", () => {
  // Every section's sums are a scope.query(); another member reading the same
  // days through their own profile gets none of the owner's rows, in any
  // section or download, even naming the owner's exercise.
  it("gives another member nothing of anyone else's, in any section or download", async () => {
    for (const section of TRAINING_TREND_SECTIONS) {
      const path = TRAINING_TREND_PATHS[section];
      const body = (await (
        await ok(as("otherMember", "GET", `/trends/${path}?${RANGE}`))
      ).json()) as {
        days?: unknown[];
        rows?: unknown[];
      };
      expect(body.days ?? body.rows, section).toEqual([]);
      const csv = await (await ok(as("otherMember", "GET", `/trends/${path}/csv?${RANGE}`))).text();
      expect(readCsv(csv), section).toHaveLength(1);
    }
    const strength = await read(
      "otherMember",
      `/trends/strength?${RANGE}&exercise=${encodeURIComponent(squat)}`,
      StrengthTrendResponse,
    );
    expect(strength).toEqual({ exercises: [], exercise: null, days: [] });
    const distance = await read(
      "otherMember",
      `/trends/distance?${RANGE}&sport=run`,
      DistanceTrendResponse,
    );
    expect(distance).toEqual({ sports: [], sport: null, rows: [] });
    const activities = await (
      await ok(as("otherMember", "GET", `/trends/training-days/csv?${RANGE}&file=activities`))
    ).text();
    expect(readCsv(activities)).toHaveLength(1);
    expect((await read("otherMember", "/trends", TrendsStartResponse)).first).toBeNull();
  });
});
