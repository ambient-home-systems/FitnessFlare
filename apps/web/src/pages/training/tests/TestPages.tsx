import {
  cooperShown,
  type FitnessTest,
  type LocalDate,
  type MeResponse,
  newId,
  TEST_KINDS,
  type TestKind,
} from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { ApiError } from "../../../api/client";
import {
  createTest,
  deleteTest,
  updateTest,
  useLatestTests,
  useResultActivities,
  useTestActivities,
  useTestResults,
} from "../../../api/fitness";
import { useProfile } from "../../../api/goals";
import { keys } from "../../../api/queries";
import { useOnline } from "../../../api/useOnline";
import { strings } from "../../../strings";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { useToday } from "../../today/useToday";
import { ListLoading } from "../library/LibraryScreen";
import { trainingLinks } from "../links";
import { PLACE_BACK, TrainingFrame } from "../TrainingPages";
import { useTrainingData } from "../useTrainingData";
import { exerciseOptions, resultView, testActivityView } from "./fromServer";
import { TestScreen, type TestSheet, type TestStatus, TestsScreen } from "./TestScreens";

/*
 * Fitness tests on real data (T3.25, feature spec §69): the list and a
 * test's screen, on T3.18's routes. Results are added and changed with a
 * connection; the number an activity gives is worked out again by the
 * server, which keeps the activity's day.
 */

const f = strings.fitnessTests;
const LIST_BACK = { label: f.back, target: trainingLinks.tests };

function Problem({ onRetry }: { onRetry: () => void }) {
  return <ScreenProblem title={f.loadFailed.title} body={f.loadFailed.body} onRetry={onRetry} />;
}

// The list.

function TestsContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const today = useToday();
  const latest = useLatestTests(profileId);
  const data = useTrainingData(profileId, today);
  if (latest.data === undefined) {
    return latest.isError ? <Problem onRetry={() => void latest.refetch()} /> : <ListLoading />;
  }
  const answer = latest.data.latest;
  return (
    <TestsScreen
      latest={
        Object.fromEntries(
          TEST_KINDS.map((kind) => {
            const result = answer[kind];
            return [kind, result ? { value: result.value, day: result.localDate } : null];
          }),
        ) as Record<TestKind, { value: number; day: LocalDate } | null>
      }
      units={{ distance: data.units.distance, lift: data.units.lift }}
      offline={!online}
      links={{ test: trainingLinks.test }}
    />
  );
}

/** Fitness tests (feature spec §69): each with its latest result. */
export function TestsPage() {
  return (
    <TrainingFrame title={f.title} back={PLACE_BACK}>
      {(me) => <TestsContent key={me.member.id} me={me} />}
    </TrainingFrame>
  );
}

// A test.

