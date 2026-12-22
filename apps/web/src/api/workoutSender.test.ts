import "fake-indexeddb/auto";
import type { PutWorkoutRequest, Workout } from "@fitnessflare/schema";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, SignedOutError, UnreachableError } from "./client";
import { isSignedOut, markSignedIn, markSignedOut } from "./session";
import {
  createSender,
  RETRY_MS,
  refusalOf,
  sendBeforeSignOut,
  startSending,
  syncStateOf,
} from "./workoutSender";
import { isWaiting, memoryWorkoutBackend, setWorkoutStore, WorkoutStore } from "./workoutStore";
import { ALEX, draftWorkout, memoryServer, minute, must, ROBIN, tick } from "./workoutTesting";

afterEach(() => {
  markSignedIn();
  setWorkoutStore(null);
  vi.useRealTimers();
});

type Put = (memberId: string, body: PutWorkoutRequest) => Promise<Workout>;

/** A store, a server, and a sender between them whose writes go through `faults` first. */
function setUp(
  faults: (
    body: PutWorkoutRequest,
    server: ReturnType<typeof memoryServer>,
  ) => Promise<Workout> | null = () => null,
) {
  const store = new WorkoutStore(memoryWorkoutBackend());
  const server = memoryServer();
  const put: Put = async (_memberId, body) => {
    const faulted = faults(body, server);
    if (faulted) return faulted;
    return server.put(body);
  };
  const sender = createSender({ store, memberId: ALEX, put });
  return { store, server, sender };
}

/** A whole workout logged on the phone: started, three sets ticked, finished. */
async function logWhole(store: WorkoutStore, sets = 3) {
  const draft = draftWorkout(sets);
  await store.start(ALEX, draft);
  for (let i = 0; i < sets; i++) {
    await store.change(ALEX, draft.workout.id, (d) => tick(d, i, minute(3 + i)));
  }
  await store.change(ALEX, draft.workout.id, (d) => ({
    ...d,
    workout: { ...d.workout, endedAt: minute(30) },
  }));
  return draft.workout.id;
}

