import {
  addDays,
  type CheckInDayResponse,
  type DayResponse,
  DEFAULT_SETTINGS,
  type Fast,
  localDateOf,
  NEW_MEMBER_GOAL,
  type Profile,
  type ProgressPhoto,
  type PutSettingsRequest,
  type Settings,
} from "@fitnessflare/schema";
import { alexMe, FIXTURE_TIME, fixtureId } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../test-utils";
import { momentOf } from "./format";

// T2.19's checks on real data: a fast is started and ended; mood,
// mindfulness and sleep are logged from Today; Mood tags are saved; a
// photo is sent and placed. A fast left overnight, and a photo taken on an
// iPhone and compared with another day's, are the owner's checks on the
// phone; these drive the same pages against a stubbed API.

afterEach(() => {
  cleanup();
  markSignedIn();
  vi.unstubAllGlobals();
});

const T = FIXTURE_TIME;
const P = `/profiles/${alexMe.member.id}`;
const TODAY = localDateOf(new Date());
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const c = strings.checkIn;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
type Answers = Record<string, StubAnswer | ((r: StubRequest) => StubAnswer)>;

function answer(fields: Partial<CheckInDayResponse> = {}): CheckInDayResponse {
  return {
    date: TODAY,
    weight: null,
    lastWeight: null,
    measurements: [],
    last: [],
    categories: [],
    fasts: [],
    openFast: null,
    mood: [],
    mindfulness: [],
    sleep: [],
    photos: [],
    ...fields,
  };
}

function day(): DayResponse {
  return {
    date: TODAY,
    mealTypes: [],
    entries: [],
    water: { entries: [], totalMl: 0, containers: [] },
    totals: {},
    goal: {
      values: NEW_MEMBER_GOAL,
      source: { kind: "usual", since: null },
      energy: {
        age: null,
        under18: false,
        held: [],
        standardFloor: { kcal: 1200, by: "minimum" },
        calculation: { kind: "missing", formula: "mifflin", missing: ["weight"] },
        typed: null,
        target: null,
        setBy: "missing",
      },
      macros: null,
    },
    customNutrients: [],
  } as unknown as DayResponse;
}

function profile(birthDate: string): Profile {
  return {
    id: fixtureId(0x82, 1),
    effectiveFrom: "2000-01-01",
    birthDate,
    sex: "male",
    heightCm: 180,
    goalWeightKg: null,
    version: 1,
    createdAt: T,
    updatedAt: T,
  } as Profile;
}
const ADULT = profile("1985-03-14");

function withCheckIn(change: Partial<Settings["checkIn"]>): Settings {
  return { ...DEFAULT_SETTINGS, checkIn: { ...DEFAULT_SETTINGS.checkIn, ...change } };
}

function today(checkIn: CheckInDayResponse, settings: Settings, more: Answers = {}): Answers {
  return {
    "GET /me": ok(alexMe),
    [`GET ${P}/days/${TODAY}`]: ok(day()),
    [`GET ${P}/settings`]: ok({ settings, version: 2 }),
    [`GET ${P}/foods/recent`]: ok({ foods: [] }),
    [`GET ${P}/profile`]: ok({ profile: ADULT }),
    [`GET ${P}/check-in/${TODAY}`]: ok(checkIn),
    ...more,
  };
}

function fast(fields: Partial<Fast> = {}): Fast {
  return {
    id: fixtureId(0xa0, 1),
    localDate: TODAY,
    startedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
    endedAt: null,
    targetHours: 16,
    note: null,
    version: 1,
    createdAt: T,
    updatedAt: T,
    ...fields,
  };
}

