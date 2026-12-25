import {
  type Activity,
  type ActivityFile,
  buildTrack,
  type CreateTypedActivityRequest,
  DEFAULT_SETTINGS,
  type MarkSessionRequest,
  METRES_PER_MILE,
  type ProgramEnrolment,
  type ResolvedZones,
  type SaveActivityFileRequest,
  type Shoe,
  trackJson,
} from "@fitnessflare/schema";
import { alexMe, FIXTURE_TIME, RUN_START, walkWithPause } from "@fitnessflare/schema/fixtures";
import { onlineManager } from "@tanstack/react-query";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { keptKey } from "../../../api/persist";
import { keys } from "../../../api/queries";
import { markSignedIn } from "../../../api/session";
import { strings } from "../../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../../test-utils";
import { reviewSession } from "../programs/fromServer";
import { draftOfActivity, nameOf, typedRequestOf, zonesStateOf } from "./fromServer";
import { mapStateFor, trackBounds } from "./mapState";
import { refusalOf, resetLocalFiles } from "./uploads";

// T3.24's checks on real data: an activity drawn with its track, which the
// phone never keeps; a typed activity saved in stored units; a file reviewed
// and saved; shoes listed; and the rules the pages map with.

const P = `/profiles/${alexMe.member.id}`;
const ZONE = alexMe.member.timeZone;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
const a = strings.activities;

const built = (() => {
  const result = buildTrack(walkWithPause(), Date.parse(FIXTURE_TIME) + 86_400_000 * 400);
  if (!result.ok) throw new Error("the invented walk did not build");
  return result;
})();

const WALK_ID = "01930000-0000-7000-8000-00000000a001";
const SHOE_ID = "01930000-0000-7000-8000-00000000b001";
const FILE_ID = "01930000-0000-7000-8000-00000000c001";
const ENROLMENT_ID = "01930000-0000-7000-8000-00000000d001";

const walk: Activity = {
  id: WALK_ID,
  localDate: "2026-11-02",
  startedAt: RUN_START,
  endedAt: RUN_START,
  sport: "walk",
  name: null,
  source: "file",
  hasTrack: true,
  hasPlaces: true,
  distanceM: built.summary.distanceM,
  movingS: built.summary.movingS,
  elapsedS: built.summary.elapsedS,
  ascentM: null,
  descentM: null,
  avgHr: null,
  maxHr: null,
  avgCadence: null,
  avgPower: null,
  energyKcal: null,
  energySource: "estimate",
  deviceKcal: null,
  energy: { kcal: 120, source: "estimate" },
  laps: [],
  splits: built.splits,
  zoneSeconds: null,
  weather: null,
  shoeId: SHOE_ID,
  note: "Invented note",
  version: 1,
  createdAt: FIXTURE_TIME,
  updatedAt: FIXTURE_TIME,
};

const pair: Shoe = {
  id: SHOE_ID,
  name: "Invented grey pair",
  startedOn: "2026-01-01",
  retiredOn: null,
  startDistanceM: 0,
  targetDistanceM: 800_000,
  usual: "walk",
  distanceM: 12_000,
  activities: 3,
  lastUsed: FIXTURE_TIME,
  version: 1,
  createdAt: FIXTURE_TIME,
  updatedAt: FIXTURE_TIME,
};

type Answers = Record<string, StubAnswer | ((r: StubRequest) => StubAnswer)>;
const base = (extra: Answers = {}): Answers => ({
  "GET /me": ok(alexMe),
  [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 0 }),
  [`GET ${P}/shoes`]: ok({ shoes: [pair] }),
  [`GET ${P}/activities`]: ok({ activities: [] }),
  [`GET ${P}/activity-files`]: ok({ files: [] }),
  [`GET ${P}/map`]: ok({ map: null }),
  [`GET ${P}/profile`]: ok({ profile: null }),
  [`GET ${P}/fitness-tests/latest`]: ok({
    latest: {
      twelve_minute_run: null,
      five_km: null,
      push_ups: null,
      one_rep_max: null,
      max_heart_rate: null,
    },
  }),
  [`GET ${P}/measurements`]: ok({ measurements: [] }),
  ...extra,
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  onlineManager.setOnline(true);
  markSignedIn();
  resetLocalFiles();
});

