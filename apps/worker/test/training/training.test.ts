import { env } from "cloudflare:workers";
import {
  addDays,
  ErrorBody,
  ExerciseResponse,
  ExerciseSettingsListResponse,
  ExerciseSettingsResponse,
  ExercisesResponse,
  LIMITS,
  newId,
  PlanOnDayResponse,
  type PlanWeek,
  planInForce,
  planWeekIndex,
  type RoutineItem,
  RoutineResponse,
  RoutinesResponse,
  routineOnDay,
  TrainingPlanResponse,
  TrainingPlansResponse,
  WEEKDAYS,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// T3.6's acceptance checks (Phase 3 plan §14): a private exercise is nobody
// else's and a household one is read by all and written by its maker; a
// routine keeps an item whose exercise left the library; the plan in force
// on a day is the latest starting on or before it. With them, the rules of
// feature spec §41, §49 and §50 the server holds. The matrix cases are in
// test/matrix/. The owner and the other member share the household; the
// admin has caps and plans of their own.

let cast: Cast;
const as = (who: MemberActorName, method: string, path: string, body?: unknown) =>
  asMember(cast[who].email, method, `/profiles/me${path}`, body);

const code = async (response: Response) => ErrorBody.parse(await response.json()).error.code;

const exerciseBody = (name: string, visibility: "household" | "private") => ({
  id: newId(),
  name,
  visibility,
  category: "strength",
  equipment: "dumbbell",
  records: "weight_reps",
  primaryMuscles: ["chest"],
  secondaryMuscles: ["triceps"],
  instructions: "Press up.",
});

async function makeExercise(
  who: MemberActorName,
  name: string,
  visibility: "household" | "private",
) {
  const body = exerciseBody(name, visibility);
  const answer = await as(who, "POST", "/exercises", body);
  expect(answer.status, await answer.clone().text()).toBe(201);
  return ExerciseResponse.parse(await answer.json()).exercise;
}

const item = (exerciseRef: string, name: string): RoutineItem => ({
  id: newId(),
  exerciseRef,
  name,
  records: "weight_reps",
  superset: null,
  note: null,
  rule: { kind: "add_when_done" },
  sets: [{ id: newId(), kind: "work", weightKg: 20, reps: 8, durationS: null, distanceM: null }],
});

async function makeRoutine(who: MemberActorName, items: RoutineItem[], name = "Push day") {
  const answer = await as(who, "POST", "/routines", {
    id: newId(),
    name,
    note: null,
    items,
    timer: null,
  });
  expect(answer.status, await answer.clone().text()).toBe(201);
  return RoutineResponse.parse(await answer.json()).routine;
}

async function getRoutine(who: MemberActorName, id: string) {
  const answer = await as(who, "GET", `/routines/${id}`);
  expect(answer.status).toBe(200);
  return RoutineResponse.parse(await answer.json()).routine;
}

async function putRoutine(who: MemberActorName, routine: Awaited<ReturnType<typeof getRoutine>>) {
  return await as(who, "PUT", `/routines/${routine.id}`, {
    version: routine.version,
    name: routine.name,
    note: routine.note,
    items: routine.items,
    timer: routine.timer,
    archived: routine.archived,
  });
}

const week = (days: Partial<PlanWeek> = {}): PlanWeek => ({
  ...(Object.fromEntries(WEEKDAYS.map((day) => [day, null])) as PlanWeek),
  ...days,
});

beforeAll(async () => {
  cast = await seedCast("training");
});

describe("own exercises", () => {
  it("keeps a private exercise from every other member", async () => {
    const secret = await makeExercise("owner", "Owner's secret press", "private");
    for (const who of ["otherMember", "admin", "installOwner"] as const) {
      expect((await as(who, "GET", `/exercises/${secret.id}`)).status).toBe(404);
      const list = ExercisesResponse.parse(await (await as(who, "GET", "/exercises")).json());
      expect(list.exercises.map((exercise) => exercise.id)).not.toContain(secret.id);
    }
    const mine = ExerciseResponse.parse(
      await (await as("owner", "GET", `/exercises/${secret.id}`)).json(),
    );
    expect(mine.exercise).toMatchObject({
      mine: true,
      visibility: "private",
      ref: `own:${secret.id}`,
    });
  });

  it("lets the household read a household exercise, and only its maker change it", async () => {
    const shared = await makeExercise("owner", "Landmine press", "household");
    const read = await as("otherMember", "GET", `/exercises/${shared.id}`);
    expect(read.status).toBe(200);
    const seen = ExerciseResponse.parse(await read.json()).exercise;
    expect(seen.mine).toBe(false);
    expect(JSON.stringify(seen)).not.toContain(cast.owner.id);

    const mineOnly = ExercisesResponse.parse(
      await (await as("otherMember", "GET", "/exercises?whose=household")).json(),
    );
    expect(mineOnly.exercises.map((exercise) => exercise.id)).toContain(shared.id);

    const change = await as("otherMember", "PUT", `/exercises/${shared.id}`, {
      ...exerciseBody("Renamed by someone else", "household"),
      id: undefined,
      version: 1,
      archived: false,
    });
    expect(change.status).toBe(403);
    expect(await code(change)).toBe("not_yours");
    expect((await as("otherMember", "DELETE", `/exercises/${shared.id}`)).status).toBe(204);
    const after = ExerciseResponse.parse(
      await (await as("owner", "GET", `/exercises/${shared.id}`)).json(),
    ).exercise;
    expect(after).toMatchObject({ name: "Landmine press", archived: false, version: 1 });

    const own = await as("owner", "PUT", `/exercises/${shared.id}`, {
      ...exerciseBody("Landmine press, kneeling", "household"),
      id: undefined,
      version: 1,
      archived: false,
    });
    expect(own.status).toBe(200);
    const stale = await as("owner", "PUT", `/exercises/${shared.id}`, {
      ...exerciseBody("Older", "household"),
      id: undefined,
      version: 1,
      archived: false,
    });
    expect(stale.status).toBe(409);
    expect(ExerciseResponse.parse(await stale.json()).exercise.name).toBe(
      "Landmine press, kneeling",
    );
  });

  it("answers a create sent twice with the one made", async () => {
    const body = exerciseBody("Cable fly", "household");
    expect((await as("owner", "POST", "/exercises", body)).status).toBe(201);
    const again = await as("owner", "POST", "/exercises", body);
    expect(again.status).toBe(200);
    expect(ExerciseResponse.parse(await again.json()).exercise.id).toBe(body.id);
    // Another member sending the same ID makes nothing and learns nothing.
    const theirs = await as("otherMember", "POST", "/exercises", body);
    expect(theirs.status).toBe(409);
  });

  it("archives on delete: out of the library, still read by its ID", async () => {
    const leaving = await makeExercise("owner", "Old sled push", "household");
    expect((await as("owner", "DELETE", `/exercises/${leaving.id}`)).status).toBe(204);
    for (const who of ["owner", "otherMember"] as const) {
      const list = ExercisesResponse.parse(await (await as(who, "GET", "/exercises")).json());
      expect(list.exercises.map((exercise) => exercise.id)).not.toContain(leaving.id);
      const one = ExerciseResponse.parse(
        await (await as(who, "GET", `/exercises/${leaving.id}`)).json(),
      );
      expect(one.exercise.archived).toBe(true);
    }
  });

  it("refuses a member's exercise past the cap, archived ones counted", async () => {
    const statements = Array.from({ length: LIMITS.ownExercises }, (_, index) =>
      env.DB.prepare(
        `INSERT INTO exercises (id, member_id, visibility, name, category, equipment, records, primary_muscles, secondary_muscles, instructions, archived, version, created_at, updated_at)
         VALUES (?, ?, 'private', ?, 'strength', 'other', 'reps', '[]', '[]', '', ?, 1, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')`,
      ).bind(newId(), cast.admin.id, `Filler ${index}`, index % 2),
    );
    await env.DB.batch(statements);
    const answer = await as("admin", "POST", "/exercises", exerciseBody("One too many", "private"));
    expect(answer.status).toBe(422);
    expect(await code(answer)).toBe("too_many");
  });
});

describe("a member's settings for an exercise", () => {
  it("saves them whole, by reference, and refuses a stale version", async () => {
    const ref = `catalog:${newId()}`;
    const body = { starred: true, restSeconds: 120, stepKg: 2.5, records: null, note: "Seat at 4" };
    const made = await as("owner", "PUT", `/exercise-settings/${ref}`, { version: null, ...body });
    expect(made.status).toBe(201);
    expect(ExerciseSettingsResponse.parse(await made.json()).settings).toMatchObject({
      exerciseRef: ref,
      ...body,
      version: 1,
    });

    const twice = await as("owner", "PUT", `/exercise-settings/${ref}`, { version: null, ...body });
    expect(twice.status).toBe(409);
    const changed = await as("owner", "PUT", `/exercise-settings/${ref}`, {
      version: 1,
      ...body,
      starred: false,
    });
    expect(changed.status).toBe(200);
    expect(ExerciseSettingsResponse.parse(await changed.json()).settings.version).toBe(2);
    const stale = await as("owner", "PUT", `/exercise-settings/${ref}`, { version: 1, ...body });
    expect(stale.status).toBe(409);

    // Nobody else's settings: the other member has none for it.
    const theirs = ExerciseSettingsListResponse.parse(
      await (await as("otherMember", "GET", "/exercise-settings")).json(),
    );
    expect(theirs.settings.map((settings) => settings.exerciseRef)).not.toContain(ref);

    expect((await as("owner", "DELETE", `/exercise-settings/${ref}`)).status).toBe(204);
    const mine = ExerciseSettingsListResponse.parse(
      await (await as("owner", "GET", "/exercise-settings")).json(),
    );
    expect(mine.settings.map((settings) => settings.exerciseRef)).not.toContain(ref);
  });

  it("takes an exercise the member can read, and answers 404 for one they cannot", async () => {
    const shared = await makeExercise("owner", "Hack squat", "household");
    const secret = await makeExercise("owner", "Owner's hidden curl", "private");
    const body = {
      version: null,
      starred: true,
      restSeconds: null,
      stepKg: null,
      records: null,
      note: null,
    };
    expect((await as("otherMember", "PUT", `/exercise-settings/${shared.ref}`, body)).status).toBe(
      201,
    );
    expect((await as("otherMember", "PUT", `/exercise-settings/${secret.ref}`, body)).status).toBe(
      404,
    );
    expect((await as("otherMember", "PUT", `/exercise-settings/own:${newId()}`, body)).status).toBe(
      404,
    );
    expect((await as("otherMember", "PUT", "/exercise-settings/nothing", body)).status).toBe(404);
  });
});

describe("routines", () => {
  it("are the member's own", async () => {
    const routine = await makeRoutine("owner", [], "Owner's legs");
    expect((await as("otherMember", "GET", `/routines/${routine.id}`)).status).toBe(404);
    const theirs = RoutinesResponse.parse(
      await (await as("otherMember", "GET", "/routines")).json(),
    );
    expect(theirs.routines.map((one) => one.id)).not.toContain(routine.id);
  });

  it("refuses an own exercise the member cannot read, and takes the household's", async () => {
    const secret = await makeExercise("owner", "Owner's private row", "private");
    const shared = await makeExercise("owner", "Seal row", "household");
    const refused = await as("otherMember", "POST", "/routines", {
      id: newId(),
      name: "Theirs",
      note: null,
      items: [item(secret.ref, "Guess")],
      timer: null,
    });
    expect(refused.status).toBe(422);
    expect(await code(refused)).toBe("no_exercise");
    // A household exercise is named as it is called now, whatever was sent.
    const made = await makeRoutine("otherMember", [item(shared.ref, "Whatever")]);
    expect(made.items[0]?.name).toBe("Seal row");
  });

  it("keeps an item whose exercise was archived, made private or retired", async () => {
    const archived = await makeExercise("owner", "Retired fly", "household");
    const hidden = await makeExercise("owner", "Soon private pullover", "household");
    const catalog = `catalog:${newId()}`;
    const routine = await makeRoutine("otherMember", [
      item(archived.ref, "x"),
      item(hidden.ref, "x"),
      item(catalog, "Retired catalog press"),
    ]);

    expect((await as("owner", "DELETE", `/exercises/${archived.id}`)).status).toBe(204);
    const privately = await as("owner", "PUT", `/exercises/${hidden.id}`, {
      ...exerciseBody("Renamed in private", "private"),
      id: undefined,
      version: 1,
      archived: false,
    });
    expect(privately.status).toBe(200);

    const read = await getRoutine("otherMember", routine.id);
    expect(read.items.map((one) => [one.exerciseRef, one.name])).toEqual([
      [archived.ref, "Retired fly"],
      [hidden.ref, "Soon private pullover"],
      [catalog, "Retired catalog press"],
    ]);
    // Saved again as it is, it keeps all three, the private one under its old name.
    const saved = await putRoutine("otherMember", { ...read, name: "Pull day" });
    expect(saved.status, await saved.clone().text()).toBe(200);
    const after = RoutineResponse.parse(await saved.json()).routine;
    expect(after.items.map((one) => one.name)).toEqual([
      "Retired fly",
      "Soon private pullover",
      "Retired catalog press",
    ]);
    // It can be started from: nothing about it is refused. A new routine
    // cannot take up the exercise now private.
    const fresh = await as("otherMember", "POST", "/routines", {
      id: newId(),
      name: "Another",
      note: null,
      items: [item(hidden.ref, "x")],
      timer: null,
    });
    expect(fresh.status).toBe(422);
  });

  it("refuses a stale version, and deletes", async () => {
    const routine = await makeRoutine("owner", [], "Stale");
    expect((await putRoutine("owner", { ...routine, name: "First" })).status).toBe(200);
    const stale = await putRoutine("owner", { ...routine, name: "Second" });
    expect(stale.status).toBe(409);
    expect(RoutineResponse.parse(await stale.json()).routine.name).toBe("First");
    expect((await as("owner", "DELETE", `/routines/${routine.id}`)).status).toBe(204);
    expect((await as("owner", "GET", `/routines/${routine.id}`)).status).toBe(404);
  });

  it("refuses a routine past the cap", async () => {
    const statements = Array.from({ length: LIMITS.routines }, (_, index) =>
      env.DB.prepare(
        `INSERT INTO routines (id, member_id, name, note, items, timer, archived, version, created_at, updated_at)
         VALUES (?, ?, ?, NULL, '[]', NULL, 0, 1, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')`,
      ).bind(newId(), cast.installOwner.id, `Filler ${index}`),
    );
    await env.DB.batch(statements);
    const answer = await as("installOwner", "POST", "/routines", {
      id: newId(),
      name: "One too many",
      note: null,
      items: [],
      timer: null,
    });
    expect(answer.status).toBe(422);
    expect(await code(answer)).toBe("too_many");
  });
});

describe("plans", () => {
  const START = "2026-11-02"; // a Monday

  async function makePlan(
    who: MemberActorName,
    plan: { weeks: PlanWeek[]; startsOn: string; endsOn?: string | null; id?: string },
  ) {
    const answer = await as(who, "POST", "/training-plans", {
      id: plan.id ?? newId(),
      name: "Plan",
      weeks: plan.weeks,
      startsOn: plan.startsOn,
      endsOn: plan.endsOn ?? null,
    });
    expect(answer.status, await answer.clone().text()).toBe(201);
    return TrainingPlanResponse.parse(await answer.json()).plan;
  }

  async function onDay(who: MemberActorName, day: string) {
    const answer = await as(who, "GET", `/training-plans/on/${day}`);
    expect(answer.status).toBe(200);
    return PlanOnDayResponse.parse(await answer.json());
  }

  it("puts in force on each day the latest plan starting on or before it", async () => {
    const a = await makeRoutine("admin", [], "A");
    const b = await makeRoutine("admin", [], "B");
    const first = await makePlan("admin", {
      weeks: [week({ monday: a.id }), week({ wednesday: b.id })],
      startsOn: START,
    });
    const second = await makePlan("admin", {
      weeks: [week({ friday: b.id })],
      startsOn: addDays(START, 21),
      endsOn: addDays(START, 34),
    });
    // Two starting the same day: the higher ID, the later made, wins.
    const sameDayLow = await makePlan("admin", {
      weeks: [week({ tuesday: a.id })],
      startsOn: addDays(START, 42),
    });
    const sameDayHigh = await makePlan("admin", {
      weeks: [week({ thursday: a.id })],
      startsOn: addDays(START, 42),
    });
    const plans = [first, second, sameDayLow, sameDayHigh];

    for (let offset = -3; offset < 60; offset++) {
      const day = addDays(START, offset);
      const answer = await onDay("admin", day);
      const expected = planInForce(plans, day);
      expect(answer.plan?.id ?? null, day).toBe(expected?.id ?? null);
      expect(answer.week, day).toBe(expected ? planWeekIndex(expected, day) : null);
      expect(answer.routineId, day).toBe(routineOnDay(plans, day));
    }
    // By hand: week 2 of the first plan's cycle, then the gap after the second ends.
    expect((await onDay("admin", addDays(START, 9))).routineId).toBe(b.id); // a Wednesday
    expect((await onDay("admin", addDays(START, 14))).routineId).toBe(a.id); // week 1 again
    expect((await onDay("admin", addDays(START, 25))).plan?.id).toBe(second.id);
    expect((await onDay("admin", addDays(START, 36))).plan).toBeNull();
    expect((await onDay("admin", addDays(START, 45))).plan?.id).toBe(sameDayHigh.id);
    expect((await onDay("admin", addDays(START, -1))).plan).toBeNull();

    const listed = TrainingPlansResponse.parse(
      await (await as("admin", "GET", "/training-plans")).json(),
    );
    expect(listed.plans.map((plan) => plan.id)).toEqual([
      sameDayHigh.id,
      sameDayLow.id,
      second.id,
      first.id,
    ]);
  });

  it("names only the member's own routines, and keeps a deleted one as nothing", async () => {
    const theirs = await makeRoutine("otherMember", [], "Not the owner's");
    const refused = await as("owner", "POST", "/training-plans", {
      id: newId(),
      name: "Plan",
      weeks: [week({ monday: theirs.id })],
      startsOn: START,
      endsOn: null,
    });
    expect(refused.status).toBe(422);
    expect(await code(refused)).toBe("no_routine");

    const routine = await makeRoutine("owner", [], "Mondays");
    const plan = await makePlan("owner", {
      weeks: [week({ monday: routine.id })],
      startsOn: START,
    });
    expect((await onDay("owner", START)).routineId).toBe(routine.id);
    expect((await as("owner", "DELETE", `/routines/${routine.id}`)).status).toBe(204);
    const after = await onDay("owner", START);
    expect(after.plan?.id).toBe(plan.id);
    expect(after.routineId).toBeNull();

    // "Stop this plan": saved again with a last day, the deleted routine kept.
    const stopped = await as("owner", "PUT", `/training-plans/${plan.id}`, {
      version: 1,
      name: plan.name,
      weeks: plan.weeks,
      startsOn: plan.startsOn,
      endsOn: addDays(START, 6),
    });
    expect(stopped.status, await stopped.clone().text()).toBe(200);
    expect((await onDay("owner", addDays(START, 7))).plan).toBeNull();
  });

  it("are the member's own", async () => {
    const plan = await makePlan("owner", { weeks: [week()], startsOn: "2027-01-04" });
    expect((await as("otherMember", "GET", `/training-plans/${plan.id}`)).status).toBe(404);
    expect((await onDay("otherMember", "2027-01-05")).plan?.id).not.toBe(plan.id);
    const ends = await as("owner", "POST", "/training-plans", {
      id: newId(),
      name: "Backwards",
      weeks: [week()],
      startsOn: "2027-01-04",
      endsOn: "2027-01-03",
    });
    expect(ends.status).toBe(400);
  });
});
