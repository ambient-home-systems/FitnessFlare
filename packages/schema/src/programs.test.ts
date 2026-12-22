import { describe, expect, it } from "vitest";
import { LIMITS } from "./primitives";
import {
  type Enrolment,
  expandSteps,
  nextFallsOn,
  nextSession,
  PROGRAM_KEYS,
  PROGRAMS,
  ProgramDone,
  ProgramWeekdays,
  programProgress,
  repeatWeek,
  SESSIONS_A_WEEK,
  sessionDue,
  sessionKeys,
  sessionPlace,
  sessionSeconds,
  sessionTimer,
} from "./programs";
import { TimerShape } from "./timers";

const minutes = (seconds: number | null) => (seconds === null ? null : seconds / 60);
const lengths = (key: keyof typeof PROGRAMS) =>
  PROGRAMS[key].weeks.map((week) => week.map((s) => minutes(sessionSeconds(s))));
const running = (session: Parameters<typeof expandSteps>[0]) =>
  expandSteps(session)
    .filter((step) => step.kind === "run")
    .reduce((sum, step) => sum + (step.seconds ?? 0), 0) / 60;

const NAMES = { walk: "Walk", run: "Run", easy: "Easy", steady: "Steady" };

describe("the programs, against the feature spec's §71", () => {
  it("each has three sessions a week", () => {
    for (const key of PROGRAM_KEYS) {
      for (const week of PROGRAMS[key].weeks) expect(week).toHaveLength(SESSIONS_A_WEEK);
    }
  });

  it("First 5K: 10 weeks, 30 sessions of the lengths and running its table gives", () => {
    expect(lengths("first_5k")).toEqual([
      [35, 35, 35],
      [34, 34, 34],
      [35, 35, 35],
      [34, 34, 34],
      [38, 38, 38],
      [37, 37, 37],
      [40, 40, 40],
      [40, 40, 40],
      [39, 39, 40],
      [35, 38, 40],
    ]);
    expect(PROGRAMS.first_5k.weeks.map((week) => week.map(running))).toEqual([
      [10, 10, 10],
      [12, 12, 12],
      [15, 15, 15],
      [16, 16, 16],
      [20, 20, 20],
      [21, 21, 21],
      [24, 24, 24],
      [26, 26, 26],
      [27, 27, 28],
      [25, 28, 30],
    ]);
  });

  it("First 5K: every session begins and ends with a 5-minute walk", () => {
    for (const week of PROGRAMS.first_5k.weeks) {
      for (const session of week) {
        const steps = expandSteps(session);
        expect(steps[0]).toEqual({ kind: "walk", seconds: 300 });
        expect(steps.at(-1)).toEqual({ kind: "walk", seconds: 300 });
      }
    }
  });

  it("5K to 10K: 8 weeks, a last session of 10 km, the rest of their table's lengths", () => {
    expect(lengths("5k_to_10k")).toEqual([
      [30, 35, 35],
      [30, 40, 40],
      [30, 40, 45],
      [25, 30, 40],
      [35, 45, 50],
      [35, 45, 55],
      [35, 40, 60],
      [30, 25, null],
    ]);
    expect(PROGRAMS["5k_to_10k"].weeks[7]?.[2]).toEqual([{ kind: "easy", metres: 10_000 }]);
  });

  it("Steady running: 8 weeks, all easy, of their table's lengths", () => {
    expect(lengths("steady_running")).toEqual([
      [25, 25, 30],
      [25, 30, 35],
      [30, 30, 40],
      [25, 25, 30],
      [30, 30, 40],
      [30, 35, 45],
      [30, 35, 50],
      [30, 30, 40],
    ]);
    const kinds = PROGRAMS.steady_running.weeks
      .flat()
      .flatMap((s) => expandSteps(s).map((x) => x.kind));
    expect(new Set(kinds)).toEqual(new Set(["easy"]));
  });

  it("every session by time fits the Steps timer: the longest, First 5K's week 1, is 22 steps", () => {
    let most = 0;
    for (const key of PROGRAM_KEYS) {
      for (const session of PROGRAMS[key].weeks.flat()) {
        const timer = sessionTimer(session, NAMES);
        if (sessionSeconds(session) === null) {
          expect(timer).toBeNull();
          continue;
        }
        expect(timer).not.toBeNull();
        expect(TimerShape.safeParse(timer).success).toBe(true);
        most = Math.max(most, timer?.steps.length ?? 0);
      }
    }
    expect(most).toBe(22);
    expect(most).toBeLessThanOrEqual(LIMITS.timerSteps);
    expect(sessionTimer(PROGRAMS.first_5k.weeks[0]?.[0] ?? [], NAMES)?.steps.slice(0, 4)).toEqual([
      { name: "Walk", seconds: 300 },
      { name: "Run", seconds: 60 },
      { name: "Walk", seconds: 90 },
      { name: "Run", seconds: 60 },
    ]);
  });
});

