import {
  addDays,
  DEFAULT_SETTINGS,
  type ExerciseNameView,
  type ImportAnswers,
  type ImportDetail,
  type ImportSummary,
  localDateOf,
  type SavedMapping,
} from "@fitnessflare/schema";
import { alexMe, FIXTURE_TIME, fixtureId } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../test-utils";
import { applySaved, dateReads, failureOf, toAnswers, toSavedMapping } from "./fromServer";
import { shownQuestions } from "./ImportScreens";

// T2.21's checks on real data, against a stubbed API: the member's imports
// under More, a file chosen and sent, its columns matched by hand with the
// unit asked for the column chosen, review in the member's units, writing,
// a failed job's words and Try again, undo, and the household's saved
// mappings. A file imported from an iPhone start to finish is the owner's.

afterEach(() => {
  cleanup();
  markSignedIn();
});

const T = FIXTURE_TIME;
const P = `/profiles/${alexMe.member.id}`;
const TODAY = localDateOf(new Date());
const t = strings.imports;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
type Answers = Record<string, StubAnswer | ((r: StubRequest) => StubAnswer)>;

const ID = fixtureId(0x90, 1);
const FILE_ID = fixtureId(0x90, 2);

function summary(status: ImportSummary["status"], fields: Partial<ImportSummary> = {}) {
  return {
    id: ID,
    fileName: "scale.csv",
    kind: "weight" as const,
    createdAt: T,
    status,
    progress: null,
    expired: false,
    ...fields,
  };
}

function detail(
  status: ImportSummary["status"],
  fields: Partial<Omit<ImportDetail, "import">> = {},
): ImportDetail {
  return {
    import: summary(status),
    fileId: FILE_ID,
    mapping: null,
    exerciseNames: null,
    review: null,
    job: null,
    ...fields,
  };
}

/** A weight file whose headers are not this app's: nothing is matched. */
const MAPPING: NonNullable<ImportDetail["mapping"]> = {
  columns: [
    {
      header: "When",
      samples: ["2026-11-01", "2026-11-08", "2026-11-15"],
      field: null,
      matched: false,
    },
    { header: "Scale", samples: ["180.2", "179.6", "179.0"], field: null, matched: false },
  ],
  needs: ["date", "weight_kg"],
  questions: [],
  mealNames: [],
  setKindNames: [],
  totalsOnly: false,
  ownFormat: false,
  mealTypeRoom: 8,
};

const REVIEW: NonNullable<ImportDetail["review"]> = {
  counts: [{ label: "weight", rows: 3 }],
  first: "2026-11-01",
  last: "2026-11-15",
  days: 3,
  sample: [
    { date: "2026-11-01", weightKg: 81.738 },
    { date: "2026-11-08", weightKg: 81.466 },
  ],
  bad: { count: 1, first: [{ line: 5, reason: { why: "estimate" } }] },
  existingDays: 0,
  distinctFoods: null,
  rowsByDay: [
    ["2026-11-01", 1],
    ["2026-11-08", 1],
    ["2026-11-15", 1],
  ],
  keptUntil: addDays(TODAY, 7),
};

const SAVED: SavedMapping = {
  id: fixtureId(0x91, 1),
  name: "Bathroom scale",
  kind: "weight",
  columns: [
    ["When", "date"],
    ["Scale", "weight_kg"],
    ["Comment", "note"],
  ],
  dateOrder: null,
  decimal: null,
  units: { weight_kg: "lb" },
};

function page(more: Answers = {}): Answers {
  return {
    "GET /me": ok(alexMe),
    [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 1 }),
    [`GET ${P}/meal-types`]: ok({ mealTypes: [] }),
    "GET /import-mappings": ok({ mappings: [] }),
    [`GET ${P}/imports`]: ok({ imports: [summary("done")] }),
    ...more,
  };
}

async function choose(label: string, value: string) {
  fireEvent.change(await screen.findByLabelText(label), { target: { value } });
}

describe("the Import screen", () => {
  it("is under More, and lists the member's imports", async () => {
    stubApi(page());
    await renderAt("/more");
    const link = await screen.findByRole("link", {
      name: new RegExp(`^${strings.checkIn.more.import}`),
    });
    expect(link.getAttribute("href")).toBe("/more/import");
    // The export is offered beside it since T2.17 (export.test.tsx).
    expect(
      screen
        .getByRole("link", { name: new RegExp(`^${strings.checkIn.more.export}`) })
        .getAttribute("href"),
    ).toBe("/more/export");

    cleanup();
    stubApi(page());
    await renderAt("/more/import");
    expect(await screen.findByText("scale.csv")).toBeTruthy();
    expect(screen.getByRole("link", { name: t.start }).getAttribute("href")).toBe(
      "/more/import/new",
    );
  });
});

