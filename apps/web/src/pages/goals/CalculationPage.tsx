import {
  type CalculationSettings,
  DEFAULT_CALCULATION_SETTINGS,
  type MeResponse,
  newId,
} from "@fitnessflare/schema";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { putCalculation } from "../../api/goals";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import type { EditorStatus } from "../foods/FoodEditorScreen";
import { ItemState } from "../foods/FoodScreen";
import { useRefresh } from "../foods/shared";
import { breakdownFrom } from "../today/fromDay";
import { useToday } from "../today/useToday";
import { CalculationScreen } from "./CalculationScreen";
import { calculatedKcal, calculatedTarget, datedRow, missingByFormula } from "./fromServer";
import { goalsLinks } from "./links";
import { useGoalsData } from "./useGoalsData";

function CalculationContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const navigate = useNavigate();
  const refresh = useRefresh(profileId);
  const data = useGoalsData(profileId, today);
  /** What is being tried: the breakdown follows it at once, before anything is saved. */
  const [trying, setTrying] = useState<CalculationSettings | null>(null);
  const [status, setStatus] = useState<EditorStatus>("ready");
  // Made once, so saving again after a dropped answer makes one version.
  const fresh = useRef(newId());

  if (data.state === "failed") return <ItemState state="failed" onRetry={data.retry} />;
  if (data.state === "loading") return <ItemState state="loading" onRetry={() => {}} />;
  const stored = data.calculation.data?.calculation ?? null;
  const saved = stored?.settings ?? DEFAULT_CALCULATION_SETTINGS;
  // The same function, on the same inputs, as the day view: what shows here is what Today then shows.
  const energy = calculatedTarget(data.inputs, trying ?? saved);
  const profile = data.inputs.profile;

  const save = (settings: CalculationSettings) => {
    setStatus("saving");
    putCalculation(profileId, {
      ...datedRow(stored, today, fresh.current),
      effectiveFrom: today,
      settings,
    })
      .then(() => {
        void refresh();
        void navigate({ to: goalsLinks.goals.to, replace: true });
      })
      .catch(() => {
        void refresh();
        setStatus("failed");
      });
  };

  return (
    <CalculationScreen
      initial={saved}
      missing={missingByFormula(
        profile,
        data.inputs.weight !== null,
        (data.inputs.bodyFatPercent ?? null) !== null,
      )}
      under18={energy.under18}
      sexGiven={profile?.sex != null}
      standardFloor={energy.standardFloor.kcal}
      breakdown={breakdownFrom(energy)}
      target={calculatedKcal(energy)}
      units={data.units}
      status={status}
      offline={!online}
      onChange={setTrying}
      onSave={save}
    />
  );
}

/** Calculation settings (feature spec §11), the signed-in member's own, from today. */
export function CalculationPage() {
  return (
    <SignedInFrame
      place="goals"
      title={strings.goals.calc.title}
      back={{ label: strings.goals.calc.back, target: goalsLinks.goals }}
    >
      {(me) => <CalculationContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}
