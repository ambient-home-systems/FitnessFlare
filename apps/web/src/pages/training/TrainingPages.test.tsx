import {
  type CreatePlanRequest,
  type CreateRoutineRequest,
  DEFAULT_SETTINGS,
  type MeResponse,
  type Routine,
  type TrainingPlan,
} from "@fitnessflare/schema";
import {
  alexMe,
  benchPress,
  catalogSummaries,
  FIXTURE_TIME,
  ownExercises,
  squat,
  squatWhole,
  strengthDay,
} from "@fitnessflare/schema/fixtures";
import { onlineManager } from "@tanstack/react-query";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../test-utils";

// T3.13's checks on real data: the library searched on the phone, also with
// no connection; a routine made and put on a plan; an exercise opened with
// its credit; and Exercise library and Credits under More.

const P = `/profiles/${alexMe.member.id}`;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
const t = strings.training;

type Answers = Record<string, StubAnswer | ((r: StubRequest) => StubAnswer)>;
const base = (extra: Answers = {}): Answers => ({
  "GET /me": ok(alexMe),
  [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 0 }),
  [`GET ${P}/catalog/exercises`]: ok({ exercises: catalogSummaries }),
  [`GET ${P}/exercises`]: ok({ exercises: ownExercises }),
  [`GET ${P}/exercise-settings`]: ok({ settings: [] }),
  [`GET ${P}/routines`]: ok({ routines: [] }),
  [`GET ${P}/training-plans`]: ok({ plans: [] }),
  [`GET ${P}/workouts`]: ok({ workouts: [] }),
  ...extra,
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  // TanStack Query's own idea of the connection is global.
  onlineManager.setOnline(true);
  markSignedIn();
});

const rowNames = () =>
  screen
    .getAllByRole("link")
    .map((link) => link.textContent ?? "")
    .filter((text) => text.length > 0);

describe("the exercise library on real data", () => {
  it("lists the catalog and the household's own, and searches on the phone", async () => {
    const calls = stubApi(base());
    await renderAt("/training/exercises");
    expect(await screen.findByText(squat.name)).toBeTruthy();
    expect(screen.getByText(ownExercises[0]?.name ?? "")).toBeTruthy();
    const before = calls.length;
    fireEvent.change(screen.getByRole("searchbox", { name: t.library.search }), {
      target: { value: "bench" },
    });
    await waitFor(() => expect(screen.queryByText(squat.name)).toBeNull());
    expect(screen.getByText(benchPress.name)).toBeTruthy();
    // Nothing is asked of the server to search.
    expect(calls.slice(before).filter((call) => call.includes("exercises"))).toEqual([]);
  });

  it("searches with no connection, from what the phone holds", async () => {
    stubApi(base());
    await renderAt("/training/exercises");
    expect(await screen.findByText(squat.name)).toBeTruthy();
    const offline = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    window.dispatchEvent(new Event("offline"));
    fireEvent.change(screen.getByRole("searchbox", { name: t.library.search }), {
      target: { value: "squat" },
    });
    await waitFor(() => expect(screen.queryByText(benchPress.name)).toBeNull());
    expect(screen.getByText(squat.name)).toBeTruthy();
    expect(rowNames().some((text) => text.includes(squat.name))).toBe(true);
    offline.mockRestore();
  });

  it("says the library is not set up before it is brought in", async () => {
    stubApi(base({ [`GET ${P}/catalog/exercises`]: ok({ exercises: [] }) }));
    await renderAt("/training/exercises");
    expect(await screen.findByText(ownExercises[0]?.name ?? "")).toBeTruthy();
    expect(screen.getByText(t.library.notSetUp)).toBeTruthy();
  });

  it("opens a catalog exercise with its instructions and its credit", async () => {
    stubApi(base({ [`GET ${P}/catalog/exercises/${squat.id}`]: ok({ exercise: squatWhole }) }));
    await renderAt(`/training/exercises/${encodeURIComponent(squat.ref)}`);
    expect(await screen.findByText(squatWhole.instructions[0] ?? "")).toBeTruthy();
    const images = screen.queryAllByRole("img").filter((img) => img.tagName === "IMG");
    for (const image of images) {
      expect(image.getAttribute("src")).toMatch(new RegExp(`^/api/v1${P}/catalog/images/`));
    }
  });
});

