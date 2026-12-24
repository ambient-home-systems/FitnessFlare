import {
  type Activity,
  addDays,
  DEFAULT_SETTINGS,
  type EnrolmentsResponse,
  localDateIn,
  type MarkSessionRequest,
  type MoveWeekRequest,
  type ProgramEnrolment,
  programOf,
  type StartProgramRequest,
  startingAt,
} from "@fitnessflare/schema";
import {
  alexMe,
  catalogSummaries,
  FIXTURE_TIME,
  fixtureId,
  ownExercises,
} from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { markSignedIn } from "../../../api/session";
import { strings } from "../../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../../test-utils";
import { sessionOnDay } from "./fromServer";

// T3.25's checks of run programs on real data, with the options the owner
// approved on 24 Dec 2026: starting at a later week on two days, a session
// done by an activity, and moving to another week.

const P = `/profiles/${alexMe.member.id}`;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
const p = strings.programs;
const TODAY = localDateIn(alexMe.member.timeZone, new Date());
const ID = fixtureId(0x7e, 1);

const enrolment = (extra: Partial<ProgramEnrolment> = {}): ProgramEnrolment => ({
  id: ID,
  program: "first_5k",
  startsOn: addDays(TODAY, -7),
  weekdays: ["monday", "wednesday", "friday"],
  done: {},
  endedOn: null,
  version: 1,
  createdAt: FIXTURE_TIME,
  updatedAt: FIXTURE_TIME,
  ...extra,
});

const RUN: Activity = {
  id: fixtureId(0x7e, 50),
  localDate: TODAY,
  startedAt: FIXTURE_TIME,
  endedAt: FIXTURE_TIME,
  sport: "run",
  name: "River loop",
  source: "typed",
  hasTrack: false,
  hasPlaces: false,
  distanceM: 3000,
  movingS: 1500,
  elapsedS: 1500,
  ascentM: null,
  descentM: null,
  avgHr: null,
  maxHr: null,
  avgCadence: null,
  avgPower: null,
  energyKcal: null,
  energySource: "estimate",
  deviceKcal: null,
  energy: null,
  laps: [],
  splits: null,
  zoneSeconds: null,
  shoeId: null,
  note: null,
  version: 1,
  createdAt: FIXTURE_TIME,
  updatedAt: FIXTURE_TIME,
};

type Answers = Record<string, StubAnswer | ((r: StubRequest) => StubAnswer)>;
const base = (programs: EnrolmentsResponse, extra: Answers = {}): Answers => ({
  "GET /me": ok(alexMe),
  [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 0 }),
  [`GET ${P}/catalog/exercises`]: ok({ exercises: catalogSummaries }),
  [`GET ${P}/exercises`]: ok({ exercises: ownExercises }),
  [`GET ${P}/exercise-settings`]: ok({ settings: [] }),
  [`GET ${P}/routines`]: ok({ routines: [] }),
  [`GET ${P}/training-plans`]: ok({ plans: [] }),
  [`GET ${P}/workouts`]: ok({ workouts: [] }),
  [`GET ${P}/program-enrolments`]: ok(programs),
  ...extra,
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  markSignedIn();
});

