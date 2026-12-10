import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LAST_NIGHT,
  MOCK_NOW,
  MOCK_ZONE,
  NIGHT_WITH_STAGES,
  OPEN_FAST,
  PAST_TARGET_FAST,
  TODAY_MOODS,
} from "../../mock/checkIn";
import { strings } from "../../strings";
import { FastScreen, StartFastSheet } from "./FastingScreens";
import { dayTime, fastShare, fastTargetAt, localOf, momentOf } from "./format";
import { TimerScreen } from "./MindfulnessScreens";
import { MoodSheet, MoodTagsScreen, STARTING_TAGS } from "./MoodScreens";
import { asleepMinutes, SleepSheet, stageMinutes, startingTimes } from "./SleepScreens";

// T2.10: the rules the new Check-in screens hold before anything is
// connected (feature spec §24 to §27).

afterEach(cleanup);

const c = strings.checkIn;
const NOTHING = () => {};

/** Draws a screen inside a router, for the links it holds. */
async function show(ui: ReactNode) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => ui }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await act(async () => {
    await router.load();
  });
  const result = render(<RouterProvider router={router} />);
  await act(async () => {});
  return result;
}

describe("local times and moments (§18.2)", () => {
  it("reads a moment in the member's zone and back", () => {
    expect(localOf("2026-11-30T04:10:00Z", "America/New_York")).toBe("2026-11-29T23:10");
    expect(momentOf("2026-11-29T23:10", "America/New_York")).toBe("2026-11-30T04:10:00.000Z");
    expect(dayTime("2026-11-30T04:10:00Z", "America/New_York")).toBe("Sun 29 Nov, 23:10");
  });

  it("keeps a night across a clock change as long as it really was", () => {
    // New York moved its clocks back at 02:00 on 1 Nov 2026: 23:00 to 07:00 was nine hours.
    const bed = momentOf("2026-10-31T23:00", "America/New_York");
    const wake = momentOf("2026-11-01T07:00", "America/New_York");
    expect((Date.parse(wake) - Date.parse(bed)) / 3_600_000).toBe(9);
  });

  it("takes the first of a repeated time and moves a skipped one on", () => {
    expect(momentOf("2026-11-01T01:30", "America/New_York")).toBe("2026-11-01T05:30:00.000Z");
    expect(localOf(momentOf("2026-03-08T02:30", "America/New_York"), "America/New_York")).toBe(
      "2026-03-08T03:30",
    );
  });
});