describe("fasting", () => {
  it("starts a fast from Today against the usual target", async () => {
    const sent: unknown[] = [];
    stubApi(
      today(answer(), withCheckIn({ on: ["fasting"] }), {
        [`POST ${P}/fasts`]: ({ body }) => {
          sent.push(body);
          return { status: 201, body: { fast: fast() } };
        },
      }),
    );
    await renderAt("/today");
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(c.card.startFast) }));
    fireEvent.click(await screen.findByRole("button", { name: c.fast.start }));
    await waitFor(() => expect(sent).toHaveLength(1));
    const body = sent[0] as { localDate: string; startedAt: string; targetHours: number };
    expect(body.targetHours).toBe(16);
    expect(body.localDate).toBe(TODAY);
    expect(Math.abs(Date.parse(body.startedAt) - Date.now())).toBeLessThan(60_000);
  });

  it("counts a fast under way on Today, opens it, and ends it at the version read", async () => {
    const open = fast();
    const sent: unknown[] = [];
    stubApi(
      today(answer({ openFast: open }), withCheckIn({ on: ["fasting"] }), {
        [`GET ${P}/fasts`]: ok({ fasts: [open] }),
        [`PATCH ${P}/fasts/${open.id}`]: ({ body }) => {
          sent.push(body);
          return ok({ fast: { ...open, endedAt: new Date().toISOString(), version: 2 } });
        },
      }),
    );
    await renderAt("/today");
    const row = await screen.findByRole("button", { name: / of 16 h/ });
    fireEvent.click(row);
    // The fast's own screen, then its end sheet.
    const ends = await screen.findAllByRole("button", { name: c.fast.end });
    fireEvent.click(ends[0] as HTMLElement);
    const submit = await screen.findAllByRole("button", { name: c.fast.end });
    fireEvent.click(submit.at(-1) as HTMLElement);
    await waitFor(() => expect(sent).toHaveLength(1));
    const patch = sent[0] as { version: number; endedAt: string };
    expect(patch.version).toBe(1);
    expect(Math.abs(Date.parse(patch.endedAt) - Date.now())).toBeLessThan(60_000);
  });

  it("is never shown under 18, even when turned on", async () => {
    stubApi({
      ...today(answer(), withCheckIn({ on: ["weight", "fasting"] })),
      [`GET ${P}/profile`]: ok({ profile: profile(addDays(TODAY, -365 * 15)) }),
    });
    await renderAt("/today");
    await screen.findByRole("button", { name: new RegExp(c.card.addLabel(c.things.weight)) });
    expect(screen.queryByRole("button", { name: new RegExp(c.card.startFast) })).toBeNull();
  });
});

describe("mood, mindfulness and sleep from Today", () => {
  it("logs a mood with a tag from the member's list", async () => {
    const sent: unknown[] = [];
    stubApi(
      today(answer(), withCheckIn({ on: ["mood"], moodTags: ["Work", "Garden"] }), {
        [`POST ${P}/mood-entries`]: ({ body }) => {
          sent.push(body);
          return { status: 201, body: { entry: body } };
        },
      }),
    );
    await renderAt("/today");
    fireEvent.click(
      await screen.findByRole("button", { name: new RegExp(c.card.addLabel(c.things.mood)) }),
    );
    fireEvent.click(await screen.findByRole("button", { name: `4 ${c.moods[4]}` }));
    fireEvent.click(screen.getByRole("button", { name: "Garden" }));
    fireEvent.click(screen.getByRole("button", { name: c.mood.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ localDate: TODAY, mood: 4, energy: null, tags: ["Garden"] });
  });

  it("logs a typed mindfulness session", async () => {
    const sent: unknown[] = [];
    stubApi(
      today(answer(), withCheckIn({ on: ["mindfulness"] }), {
        [`POST ${P}/mindful-sessions`]: ({ body }) => {
          sent.push(body);
          return { status: 201, body: { session: body } };
        },
      }),
    );
    await renderAt("/today");
    fireEvent.click(
      await screen.findByRole("button", {
        name: new RegExp(c.card.addLabel(c.things.mindfulness)),
      }),
    );
    fireEvent.change(await screen.findByLabelText(c.mindful.minutes), {
      target: { value: "15" },
    });
    fireEvent.click(screen.getByRole("button", { name: c.mindful.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ localDate: TODAY, minutes: 15, kind: "meditation" });
  });

  it("logs a night that ended today, as two moments, on the day woken", async () => {
    const sent: unknown[] = [];
    stubApi(
      today(answer(), withCheckIn({ on: ["sleep"] }), {
        [`GET ${P}/sleep-sessions`]: ok({ sessions: [] }),
        [`POST ${P}/sleep-sessions`]: ({ body }) => {
          sent.push(body);
          return { status: 201, body: { session: body } };
        },
      }),
    );
    await renderAt("/today");
    fireEvent.click(
      await screen.findByRole("button", { name: new RegExp(c.card.addLabel(c.things.sleep)) }),
    );
    const bed = `${addDays(TODAY, -1)}T22:00`;
    const wake = `${TODAY}T00:00`;
    fireEvent.change(await screen.findByLabelText(c.sleep.bedtime), { target: { value: bed } });
    fireEvent.change(screen.getByLabelText(c.sleep.wake), { target: { value: wake } });
    fireEvent.click(screen.getByRole("button", { name: c.sleep.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      localDate: TODAY,
      startedAt: momentOf(bed, ZONE),
      endedAt: momentOf(wake, ZONE),
    });
  });
});

describe("Mood tags under More", () => {
  it("saves the member's list in their settings, and nothing else", async () => {
    const sent: PutSettingsRequest[] = [];
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 4 }),
      [`PUT ${P}/settings`]: ({ body }) => {
        sent.push(body as PutSettingsRequest);
        return ok({ settings: (body as PutSettingsRequest).settings, version: 5 });
      },
    });
    await renderAt("/more/check-in/mood-tags");
    fireEvent.change(await screen.findByLabelText(c.tags.newTag), { target: { value: "Garden" } });
    fireEvent.click(screen.getByRole("button", { name: c.tags.add }));
    fireEvent.click(screen.getByRole("button", { name: strings.settings.save }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.version).toBe(4);
    expect(sent[0]?.settings.checkIn.moodTags).toEqual([
      ...DEFAULT_SETTINGS.checkIn.moodTags,
      "Garden",
    ]);
    expect({
      ...sent[0]?.settings,
      checkIn: { ...sent[0]?.settings.checkIn, moodTags: [] },
    }).toEqual({ ...DEFAULT_SETTINGS, checkIn: { ...DEFAULT_SETTINGS.checkIn, moodTags: [] } });
  });
});