describe("sending against a server that misbehaves (the plan's §7.5)", () => {
  it("sends a whole workout logged with no connection once, and each set once", async () => {
    let online = false;
    const { store, server, sender } = setUp(() =>
      online ? null : Promise.reject(new UnreachableError(new TypeError("Failed to fetch"))),
    );
    const id = await logWhole(store);
    await sender.send();
    expect(server.doneSets()).toHaveLength(0);
    expect(await store.waitingCount(ALEX)).toBe(1);

    online = true;
    await sender.send();
    expect(server.doneSets()).toHaveLength(3);
    expect(server.answer(id).workout.endedAt).toBe(minute(30));
    // Held whole and finished: it leaves the phone's store.
    expect(await store.list(ALEX)).toEqual([]);
  });

  it("tries again after the server fails, and nothing is doubled", async () => {
    let failures = 2;
    const { store, server, sender } = setUp(() => {
      if (failures-- > 0) {
        return Promise.reject(new ApiError(503, "unavailable", "Down", [], null));
      }
      return null;
    });
    await logWhole(store);
    await sender.send();
    await sender.send();
    expect(await store.waitingCount(ALEX)).toBe(1);
    expect((await store.list(ALEX))[0]?.refused).toBeNull();
    await sender.send();
    expect(server.doneSets()).toHaveLength(3);
    expect(await store.waitingCount(ALEX)).toBe(0);
  });

  it("loses the answer: the server took it, the phone sends it again, and each set is still one row", async () => {
    let lose = true;
    const { store, server, sender } = setUp((body, srv) => {
      if (!lose) return null;
      lose = false;
      srv.put(body);
      return Promise.reject(new UnreachableError(new TypeError("The connection was lost")));
    });
    await logWhole(store);
    await sender.send();
    expect(server.doneSets()).toHaveLength(3);
    expect(await store.waitingCount(ALEX)).toBe(1);
    await sender.send();
    expect(server.allSets()).toHaveLength(3);
    expect(await store.waitingCount(ALEX)).toBe(0);
  });

  it("answers late: a set ticked while the write was on its way is sent after it", async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let first = true;
    const { store, server, sender } = setUp((body, srv) => {
      if (!first) return null;
      first = false;
      const answer = srv.put(body);
      return held.then(() => answer);
    });
    const draft = draftWorkout(3);
    await store.start(ALEX, draft);
    await store.change(ALEX, draft.workout.id, (d) => tick(d, 0, minute(3)));
    const sending = sender.send();
    await vi.waitFor(() => expect(server.writes).toBe(1));
    // Ticked while the first write waits for its answer.
    await store.change(ALEX, draft.workout.id, (d) => tick(d, 1, minute(5)));
    void sender.send();
    release();
    await sending;
    expect(
      server
        .doneSets()
        .map((set) => set.doneAt)
        .sort(),
    ).toEqual([minute(3), minute(5)]);
    expect(await store.waitingCount(ALEX)).toBe(0);
  });

  it("answers twice: the same answer applied again changes nothing", async () => {
    const answers: Workout[] = [];
    const { store, server } = setUp();
    const sender = createSender({
      store,
      memberId: ALEX,
      put: async (_m, body) => {
        const answer = server.put(body);
        answers.push(answer);
        return answer;
      },
    });
    const id = await logWhole(store, 2);
    // Still open on the phone so that it stays in the store to be compared.
    await store.change(ALEX, id, (d) => ({ ...d, workout: { ...d.workout, endedAt: null } }));
    await sender.send();
    const once = must(await store.get(ALEX, id));
    const last = must(answers.at(-1));
    await store.answered(ALEX, { workout: once.workout, exercises: [], sets: [] }, last);
    expect(await store.get(ALEX, id)).toEqual(once);
    expect(server.allSets()).toHaveLength(2);
  });

  it("writes split and sent in every order leave the server with the newest of each set", async () => {
    const { store, server } = setUp();
    const draft = draftWorkout(3);
    await store.start(ALEX, draft);
    const bodies: PutWorkoutRequest[] = [];
    const take = async () => {
      const record = must(await store.get(ALEX, draft.workout.id));
      const { pendingBody } = await import("./workoutStore");
      bodies.push(structuredClone(must(pendingBody(record))));
    };
    await take();
    await store.change(ALEX, draft.workout.id, (d) => tick(d, 0, minute(3)));
    await take();
    await store.change(ALEX, draft.workout.id, (d) => tick(d, 1, minute(4)));
    await take();
    await store.change(ALEX, draft.workout.id, (d) => ({
      ...d,
      sets: d.sets.map((set, i) => (i === 0 ? { ...set, reps: 4 } : set)),
    }));
    await take();
    // Every order of the four writes.
    const orders = (items: number[]): number[][] =>
      items.length <= 1
        ? [items]
        : items.flatMap((item, i) =>
            orders([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]),
          );
    for (const order of orders([0, 1, 2, 3])) {
      const fresh = memoryServer();
      for (const index of order) fresh.put(must(bodies[index]));
      const sets = fresh.answer(draft.workout.id).sets;
      expect(sets).toHaveLength(3);
      expect(sets.find((set) => set.sort === 0)).toMatchObject({ reps: 4, doneAt: minute(3) });
      expect(sets.find((set) => set.sort === 1)?.doneAt).toBe(minute(4));
      expect(sets.find((set) => set.sort === 2)?.doneAt).toBeNull();
    }
    expect(server.writes).toBe(0);
  });
});