describe("a fast (§24)", () => {
  it("is worked out from its start: share, target time, and full once past it", () => {
    expect(fastShare(OPEN_FAST, MOCK_NOW)).toBeCloseTo(800 / 960);
    expect(fastTargetAt(OPEN_FAST)).toBe("2026-11-30T20:20:00.000Z");
    expect(fastShare(PAST_TARGET_FAST, MOCK_NOW)).toBe(1);
    expect(fastShare({ ...OPEN_FAST, targetHours: null }, MOCK_NOW)).toBe(0);
  });

  it("says 'Target reached' past its target, and nothing that praises or warns", () => {
    render(
      <FastScreen
        fast={PAST_TARGET_FAST}
        now={MOCK_NOW}
        timeZone={MOCK_ZONE}
        sheet={null}
        status="ready"
        offline={false}
        onOpenSheet={NOTHING}
        onEnd={NOTHING}
        onChange={NOTHING}
        onDelete={NOTHING}
        onCloseSheet={NOTHING}
      />,
    );
    expect(screen.getByText("16 h 40 min of 16 h")).toBeTruthy();
    expect(screen.getByText(c.fast.reached("12:00"))).toBeTruthy();
  });

  it("refuses a start later than now", () => {
    const onStart = vi.fn();
    render(
      <StartFastSheet
        now={MOCK_NOW}
        timeZone={MOCK_ZONE}
        usualTarget={16}
        open={null}
        under18={false}
        draft={{ earlier: "2026-11-30T14:00" }}
        status="ready"
        offline={false}
        onStart={onStart}
        onOpenFast={NOTHING}
        onClose={NOTHING}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: c.fast.start }));
    expect(onStart).not.toHaveBeenCalled();
    expect(screen.getByText(c.fast.notLater)).toBeTruthy();
  });

  it("is not offered under 18, and a second start is met by the open fast", () => {
    const { unmount } = render(
      <StartFastSheet
        now={MOCK_NOW}
        timeZone={MOCK_ZONE}
        usualTarget={16}
        open={null}
        under18
        status="ready"
        offline={false}
        onStart={NOTHING}
        onOpenFast={NOTHING}
        onClose={NOTHING}
      />,
    );
    expect(screen.getByText(c.fast.under18)).toBeTruthy();
    expect(screen.queryByRole("button", { name: c.fast.start })).toBeNull();
    unmount();
    render(
      <StartFastSheet
        now={MOCK_NOW}
        timeZone={MOCK_ZONE}
        usualTarget={16}
        open={OPEN_FAST}
        under18={false}
        status="ready"
        offline={false}
        onStart={NOTHING}
        onOpenFast={NOTHING}
        onClose={NOTHING}
      />,
    );
    expect(screen.getByText(c.fast.alreadyOpen)).toBeTruthy();
  });

  it("refuses an end before its start", () => {
    const onEnd = vi.fn();
    render(
      <FastScreen
        fast={OPEN_FAST}
        now={MOCK_NOW}
        timeZone={MOCK_ZONE}
        sheet="end"
        draft={{ end: "2026-11-29T21:00" }}
        status="ready"
        offline={false}
        onOpenSheet={NOTHING}
        onEnd={onEnd}
        onChange={NOTHING}
        onDelete={NOTHING}
        onCloseSheet={NOTHING}
      />,
    );
    const ends = screen.getAllByRole("button", { name: c.fast.end });
    fireEvent.click(ends.at(-1) as HTMLElement);
    expect(onEnd).not.toHaveBeenCalled();
    expect(screen.getByText(c.fast.endBeforeStart)).toBeTruthy();
  });
});

describe("mood (§25)", () => {
  const sheet = (props: Partial<Parameters<typeof MoodSheet>[0]>) => (
    <MoodSheet
      date="2026-11-30"
      today="2026-11-30"
      now="12:40"
      entries={[]}
      tagList={["Work", "Rest"]}
      status="ready"
      offline={false}
      links={{ editTags: { to: "/" }, history: { to: "/" } }}
      onSave={NOTHING}
      onOpen={NOTHING}
      onDelete={NOTHING}
      onClose={NOTHING}
      {...props}
    />
  );

  it("needs at least one part, and saves a mood alone", async () => {
    const onSave = vi.fn();
    await show(sheet({ onSave }));
    fireEvent.click(screen.getByRole("button", { name: c.mood.save }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(c.mood.needsOne)).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: /^4 Good/ })[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: c.mood.save }));
    expect(onSave).toHaveBeenCalledWith({
      time: "12:40",
      mood: 4,
      energy: null,
      tags: [],
      note: null,
    });
  });

  it("keeps a tag no longer in the list as a word on the entry", async () => {
    await show(sheet({ entries: TODAY_MOODS, entry: TODAY_MOODS[2] }));
    const gym = screen.getByRole("button", { name: /^Gym/ });
    expect(gym.textContent).toContain(c.mood.notInList);
    expect(gym.getAttribute("aria-pressed")).toBe("true");
  });

  it("turns other tags off once ten are on", async () => {
    const list = Array.from({ length: 12 }, (_, i) => `T${i}`);
    await show(sheet({ tagList: list, draft: { tags: list.slice(0, 10) } }));
    expect(screen.getByRole("button", { name: "T11" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText(c.mood.tagsAtCap)).toBeTruthy();
  });
});

describe("mood tags (§29.3)", () => {
  it("puts the starting list back beside the member's own, once each", () => {
    const onSave = vi.fn();
    render(
      <MoodTagsScreen tags={["Coffee", "work"]} status="ready" offline={false} onSave={onSave} />,
    );
    fireEvent.click(screen.getByRole("button", { name: c.tags.starting }));
    fireEvent.click(screen.getByRole("button", { name: strings.settings.save }));
    expect(onSave).toHaveBeenCalledWith([
      "Coffee",
      "work",
      ...STARTING_TAGS.filter((tag) => tag !== "Work"),
    ]);
  });
});

