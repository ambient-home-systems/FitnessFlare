import {
  catalogSummaries,
  ownExercises,
  routines,
  strengthDay,
  twoWeekPlan,
  workout,
} from "@fitnessflare/schema/fixtures";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { keptKey } from "./persist";
import { keys } from "./queries";
import { keepTrainingOnPhone, routineRefs, trainingOnPhone } from "./training";

const ID = "0190a000-0000-7000-8000-000000000001";

afterEach(() => vi.unstubAllGlobals());

describe("what Training keeps on the phone (T3.8, the plan's §7.2)", () => {
  it("asks for everything a workout needs with no connection, each kept under the member's ID", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (input: string) => {
      const url = new URL(input, "http://localhost");
      const path = url.pathname.replace(`/api/v1/profiles/${ID}`, "");
      calls.push(`${path}${url.search}`);
      const bodies: Record<string, unknown> = {
        "/catalog/exercises": { exercises: catalogSummaries },
        "/exercises": { exercises: ownExercises },
        "/exercise-settings": { settings: [] },
        "/routines": { routines },
        "/training-plans": { plans: [twoWeekPlan] },
        "/workouts": { workouts: [workout] },
        "/exercise-history": { exercises: [], formula: "epley" },
      };
      return Response.json(bodies[path]);
    });
    const client = new QueryClient();
    expect(trainingOnPhone(client, ID)).toBe(false);
    await keepTrainingOnPhone(client, ID, "2026-12-21");
    expect(calls).toContain("/workouts?from=2026-12-15&to=2026-12-21");
    expect(calls).toContain(
      `/exercise-history?refs=${encodeURIComponent(routineRefs(strengthDay).join(","))}`,
    );
    expect(trainingOnPhone(client, ID)).toBe(true);
    for (const query of client.getQueryCache().getAll()) {
      expect(query.queryKey[0]).toBe(ID);
      expect(keptKey(query.queryKey)).toBe(true);
    }
    expect(client.getQueryData(keys.trainingPlans(ID))).toEqual({ plans: [twoWeekPlan] });
  });

  it("names each exercise of a routine once", () => {
    const refs = routineRefs({
      items: [...strengthDay.items, ...strengthDay.items],
    });
    expect(refs).toEqual([...new Set(strengthDay.items.map((item) => item.exerciseRef))]);
  });
});
