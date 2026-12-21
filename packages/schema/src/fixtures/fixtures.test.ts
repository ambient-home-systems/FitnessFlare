import { describe, expect, it } from "vitest";
import { Asset } from "../assets";
import { InvitationLookupResponse, Member, MeResponse } from "../members";
import { workoutDuration, workoutSummary } from "../strength";
import {
  CatalogExercise,
  CatalogExerciseSummary,
  OwnExercise,
  PutWorkoutRequest,
  Routine,
  routineOnDay,
  TrainingPlan,
  Workout,
} from "../training";
import { WaterEntry } from "../water";
import {
  alex,
  alexMe,
  alexPhoto,
  alexWater,
  catalogSummaries,
  FIXTURE_DATE,
  FIXTURE_TIME,
  fixtureId,
  fixtureMembers,
  intervalDay,
  jordanInvitation,
  ownExercises,
  routines,
  squatWhole,
  strengthDay,
  twoWeekPlan,
  workout,
  workoutPut,
} from ".";

describe("fixtures", () => {
  it("validate against the schemas", () => {
    for (const member of fixtureMembers) expect(Member.parse(member)).toEqual(member);
    for (const entry of alexWater) expect(WaterEntry.parse(entry)).toEqual(entry);
    expect(MeResponse.parse(alexMe)).toEqual(alexMe);
    expect(Asset.parse(alexPhoto)).toEqual(alexPhoto);
    expect(InvitationLookupResponse.parse(jordanInvitation)).toEqual(jordanInvitation);
  });

  it("use each ID once", () => {
    const ids = [...fixtureMembers, ...alexWater, alexPhoto].map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("make IDs that do not collide across groups", () => {
    expect(fixtureId(1, 2)).not.toBe(fixtureId(2, 1));
  });

  it("invent their people: every address is at example.com", () => {
    for (const member of fixtureMembers) expect(member.email).toMatch(/@example\.com$/);
    expect(jordanInvitation.email).toMatch(/@example\.com$/);
  });

  it("put entries on the fixture day, in Alex's profile and logged by Alex", () => {
    for (const entry of alexWater) {
      expect(entry.localDate).toBe(FIXTURE_DATE);
      expect(entry.profileId).toBe(alex.id);
      expect(entry.createdByMemberId).toBe(alex.id);
    }
    expect(FIXTURE_TIME.startsWith(FIXTURE_DATE)).toBe(true);
  });

  it("show Alex only their own profile: nobody sees another member's data", () => {
    expect(alexMe.profiles).toEqual([{ id: alex.id, displayName: alex.displayName }]);
  });
});

describe("training fixtures (T3.4)", () => {
  it("validate against the schemas", () => {
    for (const row of catalogSummaries) expect(CatalogExerciseSummary.parse(row)).toEqual(row);
    expect(CatalogExercise.parse(squatWhole)).toEqual(squatWhole);
    for (const row of ownExercises) expect(OwnExercise.parse(row)).toEqual(row);
    for (const row of routines) expect(Routine.parse(row)).toEqual(row);
    expect(TrainingPlan.parse(twoWeekPlan)).toEqual(twoWeekPlan);
    expect(PutWorkoutRequest.parse(workoutPut)).toEqual(workoutPut);
    expect(Workout.parse(workout)).toEqual(workout);
  });

  it("use each ID once", () => {
    const ids = [
      ...catalogSummaries.map((row) => row.id),
      ...squatWhole.images.map((row) => row.id),
      ...ownExercises.map((row) => row.id),
      ...routines.flatMap((routine) => [
        routine.id,
        ...routine.items.flatMap((item) => [item.id, ...item.sets.map((set) => set.id)]),
      ]),
      twoWeekPlan.id,
      workoutPut.workout.id,
      ...workoutPut.exercises.map((row) => row.id),
      ...workoutPut.sets.map((row) => row.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("give the workout the summaries the shared arithmetic works out", () => {
    const records = new Map(workoutPut.exercises.map((row) => [row.id, row.records]));
    const summary = workoutSummary(
      workoutPut.sets,
      (set) => records.get(set.workoutExerciseId) ?? "reps",
    );
    expect(summary.setsDone).toBe(workout.workout.setsDone);
    expect(summary.volumeKg).toBeCloseTo(workout.workout.volumeKg, 9);
    expect(workoutDuration(workoutPut.workout.startedAt, workoutPut.workout.endedAt)).toBe(
      workout.workout.durationS,
    );
  });

  it("put the plan's routines on the right days", () => {
    // The fixture day, 2 Nov 2026, is a Monday: week 1. 14 Nov is week 2's Saturday.
    expect(routineOnDay([twoWeekPlan], FIXTURE_DATE)).toBe(strengthDay.id);
    expect(routineOnDay([twoWeekPlan], "2026-11-14")).toBe(intervalDay.id);
    expect(routineOnDay([twoWeekPlan], "2026-11-07")).toBeNull();
  });
});