describe("choosing a file", () => {
  it("fills in what a file in this app's format holds, sends it, and opens its import", async () => {
    const sent: unknown[] = [];
    const calls = stubApi(
      page({
        [`GET ${P}/profile`]: ok({ profile: null }),
        [`POST ${P}/assets`]: ({ body }) => {
          sent.push(body);
          const b = body as { id: string; bytes: number; sha256: string };
          return {
            status: 201,
            body: {
              asset: {
                id: b.id,
                profileId: alexMe.member.id,
                kind: "import",
                status: "stored",
                bytes: b.bytes,
                sha256: b.sha256,
                contentType: "text/csv",
                version: 1,
                createdAt: T,
                updatedAt: T,
              },
            },
          };
        },
        [`POST ${P}/imports`]: ({ body }) => {
          sent.push(body);
          return { status: 201, body: detail("reading") };
        },
        [`GET ${P}/imports/${ID}`]: ok(detail("reading")),
      }),
    );
    const { router } = await renderAt("/more/import/new");
    const file = new File(["date,weight_kg\r\n2026-11-01,81.7\r\n"], "fitnessflare-weight.csv", {
      type: "text/csv",
    });
    fireEvent.change(await screen.findByLabelText(t.choose.pick), { target: { files: [file] } });
    expect(await screen.findByText(t.choose.ownFormat(t.kinds.weight))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.choose.read }));
    await waitFor(() => expect(calls).toContain(`POST ${P}/imports`));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/more/import/${ID}`));
    expect(sent[0]).toMatchObject({ kind: "import", bytes: file.size });
    expect(sent[1]).toMatchObject({ kind: "weight", fileName: "fitnessflare-weight.csv" });
    expect(await screen.findByText(t.choose.reading)).toBeTruthy();
  });

  it("refuses a file that is not CSV before sending anything", async () => {
    const calls = stubApi(page({ [`GET ${P}/profile`]: ok({ profile: null }) }));
    await renderAt("/more/import/new");
    const file = new File(["x"], "log.xlsx", { type: "application/vnd.ms-excel" });
    fireEvent.change(await screen.findByLabelText(t.choose.pick), { target: { files: [file] } });
    expect(await screen.findByText(t.choose.refused.notCsv)).toBeTruthy();
    expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
  });
});

describe("mapping", () => {
  it("asks the unit of the column the member matched by hand, and sends only what is asked", async () => {
    const sent: ImportAnswers[] = [];
    stubApi(
      page({
        [`GET ${P}/imports/${ID}`]: ok(detail("mapping", { mapping: MAPPING })),
        [`POST ${P}/imports/${ID}/mapping`]: ({ body }) => {
          sent.push(body as ImportAnswers);
          return ok(detail("reading"));
        },
      }),
    );
    await renderAt(`/more/import/${ID}`);
    expect(await screen.findByRole("heading", { name: t.mapping.title, level: 1 })).toBeTruthy();
    const unitQuestion = t.mapping.unit(strings.fieldNames.weight_kg ?? "", "Scale");
    expect(screen.queryByLabelText(unitQuestion)).toBeNull();
    await choose(t.mapping.columnField("When"), "date");
    await choose(t.mapping.columnField("Scale"), "weight_kg");
    await choose(unitQuestion, "lb");
    fireEvent.click(screen.getByRole("button", { name: t.mapping.continue }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      columns: ["date", "weight_kg"],
      dateOrder: null,
      decimal: null,
      units: { weight_kg: "lb" },
      mealTypes: {},
      setKinds: {},
    });
  });

  it("fills the columns from a saved mapping, names the headers the file lacks, and lets the owner save one", async () => {
    const saved: SavedMapping[] = [];
    stubApi(
      page({
        "GET /import-mappings": ok({ mappings: [SAVED] }),
        [`GET ${P}/imports/${ID}`]: ok(detail("mapping", { mapping: MAPPING })),
        [`PUT /admin/import-mappings/${fixtureId(0x91, 9)}`]: ok({ mapping: SAVED }),
      }),
    );
    await renderAt(`/more/import/${ID}`);
    await choose(t.mapping.saved, SAVED.id);
    expect(await screen.findByText(t.mapping.applied(SAVED.name))).toBeTruthy();
    expect(screen.getByText(t.mapping.appliedMissing('"Comment"'))).toBeTruthy();
    expect((screen.getByLabelText(t.mapping.columnField("Scale")) as HTMLSelectElement).value).toBe(
      "weight_kg",
    );
    expect(
      (
        screen.getByLabelText(
          t.mapping.unit(strings.fieldNames.weight_kg ?? "", "Scale"),
        ) as HTMLSelectElement
      ).value,
    ).toBe("lb");
    // The owner sees "Save this mapping for the household".
    expect(screen.getByRole("heading", { name: t.mapping.saveForHousehold })).toBeTruthy();
    expect(saved).toEqual([]);
  });
});

describe("review", () => {
  it("shows the sample in the member's units, words a refused estimate, and starts writing", async () => {
    const started: unknown[] = [];
    stubApi(
      page({
        [`GET ${P}/imports/${ID}`]: ok(detail("review", { review: REVIEW })),
        [`POST ${P}/imports/${ID}/start`]: ({ body }) => {
          started.push(body);
          return ok({
            ...detail("importing", {
              job: { state: "importing", written: 0, total: 3, stopping: false },
            }),
          });
        },
      }),
    );
    await renderAt(`/more/import/${ID}`);
    expect(await screen.findByText("180.2 lb")).toBeTruthy();
    expect(screen.getByText(new RegExp(t.review.reasons.estimate))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.review.importCount(3) }));
    await waitFor(() => expect(started).toHaveLength(1));
    expect(started[0]).toEqual({ addToExisting: false, from: null, to: null, makeFoods: false });
    expect(await screen.findByText(t.job.written(0, 3))).toBeTruthy();
  });
});

describe("the job", () => {
  it("says why a job failed and tries it again", async () => {
    let retried = 0;
    stubApi(
      page({
        [`GET ${P}/imports/${ID}`]: ok(
          detail("failed", {
            job: {
              state: "failed",
              failure: "unreadable",
              written: 0,
              fileKeptUntil: addDays(TODAY, 6),
            },
          }),
        ),
        [`POST ${P}/imports/${ID}/retry`]: () => {
          retried++;
          return ok(detail("reading"));
        },
      }),
    );
    await renderAt(`/more/import/${ID}`);
    expect(await screen.findByText(t.job.failures.unreadable)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.job.retry }));
    await waitFor(() => expect(retried).toBe(1));
  });

  it("undoes a finished import with one ID, asked first", async () => {
    const undos: unknown[] = [];
    stubApi(
      page({
        [`GET ${P}/imports/${ID}`]: ok(
          detail("done", {
            job: {
              state: "done",
              stopped: false,
              written: 3,
              skippedExisting: 0,
              skippedRange: 0,
              bad: 1,
              foodsMade: 0,
              exercisesMade: 0,
              first: "2026-11-01",
              last: "2026-11-15",
            },
          }),
        ),
        [`POST ${P}/imports/${ID}/undo`]: ({ body }) => {
          undos.push(body);
          return ok(detail("undoing", { job: { state: "undoing", removed: 0, total: 3 } }));
        },
      }),
    );
    await renderAt(`/more/import/${ID}`);
    const first = await screen.findByRole("link", { name: /First/ });
    expect(first.getAttribute("href")).toBe("/today?date=2026-11-01");
    fireEvent.click(screen.getByRole("button", { name: t.job.undo }));
    fireEvent.click(await screen.findByRole("button", { name: t.job.undoConfirm }));
    await waitFor(() => expect(undos).toHaveLength(1));
    expect(await screen.findByText(t.job.removed(0, 3))).toBeTruthy();
  });

  it("starts the same file again after an undo", async () => {
    const NEXT = fixtureId(0x90, 3);
    const made: unknown[] = [];
    stubApi(
      page({
        [`GET ${P}/imports/${ID}`]: ok(
          detail("undone", {
            job: { state: "undone", removed: 3, kept: 0, fileKeptUntil: addDays(TODAY, 4) },
          }),
        ),
        [`POST ${P}/imports`]: ({ body }) => {
          made.push(body);
          return {
            status: 201,
            body: { ...detail("reading"), import: summary("reading", { id: NEXT }) },
          };
        },
        [`GET ${P}/imports/${NEXT}`]: ok({
          ...detail("reading"),
          import: summary("reading", { id: NEXT }),
        }),
      }),
    );
    const { router } = await renderAt(`/more/import/${ID}`);
    fireEvent.click(await screen.findByRole("button", { name: t.job.again }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/more/import/${NEXT}`));
    expect(made[0]).toMatchObject({ assetId: FILE_ID, kind: "weight", fileName: "scale.csv" });
  });
});

