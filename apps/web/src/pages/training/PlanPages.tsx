import {
  type MeResponse,
  newId,
  type TrainingPlan,
  TrainingPlanResponse,
} from "@fitnessflare/schema";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { conflictOf } from "../../api/foods";
import { useMe } from "../../api/queries";
import { createPlan, deletePlan, trainingPlansQuery, updatePlan } from "../../api/training";
import { useOnline } from "../../api/useOnline";
import { strings } from "../../strings";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { useLeaveGuard } from "../foods/useLeaveGuard";
import { useToday } from "../today/useToday";
import { planDraftOf, planFields, planView, shownPlan, stopOf } from "./fromServer";
import { ListLoading } from "./library/LibraryScreen";
import { trainingLinks } from "./links";
import { PlanEditorScreen, PlanScreen } from "./plans/PlanScreens";
import { PLACE_BACK, TrainingFrame } from "./TrainingPages";
import type { EditorStatus, PlanDraft } from "./types";
import { useTrainingData, useTrainingRefresh } from "./useTrainingData";

const t = strings.training;

// The plan (§50).

function PlanContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const refresh = useTrainingRefresh(profileId);
  const data = useTrainingData(profileId, today);
  const [stopping, setStopping] = useState(false);
  const [failed, setFailed] = useState(false);
  const plans = data.plans.data?.plans;
  const routines = data.routines.data?.routines;
  const plan = plans ? shownPlan(plans, today) : null;

  const stop = () => {
    if (!plan) return;
    setStopping(false);
    setFailed(false);
    const how = stopOf(plan, today);
    const request =
      how === "delete"
        ? deletePlan(profileId, plan.id)
        : updatePlan(profileId, plan.id, {
            version: plan.version,
            name: plan.name,
            weeks: plan.weeks,
            startsOn: plan.startsOn,
            endsOn: how.endsOn,
          });
    request.then(
      () => void refresh(),
      () => {
        setFailed(true);
        void refresh();
      },
    );
  };

  return (
    <>
      {failed ? <Notice problem>{t.plan.stopFailed}</Notice> : null}
      <PlanScreen
        plan={
          plans && routines
            ? plan
              ? planView(plan, routines, today)
              : null
            : data.plans.isError || data.routines.isError
              ? "failed"
              : "loading"
        }
        offline={!online}
        confirmStop={stopping}
        links={{ make: trainingLinks.editPlan, edit: trainingLinks.editPlan }}
        onAskStop={() => setStopping(true)}
        onStop={stop}
        onKeep={() => setStopping(false)}
        onRetry={() => {
          void data.plans.refetch();
          void data.routines.refetch();
        }}
      />
    </>
  );
}

export function PlanPage() {
  return (
    <TrainingFrame title={t.plan.title} back={PLACE_BACK}>
      {(me) => <PlanContent key={me.member.id} me={me} />}
    </TrainingFrame>
  );
}

// The editor (§50).

function PlanForm({
  profileId,
  first,
  routines,
  today,
}: {
  profileId: string;
  first: TrainingPlan | null;
  routines: { id: string; name: string }[];
  today: string;
}) {
  const online = useOnline();
  const navigate = useNavigate();
  const refresh = useTrainingRefresh(profileId);
  const [plan, setPlan] = useState(first);
  const [start, setStart] = useState(() => planDraftOf(first, routines, today));
  const guard = useLeaveGuard<PlanDraft>(start);
  const [status, setStatus] = useState<EditorStatus>("ready");
  const id = useRef(newId());

  const save = (draft: PlanDraft) => {
    setStatus("saving");
    const fields = planFields(draft);
    // A plan that has not begun is changed in place; one in force is followed by a
    // new plan from the day chosen (§50), so the days before keep what they had.
    const request =
      plan && plan.startsOn > today
        ? updatePlan(profileId, plan.id, { version: plan.version, ...fields })
        : createPlan(profileId, { id: id.current, ...fields });
    request
      .then(() => {
        guard.allow();
        void refresh();
        void navigate({ to: trainingLinks.plan.to, replace: true } as never);
      })
      .catch((error: unknown) => {
        const now = conflictOf(error, (body) => {
          const parsed = TrainingPlanResponse.safeParse(body);
          return parsed.success ? parsed.data.plan : null;
        });
        if (now) {
          const again = planDraftOf(now, routines, today);
          guard.restart(again);
          setPlan(now);
          setStart(again);
          setStatus("conflict");
          return;
        }
        setStatus("failed");
      });
  };

  return (
    <PlanEditorScreen
      key={plan ? `${plan.id}:${plan.version}` : "new"}
      initial={start}
      isNew={first === null}
      routines={routines}
      today={today}
      status={status}
      offline={!online}
      confirmDiscard={guard.confirmDiscard}
      onChange={guard.onChange}
      onSave={save}
      onKeepEditing={guard.onKeepEditing}
      onDiscard={guard.onDiscard}
    />
  );
}

function PlanEditorContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const today = useToday();
  const data = useTrainingData(profileId, today);
  const plans = data.plans.data?.plans;
  const routines = data.routines.data?.routines;
  if (!plans || !routines) {
    if (data.plans.isError || data.routines.isError) {
      return (
        <ScreenProblem
          title={t.plan.loadFailed.title}
          body={t.plan.loadFailed.body}
          onRetry={() => {
            void data.plans.refetch();
            void data.routines.refetch();
          }}
        />
      );
    }
    return <ListLoading />;
  }
  return (
    <PlanForm
      profileId={profileId}
      first={shownPlan(plans, today)}
      routines={routines
        .filter((routine) => !routine.archived)
        .map((routine) => ({ id: routine.id, name: routine.name }))}
      today={today}
    />
  );
}

export function PlanEditorPage() {
  const me = useMe();
  const profileId = me.data?.member.id ?? "";
  const today = useToday();
  const plans = useQuery({ ...trainingPlansQuery(profileId), enabled: profileId !== "" });
  const editing = plans.data ? shownPlan(plans.data.plans, today) !== null : true;
  return (
    <TrainingFrame
      title={editing ? t.planEditor.editTitle : t.planEditor.newTitle}
      back={{ label: t.editor.cancel, target: trainingLinks.plan }}
    >
      {(me) => <PlanEditorContent key={me.member.id} me={me} />}
    </TrainingFrame>
  );
}