describe("an activity on real data", () => {
  it("is drawn with its track, its shoes and its note", async () => {
    stubApi(
      base({
        [`GET ${P}/activities/${WALK_ID}`]: ok({ activity: walk }),
        [`GET ${P}/activities/${WALK_ID}/track`]: ok(JSON.parse(trackJson(built.display))),
      }),
    );
    await renderAt(`/training/activities/${WALK_ID}`);
    expect(await screen.findByText("Invented note")).toBeTruthy();
    expect(screen.getByText(pair.name)).toBeTruthy();
    // The line is one image, named by its summary.
    await waitFor(() =>
      expect(screen.getAllByRole("img").some((img) => img.tagName === "DIV")).toBe(true),
    );
  });

  it("never keeps a track on the phone, and keeps the summaries and shoes", () => {
    expect(keptKey(keys.activityTrack(alexMe.member.id, WALK_ID))).toBe(false);
    expect(keptKey(keys.activityFileTrack(alexMe.member.id, FILE_ID))).toBe(false);
    expect(keptKey(keys.activityFiles(alexMe.member.id))).toBe(false);
    expect(keptKey(keys.map(alexMe.member.id))).toBe(false);
    expect(keptKey(keys.activities(alexMe.member.id, "2026-11-01", "2026-11-07"))).toBe(true);
    expect(keptKey(keys.activity(alexMe.member.id, WALK_ID))).toBe(true);
    expect(keptKey(keys.shoes(alexMe.member.id))).toBe(true);
  });
});

describe("a typed activity", () => {
  it("is saved in stored units, at its moment in the member's zone", async () => {
    let sent: CreateTypedActivityRequest | null = null;
    stubApi(
      base({
        [`POST ${P}/activities`]: ({ body }) => {
          sent = body as CreateTypedActivityRequest;
          return ok({ activity: { ...walk, ...sent, source: "typed", hasTrack: false } });
        },
      }),
    );
    await renderAt("/training/activities/new?typed=1&from=history");
    fireEvent.change(await screen.findByLabelText(a.editor.sport), { target: { value: "walk" } });
    fireEvent.change(screen.getByLabelText(a.editor.minutes), { target: { value: "42" } });
    fireEvent.change(screen.getByLabelText(a.editor.distance("mi")), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: a.editor.save }));
    await waitFor(() => expect(sent).not.toBeNull());
    const request = sent as unknown as CreateTypedActivityRequest;
    expect(request.sport).toBe("walk");
    expect(request.movingS).toBe(42 * 60);
    expect(request.distanceM).toBeCloseTo(2 * METRES_PER_MILE, 6);
  });
});

// A walk read from a file, waiting for review.
const reviewFile: ActivityFile = {
  id: FILE_ID,
  fileName: "Invented_Walk.gpx",
  createdAt: FIXTURE_TIME,
  status: "review",
  failure: null,
  expired: false,
  activityId: null,
  review: {
    sport: "walk",
    name: null,
    localDate: "2026-11-02",
    startedAt: RUN_START,
    endedAt: RUN_START,
    distanceM: built.summary.distanceM,
    movingS: built.summary.movingS,
    elapsedS: built.summary.elapsedS,
    ascentM: null,
    descentM: null,
    avgHr: null,
    maxHr: null,
    avgCadence: null,
    avgPower: null,
    deviceKcal: null,
    hasPlaces: true,
    laps: 0,
    dropped: 0,
    cleared: 0,
    thinnedFrom: null,
    several: false,
    shoeId: SHOE_ID,
  },
};

