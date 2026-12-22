import "fake-indexeddb/auto";
import { LIMITS, PutWorkoutRequest } from "@fitnessflare/schema";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DB_NAME, databaseOpener } from "./idb";
import {
  finishWorkout,
  indexedDbWorkoutBackend,
  isWaiting,
  memoryWorkoutBackend,
  pendingBody,
  removeExercise,
  setWorkoutStore,
  useWaitingWorkouts,
  WorkoutStore,
  withAnswer,
  withRevs,
} from "./workoutStore";
import {
  ALEX,
  draftWorkout,
  memoryServer,
  minute,
  must,
  plannedSet,
  ROBIN,
  tick,
} from "./workoutTesting";

/** A fresh database for each test, as a phone that has never opened the app. */
async function freshDatabase() {
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

/** The store on the phone's IndexedDB, opened as the app opens it. */
function phoneStore() {
  const open = databaseOpener(indexedDB);
  return { store: new WorkoutStore(indexedDbWorkoutBackend(open)), open };
}

/** The waiting workouts as a page would draw them for a member. */
function Waiting({ memberId }: { memberId: string }) {
  const records = useWaitingWorkouts(memberId);
  return (
    <p>
      {records.length} waiting {records.map((record) => record.workout.name).join(",")}
    </p>
  );
}

beforeEach(freshDatabase);
afterEach(() => {
  cleanup();
  setWorkoutStore(null);
});

describe("a change raises the rev of what it changed", () => {
  it("raises only the rows whose content changed, and starts new rows at 1", () => {
    const start = withRevs(null, draftWorkout(2));
    expect([start.workout, ...start.exercises, ...start.sets].every((row) => row.rev === 1)).toBe(
      true,
    );
    const ticked = withRevs(start, tick(start, 0, minute(3)));
    expect(ticked.sets[0]?.rev).toBe(2);
    expect(ticked.sets[1]?.rev).toBe(1);
    expect(ticked.workout.rev).toBe(1);
    // The same content again is no change.
    expect(withRevs(ticked, ticked).sets[0]?.rev).toBe(2);
  });

  it("keeps a row the change left out: rows are deleted, never dropped", () => {
    const start = withRevs(null, draftWorkout(2));
    const after = withRevs(start, { ...start, sets: [must(start.sets[0])] });
    expect(after.sets).toHaveLength(2);
  });

  it("trims a name as the server would, so the answer does not read as a change", () => {
    const start = draftWorkout(1);
    const named = withRevs(null, { ...start, workout: { ...start.workout, name: "  Legs  " } });
    expect(named.workout.name).toBe("Legs");
  });

  it("deletes an exercise's sets with it, and finishing deletes the planned sets left", () => {
    const start = withRevs(null, tick(draftWorkout(3), 0, minute(3)));
    const exerciseId = must(start.exercises[0]).id;
    const removed = withRevs(start, removeExercise(start, exerciseId, minute(10)));
    expect(removed.exercises[0]?.deletedAt).toBe(minute(10));
    expect(removed.sets.every((set) => set.deletedAt === minute(10))).toBe(true);
    expect(removed.sets.every((set) => set.rev === 2)).toBe(true);

    const finished = withRevs(start, finishWorkout(start, minute(30)));
    expect(finished.workout.endedAt).toBe(minute(30));
    expect(finished.sets.map((set) => set.deletedAt)).toEqual([null, minute(30), minute(30)]);
    // The done set is kept as it was.
    expect(finished.sets[0]?.rev).toBe(1);
  });
});

describe("the store on the phone", () => {
  it("keeps a workout through a closed app: the database opened again holds it", async () => {
    const first = phoneStore();
    const draft = draftWorkout(3);
    await first.store.start(ALEX, draft);
    await first.store.change(ALEX, draft.workout.id, (d) => tick(d, 0, minute(3)));
    (await first.open()).close();

    const again = phoneStore();
    const [record] = await again.store.list(ALEX);
    expect(record?.id).toBe(draft.workout.id);
    expect(record?.sets[0]?.doneAt).toBe(minute(3));
    expect(record && isWaiting(record)).toBe(true);
  });

  it("lists a member's workouts and never another member's", async () => {
    const { store } = phoneStore();
    const alexs = draftWorkout();
    await store.start(ALEX, alexs);
    expect(await store.list(ROBIN)).toEqual([]);
    expect(store.snapshot(ROBIN)).toEqual([]);
    expect(await store.get(ROBIN, alexs.workout.id)).toBeNull();
    expect(await store.change(ROBIN, alexs.workout.id, (d) => d)).toBeNull();
    expect(await store.waitingCount(ROBIN)).toBe(0);
    // Robin discarding Alex's ID removes nothing of Alex's.
    await store.discard(ROBIN, alexs.workout.id);
    expect(await store.list(ALEX)).toHaveLength(1);
  });

  it("draws nothing of a waiting workout for another member signed in on the same phone", async () => {
    const { store } = phoneStore();
    setWorkoutStore(store);
    await store.start(ALEX, {
      ...draftWorkout(),
      workout: { ...draftWorkout().workout, name: "Alex's legs" },
    });
    render(<Waiting memberId={ROBIN} />);
    await act(async () => {
      await store.list(ROBIN);
    });
    expect(screen.getByText(/0 waiting/)).toBeTruthy();
    expect(screen.queryByText(/Alex's legs/)).toBeNull();
    cleanup();

    render(<Waiting memberId={ALEX} />);
    expect(await screen.findByText(/1 waiting Alex's legs/)).toBeTruthy();
  });

  it("keeps one workout open at a time, and starts nothing new at 20 waiting", async () => {
    const store = new WorkoutStore(memoryWorkoutBackend());
    const first = draftWorkout();
    expect(await store.start(ALEX, first)).toHaveProperty("started");
    const second = await store.start(ALEX, draftWorkout());
    expect(second).toHaveProperty("open");
    // A workout added to an earlier day starts finished, so the open one does not stop it.
    const added = draftWorkout();
    added.workout.endedAt = minute(40);
    expect(await store.start(ALEX, added)).toHaveProperty("started");
    await store.discard(ALEX, added.workout.id);

    // Another member's open workout is not Alex's.
    expect(await store.start(ROBIN, draftWorkout())).toHaveProperty("started");

    await store.change(ALEX, first.workout.id, (d) =>
      finishWorkout(tick(d, 0, minute(3)), minute(9)),
    );
    for (let n = 1; n < LIMITS.waitingWorkouts; n++) {
      const next = draftWorkout(1);
      await store.start(ALEX, next);
      await store.change(ALEX, next.workout.id, (d) =>
        finishWorkout(tick(d, 0, minute(3)), minute(9)),
      );
    }
    expect(await store.waitingCount(ALEX)).toBe(LIMITS.waitingWorkouts);
    expect(await store.start(ALEX, draftWorkout())).toEqual({ tooMany: LIMITS.waitingWorkouts });
  });

  it("never drops a waiting workout by itself; only discard removes one", async () => {
    const store = new WorkoutStore(memoryWorkoutBackend());
    const draft = draftWorkout();
    await store.start(ALEX, draft);
    await store.change(ALEX, draft.workout.id, (d) =>
      finishWorkout(tick(d, 0, minute(3)), minute(9)),
    );
    expect(await store.list(ALEX)).toHaveLength(1);
    await store.discard(ALEX, draft.workout.id);
    expect(await store.list(ALEX)).toHaveLength(0);
  });
});

describe("the server's answer", () => {
  async function sentOnce(sets = 3) {
    const store = new WorkoutStore(memoryWorkoutBackend());
    const server = memoryServer();
    const draft = draftWorkout(sets);
    await store.start(ALEX, draft);
    const record = must(await store.get(ALEX, draft.workout.id));
    const body = must(pendingBody(record));
    await store.answered(ALEX, body, server.put(body));
    return { store, server, id: draft.workout.id };
  }

  it("is a valid write, and marks every row held; an open workout stays on the phone", async () => {
    const { store, id } = await sentOnce();
    const record = must(await store.get(ALEX, id));
    expect(isWaiting(record)).toBe(false);
    expect(pendingBody(record)).toBeNull();
    expect(record.changedElsewhere).toBe(false);
  });

  it("leaves the store once a finished workout is held whole", async () => {
    const { store, server, id } = await sentOnce();
    const record = must(
      await store.change(ALEX, id, (d) => finishWorkout(tick(d, 0, minute(3)), minute(9))),
    );
    const body = must(pendingBody(record));
    expect(PutWorkoutRequest.safeParse(body).success).toBe(true);
    // Only what changed is sent: the workout, the done set and the two planned sets deleted.
    expect(body.exercises).toHaveLength(0);
    expect(body.sets).toHaveLength(3);
    await store.answered(ALEX, body, server.put(body));
    expect(await store.list(ALEX)).toEqual([]);
  });

  it("keeps a change made while the write was on its way, and it still waits", async () => {
    const { store, server, id } = await sentOnce();
    const record = must(await store.change(ALEX, id, (d) => tick(d, 0, minute(3))));
    const body = must(pendingBody(record));
    // The member ticks the next set before the answer comes.
    await store.change(ALEX, id, (d) => tick(d, 1, minute(5)));
    await store.answered(ALEX, body, server.put(body));
    const after = must(await store.get(ALEX, id));
    expect(after.sets[1]?.doneAt).toBe(minute(5));
    expect(pendingBody(after)?.sets.map((set) => set.id)).toEqual([after.sets[1]?.id]);
    expect(after.changedElsewhere).toBe(false);
  });

  it("says once that a set was changed on another device, and shows the server's", async () => {
    const { store, server, id } = await sentOnce();
    const record = must(await store.get(ALEX, id));
    const setId = must(record.sets[2]).id;
    server.changeSet(setId, { reps: 3 });
    const changed = must(await store.change(ALEX, id, (d) => tick(d, 0, minute(3))));
    const body = must(pendingBody(changed));
    await store.answered(ALEX, body, server.put(body));
    const after = must(await store.get(ALEX, id));
    expect(after.sets.find((set) => set.id === setId)?.reps).toBe(3);
    expect(after.changedElsewhere).toBe(true);
    await store.seen(ALEX, id);
    expect((await store.get(ALEX, id))?.changedElsewhere).toBe(false);
  });

  it("keeps the first of two phones' changes to the same set, and the second phone shows it", async () => {
    const { store, server, id } = await sentOnce();
    const setId = must((await store.get(ALEX, id))?.sets[0]).id;
    // The other phone changed the same set from the same start, and arrived first.
    server.changeSet(setId, { reps: 9 });
    const changed = must(
      await store.change(ALEX, id, (d) => ({
        ...d,
        sets: d.sets.map((set) => (set.id === setId ? { ...set, reps: 7 } : set)),
      })),
    );
    const body = must(pendingBody(changed));
    await store.answered(ALEX, body, server.put(body));
    const after = must(await store.get(ALEX, id));
    expect(after.sets.find((set) => set.id === setId)?.reps).toBe(9);
    expect(isWaiting(after)).toBe(false);
    expect(after.changedElsewhere).toBe(true);
  });

  it("asks about a workout deleted elsewhere, and Put it back restores this phone's sets", async () => {
    const { store, server, id } = await sentOnce();
    server.deleteWorkout(id, minute(20));
    const changed = must(await store.change(ALEX, id, (d) => tick(d, 0, minute(3))));
    const body = must(pendingBody(changed));
    await store.answered(ALEX, body, server.put(body));
    const asked = must(await store.get(ALEX, id));
    expect(asked.deletedElsewhere).toBe(true);
    expect(asked.sets[0]?.doneAt).toBe(minute(3));

    await store.putBack(ALEX, id);
    const back = must(await store.get(ALEX, id));
    const again = must(pendingBody(back));
    await store.answered(ALEX, again, server.put(again));
    expect(server.answer(id).workout.deletedAt).toBeNull();
    expect(server.doneSets()).toHaveLength(1);
  });

  it("is the same answer twice to no further effect", async () => {
    const { store, server, id } = await sentOnce();
    const record = must(await store.change(ALEX, id, (d) => tick(d, 0, minute(3))));
    const body = must(pendingBody(record));
    const answer = server.put(body);
    await store.answered(ALEX, body, answer);
    const once = await store.get(ALEX, id);
    await store.answered(ALEX, body, answer);
    expect(await store.get(ALEX, id)).toEqual(once);
  });

  it("an older answer arriving after a newer one changes nothing back", async () => {
    const { store, server, id } = await sentOnce();
    const first = must(
      pendingBody(must(await store.change(ALEX, id, (d) => tick(d, 0, minute(3))))),
    );
    const firstAnswer = server.put(first);
    const second = must(
      pendingBody(
        must(
          await store.change(ALEX, id, (d) => ({
            ...d,
            sets: d.sets.map((set, i) => (i === 0 ? { ...set, reps: 6 } : set)),
          })),
        ),
      ),
    );
    const secondAnswer = server.put(second);
    await store.answered(ALEX, second, secondAnswer);
    await store.answered(ALEX, first, firstAnswer);
    const after = must(await store.get(ALEX, id));
    expect(after.sets[0]?.reps).toBe(6);
    expect(isWaiting(after)).toBe(false);
  });

  it("merges rows another device added", () => {
    const record = {
      ...withRevs(null, draftWorkout(1)),
      key: "k",
      memberId: ALEX,
      id: "x",
      taken: {},
      refused: null,
      changedElsewhere: false,
      deletedElsewhere: false,
      changedAt: minute(0),
    };
    const server = memoryServer();
    const body = must(pendingBody(record));
    server.put(body);
    const added = plannedSet(must(record.exercises[0]).id, 1);
    server.put({ workout: { ...body.workout }, exercises: [], sets: [added] });
    const merged = withAnswer(record, body, server.answer(record.workout.id));
    expect(merged.sets.map((set) => set.id)).toContain(added.id);
    expect(merged.changedElsewhere).toBe(true);
  });
});