describe("run programs on real data", () => {
  it("starts First 5K at week 3 on two days, and shows the weeks passed over", async () => {
    const started: StartProgramRequest[] = [];
    stubApi(
      base(
        { current: null, earlier: [] },
        {
          [`POST ${P}/program-enrolments`]: ({ body }) => {
            const request = body as StartProgramRequest;
            started.push(request);
            return {
              status: 201,
              body: {
                enrolment: enrolment({
                  id: request.id,
                  startsOn: request.startsOn,
                  weekdays: request.weekdays,
                  done: startingAt(programOf("first_5k"), 3, request.startsOn),
                }),
              },
            };
          },
        },
      ),
    );
    await renderAt("/training/programs/first_5k");
    fireEvent.click(await screen.findByRole("button", { name: p.start }));
    const sheet = await screen.findByRole("dialog");
    fireEvent.click(within(sheet).getByRole("radio", { name: new RegExp(`^${p.weekOption(3)}`) }));
    fireEvent.click(within(sheet).getByRole("radio", { name: p.daysOption(2) }));
    // Two days asked for: Monday, Wednesday and Friday are three, so one is taken off.
    fireEvent.click(within(sheet).getByRole("checkbox", { name: /Wednesday/ }));
    fireEvent.click(within(sheet).getByRole("button", { name: p.startConfirm }));
    await waitFor(() => expect(started).toHaveLength(1));
    expect(started[0]).toMatchObject({
      program: "first_5k",
      startsOn: TODAY,
      weekdays: ["monday", "friday"],
      firstWeek: 3,
      replaces: null,
    });
    expect(await screen.findByText(p.beganAt(3))).toBeTruthy();
    expect(screen.getByText(p.progress(0, 24))).toBeTruthy();
  });

  it("does a session by one of the member's runs", async () => {
    const marks: MarkSessionRequest[] = [];
    stubApi(
      base(
        { current: enrolment(), earlier: [] },
        {
          [`GET ${P}/activities`]: ok({ activities: [RUN] }),
          [`PUT ${P}/program-enrolments/${ID}/sessions/1-1`]: ({ body }) => {
            marks.push(body as MarkSessionRequest);
            return ok({
              enrolment: enrolment({
                version: 2,
                done: { "1-1": { kind: "activity", activityId: RUN.id, day: TODAY } },
              }),
            });
          },
          [`GET ${P}/activities/${RUN.id}`]: ok({ activity: RUN }),
        },
      ),
    );
    await renderAt("/training/programs/first_5k/session/1-1");
    fireEvent.click(await screen.findByRole("button", { name: p.useActivity }));
    fireEvent.click(await screen.findByRole("button", { name: /River loop/ }));
    await waitFor(() => expect(marks).toHaveLength(1));
    expect(marks[0]).toEqual({ version: 1, mark: { kind: "activity", activityId: RUN.id } });
    expect(await screen.findByText(p.doneBy("River loop"))).toBeTruthy();
  });

  it("moves to another week at the version read", async () => {
    const moves: MoveWeekRequest[] = [];
    stubApi(
      base(
        { current: enrolment(), earlier: [] },
        {
          [`POST ${P}/program-enrolments/${ID}/move-week`]: ({ body }) => {
            moves.push(body as MoveWeekRequest);
            return ok({ enrolment: enrolment({ version: 2 }) });
          },
        },
      ),
    );
    await renderAt("/training/programs/first_5k");
    fireEvent.click(await screen.findByRole("button", { name: p.moveWeek }));
    const sheet = await screen.findByRole("dialog");
    fireEvent.click(within(sheet).getByRole("radio", { name: new RegExp(`^${p.weekOption(5)}`) }));
    fireEvent.click(within(sheet).getByRole("button", { name: p.moveConfirm(5) }));
    await waitFor(() => expect(moves).toHaveLength(1));
    expect(moves[0]).toEqual({ version: 1, week: 5, day: TODAY });
  });
});

describe("the session on Today's card", () => {
  it("is the one done on the day, else today the next one from its day", () => {
    const row = enrolment({
      startsOn: "2026-12-07",
      weekdays: ["monday", "wednesday", "friday"],
      done: {
        "1-1": { kind: "tick", day: "2026-12-07" },
        "1-2": { kind: "skipped", day: "2026-12-09" },
      },
    });
    expect(sessionOnDay(row, "2026-12-07", "2026-12-14")).toMatchObject({
      key: "1-1",
      mark: { kind: "tick" },
    });
    // A skipped session is not shown on its day.
    expect(sessionOnDay(row, "2026-12-09", "2026-12-14")).toBeNull();
    // 1-3 falls on Friday 11 December and waits.
    expect(sessionOnDay(row, "2026-12-14", "2026-12-14")).toMatchObject({
      key: "1-3",
      week: 1,
      session: 3,
      mark: null,
    });
    expect(sessionOnDay(row, "2026-12-10", "2026-12-10")).toBeNull();
  });
});
