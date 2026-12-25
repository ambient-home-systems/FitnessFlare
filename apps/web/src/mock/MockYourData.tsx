import { addDays } from "@fitnessflare/schema";
import { sam } from "@fitnessflare/schema/fixtures";
import type { ReactNode } from "react";
import { ExerciseNamesScreen } from "../pages/data/ExerciseNamesScreen";
import { ExportScreen } from "../pages/data/ExportScreen";
import {
  ChooseFileScreen,
  ImportJobScreen,
  ImportsScreen,
  MappingScreen,
  ReviewScreen,
} from "../pages/data/ImportScreens";
import type { ChooseState, ExerciseNames, ExportState, ImportJob } from "../pages/data/types";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import type { Target } from "../ui/AppLink";
import { me, shellLinks } from "./data";
import { MORE_BACK, NOTHING, TRENDS, useScene } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import { MOCK_TODAY } from "./today";
import {
  ACTIVITY_REVIEW,
  CHOSEN_FILE,
  DATE_MAPPING,
  DIARY_REVIEW,
  EMPTY_FILE,
  EXERCISE_NAMES,
  EXPORT_MADE_AT,
  FASTS_REVIEW,
  IMPORTS,
  LARGE_FILE,
  MEALS_MAPPING,
  MISSING_MAPPING,
  NAMES_ALL_FOUND,
  NAMES_ANSWERED,
  NAMES_REST,
  OPEN_IMPORT,
  OWN_FILE,
  PHOTO_COUNT,
  RUNNING_IMPORT,
  SAVED_MAPPING,
  SAVED_MAPPINGS,
  SHEET_FILE,
  TOTALS_MAPPING,
  TRACK_COUNT,
  WEIGHT_MAPPING,
  WEIGHT_REVIEW,
  WORKOUT_FILE,
  WORKOUT_MAPPING,
  WORKOUT_REVIEW,
} from "./yourData";

/*
 * T2.12's mock screens for Your data under More (feature spec §31 and §32):
 * importing, step by step, and the export. Each is drawn in the shell with
 * a back link to More, in decision 6's placement A.
 */

const t = strings.imports;
const IMPORTS_PATH = "/mock/import";
const IMPORT_BACK = { label: t.title, target: { to: IMPORTS_PATH } };
const ZONE = me.member.timeZone;

/** A screen under More, in the shell. */
function Screen({
  scene,
  title,
  back = MORE_BACK,
  offline = false,
  name = me.member.displayName,
  children,
}: {
  scene: string;
  title: string;
  back?: { label: string; target: Target };
  offline?: boolean;
  name?: string;
  children: ReactNode;
}) {
  return (
    <AppShell
      key={scene}
      place="more"
      title={title}
      back={back}
      me={{ name }}
      links={shellLinks({})}
      trends={TRENDS}
      offline={offline}
    >
      {children}
    </AppShell>
  );
}

/** Where an import opens, by where it stands. */
function openAt(status: string): Target {
  switch (status) {
    case "reading":
      return { to: "/mock/import/file", search: { scene: "reading" } };
    case "mapping":
      return { to: "/mock/import/mapping" };
    case "review":
      return { to: "/mock/import/review", search: { scene: "existing" } };
    case "importing":
      return { to: "/mock/import/job" };
    case "failed":
      return { to: "/mock/import/job", search: { scene: "failed-before" } };
    case "undone":
      return { to: "/mock/import/job", search: { scene: "undone" } };
    case "cancelled":
      return { to: "/mock/import/job", search: { scene: "cancelled" } };
    default:
      return { to: "/mock/import/job", search: { scene: "done" } };
  }
}

/** The Import screen (§31.1). */
export function MockImports() {
  const { scene, go } = useScene("imports", IMPORTS_PATH);
  const imports =
    scene === "none"
      ? []
      : scene === "open"
        ? [OPEN_IMPORT, ...IMPORTS]
        : scene === "importing"
          ? [RUNNING_IMPORT, ...IMPORTS]
          : IMPORTS;
  const all = [OPEN_IMPORT, RUNNING_IMPORT, ...IMPORTS];
  return (
    <Screen scene={scene} title={t.title} offline={scene === "offline"}>
      <ImportsScreen
        imports={imports}
        timeZone={ZONE}
        loading={scene === "loading"}
        failed={scene === "error"}
        offline={scene === "offline"}
        links={{
          start: { to: "/mock/import/file" },
          open: (id) => openAt(all.find((i) => i.id === id)?.status ?? "done"),
        }}
        onRetry={() => go("list")}
      />
      <MockControls screen="imports" scene={scene} path={IMPORTS_PATH} />
    </Screen>
  );
}

