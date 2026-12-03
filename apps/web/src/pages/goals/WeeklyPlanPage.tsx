import { type MeResponse, newId } from "@fitnessflare/schema";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { putPlan, usePlan, usePresets } from "../../api/goals";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import type { EditorStatus } from "../foods/FoodEditorScreen";
import { ItemState } from "../foods/FoodScreen";
import { useRefresh } from "../foods/shared";
import { useToday } from "../today/useToday";
import { datedRow, planOf, presetsOf } from "./fromServer";
import { goalsLinks } from "./links";
import type { WeeklyPlan } from "./types";
import { WeeklyPlanScreen } from "./WeeklyPlanScreen";

function WeeklyPlanContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const navigate = useNavigate();
  const refresh = useRefresh(profileId);
  const plan = usePlan(profileId, today);
  const presets = usePresets(profileId, today);
  const [status, setStatus] = useState<EditorStatus>("ready");
  // Made once, so saving again after a dropped answer makes one version.
  const fresh = useRef(newId());

  if ((plan.isError && !plan.data) || (presets.isError && !presets.data)) {
    return (
      <ItemState
        state="failed"
        onRetry={() => {
          void plan.refetch();
          void presets.refetch();
        }}
      />
    );
  }
  if (!plan.data || !presets.data) return <ItemState state="loading" onRetry={() => {}} />;
  const current = plan.data.plan;

  const save = (next: WeeklyPlan) => {
    setStatus("saving");
    putPlan(profileId, {
      ...datedRow(current, today, fresh.current),
      // A change applies from today: the days before keep the plan they had.
      effectiveFrom: today,
      startDate: next.start,
      days: next.days,
      active: next.on,
    })
      .then(() => {
        void refresh();
        void navigate({ to: goalsLinks.goals.to, replace: true });
      })
      .catch(() => {
        // Changed elsewhere, perhaps: read it again, and keep what was chosen here.
        void refresh();
        setStatus("failed");
      });
  };

  return (
    <WeeklyPlanScreen
      plan={planOf(current, today)}
      presets={presetsOf(presets.data.presets)}
      status={status}
      offline={!online}
      onSave={save}
    />
  );
}

/** The weekly plan (feature spec §10.4), the signed-in member's own. */
export function WeeklyPlanPage() {
  return (
    <SignedInFrame
      place="goals"
      title={strings.goals.plan.title}
      back={{ label: strings.goals.calc.back, target: goalsLinks.goals }}
    >
      {(me) => <WeeklyPlanContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}
