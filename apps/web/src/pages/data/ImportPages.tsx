import {
  type ImportDetail,
  LIMITS,
  type MeResponse,
  newId,
  ownKindOf,
  readCsv,
  type TransferFile,
} from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useRef, useState } from "react";
import { ApiError } from "../../api/client";
import { useProfile } from "../../api/goals";
import {
  badRowsHref,
  cancelImport,
  deleteMapping,
  renameMapping,
  retryImport,
  saveMapping,
  sendExerciseNames,
  sendImportFile,
  sendMapping,
  startFromFile,
  startImport,
  undoImport,
  useImport,
  useImports,
  useSavedMappings,
} from "../../api/imports";
import { useMealTypes } from "../../api/log";
import { keys, useMe } from "../../api/queries";
import { useSettings } from "../../api/today";
import { useCatalog, useExercises } from "../../api/training";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import type { Target } from "../../ui/AppLink";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { under18On } from "../check-in/fromServer";
import { ListLoading } from "../check-in/ListParts";
import { useToday } from "../today/useToday";
import { ExerciseNamesScreen } from "./ExerciseNamesScreen";
import {
  type Applied,
  applySaved,
  toAnswers,
  toExerciseNames,
  toExerciseNamesRequest,
  toJob,
  toMapping,
  toReview,
  toSavedMapping,
} from "./fromServer";
import {
  ChooseFileScreen,
  ImportJobScreen,
  ImportsScreen,
  JobAtWork,
  MappingScreen,
  NeedsConnection,
  offeredKinds,
  ReviewScreen,
  shownQuestions,
} from "./ImportScreens";
import type { ChooseState, ChosenFile } from "./types";

/*
 * Importing on the member's own data (T2.21, feature spec §31): the Import
 * screen under More, choosing and sending a file, and one import at the
 * step it is on, asked about again while its job is at work. Nothing of it
 * is kept on the phone: importing needs a connection.
 */

const t = strings.imports;
const IMPORTS: Target = { to: "/more/import" };
const MORE_BACK = { label: strings.more.title, target: { to: "/more" } };
const IMPORT_BACK = { label: t.title, target: IMPORTS };
const importLink = (id: string): Target => ({ to: `/more/import/${id}` });

/** The import the server says is still open, from a 409 `import_open`. */
function openImportOf(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.code !== "import_open") return null;
  const id = (error.body as { importId?: unknown } | null)?.importId;
  return typeof id === "string" ? id : null;
}

// ---------------------------------------------------------------------------
// The Import screen (§31.1).