/** Choosing a file (§31.2). */
export function MockImportFile() {
  const path = "/mock/import/file";
  const { scene, go } = useScene("importFile", path);
  const file =
    scene === "choosing" || scene === "under-18"
      ? null
      : scene === "own-format"
        ? OWN_FILE
        : scene === "not-csv"
          ? SHEET_FILE
          : scene === "empty"
            ? EMPTY_FILE
            : scene === "too-large"
              ? LARGE_FILE
              : CHOSEN_FILE;
  const state: ChooseState =
    scene === "not-csv"
      ? { step: "refused", refusal: { why: "notCsv" } }
      : scene === "empty"
        ? { step: "refused", refusal: { why: "empty" } }
        : scene === "too-large"
          ? { step: "refused", refusal: { why: "tooLarge", bytes: LARGE_FILE.bytes } }
          : scene === "sending"
            ? { step: "sending", share: 0.4 }
            : scene === "reading"
              ? { step: "reading" }
              : { step: "choosing" };
  return (
    <Screen
      scene={scene}
      title={t.choose.title}
      back={IMPORT_BACK}
      offline={scene === "offline"}
      name={scene === "under-18" ? sam.displayName : undefined}
    >
      <ChooseFileScreen
        initialKind={scene === "sending" || scene === "reading" ? "diary" : null}
        detected={scene === "own-format" ? "weight" : null}
        file={file}
        state={state}
        under18={scene === "under-18"}
        offline={scene === "offline"}
        onChoose={() => go("chosen")}
        onRead={() => go("sending")}
      />
      <MockControls screen="importFile" scene={scene} path={path} />
    </Screen>
  );
}

/** Mapping (§31.3). */
export function MockImportMapping() {
  const path = "/mock/import/mapping";
  const { scene, go } = useScene("importMapping", path);
  const mapping =
    scene === "matched"
      ? WEIGHT_MAPPING
      : scene === "date-question"
        ? DATE_MAPPING
        : scene === "meal-names"
          ? MEALS_MAPPING
          : scene === "saved-mapping"
            ? SAVED_MAPPING
            : scene === "owner-saving"
              ? { ...MEALS_MAPPING, mealNames: [], saved: SAVED_MAPPINGS }
              : scene === "totals-only"
                ? TOTALS_MAPPING
                : MISSING_MAPPING;
  return (
    <Screen scene={scene} title={t.mapping.title} back={IMPORT_BACK} offline={scene === "offline"}>
      <MappingScreen
        mapping={mapping}
        canSave={scene === "owner-saving"}
        status={scene === "continuing" ? "continuing" : scene === "failed" ? "failed" : "ready"}
        savedName={null}
        savingMapping={false}
        offline={scene === "offline"}
        onUseSaved={() => go("saved-mapping")}
        onRenameSaved={NOTHING}
        onDeleteSaved={NOTHING}
        onSaveMapping={NOTHING}
        onContinue={() => go("continuing")}
        onCancel={NOTHING}
      />
      <MockControls screen="importMapping" scene={scene} path={path} />
    </Screen>
  );
}

/** Review (§31.4). */
export function MockImportReview() {
  const path = "/mock/import/review";
  const { scene, go } = useScene("importReview", path);
  const review =
    scene === "clean"
      ? WEIGHT_REVIEW
      : scene === "under-18"
        ? FASTS_REVIEW
        : scene === "nothing"
          ? {
              ...WEIGHT_REVIEW,
              counts: [{ label: t.kinds.weight, rows: 0 }],
              first: null,
              last: null,
              days: 0,
              sample: { columns: [], rows: [] },
              bad: { count: 46, first: [{ line: 2, reason: { why: "date" as const } }] },
              rowsByDay: [],
            }
          : scene === "existing"
            ? { ...DIARY_REVIEW, existingDays: 38, bad: { count: 0, first: [] } }
            : scene === "range" || scene === "foods"
              ? { ...DIARY_REVIEW, bad: { count: 0, first: [] } }
              : DIARY_REVIEW;
  return (
    <Screen
      scene={scene}
      title={t.review.title}
      back={IMPORT_BACK}
      offline={scene === "offline"}
      name={scene === "under-18" ? sam.displayName : undefined}
    >
      <ReviewScreen
        review={review}
        status={scene === "starting" ? "starting" : scene === "failed" ? "failed" : "ready"}
        offline={scene === "offline"}
        initial={
          scene === "range"
            ? { from: "2026-09-01", to: "2026-09-30" }
            : scene === "foods"
              ? { makeFoods: true }
              : undefined
        }
        onImport={() => go("starting")}
        onCancel={NOTHING}
        onDownloadBad={NOTHING}
      />
      <MockControls screen="importReview" scene={scene} path={path} />
    </Screen>
  );
}