/** An `XMLHttpRequest` that answers a photo's bytes as the API does, reporting progress. */
function fakeUpload(sent: { url: string; bytes: number }[], answerBody: () => unknown) {
  class FakeRequest {
    upload: { onprogress: ((e: ProgressEvent) => void) | null } = { onprogress: null };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    responseType = "";
    status = 0;
    responseText = "";
    private url = "";
    open(_method: string, url: string) {
      this.url = url;
    }
    abort() {
      this.onabort?.();
    }
    send(body: Blob) {
      sent.push({ url: this.url, bytes: body.size });
      queueMicrotask(() => {
        this.upload.onprogress?.({
          lengthComputable: true,
          loaded: body.size,
          total: body.size,
        } as ProgressEvent);
        this.status = 200;
        this.responseText = JSON.stringify(answerBody());
        this.onload?.();
      });
    }
  }
  vi.stubGlobal("XMLHttpRequest", FakeRequest);
}

describe("progress photos", () => {
  it("sends a photo in two steps and places it in its pose on the day", async () => {
    const assetId = { value: "" };
    const declared: unknown[] = [];
    const placed: unknown[] = [];
    const uploads: { url: string; bytes: number }[] = [];
    let photos: ProgressPhoto[] = [];
    const asset = (status: "pending" | "stored") => ({
      asset: {
        id: assetId.value,
        profileId: alexMe.member.id,
        kind: "photo",
        contentType: status === "stored" ? "image/jpeg" : null,
        bytes: 4,
        sha256: "0".repeat(64),
        status,
        version: 1,
        createdAt: T,
        updatedAt: T,
      },
    });
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/progress-photos`]: () => ok({ photos }),
      [`POST ${P}/assets`]: ({ body }) => {
        declared.push(body);
        assetId.value = (body as { id: string }).id;
        return { status: 201, body: asset("pending") };
      },
      [`POST ${P}/progress-photos`]: ({ body }) => {
        placed.push(body);
        const sent = body as { id: string; assetId: string; pose: "front"; localDate: string };
        const photo: ProgressPhoto = {
          id: sent.id,
          localDate: sent.localDate,
          pose: sent.pose,
          assetId: sent.assetId,
          displayAssetId: null,
          thumbAssetId: null,
          width: null,
          height: null,
          version: 1,
          createdAt: T,
          updatedAt: T,
        };
        photos = [photo];
        return { status: 201, body: { photo } };
      },
    });
    fakeUpload(uploads, () => asset("stored"));
    await renderAt(`/check-in/photos?day=${TODAY}`);
    const input = await screen.findByLabelText(c.photos.addPose(c.photos.poses.front));
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], "front.jpg", {
      type: "image/jpeg",
    });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(placed).toHaveLength(1));
    // The digest the first step declares is the file's own.
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    expect(declared[0]).toMatchObject({ kind: "photo", bytes: 4, sha256: hex });
    expect(uploads).toEqual([{ url: `/api/v1${P}/assets/${assetId.value}/content`, bytes: 4 }]);
    expect(placed[0]).toMatchObject({ localDate: TODAY, pose: "front", assetId: assetId.value });
    // Then it is drawn from the API's own address, never from a saved copy.
    const shown = await screen.findByRole("img", {
      name: c.photos.alt(c.photos.poses.front, strings.today.longDay(TODAY)),
    });
    expect(shown.getAttribute("src")).toContain(`/api/v1${P}/progress-photos/`);
  });

  it("refuses a photo over 20 MB before sending a byte", async () => {
    const calls = stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/progress-photos`]: ok({ photos: [] }),
    });
    await renderAt(`/check-in/photos?day=${TODAY}`);
    const input = await screen.findByLabelText(c.photos.addPose(c.photos.poses.side));
    const big = new File([new Uint8Array(1)], "big.jpg", { type: "image/jpeg" });
    Object.defineProperty(big, "size", { value: 21 * 1024 * 1024 });
    fireEvent.change(input, { target: { files: [big] } });
    await screen.findByText(c.photos.failed.size);
    expect(calls.some((call) => call.startsWith("POST"))).toBe(false);
  });
});