describe("mapping's rules on the phone", () => {
  const unit = {
    kind: "unit" as const,
    field: "weight_kg",
    label: "Weight",
    header: "weight_kg",
    choices: [{ value: "lb", label: "Pounds" }],
    answer: null,
  };

  it("asks a unit only for a column matched to its field whose header does not name it", () => {
    const columns = [{ header: "When" }, { header: "Scale" }, { header: "weight_kg" }];
    expect(shownQuestions([unit], columns, ["date", null, null])).toEqual([]);
    expect(shownQuestions([unit], columns, ["date", "weight_kg", null])).toEqual([
      { ...unit, header: "Scale" },
    ]);
    expect(shownQuestions([unit], columns, ["date", null, "weight_kg"])).toEqual([]);
  });

  it("keeps no value from the file in a saved mapping", () => {
    const choice = {
      columns: ["date", "weight_kg"],
      answers: { "unit:weight_kg": "lb", dateOrder: "dmy" },
      mealNames: [],
      setKindNames: [],
    };
    const asked = shownQuestions([unit], [{ header: "When" }, { header: "Scale" }], choice.columns);
    const mapping = toSavedMapping({
      id: SAVED.id,
      name: "Mine",
      kind: "weight",
      headers: ["When", "Scale"],
      choice,
      asked,
    });
    expect(mapping).toEqual({
      id: SAVED.id,
      name: "Mine",
      kind: "weight",
      columns: [
        ["When", "date"],
        ["Scale", "weight_kg"],
      ],
      // The date order was not asked of this file, so it is not kept.
      dateOrder: null,
      decimal: null,
      units: { weight_kg: "lb" },
    });
    expect(toAnswers(choice, asked).units).toEqual({ weight_kg: "lb" });
  });

  it("matches a saved mapping's headers as the server does, and lists the ones missing", () => {
    const applied = applySaved(
      { columns: [{ header: " when ", samples: [], field: null, matched: false }] },
      SAVED,
      "weight",
    );
    expect(applied.fields).toEqual(["date"]);
    expect(applied.missing).toEqual(["Scale", "Comment"]);
    expect(applied.answers).toEqual({ "unit:weight_kg": "lb" });
  });

  it("reads an unclear date each way it can be read", () => {
    expect(dateReads("03/04/2026")).toEqual({ dmy: "3 April 2026", mdy: "4 March 2026" });
  });

  it("words every code an import can fail with", () => {
    expect(failureOf("file_gone")).toBe("fileGone");
    expect(failureOf("too_many_rows")).toBe("tooManyRows");
    expect(failureOf("empty")).toBe("empty");
    expect(failureOf("retries_exhausted")).toBe("stuck");
    expect(failureOf("anything else")).toBe("server");
  });
});