const KEPT = addDays(MOCK_TODAY, 7);

/** Importing, the result and undo (§31.5, §31.6). */
export function MockImportJob() {
  const path = "/mock/import/job";
  const { scene, go } = useScene("importJob", path);
  const done: ImportJob = {
    state: "done",
    stopped: false,
    written: 4170,
    skippedExisting: 30,
    skippedRange: 0,
    bad: 12,
    foodsMade: 214,
    exercisesMade: 0,
    first: "2026-07-01",
    last: "2026-11-15",
  };
  let job: ImportJob;
  switch (scene) {
    case "stopping":
      job = { state: "importing", written: 1200, total: 4212, stopping: true };
      break;
    case "done":
    case "undo-asking":
      job = done;
      break;
    case "one-day":
      job = {
        ...done,
        written: 7,
        skippedExisting: 0,
        bad: 0,
        foodsMade: 0,
        exercisesMade: 0,
        first: "2026-11-27",
        last: "2026-11-27",
      };
      break;
    case "stopped":
      job = {
        ...done,
        stopped: true,
        written: 1200,
        skippedExisting: 8,
        bad: 3,
        last: "2026-08-10",
      };
      break;
    case "failed-before":
      job = { state: "failed", failure: "unreadable", written: 0, fileKeptUntil: KEPT };
      break;
    case "failed-after":
      job = { state: "failed", failure: "server", written: 2400, fileKeptUntil: KEPT };
      break;
    case "undoing":
      job = { state: "undoing", removed: 1800, total: 4170 };
      break;
    case "undone":
      job = { state: "undone", removed: 4161, kept: 9, fileKeptUntil: KEPT };
      break;
    case "cancelled":
      job = { state: "cancelled" };
      break;
    default:
      job = { state: "importing", written: 1200, total: 4212, stopping: false };
  }
  return (
    <Screen scene={scene} title={t.job.title} back={IMPORT_BACK} offline={scene === "offline"}>
      <ImportJobScreen
        fileName="food-log-autumn.csv"
        kind="diary"
        job={job}
        asking={scene === "undo-asking"}
        busy={false}
        offline={scene === "offline"}
        links={{
          day: (date): Target =>
            date === MOCK_TODAY
              ? { to: "/mock/today" }
              : { to: "/mock/today", search: { scene: "past" } },
          imports: { to: IMPORTS_PATH },
        }}
        onStop={() => go("stopping")}
        onAsk={(asking) => go(asking ? "undo-asking" : "done")}
        onUndo={() => go("undoing")}
        onRetry={() => go("importing")}
        onAgain={NOTHING}
      />
      <MockControls screen="importJob" scene={scene} path={path} />
    </Screen>
  );
}

/** The export (§32). */
export function MockExport() {
  const path = "/mock/export";
  const { scene, go } = useScene("export", path);
  const ready: ExportState = {
    state: "ready",
    bytes: 2_600_000,
    madeAt: EXPORT_MADE_AT,
    removesOn: addDays(MOCK_TODAY, 7),
    withPhotos: false,
  };
  const current: ExportState =
    scene === "making"
      ? { state: "making", withPhotos: false }
      : scene === "tracks-making"
        ? { state: "making", withPhotos: true, withTracks: true }
        : scene === "ready" ||
            scene === "replace-asking" ||
            scene === "delete-asking" ||
            scene === "read-only"
          ? ready
          : scene === "last-day"
            ? { ...ready, madeAt: "2026-11-24T15:12:00Z", removesOn: addDays(MOCK_TODAY, 1) }
            : scene === "failed"
              ? { state: "failed", failure: "tooLarge", withPhotos: true }
              : scene === "removed"
                ? { state: "none", removedOn: addDays(MOCK_TODAY, -2) }
                : { state: "none", removedOn: null };
  return (
    <Screen scene={scene} title={strings.exports.title} offline={scene === "offline"}>
      <ExportScreen
        current={current}
        photoCount={PHOTO_COUNT}
        trackCount={TRACK_COUNT}
        initialTracks={scene === "tracks"}
        today={MOCK_TODAY}
        timeZone={ZONE}
        initialPhotos={scene === "photos" || scene === "failed"}
        asking={
          scene === "replace-asking" ? "replace" : scene === "delete-asking" ? "delete" : null
        }
        busy={false}
        loading={scene === "loading"}
        loadFailed={false}
        offline={scene === "offline"}
        readOnly={scene === "read-only"}
        pressFailed={scene === "press-failed"}
        downloadHref="#"
        onAsk={(asking) =>
          go(
            asking === "replace"
              ? "replace-asking"
              : asking === "delete"
                ? "delete-asking"
                : "ready",
          )
        }
        onMake={() => go("making")}
        onDelete={() => go("none")}
        onRetry={() => go("none")}
      />
      <MockControls screen="export" scene={scene} path={path} />
    </Screen>
  );
}

