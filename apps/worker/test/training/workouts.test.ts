import { env } from "cloudflare:workers";
import {
  bestsOf,
  ErrorBody,
  ExerciseHistoryResponse,
  ExerciseRecordsResponse,
  LastSetsResponse,
  LIMITS,
  newId,
  type PutWorkoutRequest,
  takenRows,
  type WorkoutExerciseRow,
  WorkoutResponse,
  type WorkoutSetRow,
  WorkoutsResponse,
  workoutSummary,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// T3.7's acceptance checks (Phase 3 plan §14 and §7.5, for the Worker): the
// same write twice; writes in every order; a lower `rev` after a higher; a
// write split and sent as two; another member's IDs; a deleted set in no
// list, record or sum; records equal hand-worked ones and move when a set
// is corrected; a workout past its caps refused whole; and the matrix case
// of each `scope.query()` and `scope.derive()`: another member is given
// nothing of anyone else's, and their writes change nothing of it.

let cast: Cast;
const as = (who: MemberActorName, method: string, path: string, body?: unknown) =>
  asMember(cast[who].email, method, `/profiles/me${path}`, body);

const code = async (response: Response) => ErrorBody.parse(await response.json()).error.code;

beforeAll(async () => {
  cast = await seedCast("workouts");
});

/** A day well before the server's own, so nothing is ahead. */
const DAY = "2026-11-02";
const at = (day: string, hhmm: string) => `${day}T${hhmm}:00.000Z`;

const BENCH = `catalog:${newId()}`;
const SQUAT = `catalog:${newId()}`;

function workoutRow(
  id: string,
  over: Partial<PutWorkoutRequest["workout"]> = {},
): PutWorkoutRequest["workout"] {
  const localDate = over.localDate ?? DAY;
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

function exerciseRow(
  id: string,
  ref: string,
  over: Partial<WorkoutExerciseRow> = {},
): WorkoutExerciseRow {
  return {
    id,
    rev: 1,
    deletedAt: null,
    sort: 0,
    exerciseRef: ref,
    name: "Bench press",
    records: "weight_reps",
    superset: null,
    note: null,
    ...over,
  };
}

function setRow(
  exerciseId: string,
  weightKg: number,
  reps: number,
  over: Partial<WorkoutSetRow> = {},
): WorkoutSetRow {
  return {
    id: newId(),
    rev: 1,
    deletedAt: null,
    workoutExerciseId: exerciseId,
    sort: 0,
    kind: "work",
    weightKg,
    reps,
    durationS: null,
    distanceM: null,
    effort: null,
    doneAt: at(DAY, "17:10"),
    ...over,
  };
}

async function put(who: MemberActorName, body: PutWorkoutRequest): Promise<Response> {
  return await as(who, "PUT", `/workouts/${body.workout.id}`, body);
}

async function sent(who: MemberActorName, body: PutWorkoutRequest) {
  const answer = await put(who, body);
  expect(answer.status, await answer.clone().text()).toBe(200);
  return WorkoutResponse.parse(await answer.json());
}

/** A whole workout of one exercise and its sets, sent once. */
async function logged(
  who: MemberActorName,
  ref: string,
  sets: [number, number][],
  over: Partial<PutWorkoutRequest["workout"]> = {},
  records: WorkoutExerciseRow["records"] = "weight_reps",
) {
  const workoutId = newId();
  const exerciseId = newId();
  const body: PutWorkoutRequest = {
    workout: workoutRow(workoutId, over),
    exercises: [exerciseRow(exerciseId, ref, { records })],
    sets: sets.map(([kg, reps], sort) =>
      setRow(exerciseId, kg, reps, {
        sort,
        doneAt: at(over.localDate ?? DAY, `17:${String(10 + sort).padStart(2, "0")}`),
      }),
    ),
  };
  return { body, answer: await sent(who, body) };
}

/** The rows as stored, straight from the database, to see that nothing moved. */
async function stored(workoutId: string) {
  const [w, e, s] = await Promise.all(
    ["workouts", "workout_exercises", "workout_sets"].map((table) =>
      env.DB.prepare(
        `SELECT * FROM ${table} WHERE ${table === "workouts" ? "id" : "workout_id"} = ? ORDER BY id`,
      )
        .bind(workoutId)
        .all(),
    ),
  );
  return { workouts: w?.results, exercises: e?.results, sets: s?.results };
}

const read = async <T>(
  who: MemberActorName,
  path: string,
  schema: { parse: (v: unknown) => T },
): Promise<T> => {
  const answer = await as(who, "GET", path);
  expect(answer.status, await answer.clone().text()).toBe(200);
  return schema.parse(await answer.json());
};

describe("the one write (plan §7.3)", () => {
  it("makes a workout whole, with its summaries worked out as the phone works them out", async () => {
    const { body, answer } = await logged("owner", BENCH, [
      [100, 5],
      [102.5, 5],
      [105, 3],
    ]);
    expect(answer.workout.id).toBe(body.workout.id);
    expect(answer.sets).toHaveLength(3);
    const summary = workoutSummary(body.sets, () => "weight_reps");
    expect(answer.workout.setsDone).toBe(summary.setsDone);
    expect(answer.workout.volumeKg).toBeCloseTo(summary.volumeKg, 9);
    expect(answer.workout.volumeKg).toBeCloseTo(500 + 512.5 + 315, 9);
    expect(answer.workout.durationS).toBe(3600);
    expect([...takenRows(body, answer)].sort()).toEqual(
      [body.workout.id, ...body.exercises.map((r) => r.id), ...body.sets.map((r) => r.id)].sort(),
    );
  });

  it("changes nothing when the same write is sent twice", async () => {
    const { body, answer } = await logged("owner", BENCH, [[90, 8]]);
    const before = await stored(body.workout.id);
    expect(await sent("owner", body)).toEqual(answer);
    expect(await stored(body.workout.id)).toEqual(before);
  });

  it("keeps the highest rev, whatever order the writes arrive in", async () => {
    const orders = [
      [1, 2, 3],
      [1, 3, 2],
      [2, 1, 3],
      [2, 3, 1],
      [3, 1, 2],
      [3, 2, 1],
    ];
    for (const order of orders) {
      const workoutId = newId();
      const exerciseId = newId();
      const setId = newId();
      const write = (rev: number): PutWorkoutRequest => ({
        workout: workoutRow(workoutId, { rev, name: `Rev ${rev}` }),
        exercises: [exerciseRow(exerciseId, BENCH, { rev, note: `Note ${rev}` })],
        sets: [setRow(exerciseId, 100 + rev, 5, { id: setId, rev })],
      });
      let last: Awaited<ReturnType<typeof sent>> | undefined;
      for (const rev of order) last = await sent("owner", write(rev));
      expect(last?.workout.name, order.join()).toBe("Rev 3");
      expect(last?.exercises[0]?.note, order.join()).toBe("Note 3");
      expect(last?.sets[0]?.weightKg, order.join()).toBe(103);
      expect(last?.workout.volumeKg, order.join()).toBe(515);
    }
  });

  it("leaves a row alone when a lower rev arrives after a higher one, and answers the stored row", async () => {
    const { body } = await logged("owner", BENCH, [[80, 10]]);
    const set = body.sets[0] as WorkoutSetRow;
    await sent("owner", { ...body, exercises: [], sets: [{ ...set, rev: 5, reps: 12 }] });
    const before = await stored(body.workout.id);
    const stale = { ...body, exercises: [], sets: [{ ...set, rev: 4, reps: 1 }] };
    const answer = await sent("owner", stale);
    expect(answer.sets[0]?.reps).toBe(12);
    expect(answer.sets[0]?.rev).toBe(5);
    // The phone sees its row as taken: the stored rev is past the one it sent.
    expect(takenRows(stale, answer).has(set.id)).toBe(true);
    expect(await stored(body.workout.id)).toEqual(before);
  });

  it("writes the same workout whether sent whole or split in two", async () => {
    const make = () => {
      const workoutId = newId();
      const exerciseId = newId();
      const sets = [1, 2, 3, 4, 5, 6].map((n) =>
        setRow(exerciseId, 60 + n * 2.5, 10 - n, { sort: n }),
      );
      return { workout: workoutRow(workoutId), exercises: [exerciseRow(exerciseId, SQUAT)], sets };
    };
    const whole = make();
    const split = make();
    const one = await sent("owner", whole);
    await sent("owner", { ...split, sets: split.sets.slice(0, 3) });
    const two = await sent("owner", { ...split, exercises: [], sets: split.sets.slice(3) });
    const strip = (answer: typeof one) => ({
      workout: { ...answer.workout, id: "" },
      exercises: answer.exercises.map((row) => ({ ...row, id: "" })),
      sets: answer.sets.map((row) => ({ ...row, id: "", workoutExerciseId: "" })),
    });
    expect(strip(two)).toEqual(strip(one));
  });

  it("puts a workout deleted on another device back with a higher rev", async () => {
    const { body } = await logged("owner", BENCH, [[70, 5]]);
    const deleted = await sent("owner", {
      workout: { ...body.workout, rev: 2, deletedAt: at(DAY, "19:00") },
      exercises: [],
      sets: [],
    });
    expect(deleted.workout.deletedAt).not.toBeNull();
    // Another phone's change from before the delete: kept deleted.
    const late = await sent("owner", { ...body, workout: { ...body.workout, rev: 2 } });
    expect(late.workout.deletedAt).not.toBeNull();
    const back = await sent("owner", {
      ...body,
      workout: { ...body.workout, rev: 3, deletedAt: null },
    });
    expect(back.workout.deletedAt).toBeNull();
    expect(back.workout.setsDone).toBe(1);
  });

  it("moves the sets' copies when the workout's day or an exercise's reference changes", async () => {
    const ref = `catalog:${newId()}`;
    const moved = `catalog:${newId()}`;
    const { body } = await logged("owner", ref, [[50, 5]]);
    const exercise = body.exercises[0] as WorkoutExerciseRow;
    await sent("owner", {
      workout: { ...body.workout, rev: 2, localDate: "2026-11-01" },
      exercises: [{ ...exercise, rev: 2, exerciseRef: moved }],
      sets: [],
    });
    const history = await read("owner", `/exercise-history/${moved}`, ExerciseHistoryResponse);
    expect(history.workouts.map((w) => w.localDate)).toEqual(["2026-11-01"]);
    expect(
      (await read("owner", `/exercise-history/${ref}`, ExerciseHistoryResponse)).workouts,
    ).toEqual([]);
    const { results } = await env.DB.prepare(
      "SELECT exercise_ref, local_date FROM workout_sets WHERE workout_id = ?",
    )
      .bind(body.workout.id)
      .all();
    expect(results).toEqual([{ exercise_ref: moved, local_date: "2026-11-01" }]);
  });

  it("refuses what will not pass, writing nothing", async () => {
    const id = newId();
    const exerciseId = newId();
    const base: PutWorkoutRequest = {
      workout: workoutRow(id),
      exercises: [exerciseRow(exerciseId, BENCH)],
      sets: [setRow(exerciseId, 100, 5)],
    };
    // A day more than one past the server's.
    const ahead = await put("owner", {
      ...base,
      workout: workoutRow(id, { localDate: "2027-06-01" }),
    });
    expect([ahead.status, await code(ahead)]).toEqual([422, "ahead"]);
    // The address's ID is not the body's.
    const wrong = await as("owner", "PUT", `/workouts/${newId()}`, base);
    expect([wrong.status, await code(wrong)]).toEqual([422, "wrong_id"]);
    // A set naming an exercise in neither the body nor the workout.
    const orphan = await put("owner", { ...base, sets: [setRow(newId(), 100, 5)] });
    expect([orphan.status, await code(orphan)]).toEqual([422, "no_exercise"]);
    expect(await stored(id)).toEqual({ workouts: [], exercises: [], sets: [] });

    // A set checked against the exercise the server holds: reps only, no weight.
    await sent("owner", {
      ...base,
      exercises: [exerciseRow(exerciseId, BENCH, { records: "reps" })],
      sets: [setRow(exerciseId, 0, 10, { weightKg: null })],
    });
    const before = await stored(id);
    const extra = await put("owner", {
      ...base,
      exercises: [],
      sets: [setRow(exerciseId, 100, 5)],
    });
    expect([extra.status, await code(extra)]).toEqual([422, "set_problem"]);
    expect(await stored(id)).toEqual(before);
  });

  it("refuses a workout past its caps whole, deleted rows counted", async () => {
    // More than the body may hold: refused by the shared schema.
    const many = await put("owner", {
      workout: workoutRow(newId()),
      exercises: Array.from({ length: LIMITS.workoutExercises + 1 }, (_, sort) =>
        exerciseRow(newId(), BENCH, { sort }),
      ),
      sets: [],
    });
    expect(many.status).toBe(400);

    // Within the body's cap, but past the workout's with what is stored.
    const id = newId();
    const exerciseId = newId();
    const full = Array.from({ length: LIMITS.workoutSets }, (_, sort) =>
      setRow(exerciseId, 20, 10, { sort, deletedAt: sort === 0 ? at(DAY, "17:30") : null }),
    );
    await sent("owner", {
      workout: workoutRow(id),
      exercises: [exerciseRow(exerciseId, BENCH)],
      sets: full,
    });
    const before = await stored(id);
    const more = await put("owner", {
      workout: workoutRow(id, { rev: 2, name: "Renamed" }),
      exercises: [],
      sets: [setRow(exerciseId, 20, 10)],
    });
    expect([more.status, await code(more)]).toEqual([422, "too_many"]);
    expect(await stored(id)).toEqual(before);
  });
});

describe("another member's IDs (plan §7.3)", () => {
  it("are never replaced or answered: 409, as an ID the caller used under another workout", async () => {
    const { body } = await logged("owner", BENCH, [[100, 5]]);
    const before = await stored(body.workout.id);
    const exercise = body.exercises[0] as WorkoutExerciseRow;
    const set = body.sets[0] as WorkoutSetRow;

    // The caller's own rows, in another workout of theirs.
    const mine = await logged("otherMember", BENCH, [[40, 5]]);
    const myExercise = mine.body.exercises[0] as WorkoutExerciseRow;
    const mySet = mine.body.sets[0] as WorkoutSetRow;

    const tries = (exerciseId: string, setId: string, workoutId = newId()) => {
      const newExercise = newId();
      return [
        // The workout's own ID.
        { workout: workoutRow(workoutId, { rev: 99 }), exercises: [], sets: [] },
        // An exercise's, in a new workout of the caller's.
        {
          workout: workoutRow(newId()),
          exercises: [exerciseRow(exerciseId, BENCH, { rev: 99 })],
          sets: [],
        },
        // A set's.
        {
          workout: workoutRow(newId()),
          exercises: [exerciseRow(newExercise, BENCH)],
          sets: [setRow(newExercise, 1, 1, { id: setId, rev: 99 })],
        },
      ] satisfies PutWorkoutRequest[];
    };
    const theirs = tries(exercise.id, set.id, body.workout.id);
    const own = tries(myExercise.id, mySet.id);
    for (const [index, attempt] of theirs.entries()) {
      const answer = await put("otherMember", attempt);
      const text = await answer.text();
      expect([answer.status, text]).toEqual([
        409,
        JSON.stringify({ error: { code: "id_taken", message: "That ID is already in use" } }),
      ]);
      // Exercise and set IDs the caller used in another workout answer the same.
      if (index > 0) {
        const mineAnswer = await put("otherMember", own[index] as PutWorkoutRequest);
        expect([mineAnswer.status, await mineAnswer.text()]).toEqual([409, text]);
      }
      // Nothing of the attempt was written either.
      expect((await stored(attempt.workout.id)).workouts?.length ?? 0).toBe(
        attempt.workout.id === body.workout.id ? 1 : 0,
      );
    }
    expect(await stored(body.workout.id)).toEqual(before);
  });

  it("read as IDs that do not exist", async () => {
    const { body } = await logged("owner", BENCH, [[100, 5]]);
    const theirs = await as("otherMember", "GET", `/workouts/${body.workout.id}`);
    const nobodys = await as("otherMember", "GET", `/workouts/${newId()}`);
    expect([theirs.status, await theirs.text()]).toEqual([nobodys.status, await nobodys.text()]);
    expect(theirs.status).toBe(404);
  });
});

describe("what is deleted (plan §7.3)", () => {
  it("is in no list, history, record or sum", async () => {
    const ref = `catalog:${newId()}`;
    const { body } = await logged("owner", ref, [
      [100, 5],
      [140, 1],
    ]);
    const heavy = body.sets[1] as WorkoutSetRow;
    const answer = await sent("owner", {
      ...body,
      exercises: [],
      sets: [{ ...heavy, rev: 2, deletedAt: at(DAY, "17:40") }],
    });
    // Answered, so the phone can mark it taken; in the sum, no.
    expect(answer.sets.find((s) => s.id === heavy.id)?.deletedAt).not.toBeNull();
    expect([answer.workout.setsDone, answer.workout.volumeKg]).toEqual([1, 500]);

    const day = await read("owner", `/workouts?from=${DAY}&to=${DAY}`, WorkoutsResponse);
    const listed = day.workouts.find((w) => w.workout.id === body.workout.id);
    expect(listed?.sets.map((s) => s.id)).toEqual([body.sets[0]?.id]);
    const history = await read("owner", `/exercise-history/${ref}`, ExerciseHistoryResponse);
    expect(history.workouts[0]?.sets.map((s) => s.id)).toEqual([body.sets[0]?.id]);
    const records = await read(
      "owner",
      `/exercise-history/${ref}/records`,
      ExerciseRecordsResponse,
    );
    expect(records.bests.heaviestKg).toBe(100);

    // A deleted exercise's sets count nowhere either, though not deleted themselves.
    const exercise = body.exercises[0] as WorkoutExerciseRow;
    const gone = await sent("owner", {
      workout: body.workout,
      exercises: [{ ...exercise, rev: 2, deletedAt: at(DAY, "17:45") }],
      sets: [],
    });
    expect([gone.workout.setsDone, gone.workout.volumeKg]).toEqual([0, 0]);
    expect(
      (await read("owner", `/exercise-history/${ref}/records`, ExerciseRecordsResponse)).records,
    ).toBeNull();

    // A deleted workout: none of its sets, anywhere.
    const other = await logged("owner", ref, [[90, 5]]);
    await sent("owner", {
      workout: { ...other.body.workout, rev: 2, deletedAt: at(DAY, "19:00") },
      exercises: [],
      sets: [],
    });
    const after = await read("owner", `/workouts?from=${DAY}&to=${DAY}`, WorkoutsResponse);
    expect(after.workouts.map((w) => w.workout.id)).not.toContain(other.body.workout.id);
    expect(
      (await read("owner", `/exercise-history/${ref}`, ExerciseHistoryResponse)).workouts,
    ).toEqual([]);
    const last = await read("owner", `/exercise-history?refs=${ref}`, LastSetsResponse);
    expect(last.exercises[0]?.workouts).toEqual([]);
  });
});

describe("records (feature spec §47)", () => {
  it("equal hand-worked ones, and move when a set is corrected or removed", async () => {
    const ref = `catalog:${newId()}`;
    // Workout 1: 100 × 5 and 110 × 3. Workout 2: 105 × 5 and 100 × 8.
    const first = await logged(
      "owner",
      ref,
      [
        [100, 5],
        [110, 3],
      ],
      { localDate: "2026-11-03" },
    );
    const second = await logged(
      "owner",
      ref,
      [
        [105, 5],
        [100, 8],
      ],
      { localDate: "2026-11-05" },
    );
    const w1 = first.body.workout.id;
    const w2 = second.body.workout.id;
    const path = `/exercise-history/${ref}/records`;

    let records = await read("owner", path, ExerciseRecordsResponse);
    expect(records.records).toBe("weight_reps");
    expect(records.formula).toBe("epley");
    // Epley: 100 × (1 + 5/30) = 116.67; 110 × 1.1 = 121; 105 × (1 + 5/30) = 122.5; 100 × (1 + 8/30) = 126.67.
    expect(records.bests.heaviestKg).toBe(110);
    expect(records.madeIn.heaviestKg?.workoutId).toBe(w1);
    expect(records.bests.oneRepKg).toBeCloseTo(126.6667, 3);
    expect(records.madeIn.oneRepKg?.workoutId).toBe(w2);
    expect(records.bests.repsAtWeight).toEqual([
      { weightKg: 100, reps: 8 },
      { weightKg: 105, reps: 5 },
      { weightKg: 110, reps: 3 },
    ]);
    expect(records.madeIn.repsAtWeight.map((p) => p.workoutId)).toEqual([w2, w2, w1]);
    // Volume: 500 + 330 = 830; 525 + 800 = 1,325.
    expect(records.bests.workoutVolumeKg).toBe(1325);
    expect(records.madeIn.workoutVolumeKg).toEqual({ workoutId: w2, localDate: "2026-11-05" });

    // 100 × 8 was 100 × 6: 105 × 5 is now the best estimate, 122.5.
    const eight = second.body.sets[1] as WorkoutSetRow;
    await sent("owner", { ...second.body, exercises: [], sets: [{ ...eight, rev: 2, reps: 6 }] });
    records = await read("owner", path, ExerciseRecordsResponse);
    expect(records.bests.oneRepKg).toBeCloseTo(122.5, 9);
    expect(records.bests.repsAtWeight[0]).toEqual({ weightKg: 100, reps: 6 });
    expect(records.bests.workoutVolumeKg).toBe(1125);

    // 105 × 5 removed: 110 × 3 is the best estimate, 121, and workout 1 the most volume.
    const five = second.body.sets[0] as WorkoutSetRow;
    await sent("owner", {
      ...second.body,
      exercises: [],
      sets: [{ ...five, rev: 2, deletedAt: at("2026-11-05", "18:30") }],
    });
    records = await read("owner", path, ExerciseRecordsResponse);
    expect(records.bests.oneRepKg).toBeCloseTo(121, 9);
    expect(records.madeIn.oneRepKg?.workoutId).toBe(w1);
    expect(records.bests.workoutVolumeKg).toBe(830);
    expect(records.madeIn.workoutVolumeKg?.workoutId).toBe(w1);
  });

  it("follow the member's formula, and count no warm-up and nothing planned", async () => {
    const ref = `catalog:${newId()}`;
    const workoutId = newId();
    const exerciseId = newId();
    await sent("admin", {
      workout: workoutRow(workoutId),
      exercises: [exerciseRow(exerciseId, ref)],
      sets: [
        setRow(exerciseId, 150, 5, { kind: "warmup" }),
        setRow(exerciseId, 160, 5, { doneAt: null }),
        setRow(exerciseId, 100, 10),
      ],
    });
    const settings = await (await as("admin", "GET", "/settings")).json();
    const current = settings as { settings: Record<string, unknown>; version: number };
    const saved = await as("admin", "PUT", "/settings", {
      version: current.version,
      settings: {
        ...current.settings,
        training: {
          weightUnit: "kg",
          barKg: 20,
          plateUnit: "kg",
          plates: [{ kg: 20, pairs: null }],
          restSeconds: 120,
          restAfterSet: true,
          oneRepFormula: "brzycki",
          effort: false,
          keepAwake: true,
          sound: true,
          showOnToday: true,
        },
      },
    });
    expect(saved.status, await saved.clone().text()).toBeLessThan(300);
    const records = await read(
      "admin",
      `/exercise-history/${ref}/records`,
      ExerciseRecordsResponse,
    );
    expect(records.formula).toBe("brzycki");
    expect(records.bests.heaviestKg).toBe(100);
    // Brzycki: 100 × 36 / (37 − 10) = 133.33.
    expect(records.bests.oneRepKg).toBeCloseTo(133.3333, 3);
  });
});

describe("history and the last workouts", () => {
  it("page an exercise's history, the latest first", async () => {
    const ref = `catalog:${newId()}`;
    const days = Array.from({ length: LIMITS.historyWorkouts + 2 }, (_, n) => {
      const date = new Date(Date.UTC(2026, 9, 1 + n)).toISOString().slice(0, 10);
      return date;
    });
    for (const day of days) await logged("owner", ref, [[40, 10]], { localDate: day });
    const first = await read("owner", `/exercise-history/${ref}`, ExerciseHistoryResponse);
    expect(first.workouts).toHaveLength(LIMITS.historyWorkouts);
    expect(first.workouts[0]?.localDate).toBe(days.at(-1));
    expect(first.next).not.toBeNull();
    const second = await read(
      "owner",
      `/exercise-history/${ref}?before=${first.next}`,
      ExerciseHistoryResponse,
    );
    expect(second.workouts.map((w) => w.localDate)).toEqual([days[1], days[0]]);
    expect(second.next).toBeNull();
  });

  it("give each exercise of a workout its last finished workouts and its bests", async () => {
    const ref = `catalog:${newId()}`;
    const never = `catalog:${newId()}`;
    for (let n = 0; n < LIMITS.lastWorkouts + 2; n += 1) {
      const day = `2026-11-${String(10 + n).padStart(2, "0")}`;
      await logged("owner", ref, [[60 + n, 5]], { localDate: day });
    }
    // Open, not finished: not its own last time, and not in the bests.
    await logged("owner", ref, [[200, 5]], { localDate: "2026-11-25", endedAt: null });
    const last = await read("owner", `/exercise-history?refs=${ref},${never}`, LastSetsResponse);
    const [mine, none] = last.exercises;
    expect(mine?.workouts).toHaveLength(LIMITS.lastWorkouts);
    expect(mine?.workouts[0]?.sets[0]?.weightKg).toBe(60 + LIMITS.lastWorkouts + 1);
    expect(mine?.bests.heaviestKg).toBe(60 + LIMITS.lastWorkouts + 1);
    expect(none).toEqual({
      ref: never,
      records: null,
      workouts: [],
      bests: bestsOf([], "weight_reps", "epley"),
    });
  });

  it("list a range of days, refusing one longer than a month", async () => {
    const { body } = await logged("owner", BENCH, [[100, 5]], { localDate: "2026-11-20" });
    const list = await read("owner", "/workouts?from=2026-11-20&to=2026-11-20", WorkoutsResponse);
    expect(list.workouts.map((w) => w.workout.id)).toContain(body.workout.id);
    const long = await as("owner", "GET", "/workouts?from=2026-10-01&to=2026-11-01");
    expect(long.status).toBe(400);
  });
});

describe("the matrix case of each scope.query() and scope.derive()", () => {
  it("gives another member nothing of anyone else's, by any reference", async () => {
    // The owner's private exercise, and a catalog one both have done.
    const exercise = await as("owner", "POST", "/exercises", {
      id: newId(),
      name: "Owner's curl",
      visibility: "private",
      category: "strength",
      equipment: "dumbbell",
      records: "weight_reps",
      primaryMuscles: ["biceps"],
      secondaryMuscles: [],
      instructions: "",
    });
    const ownRef = `own:${((await exercise.json()) as { exercise: { id: string } }).exercise.id}`;
    const shared = `catalog:${newId()}`;
    const owners = await logged("owner", ownRef, [[30, 10]], { localDate: "2026-11-21" });
    await logged("owner", shared, [[200, 1]], { localDate: "2026-11-21" });
    await logged("otherMember", shared, [[50, 5]], { localDate: "2026-11-21" });

    for (const ref of [ownRef, shared]) {
      const history = await read(
        "otherMember",
        `/exercise-history/${ref}`,
        ExerciseHistoryResponse,
      );
      const records = await read(
        "otherMember",
        `/exercise-history/${ref}/records`,
        ExerciseRecordsResponse,
      );
      const last = await read("otherMember", `/exercise-history?refs=${ref}`, LastSetsResponse);
      const text = JSON.stringify([history, records, last]);
      expect(text).not.toContain(owners.body.workout.id);
      expect(text).not.toContain("200");
    }
    const theirs = await read(
      "otherMember",
      `/exercise-history/${shared}/records`,
      ExerciseRecordsResponse,
    );
    expect(theirs.bests.heaviestKg).toBe(50);
    expect(
      (await read("otherMember", `/exercise-history/${ownRef}`, ExerciseHistoryResponse)).workouts,
    ).toEqual([]);
    const day = await read(
      "otherMember",
      "/workouts?from=2026-11-21&to=2026-11-21",
      WorkoutsResponse,
    );
    expect(day.workouts.every((w) => w.exercises.every((e) => e.exerciseRef === shared))).toBe(
      true,
    );
    expect(JSON.stringify(day)).not.toContain(owners.body.workout.id);
  });

  it("keeps each member's summaries to their own sets", async () => {
    const { body, answer } = await logged("owner", BENCH, [[100, 5]], { localDate: "2026-11-22" });
    // The other member's write naming the owner's exercise is refused, and
    // the owner's summary is as it was.
    const theirs = await put("otherMember", {
      workout: workoutRow(newId(), { localDate: "2026-11-22" }),
      exercises: [],
      sets: [setRow((body.exercises[0] as WorkoutExerciseRow).id, 500, 10)],
    });
    expect(theirs.status).toBe(422);
    const again = await read("owner", `/workouts/${body.workout.id}`, WorkoutResponse);
    expect(again.workout).toEqual(answer.workout);
  });
});