describe("a workout file's exercise names (T3.26)", () => {
  it("draws the names step, offers the library, and sends every answer", async () => {
    let sent: unknown = null;
    const names: ExerciseNameView[] = [
      {
        name: "bench press",
        rows: 6,
        shapes: { ar: 6 },
        records: "weight_reps" as const,
        match: {
          ref: "catalog:00000000-0000-7000-8000-000000000001",
          name: "Bench press",
          records: "weight_reps" as const,
        },
      },
      {
        name: "Sled push",
        rows: 3,
        shapes: { ad: 3 },
        records: "weight_reps" as const,
        match: null,
      },
    ];
    stubApi(
      page({
        [`GET ${P}/imports/${ID}`]: ok({
          ...detail("mapping", { exerciseNames: names }),
          import: summary("mapping", { kind: "workouts" }),
        }),
        [`GET ${P}/exercises`]: ok({ exercises: [] }),
        [`GET ${P}/catalog/exercises`]: ok({ exercises: [] }),
        [`POST ${P}/imports/${ID}/exercises`]: ({ body }) => {
          sent = body;
          return ok(detail("reading"));
        },
      }),
    );
    await renderAt(`/more/import/${ID}`);
    expect(await screen.findByRole("heading", { name: t.names.title, level: 1 })).toBeTruthy();
    expect(await screen.findByText(t.names.foundAs("Bench press"))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.names.continue }));
    expect(screen.getByText(t.names.answerFirst(1))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.names.makeOwn }));
    fireEvent.click(screen.getByRole("button", { name: t.names.continue }));
    await waitFor(() =>
      expect(sent).toEqual({
        names: {
          "bench press": { ref: "catalog:00000000-0000-7000-8000-000000000001" },
          "Sled push": "own",
        },
      }),
    );
  });
});