export function ImportsPage() {
  return (
    <SignedInFrame place="more" title={t.title} back={MORE_BACK}>
      {(me) => <ImportsContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}

function ImportsContent({ me }: { me: MeResponse }) {
  const online = useOnline();
  const imports = useImports(me.member.id);
  return (
    <ImportsScreen
      imports={imports.data?.imports ?? []}
      timeZone={me.member.timeZone}
      loading={imports.data === undefined && !imports.isError}
      failed={imports.isError && imports.data === undefined}
      offline={!online}
      links={{ start: { to: "/more/import/new" }, open: importLink }}
      onRetry={() => void imports.refetch()}
    />
  );
}

// ---------------------------------------------------------------------------
// Choosing a file (§31.2).

export function ImportFilePage() {
  return (
    <SignedInFrame place="more" title={t.choose.title} back={IMPORT_BACK}>
      {(me) => <ImportFileContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}

/** Why a file is refused before it is sent, or null. */
function refusalOf(file: File): ChooseState | null {
  const csv = /\.csv$/i.test(file.name) || file.type === "text/csv";
  if (!csv) return { step: "refused", refusal: { why: "notCsv" } };
  if (file.size === 0) return { step: "refused", refusal: { why: "empty" } };
  if (file.size > LIMITS.importFileBytes) {
    return { step: "refused", refusal: { why: "tooLarge", bytes: file.size } };
  }
  return null;
}

/**
 * Workouts, activities and exercises in the importer (T3.26, feature spec
 * §74), drawn at `/mock/import/training` and approved by the owner on
 * 25 Dec 2026.
 */
export const TRAINING_IMPORT_READY = true;

/** What a file holds when its first row is this app's own header, read from its start. */
async function detectKind(file: File): Promise<TransferFile | null> {
  try {
    const start = await file.slice(0, 64 * 1024).text();
    const firstLine = start.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? "";
    const header = readCsv(firstLine)[0];
    const kind = header ? ownKindOf(header) : null;
    return kind && offeredKinds(TRAINING_IMPORT_READY).includes(kind) ? kind : null;
  } catch {
    return null;
  }
}

function ImportFileContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnline();
  const today = useToday();
  const profile = useProfile(profileId, today);
  const [file, setFile] = useState<File | null>(null);
  const [detected, setDetected] = useState<TransferFile | null>(null);
  const [state, setState] = useState<ChooseState>({ step: "choosing" });
  // Made once per file, so sending it again after a dropped answer makes one import.
  const ids = useRef({ assetId: newId(), importId: newId() });

  const choose = (next: File) => {
    ids.current = { assetId: newId(), importId: newId() };
    setFile(next);
    setDetected(null);
    const refused = refusalOf(next);
    setState(refused ?? { step: "choosing" });
    if (!refused) void detectKind(next).then(setDetected);
  };

  const read = async (kind: TransferFile) => {
    if (!file || refusalOf(file)) return;
    setState({ step: "sending", share: 0 });
    try {
      const detail = await sendImportFile(profileId, {
        ...ids.current,
        file,
        fileName: file.name.slice(0, LIMITS.nameLength),
        kind,
        onProgress: (share) => setState({ step: "sending", share }),
      });
      queryClient.setQueryData(keys.import(profileId, detail.import.id), detail);
      void queryClient.invalidateQueries({ queryKey: keys.imports(profileId) });
      await navigate({ to: importLink(detail.import.id).to as "/", replace: true });
    } catch (error) {
      const open = openImportOf(error);
      if (open) {
        await navigate({ to: importLink(open).to as "/", replace: true });
        return;
      }
      if (error instanceof ApiError && error.status === 422 && file.size > LIMITS.importFileBytes) {
        setState({ step: "refused", refusal: { why: "tooLarge", bytes: file.size } });
        return;
      }
      setState({ step: "failed" });
    }
  };

  const chosen: ChosenFile | null = file ? { name: file.name, bytes: file.size } : null;
  return (
    <ChooseFileScreen
      key={detected ?? "unknown"}
      initialKind={null}
      detected={detected}
      file={chosen}
      state={state}
      under18={under18On(profile.data?.profile ?? null, today)}
      training={TRAINING_IMPORT_READY}
      offline={!online}
      onChoose={choose}
      onRead={(kind) => void read(kind)}
    />
  );
}

// ---------------------------------------------------------------------------
// One import, at the step it is on (§31.3 to §31.6).

/** The frame's title for an import's step. */
function titleOf(detail: ImportDetail | undefined): string {
  switch (detail?.import.status) {
    case "mapping":
      return detail.exerciseNames ? t.names.title : t.mapping.title;
    case "review":
      return t.review.title;
    case "reading":
      return t.choose.title;
    default:
      return t.job.title;
  }
}

export function ImportPage({ id }: { id: string }) {
  // The title follows the step, so the import is asked for here as well as
  // inside the frame; both read the one cached answer.
  const me = useMe();
  const detail = useImport(me.data?.member.id ?? "", id);
  return (
    <SignedInFrame place="more" title={titleOf(detail.data)} back={IMPORT_BACK}>
      {(signedIn) => <ImportContent key={`${signedIn.member.id}:${id}`} me={signedIn} id={id} />}
    </SignedInFrame>
  );
}

function ImportContent({ me, id }: { me: MeResponse; id: string }) {
  const profileId = me.member.id;
  const online = useOnline();
  const detail = useImport(profileId, id);
  if (!online) return <NeedsConnection words={t.needsConnection} />;
  if (detail.data === undefined) {
    if (detail.isError) {
      const missing = detail.error instanceof ApiError && detail.error.status === 404;
      return missing ? (
        <ScreenProblem title={t.openFailed.title} body={t.notFound} />
      ) : (
        <ScreenProblem
          title={t.openFailed.title}
          body={t.openFailed.body}
          onRetry={() => void detail.refetch()}
        />
      );
    }
    return <ListLoading words={strings.common.loading} />;
  }
  const data = detail.data;
  switch (data.import.status) {
    case "reading":
      return (
        <JobAtWork
          title={t.choose.reading}
          line={data.import.fileName}
          share={null}
          hint={t.choose.readingHint}
        />
      );
    case "mapping":
      if (data.exerciseNames) {
        return <NamesStep me={me} detail={data} views={data.exerciseNames} />;
      }
      return data.mapping ? (
        <MappingStep me={me} detail={data} view={data.mapping} />
      ) : (
        <JobAtWork title={t.choose.reading} share={null} hint={t.choose.readingHint} />
      );
    case "review":
      return data.review ? (
        <ReviewStep me={me} detail={data} review={data.review} />
      ) : (
        <JobAtWork title={t.choose.reading} share={null} hint={t.choose.readingHint} />
      );
    default:
      return <JobStep me={me} detail={data} />;
  }
}

/** A step's write: the answer put in the cache, the list asked again, or the failure kept. */
function useStep(profileId: string) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async (work: () => Promise<ImportDetail>): Promise<ImportDetail | null> => {
    setBusy(true);
    setFailed(false);
    try {
      const detail = await work();
      queryClient.setQueryData(keys.import(profileId, detail.import.id), detail);
      void queryClient.invalidateQueries({ queryKey: keys.imports(profileId) });
      return detail;
    } catch (error) {
      const open = openImportOf(error);
      if (open) {
        await navigate({ to: importLink(open).to as "/" });
        return null;
      }
      // Changed elsewhere, perhaps: read it again. What was chosen stays on the screen.
      void queryClient.invalidateQueries({ queryKey: [profileId] });
      setFailed(true);
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, failed, run, navigate };
}

function MappingStep({
  me,
  detail,
  view,
}: {
  me: MeResponse;
  detail: ImportDetail;
  view: NonNullable<ImportDetail["mapping"]>;
}) {
  const profileId = me.member.id;
  const id = detail.import.id;
  const online = useOnline();
  const mealTypes = useMealTypes(profileId);
  const saved = useSavedMappings(profileId);
  const step = useStep(profileId);
  const [applied, setApplied] = useState<Applied | null>(null);
  const [savedName, setSavedName] = useState<string | null>(null);
  const [savingMapping, setSavingMapping] = useState(false);
  const [savedProblem, setSavedProblem] = useState(false);
  if (mealTypes.data === undefined && detail.import.kind === "diary") {
    return mealTypes.isError ? (
      <ScreenProblem
        title={t.openFailed.title}
        body={t.openFailed.body}
        onRetry={() => void mealTypes.refetch()}
      />
    ) : (
      <ListLoading words={strings.common.loading} />
    );
  }
  const savedMappings = saved.data?.mappings ?? [];
  const mapping = toMapping({
    detail,
    view,
    mealTypes: (mealTypes.data?.mealTypes ?? []).map((m) => ({ id: m.id, name: m.name })),
    saved: savedMappings,
    applied,
  });
  const canSave = me.member.role !== "member";
  const changeSaved = async (work: () => Promise<unknown>) => {
    setSavingMapping(true);
    setSavedProblem(false);
    try {
      await work();
      await saved.refetch();
      return true;
    } catch {
      setSavedProblem(true);
      return false;
    } finally {
      setSavingMapping(false);
    }
  };
  return (
    <MappingScreen
      key={applied?.id ?? "file"}
      mapping={mapping}
      canSave={canSave}
      status={step.busy ? "continuing" : step.failed ? "failed" : "ready"}
      savedName={savedName}
      savingMapping={savingMapping}
      savedProblem={savedProblem}
      offline={!online}
      onUseSaved={(savedId) => {
        const chosen = savedMappings.find((s) => s.id === savedId);
        if (chosen) setApplied(applySaved(view, chosen, detail.import.kind));
      }}
      onRenameSaved={(savedId, name) => void changeSaved(() => renameMapping(savedId, name))}
      onDeleteSaved={(savedId) =>
        void changeSaved(() => deleteMapping(savedId)).then((done) => {
          if (done && applied?.id === savedId) setApplied(null);
        })
      }
      onSaveMapping={(name, choice) => {
        const asked = shownQuestions(mapping.questions, mapping.columns, choice.columns);
        const body = toSavedMapping({
          id: newId(),
          name,
          kind: detail.import.kind,
          headers: mapping.columns.map((c) => c.header),
          choice,
          asked,
        });
        void changeSaved(() => saveMapping(body)).then((done) => {
          if (done) setSavedName(name);
        });
      }}
      onContinue={(choice) => {
        const asked = shownQuestions(mapping.questions, mapping.columns, choice.columns);
        void step.run(() => sendMapping(profileId, id, toAnswers(choice, asked)));
      }}
      onCancel={() =>
        void step
          .run(() => cancelImport(profileId, id))
          .then((done) => {
            if (done) void step.navigate({ to: IMPORTS.to as "/" });
          })
      }
    />
  );
}

/** A workout file's exercise names (T3.26, feature spec §74.2), each answered before its rows are read. */
function NamesStep({
  me,
  detail,
  views,
}: {
  me: MeResponse;
  detail: ImportDetail;
  views: NonNullable<ImportDetail["exerciseNames"]>;
}) {
  const profileId = me.member.id;
  const id = detail.import.id;
  const online = useOnline();
  const exercises = useExercises(profileId);
  const catalog = useCatalog(profileId);
  const step = useStep(profileId);
  if (exercises.data === undefined || catalog.data === undefined) {
    return exercises.isError || catalog.isError ? (
      <ScreenProblem
        title={t.openFailed.title}
        body={t.openFailed.body}
        onRetry={() => {
          void exercises.refetch();
          void catalog.refetch();
        }}
      />
    ) : (
      <ListLoading words={strings.common.loading} />
    );
  }
  return (
    <ExerciseNamesScreen
      names={toExerciseNames({
        fileName: detail.import.fileName,
        views,
        exercises: exercises.data.exercises,
        catalog: catalog.data.exercises,
      })}
      status={step.busy ? "continuing" : step.failed ? "failed" : "ready"}
      offline={!online}
      onContinue={(answers) =>
        void step.run(() => sendExerciseNames(profileId, id, toExerciseNamesRequest(answers)))
      }
      onCancel={() =>
        void step
          .run(() => cancelImport(profileId, id))
          .then((done) => {
            if (done) void step.navigate({ to: IMPORTS.to as "/" });
          })
      }
    />
  );
}

/** Downloads a file from the API's own address, as a link pressed would. */
function download(href: string) {
  const link = document.createElement("a");
  link.href = href;
  link.download = "";
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
}

function ReviewStep({
  me,
  detail,
  review,
}: {
  me: MeResponse;
  detail: ImportDetail;
  review: NonNullable<ImportDetail["review"]>;
}) {
  const profileId = me.member.id;
  const id = detail.import.id;
  const online = useOnline();
  const settings = useSettings(profileId);
  const step = useStep(profileId);
  if (settings.data === undefined) {
    return settings.isError ? (
      <ScreenProblem
        title={t.openFailed.title}
        body={t.openFailed.body}
        onRetry={() => void settings.refetch()}
      />
    ) : (
      <ListLoading words={strings.common.loading} />
    );
  }
  return (
    <ReviewScreen
      review={toReview(detail, review, settings.data.settings.units, me.member.timeZone)}
      status={step.busy ? "starting" : step.failed ? "failed" : "ready"}
      offline={!online}
      onImport={(choices) => void step.run(() => startImport(profileId, id, choices))}
      onCancel={() =>
        void step
          .run(() => cancelImport(profileId, id))
          .then((done) => {
            if (done) void step.navigate({ to: IMPORTS.to as "/" });
          })
      }
      onDownloadBad={() => download(badRowsHref(profileId, id))}
    />
  );
}

function JobStep({ me, detail }: { me: MeResponse; detail: ImportDetail }): ReactNode {
  const profileId = me.member.id;
  const id = detail.import.id;
  const online = useOnline();
  const step = useStep(profileId);
  const [asking, setAsking] = useState(false);
  const [stopping, setStopping] = useState(false);
  // The undo's ID is made once, so pressing again after a dropped answer makes one undo.
  const undoId = useRef(newId());
  if (detail.job === null) {
    return <JobAtWork title={t.choose.reading} share={null} hint={t.choose.readingHint} />;
  }
  const job = toJob(detail.job);
  return (
    <ImportJobScreen
      fileName={detail.import.fileName}
      kind={detail.import.kind}
      job={job.state === "importing" ? { ...job, stopping: job.stopping || stopping } : job}
      asking={asking}
      busy={step.busy}
      offline={!online}
      links={{ day: (date) => ({ to: "/today", search: { date } }), imports: IMPORTS }}
      onStop={() => {
        setStopping(true);
        void step.run(() => cancelImport(profileId, id)).finally(() => setStopping(false));
      }}
      onAsk={setAsking}
      onUndo={() =>
        void step
          .run(() => undoImport(profileId, id, undoId.current))
          .then((done) => {
            if (done) setAsking(false);
          })
      }
      onRetry={() => void step.run(() => retryImport(profileId, id))}
      onAgain={() =>
        void step
          .run(() =>
            startFromFile(profileId, {
              id: newId(),
              assetId: detail.fileId,
              kind: detail.import.kind,
              fileName: detail.import.fileName,
            }),
          )
          .then((next) => {
            if (next) void step.navigate({ to: importLink(next.import.id).to as "/" });
          })
      }
    />
  );
}