describe("sessions", () => {
  it("are keyed by week and number, in order", () => {
    const keys = sessionKeys(PROGRAMS.first_5k);
    expect(keys).toHaveLength(30);
    expect(keys.slice(0, 4)).toEqual(["1-1", "1-2", "1-3", "2-1"]);
    expect(keys.at(-1)).toBe("10-3");
    expect(sessionPlace(PROGRAMS.first_5k, "3-2")).toMatchObject({ week: 3, session: 2 });
    expect(sessionPlace(PROGRAMS.first_5k, "11-1")).toBeNull();
    expect(sessionPlace(PROGRAMS.first_5k, "nonsense")).toBeNull();
  });

  it("are marked with an activity, a tick or skipped, each with its day", () => {
    expect(
      ProgramDone.safeParse({
        "1-1": { kind: "tick", day: "2026-12-01" },
        "1-2": { kind: "skipped", day: "2026-12-03" },
        "1-3": {
          kind: "activity",
          activityId: "00000000-0000-7000-8000-000000000001",
          day: "2026-12-05",
        },
      }).success,
    ).toBe(true);
    expect(ProgramDone.safeParse({ "1-1": { kind: "done", day: "2026-12-01" } }).success).toBe(
      false,
    );
    expect(ProgramDone.safeParse({ week1: { kind: "tick", day: "2026-12-01" } }).success).toBe(
      false,
    );
  });

  it("are on exactly three weekdays, each once", () => {
    expect(ProgramWeekdays.safeParse(["monday", "wednesday", "friday"]).success).toBe(true);
    expect(ProgramWeekdays.safeParse(["monday", "wednesday"]).success).toBe(false);
    expect(ProgramWeekdays.safeParse(["monday", "monday", "friday"]).success).toBe(false);
  });
});

describe("when a session falls (feature spec §70.3)", () => {
  // 1 Dec 2026 is a Tuesday.
  const base: Enrolment = {
    program: "first_5k",
    startsOn: "2026-12-01",
    weekdays: ["monday", "wednesday", "friday"],
    done: {},
  };
  const tick = (day: string) => ({ kind: "tick" as const, day });

  it("the first on the first weekday on or after the start", () => {
    expect(nextFallsOn(base)).toEqual({ key: "1-1", day: "2026-12-02" });
    expect(nextFallsOn({ ...base, startsOn: "2026-12-02" })).toEqual({
      key: "1-1",
      day: "2026-12-02",
    });
  });

  it("each later one on the first weekday after the day the one before was done or skipped", () => {
    const done = { "1-1": tick("2026-12-02") };
    expect(nextFallsOn({ ...base, done })).toEqual({ key: "1-2", day: "2026-12-04" });
    const skipped = { "1-1": { kind: "skipped" as const, day: "2026-12-04" } };
    expect(nextFallsOn({ ...base, done: skipped })).toEqual({ key: "1-2", day: "2026-12-07" });
  });

  it("a session waits, and the ones after it move with it", () => {
    // Due from Wednesday 2 Dec; not done until Tuesday 8 Dec.
    expect(sessionDue(base, "2026-12-01")).toBeNull();
    expect(sessionDue(base, "2026-12-02")).toBe("1-1");
    expect(sessionDue(base, "2026-12-07")).toBe("1-1");
    const late = { ...base, done: { "1-1": tick("2026-12-08") } };
    expect(nextFallsOn(late)).toEqual({ key: "1-2", day: "2026-12-09" });
    expect(sessionDue(late, "2026-12-08")).toBeNull();
  });

  it("can be done early", () => {
    const early = { ...base, done: { "1-1": tick("2026-12-01") } };
    expect(nextFallsOn(early)).toEqual({ key: "1-2", day: "2026-12-02" });
  });

  it("the next is the first neither done nor skipped, so a mark taken away makes it next again", () => {
    const done = { "1-1": tick("2026-12-02"), "1-3": tick("2026-12-07") };
    expect(nextSession(PROGRAMS.first_5k, done)).toBe("1-2");
    expect(nextFallsOn({ ...base, done })).toEqual({ key: "1-2", day: "2026-12-04" });
  });

  it("changing the weekdays moves only the next session", () => {
    const done = { "1-1": tick("2026-12-02") };
    expect(nextFallsOn({ ...base, done, weekdays: ["tuesday", "thursday", "saturday"] })).toEqual({
      key: "1-2",
      day: "2026-12-03",
    });
  });

  it("is nothing once every session is marked, and progress counts them", () => {
    const done: ProgramDone = Object.fromEntries(
      sessionKeys(PROGRAMS.first_5k).map((k) => [k, tick("2026-12-02")]),
    );
    done["2-1"] = { kind: "skipped", day: "2026-12-02" };
    expect(nextFallsOn({ ...base, done })).toBeNull();
    expect(programProgress({ ...base, done })).toEqual({ marked: 30, done: 29, of: 30 });
  });
});

describe("repeating a week (Default)", () => {
  const base: Enrolment = {
    program: "first_5k",
    startsOn: "2026-12-01",
    weekdays: ["monday", "wednesday", "friday"],
    done: {},
  };
  const tick = { kind: "tick" as const, day: "2026-12-02" };

  it("takes the marks of the week the next session is in", () => {
    const done = { "1-1": tick, "1-2": tick, "1-3": tick, "2-1": tick };
    expect(repeatWeek({ ...base, done })).toEqual({ "1-1": tick, "1-2": tick, "1-3": tick });
  });

  it("takes the week just finished when nothing of the next is marked", () => {
    const done = { "1-1": tick, "1-2": tick, "1-3": tick, "2-1": tick, "2-2": tick, "2-3": tick };
    expect(repeatWeek({ ...base, done })).toEqual({ "1-1": tick, "1-2": tick, "1-3": tick });
  });

  it("takes nothing at the very start", () => {
    expect(repeatWeek(base)).toEqual({});
  });
});
