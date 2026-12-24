import {
  addDays,
  type Enrolment,
  firstWeek,
  type LocalDate,
  nextFallsOn,
  type ProgramDone,
  type ProgramKey,
  programOf,
  type SessionKey,
  sessionKeys,
  startingAt,
  type Weekday,
} from "@fitnessflare/schema";
import type {
  EarlierProgram,
  EnrolmentView,
  ForecastHour,
  SessionActivity,
  SessionMarkView,
} from "../pages/training/programs/ProgramScreens";
import { strings } from "../strings";
import { MOCK_TODAY } from "./today";

/*
 * Invented progress on the run programs for T3.22's mock screens. Every day
 * is worked out from the mock's today (Monday 30 Nov 2026) through the shared
 * `nextFallsOn()`, so the screens show what the phone will.
 */

const ACTIVITY = { to: "/mock/training/activities" };
const MWF: Weekday[] = ["monday", "wednesday", "friday"];

const tick = (day: LocalDate) => ({ kind: "tick" as const, day });
const skipped = (day: LocalDate) => ({ kind: "skipped" as const, day });
const ran = (day: LocalDate, n: number) => ({
  kind: "activity" as const,
  day,
  activityId: `0195f000-0000-7000-8000-00000000000${n}`,
});

/** The names of the invented activities a mark can name. */
const ACTIVITY_NAMES: Record<string, string> = {
  "0195f000-0000-7000-8000-000000000001": "Morning run",
  "0195f000-0000-7000-8000-000000000002": "Evening run",
  "0195f000-0000-7000-8000-000000000003": "Park loop",
};

function view(enrolment: Enrolment): EnrolmentView {
  const marks: Partial<Record<SessionKey, SessionMarkView>> = {};
  for (const [key, mark] of Object.entries(enrolment.done)) {
    marks[key as SessionKey] =
      mark.kind === "activity"
        ? {
            kind: "activity",
            day: mark.day,
            name: ACTIVITY_NAMES[mark.activityId] ?? "Run",
            link: ACTIVITY,
          }
        : mark;
  }
  return {
    startsOn: enrolment.startsOn,
    firstWeek: firstWeek(enrolment),
    weekdays: [...enrolment.weekdays],
    marks,
    next: nextFallsOn(enrolment),
  };
}

const d = (n: number) => addDays(MOCK_TODAY, n);

/** First 5K, weeks 1 and 2 done, week 3's first session falling today. */
const ON_TRACK: ProgramDone = {
  "1-1": tick(d(-21)),
  "1-2": tick(d(-19)),
  "1-3": ran(d(-17), 1),
  "2-1": tick(d(-14)),
  "2-2": skipped(d(-12)),
  "2-3": ran(d(-3), 2),
};
export const FIRST_5K_DUE = view({
  program: "first_5k",
  startsOn: d(-21),
  weekdays: MWF,
  done: ON_TRACK,
});

/** The same, its next session falling on Friday and waiting since (no word about the days). */
export const FIRST_5K_WAITING = view({
  program: "first_5k",
  startsOn: d(-21),
  weekdays: MWF,
  done: { ...ON_TRACK, "2-3": ran(d(-5), 2) },
});

/** The same, the next session falling on Wednesday: it can be done early. */
export const FIRST_5K_EARLY = view({
  program: "first_5k",
  startsOn: d(-21),
  weekdays: MWF,
  done: { ...ON_TRACK, "2-3": ran(d(0), 2) },
});

/** Week 3's first session done today by an activity; and by a tick. */
export const FIRST_5K_DONE_ACTIVITY = view({
  program: "first_5k",
  startsOn: d(-21),
  weekdays: MWF,
  done: { ...ON_TRACK, "3-1": ran(d(0), 3) },
});
export const FIRST_5K_DONE_TICK = view({
  program: "first_5k",
  startsOn: d(-21),
  weekdays: MWF,
  done: { ...ON_TRACK, "3-1": tick(d(0)) },
});
export const FIRST_5K_SKIPPED = view({
  program: "first_5k",
  startsOn: d(-21),
  weekdays: MWF,
  done: { ...ON_TRACK, "3-1": skipped(d(0)) },
});

/** First 5K, week 3 just finished: the next session opens week 4 (§70.6). */
export const FIRST_5K_WEEK_DONE = view({
  program: "first_5k",
  startsOn: d(-21),
  weekdays: MWF,
  done: { ...ON_TRACK, "3-1": tick(d(-7)), "3-2": tick(d(-5)), "3-3": ran(d(-2), 3) },
});

/** First 5K begun at week 4 a week ago, on Tuesdays and Saturdays: weeks 1 to 3 passed over. */
export const FIRST_5K_BEGAN_LATER = view({
  program: "first_5k",
  startsOn: d(-6),
  weekdays: ["tuesday", "saturday"],
  done: {
    ...startingAt(programOf("first_5k"), 4, d(-6)),
    "4-1": tick(d(-6)),
    "4-2": ran(d(-2), 1),
  },
});

/** Every session of First 5K marked, the last today. */
function allMarked(key: ProgramKey, last: LocalDate): ProgramDone {
  const keys = sessionKeys(programOf(key));
  return Object.fromEntries(
    keys.map((k, i) => [k, tick(addDays(last, (i - keys.length + 1) * 2))]),
  ) as ProgramDone;
}
export const FIRST_5K_FINISHED = view({
  program: "first_5k",
  startsOn: d(-70),
  weekdays: MWF,
  done: allMarked("first_5k", d(0)),
});

/** 5K to 10K at its last session, by distance. */
export const TEN_K_LAST = view({
  program: "5k_to_10k",
  startsOn: d(-56),
  weekdays: ["tuesday", "thursday", "saturday"],
  done: Object.fromEntries(
    sessionKeys(programOf("5k_to_10k"))
      .slice(0, -1)
      .map((k, i) => [k, tick(addDays(d(-55), i * 2))]),
  ) as ProgramDone,
});

/** Where the list says the member is. */
export const WHERE = { week: 3, session: 1 };

export const EARLIER: EarlierProgram[] = [
  { key: "steady_running", from: "2026-05-04", to: "2026-06-26", done: 24, of: 24 },
  { key: "first_5k", from: "2026-02-02", to: "2026-03-13", done: 14, of: 30 },
];

/** Runs, walks and hikes that do no session yet. */
export const FREE_ACTIVITIES: SessionActivity[] = [
  { id: "a1", name: "Morning run", line: "Today · 2.04 mi · 31:12" },
  { id: "a2", name: "Lunch walk", line: "Sat 28 Nov · 1.52 mi · 29:40" },
];

const w = strings.weather;
/** The next six hours near where the member's latest tracked run began. */
export const FORECAST: ForecastHour[] = [
  ["13:00", "48 °F", w.winds.light, "6 mph", w.skies.partlyCloudy],
  ["14:00", "50 °F", w.winds.light, "7 mph", w.skies.partlyCloudy],
  ["15:00", "51 °F", w.winds.breezy, "11 mph", w.skies.cloudy],
  ["16:00", "50 °F", w.winds.breezy, "12 mph", w.skies.cloudy],
  ["17:00", "47 °F", w.winds.light, "8 mph", w.skies.drizzle],
  ["18:00", "45 °F", w.winds.light, "6 mph", w.skies.drizzle],
].map(([time, temperature, word, speed, sky]) => ({
  time: time as string,
  line: w.line(temperature as string, w.wind(word as string, speed as string), sky as string),
}));