describe("what stops a send", () => {
  it("an ended session: the workout says sign in again, and is sent once signed in", async () => {
    let session = false;
    const { store, server, sender } = setUp(() => {
      if (session) return null;
      markSignedOut();
      return Promise.reject(new SignedOutError());
    });
    const id = await logWhole(store);
    await sender.send();
    expect(isSignedOut()).toBe(true);
    const record = must(await store.get(ALEX, id));
    expect(syncStateOf(record, false, isSignedOut())).toEqual({ kind: "signIn" });
    // While signed out, nothing is tried.
    const before = server.writes;
    await sender.send();
    expect(server.writes).toBe(before);

    session = true;
    markSignedIn();
    await sender.send();
    expect(server.doneSets()).toHaveLength(3);
  });

  it("a refusal that will not pass: kept with its reason, not sent again until changed", async () => {
    let refuse = true;
    let tries = 0;
    const { store, server, sender } = setUp(() => {
      tries++;
      return refuse
        ? Promise.reject(new ApiError(422, "ahead", "Nothing is logged for a day ahead", [], null))
        : null;
    });
    const id = await logWhole(store);
    await sender.send();
    await sender.send();
    expect(tries).toBe(1);
    const record = must(await store.get(ALEX, id));
    expect(syncStateOf(record, false, false)).toEqual({ kind: "refused", reason: "bad_day" });

    // The member changes the day: it is sent again.
    refuse = false;
    await store.change(ALEX, id, (d) => ({
      ...d,
      workout: { ...d.workout, localDate: "2026-12-20" },
    }));
    await sender.send();
    expect(server.answer(id).workout.localDate).toBe("2026-12-20");
    expect(await store.list(ALEX)).toEqual([]);
  });

  it("names each refusal's reason, and treats the rest as passing", () => {
    const refusal = (status: number, code: string) =>
      refusalOf(new ApiError(status, code, "", [], null));
    expect(refusal(422, "too_many")).toBe("too_big");
    expect(refusal(422, "ahead")).toBe("bad_day");
    expect(refusal(422, "set_problem")).toBe("problem");
    expect(refusal(409, "id_taken")).toBe("problem");
    expect(refusal(400, "invalid")).toBe("problem");
    expect(refusal(500, "internal")).toBeNull();
    expect(refusal(503, "unavailable")).toBeNull();
    expect(refusal(429, "rate_limited")).toBeNull();
    // Another member's session opens no profile of Alex's: kept, never refused.
    expect(refusal(404, "not_found")).toBeNull();
    expect(refusalOf(new UnreachableError(null))).toBeNull();
  });

  it("the line of each state", async () => {
    const store = new WorkoutStore(memoryWorkoutBackend());
    const draft = draftWorkout(1);
    const { started } = (await store.start(ALEX, draft)) as {
      started: Parameters<typeof syncStateOf>[0];
    };
    expect(syncStateOf(started, false, false)).toEqual({ kind: "kept" });
    expect(syncStateOf(started, true, false)).toEqual({ kind: "sending" });
    expect(syncStateOf(undefined, false, false)).toEqual({ kind: "sent" });
  });
});

describe("the one write", () => {
  it("names the member's own profile by ID, never `me`", async () => {
    const server = memoryServer();
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push(`${init.method} ${url}`);
      return Response.json(server.put(JSON.parse(String(init.body)) as PutWorkoutRequest));
    });
    const draft = draftWorkout(1);
    const store = new WorkoutStore(memoryWorkoutBackend());
    await store.start(ALEX, draft);
    const sender = createSender({ store, memberId: ALEX });
    await sender.send();
    expect(calls).toEqual([`PUT /api/v1/profiles/${ALEX}/workouts/${draft.workout.id}`]);
  });

  it("sends nothing of another member's: a sender for Robin finds nothing of Alex's", async () => {
    const store = new WorkoutStore(memoryWorkoutBackend());
    await store.start(ALEX, draftWorkout());
    const put = vi.fn<Put>();
    await createSender({ store, memberId: ROBIN, put }).send();
    expect(put).not.toHaveBeenCalled();
  });
});

describe("when it is sent (the plan's §7.4)", () => {
  it("on a change, when the connection comes back, and every half minute while something waits", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    let online = false;
    const { store, server, sender } = setUp(() =>
      online ? null : Promise.reject(new UnreachableError(null)),
    );
    await store.list(ALEX);
    const stop = startSending(sender, store, ALEX);
    const draft = draftWorkout(1);
    await store.start(ALEX, draft);
    await vi.waitFor(() => expect(server.writes).toBe(0));

    online = true;
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(server.writes).toBe(1));

    online = false;
    await store.change(ALEX, draft.workout.id, (d) => tick(d, 0, minute(2)));
    online = true;
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    await vi.waitFor(() => expect(server.doneSets()).toHaveLength(1));
    stop();
  });
});

describe("signing out (feature spec §53.5)", () => {
  it("sends first, and counts what is still only on this phone", async () => {
    const store = new WorkoutStore(memoryWorkoutBackend());
    setWorkoutStore(store);
    await logWhole(store);
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    expect(await sendBeforeSignOut(ALEX, new QueryClient())).toBe(1);

    const server = memoryServer();
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) =>
      Response.json(server.put(JSON.parse(String(init.body)) as PutWorkoutRequest)),
    );
    expect(await sendBeforeSignOut(ALEX, new QueryClient())).toBe(0);
    expect(server.doneSets()).toHaveLength(3);
    expect((await store.list(ALEX)).some(isWaiting)).toBe(false);
  });
});