function TestContent({
  me,
  kind,
  exercise: asked,
}: {
  me: MeResponse;
  kind: TestKind;
  exercise?: string;
}) {
  const profileId = me.member.id;
  const online = useOnline();
  const today = useToday();
  const navigate = useNavigate();
  const client = useQueryClient();
  const data = useTrainingData(profileId, today);
  const profile = useProfile(profileId, today);
  const latest = useLatestTests(profileId);
  const units = { distance: data.units.distance, lift: data.units.lift };

  // The one-rep maximum's exercise: the one asked for, else the latest tested, else the first offered.
  const options = useMemo(
    () =>
      kind === "one_rep_max"
        ? exerciseOptions(
            data.library,
            data.routines.data?.routines ?? [],
            latest.data?.latest.one_rep_max?.exerciseRef ?? null,
            asked ?? null,
          )
        : [],
    [kind, data.library, data.routines.data, latest.data, asked],
  );
  const picked =
    kind === "one_rep_max"
      ? (asked ?? latest.data?.latest.one_rep_max?.exerciseRef ?? options[0]?.ref ?? null)
      : null;

  const results = useTestResults(profileId, kind, picked);
  const [sheet, setSheet] = useState<TestSheet>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [status, setStatus] = useState<TestStatus>("ready");
  const [tried, setTried] = useState(false);
  const fresh = useRef(newId());
  const activities = useTestActivities(profileId, kind, today, sheet === "activity");
  const resultActivities = useResultActivities(
    profileId,
    (results.data?.results ?? []).flatMap((row) => (row.activityId ? [row.activityId] : [])),
  );

  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: keys.testResults(profileId, kind, picked ?? "") }),
      client.invalidateQueries({ queryKey: keys.latestTests(profileId) }),
    ]);
  const close = () => {
    setSheet(null);
    setOpenId(null);
    setTried(false);
    if (status !== "conflict") setStatus("ready");
  };
  const done = () => {
    fresh.current = newId();
    setStatus("ready");
    setSheet(null);
    setOpenId(null);
    setTried(false);
    void refresh();
  };
  const failed = (error: unknown) => {
    if (error instanceof ApiError && error.code === "version_conflict") {
      setStatus("conflict");
      setSheet(null);
      setOpenId(null);
      void refresh();
      return;
    }
    setStatus("failed");
  };

  if (kind === "one_rep_max" && picked === null && typeof data.library === "string") {
    return data.library === "failed" ? (
      <Problem onRetry={() => void data.exercises.refetch()} />
    ) : (
      <ListLoading />
    );
  }
  if (results.data === undefined && picked !== null && kind === "one_rep_max") {
    return results.isError ? <Problem onRetry={() => void results.refetch()} /> : <ListLoading />;
  }
  if (results.data === undefined && kind !== "one_rep_max") {
    return results.isError ? <Problem onRetry={() => void results.refetch()} /> : <ListLoading />;
  }
  const rows: FitnessTest[] = results.data?.results ?? [];
  const views = rows.map((row) =>
    resultView(row, resultActivities, me.member.timeZone, trainingLinks.activity),
  );
  const open = views.find((view) => view.id === openId) ?? null;
  const openRow = rows.find((row) => row.id === openId) ?? null;
  const birthDate = profile.data?.profile?.birthDate ?? null;

  const save = (day: LocalDate, value: number, note: string | null) => {
    setTried(true);
    setStatus("saving");
    const write = openRow
      ? updateTest(profileId, openRow.id, {
          version: openRow.version,
          localDate: day,
          value,
          exerciseRef: openRow.exerciseRef,
          note,
        })
      : createTest(profileId, {
          id: fresh.current,
          kind,
          localDate: day,
          value,
          exerciseRef: kind === "one_rep_max" ? picked : null,
          note,
        });
    write.then(done).catch(failed);
  };

  const fromActivity = (activityId: string) => {
    if (kind !== "twelve_minute_run" && kind !== "five_km" && kind !== "max_heart_rate") return;
    setStatus("saving");
    createTest(profileId, { id: fresh.current, kind, activityId, note: null })
      .then(done)
      .catch(failed);
  };

  const remove = () => {
    if (!openRow) return;
    deleteTest(profileId, openRow.id)
      .then(done)
      .catch(() => setStatus("failed"));
  };

  return (
    <TestScreen
      kind={kind}
      results={views}
      units={units}
      today={today}
      adult={cooperShown(birthDate, today)}
      exercise={kind === "one_rep_max" && picked !== null ? { options, picked } : undefined}
      sheet={sheet}
      open={open}
      activities={(activities.data ?? []).map((item) =>
        testActivityView(item, me.member.timeZone, units.distance),
      )}
      tried={tried}
      status={status}
      offline={!online}
      onAsk={(next) => {
        // "Add a result" from the screen is a new one; from a result's sheet it changes that one.
        if (next === "add" && sheet !== "edit" && sheet !== "activity") setOpenId(null);
        if (status === "failed") setStatus("ready");
        setTried(false);
        setSheet(next);
      }}
      onPickExercise={(ref) =>
        void navigate({ ...trainingLinks.test("one_rep_max", ref), replace: true } as never)
      }
      onOpen={(id) => {
        setOpenId(id);
        setSheet("edit");
      }}
      onSave={save}
      onUseActivity={fromActivity}
      onDelete={remove}
      onClose={close}
    />
  );
}

/** One test (feature spec §69): how it is done, its results, adding one. */
export function TestPage({ kind, exercise }: { kind: TestKind; exercise?: string }) {
  return (
    <TrainingFrame title={f.names[kind]} back={LIST_BACK}>
      {(me) => (
        <TestContent
          key={`${me.member.id}:${exercise ?? ""}`}
          me={me}
          kind={kind}
          exercise={exercise}
        />
      )}
    </TrainingFrame>
  );
}