describe("the timer (§26.2)", () => {
  it("shows the time gone and left, and nothing but Pause and End", () => {
    render(
      <TimerScreen
        state={{ step: "running", length: 10, kind: "meditation", goneSeconds: 252, paused: false }}
        today="2026-11-30"
        now="12:40"
        tone
        cannot={[]}
        status="ready"
        offline={false}
        onTone={NOTHING}
        onStart={NOTHING}
        onPause={NOTHING}
        onResume={NOTHING}
        onEnd={NOTHING}
        onSave={NOTHING}
        onSaveOne={NOTHING}
        onDiscard={NOTHING}
      />,
    );
    expect(screen.getByText("4:12")).toBeTruthy();
    expect(screen.getByText("5:48")).toBeTruthy();
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
      c.timer.pause,
      c.timer.end,
    ]);
  });
});

describe("sleep (§27)", () => {
  it("counts a typed night whole, and a night with stages less its time awake", () => {
    expect(asleepMinutes(LAST_NIGHT)).toBe(460);
    const totals = stageMinutes(NIGHT_WITH_STAGES);
    expect(totals.light + totals.deep + totals.rem + totals.awake).toBe(475);
    expect(asleepMinutes(NIGHT_WITH_STAGES)).toBe(475 - totals.awake);
  });

  it("begins the bedtime on the day before when its time is later than the wake time", () => {
    expect(startingTimes("2026-11-30", { bed: "23:00", wake: "07:00" })).toEqual({
      bed: "2026-11-29T23:00",
      wake: "2026-11-30T07:00",
    });
    expect(startingTimes("2026-11-30", { bed: "13:00", wake: "14:00" })).toEqual({
      bed: "2026-11-30T13:00",
      wake: "2026-11-30T14:00",
    });
  });

  const sleepSheet = (props: Partial<Parameters<typeof SleepSheet>[0]>) => (
    <SleepSheet
      date="2026-11-30"
      today="2026-11-30"
      now={MOCK_NOW}
      timeZone={MOCK_ZONE}
      usual={{ bed: "23:00", wake: "07:00" }}
      sessions={[]}
      status="ready"
      offline={false}
      links={{ history: { to: "/" } }}
      onSave={NOTHING}
      onOpen={NOTHING}
      onDelete={NOTHING}
      onClose={NOTHING}
      {...props}
    />
  );

  it("refuses a wake time before the bedtime, and one more than 24 hours after", async () => {
    const onSave = vi.fn();
    const { unmount } = await show(
      sleepSheet({ onSave, draft: { bed: "2026-11-29T23:00", wake: "2026-11-29T22:00" } }),
    );
    fireEvent.click(screen.getByRole("button", { name: c.sleep.save }));
    expect(screen.getByText(c.sleep.wakeAfterBed)).toBeTruthy();
    unmount();
    await show(
      sleepSheet({ onSave, draft: { bed: "2026-11-28T23:00", wake: "2026-11-30T07:00" } }),
    );
    fireEvent.click(screen.getByRole("button", { name: c.sleep.save }));
    expect(screen.getByText(c.sleep.tooLong)).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("says which sleep an overlap is with, and still saves it", async () => {
    const onSave = vi.fn();
    await show(
      sleepSheet({
        onSave,
        sessions: [LAST_NIGHT],
        draft: { bed: "2026-11-30T05:30", wake: "2026-11-30T08:00" },
      }),
    );
    expect(screen.getByText(c.sleep.overlap("23:10", "06:50"))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: c.sleep.save }));
    expect(onSave).toHaveBeenCalled();
  });

  it("says before saving that moving a night with stages removes them", async () => {
    await show(
      sleepSheet({
        date: NIGHT_WITH_STAGES.date,
        session: NIGHT_WITH_STAGES,
        draft: { bed: "2026-11-28T22:10", wake: "2026-11-29T06:35" },
      }),
    );
    expect(screen.getByText(c.sleep.stagesGo)).toBeTruthy();
  });
});