/**
 * Training's files in the importer (T3.26, feature spec §74): a workout file
 * from choosing it to undo, with its exercise names step, and an activities
 * file's review.
 */
export function MockImportTraining() {
  const path = "/mock/import/training";
  const { scene, go } = useScene("importTraining", path);
  const names: ExerciseNames | null =
    scene === "names-found"
      ? NAMES_ALL_FOUND
      : scene === "names-asking"
        ? EXERCISE_NAMES
        : scene === "names-answered"
          ? NAMES_ANSWERED
          : scene === "names-rest"
            ? NAMES_REST
            : null;
  const done: ImportJob = {
    state: "done",
    stopped: false,
    written: 345,
    skippedExisting: 15,
    skippedRange: 0,
    bad: 30,
    foodsMade: 0,
    exercisesMade: 3,
    first: "2026-10-06",
    last: "2026-11-27",
  };
  let title: string = t.title;
  let body: ReactNode;
  if (scene === "choose") {
    title = t.choose.title;
    body = (
      <ChooseFileScreen
        initialKind="workouts"
        detected={null}
        file={WORKOUT_FILE}
        state={{ step: "choosing" }}
        under18={false}
        training
        offline={false}
        onChoose={NOTHING}
        onRead={() => go("mapping")}
      />
    );
  } else if (scene === "mapping") {
    title = t.mapping.title;
    body = (
      <MappingScreen
        mapping={WORKOUT_MAPPING}
        canSave={false}
        status="ready"
        savedName={null}
        savingMapping={false}
        offline={false}
        onUseSaved={NOTHING}
        onRenameSaved={NOTHING}
        onDeleteSaved={NOTHING}
        onSaveMapping={NOTHING}
        onContinue={() => go("names-asking")}
        onCancel={NOTHING}
      />
    );
  } else if (names) {
    title = t.names.title;
    body = (
      <ExerciseNamesScreen
        names={names}
        status="ready"
        offline={false}
        onContinue={() => go("review")}
        onCancel={NOTHING}
      />
    );
  } else if (scene === "review" || scene === "activities") {
    title = t.review.title;
    body = (
      <ReviewScreen
        review={scene === "review" ? WORKOUT_REVIEW : ACTIVITY_REVIEW}
        status="ready"
        offline={false}
        onImport={() => go("done")}
        onCancel={NOTHING}
        onDownloadBad={NOTHING}
      />
    );
  } else {
    title = t.job.title;
    body = (
      <ImportJobScreen
        fileName={WORKOUT_FILE.name}
        kind="workouts"
        job={
          scene === "undone"
            ? { state: "undone", removed: 330, kept: 15, fileKeptUntil: KEPT }
            : done
        }
        asking={scene === "undo-asking"}
        busy={false}
        offline={false}
        links={{
          day: (): Target => ({ to: "/mock/training/history" }),
          imports: { to: IMPORTS_PATH },
        }}
        onStop={NOTHING}
        onAsk={(asking) => go(asking ? "undo-asking" : "done")}
        onUndo={() => go("undone")}
        onRetry={NOTHING}
        onAgain={NOTHING}
      />
    );
  }
  return (
    <Screen scene={scene} title={title} back={IMPORT_BACK}>
      {body}
      <MockControls screen="importTraining" scene={scene} path={path} />
    </Screen>
  );
}