describe("routines and the plan on real data", () => {
  it("makes a routine from the library", async () => {
    let sent: CreateRoutineRequest | null = null;
    const answers = base({
      [`POST ${P}/routines`]: ({ body }) => {
        sent = body as CreateRoutineRequest;
        const routine: Routine = {
          ...sent,
          archived: false,
          version: 1,
          createdAt: FIXTURE_TIME,
          updatedAt: FIXTURE_TIME,
        };
        answers[`GET ${P}/routines`] = ok({ routines: [routine] });
        return { status: 201, body: { routine } };
      },
    });
    stubApi(answers);
    const { router } = await renderAt("/training/routines/new");
    fireEvent.change(await screen.findByLabelText(t.routineEditor.name), {
      target: { value: "Legs" },
    });
    fireEvent.click(screen.getByRole("button", { name: t.routineEditor.addExercise }));
    const sheet = await screen.findByRole("dialog", { name: t.library.chooser.title });
    fireEvent.click(within(sheet).getByText(squat.name));
    fireEvent.click(within(sheet).getByRole("button", { name: t.library.chooser.add(1) }));
    fireEvent.click(screen.getByRole("button", { name: t.routineEditor.save }));

    await waitFor(() => expect(sent).not.toBeNull());
    const request = sent as unknown as CreateRoutineRequest;
    expect(request.name).toBe("Legs");
    expect(request.items).toHaveLength(1);
    expect(request.items[0]).toMatchObject({
      exerciseRef: squat.ref,
      name: squat.name,
      records: "weight_reps",
      rule: { kind: "add_when_done" },
      sets: [{ kind: "work", reps: 8, weightKg: null }],
    });
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/training/routines/${request.id}`),
    );
    // The routine opened is titled by its own name.
    expect(await screen.findByRole("heading", { level: 1, name: "Legs" })).toBeTruthy();
  });

  it("puts a routine on a new plan", async () => {
    let sent: CreatePlanRequest | null = null;
    stubApi(
      base({
        [`GET ${P}/routines`]: ok({ routines: [strengthDay] }),
        [`POST ${P}/training-plans`]: ({ body }) => {
          sent = body as CreatePlanRequest;
          const plan: TrainingPlan = {
            ...sent,
            version: 1,
            createdAt: FIXTURE_TIME,
            updatedAt: FIXTURE_TIME,
          };
          return { status: 201, body: { plan } };
        },
      }),
    );
    await renderAt("/training/plan/edit");
    fireEvent.change(await screen.findByLabelText(t.planEditor.name), {
      target: { value: "Twice a week" },
    });
    fireEvent.change(screen.getByLabelText(strings.goals.weekdays.monday), {
      target: { value: strengthDay.id },
    });
    fireEvent.click(screen.getByRole("button", { name: t.planEditor.save }));
    await waitFor(() => expect(sent).not.toBeNull());
    const request = sent as unknown as CreatePlanRequest;
    expect(request.name).toBe("Twice a week");
    expect(request.weeks).toHaveLength(1);
    expect(request.weeks[0]?.monday).toBe(strengthDay.id);
    expect(request.endsOn).toBeNull();
  });

  it("stops the plan in force by ending it yesterday", async () => {
    const plan: TrainingPlan = {
      id: "01900000-0000-7000-8000-0000000000aa",
      name: "Autumn",
      weeks: [
        {
          monday: strengthDay.id,
          tuesday: null,
          wednesday: null,
          thursday: null,
          friday: null,
          saturday: null,
          sunday: null,
        },
      ],
      startsOn: "2026-01-05",
      endsOn: null,
      version: 3,
      createdAt: FIXTURE_TIME,
      updatedAt: FIXTURE_TIME,
    };
    let sent: unknown = null;
    stubApi(
      base({
        [`GET ${P}/routines`]: ok({ routines: [strengthDay] }),
        [`GET ${P}/training-plans`]: ok({ plans: [plan] }),
        [`PUT ${P}/training-plans/${plan.id}`]: ({ body }) => {
          sent = body;
          return ok({ plan: { ...plan, ...(body as object), version: 4 } });
        },
      }),
    );
    await renderAt("/training/plan");
    fireEvent.click(await screen.findByRole("button", { name: t.plan.stop }));
    const sheet = await screen.findByRole("dialog");
    fireEvent.click(within(sheet).getByRole("button", { name: t.plan.stopSheet.confirm }));
    await waitFor(() => expect(sent).not.toBeNull());
    expect(sent).toMatchObject({ version: 3, startsOn: "2026-01-05" });
    expect((sent as { endsOn: string }).endsOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("Exercise library and Credits under More", () => {
  const owner: MeResponse = alexMe;
  const member: MeResponse = { ...alexMe, member: { ...alexMe.member, role: "member" } };

  it("lets the owner bring the library in, after saying what will happen", async () => {
    const started: unknown[] = [];
    stubApi({
      ...base(),
      "GET /me": ok(owner),
      [`GET ${P}/catalog/imports`]: ok({
        import: null,
        sources: [
          {
            source: "free_exercise_db",
            exercises: 0,
            retired: 0,
            pictures: 0,
            lastImportedAt: null,
          },
          { source: "wger", exercises: 0, retired: 0, pictures: 0, lastImportedAt: null },
        ],
      }),
      [`POST ${P}/catalog/imports`]: ({ body }) => {
        started.push(body);
        return { status: 500, body: { error: { code: "internal", message: "Stop here" } } };
      },
    });
    await renderAt("/more/exercise-library");
    fireEvent.click(await screen.findByRole("button", { name: t.sources.bringIn }));
    // Nothing starts before the member has read what will happen.
    expect(started).toEqual([]);
    const sheet = await screen.findByRole("dialog");
    fireEvent.click(within(sheet).getByRole("button", { name: t.sources.confirm.go }));
    await waitFor(() => expect(started).toHaveLength(1));
    expect(started[0]).toMatchObject({ id: expect.any(String) });
  });

  it("is not there for a member who is not the owner or an admin", async () => {
    stubApi({ ...base(), "GET /me": ok(member) });
    const { router } = await renderAt("/more/exercise-library");
    await waitFor(() => expect(router.state.location.pathname).toBe("/more"));
  });

  it("shows Credits to every member", async () => {
    stubApi({
      ...base(),
      "GET /me": ok(member),
      [`GET ${P}/catalog/sources`]: ok({
        sources: [
          {
            source: "wger",
            exercises: 906,
            retired: 0,
            pictures: 391,
            lastImportedAt: "2026-12-21T12:00:00.000Z",
          },
        ],
      }),
    });
    await renderAt("/more/credits");
    expect(await screen.findByText(t.sourceNames.wger)).toBeTruthy();
  });
});