describe("review", () => {
  it("saves a file with what the member chose", async () => {
    let sent: SaveActivityFileRequest | null = null;
    const file = reviewFile;
    stubApi(
      base({
        [`GET ${P}/activity-files/${FILE_ID}`]: ok({ file }),
        [`GET ${P}/activity-files`]: ok({ files: [file] }),
        [`GET ${P}/activity-files/${FILE_ID}/track`]: ok(JSON.parse(trackJson(built.display))),
        [`POST ${P}/activity-files/${FILE_ID}/save`]: ({ body }) => {
          sent = body as SaveActivityFileRequest;
          return ok({ activity: walk });
        },
        [`GET ${P}/activities/${WALK_ID}`]: ok({ activity: walk }),
      }),
    );
    const { router } = await renderAt(`/training/activities/review/${FILE_ID}`);
    fireEvent.click(await screen.findByRole("button", { name: a.review.save }));
    await waitFor(() => expect(sent).not.toBeNull());
    const request = sent as unknown as SaveActivityFileRequest;
    expect(request).toMatchObject({ sport: "walk", localDate: "2026-11-02", shoeId: SHOE_ID });
    expect(request.startedAt).toBe(RUN_START);
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/training/activities/${WALK_ID}`),
    );
  });
});

describe("a program session at review (§63.3)", () => {
  it("is ticked from its day, and the saved walk does it", async () => {
    const enrolment: ProgramEnrolment = {
      id: ENROLMENT_ID,
      program: "walking_start",
      startsOn: "2026-10-26",
      weekdays: ["monday", "wednesday", "friday"],
      done: {},
      endedOn: null,
      version: 4,
      createdAt: FIXTURE_TIME,
      updatedAt: FIXTURE_TIME,
    };
    const marks: MarkSessionRequest[] = [];
    stubApi(
      base({
        [`GET ${P}/program-enrolments`]: ok({ current: enrolment, earlier: [] }),
        [`GET ${P}/activity-files/${FILE_ID}`]: ok({ file: reviewFile }),
        [`GET ${P}/activity-files`]: ok({ files: [reviewFile] }),
        [`GET ${P}/activity-files/${FILE_ID}/track`]: ok(JSON.parse(trackJson(built.display))),
        [`POST ${P}/activity-files/${FILE_ID}/save`]: ok({ activity: walk }),
        [`PUT ${P}/program-enrolments/${ENROLMENT_ID}/sessions/1-1`]: ({ body }) => {
          marks.push(body as MarkSessionRequest);
          return ok({
            enrolment: {
              ...enrolment,
              version: 5,
              done: { "1-1": { kind: "activity", activityId: WALK_ID, day: "2026-11-02" } },
            },
          });
        },
        [`GET ${P}/activities/${WALK_ID}`]: ok({ activity: walk }),
      }),
    );
    await renderAt(`/training/activities/review/${FILE_ID}`);
    const tick = (await screen.findByLabelText(
      a.review.session(strings.programs.sessionTitle(1, 1)),
    )) as HTMLInputElement;
    expect(tick.checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: a.review.save }));
    await waitFor(() => expect(marks).toHaveLength(1));
    expect(marks[0]).toEqual({ version: 4, mark: { kind: "activity", activityId: WALK_ID } });
  });

  it("offers a session ticked by hand that day, else the next, ticked from its day", () => {
    const row: ProgramEnrolment = {
      id: ENROLMENT_ID,
      program: "first_5k",
      startsOn: "2026-12-07",
      weekdays: ["monday", "wednesday", "friday"],
      done: { "1-1": { kind: "tick", day: "2026-12-07" } },
      endedOn: null,
      version: 1,
      createdAt: FIXTURE_TIME,
      updatedAt: FIXTURE_TIME,
    };
    // The tick on its day is replaced by the activity.
    expect(reviewSession(row, "2026-12-07")).toMatchObject({ key: "1-1", ticked: true });
    // 1-2 falls on Wednesday 9 December.
    expect(reviewSession(row, "2026-12-08")).toMatchObject({ key: "1-2", ticked: false });
    expect(reviewSession(row, "2026-12-09")).toMatchObject({ key: "1-2", ticked: true });
    expect(reviewSession({ ...row, endedOn: "2026-12-10" }, "2026-12-09")).toBeNull();
  });
});

describe("shoes", () => {
  it("lists the member's pairs", async () => {
    stubApi(base());
    await renderAt("/training/shoes");
    expect(await screen.findByText(pair.name)).toBeTruthy();
  });
});

describe("the rules the pages map with", () => {
  it("names an activity with none of its own by its part of the day", () => {
    expect(nameOf({ name: null, sport: "run", startedAt: "2026-11-02T12:00:00Z" }, ZONE)).toBe(
      a.defaultName("morning", "run"),
    );
  });

  it("reads a typed activity back as it was typed", () => {
    const typed: Activity = {
      ...walk,
      source: "typed",
      hasTrack: false,
      hasPlaces: false,
      movingS: 2520,
      distanceM: 2 * METRES_PER_MILE,
    };
    const units = { distance: "mi", energy: "kcal" } as const;
    const draft = draftOfActivity(typed, ZONE, units);
    expect(draft).toMatchObject({ hours: "0", minutes: "42", seconds: "0", distance: "2" });
    const again = typedRequestOf(draft, typed.id, ZONE, units);
    expect(again.startedAt).toBe(new Date(Date.parse(RUN_START)).toISOString());
    expect(again.distanceM).toBeCloseTo(typed.distanceM ?? 0, 6);
  });

  it("offers zones to an activity with heart rate added before them", () => {
    const withHr = { ...walk, avgHr: 120 };
    const link = { to: "/training/settings/zones" };
    const set: ResolvedZones = {
      ok: true,
      bounds: [95, 114, 133, 152, 171],
      max: null,
      resting: null,
    };
    expect(zonesStateOf(withHr, set, false, link)?.kind).toBe("offer");
    expect(zonesStateOf(withHr, { ok: false, missing: "max" }, false, link)?.kind).toBe("notSetUp");
    expect(zonesStateOf(walk, set, false, link)).toBeNull();
    const kept = {
      ...withHr,
      zoneSeconds: {
        zones: [1, 2, 3, 4, 5],
        below: 0,
        bounds: [95, 114, 133, 152, 171],
        day: "2026-11-02",
      },
    } as Activity;
    expect(zonesStateOf(kept, set, false, link)).toMatchObject({ kind: "kept", changed: false });
    const moved: ResolvedZones = {
      ok: true,
      bounds: [96, 114, 133, 152, 171],
      max: null,
      resting: null,
    };
    expect(zonesStateOf(kept, moved, false, link)).toMatchObject({ kind: "kept", changed: true });
  });

  it("puts the map under a track only inside the file's area", () => {
    const bounds = trackBounds(built.display);
    expect(bounds).not.toBeNull();
    const map = {
      bounds: [-1, 50, 1, 52] as [number, number, number, number],
      credit: "x",
      etag: "e",
    };
    expect(mapStateFor(null, bounds, "map", false)).toBeNull();
    expect(mapStateFor(map, bounds, "map", false)).toBe("map");
    expect(mapStateFor(map, bounds, "lineOnly", false)).toBe("lineOnly");
    expect(mapStateFor(map, bounds, "map", true)).toBe("failed");
    const away = { ...map, bounds: [10, 10, 11, 11] as [number, number, number, number] };
    expect(mapStateFor(away, bounds, "map", false)).toBe("outside");
  });

  it("refuses on the phone what is not a FIT or GPX file, or is empty or too big", () => {
    expect(refusalOf(new File(["x"], "run.txt"))).toBe("type");
    expect(refusalOf(new File([], "run.fit"))).toBe("empty");
    expect(refusalOf(new File([new Uint8Array(4_000_001)], "run.GPX"))).toBe("big");
    expect(refusalOf(new File(["x"], "run.fit"))).toBeNull();
  });
});
