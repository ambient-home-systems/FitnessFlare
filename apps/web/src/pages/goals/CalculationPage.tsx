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
import { type AdaptiveChoice, CalculationScreen } from "./CalculationScreen";
import type { ExerciseSettings } from "./ExerciseCards";
import {
  adaptiveOfferOf,
  calculatedKcal,
  calculatedTarget,
  datedRow,
  exerciseOfferOf,
  missingByFormula,
  withChoice,
  withExercise,
} from "./fromServer";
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
  // The choice for "Energy you use" and a measured resting energy (§33), as the screen has it.
  const [choice, setChoice] = useState<AdaptiveChoice | undefined>(undefined);
  // Exercise and the weekday shift (§73, T3.25), as the screen has them.
  const [exercise, setExercise] = useState<ExerciseSettings | undefined>(undefined);
  const [status, setStatus] = useState<EditorStatus>("ready");
  // Made once, so saving again after a dropped answer makes one version.
  const fresh = useRef(newId());

  if (data.state === "failed") return <ItemState state="failed" onRetry={data.retry} />;
  if (data.state === "loading") return <ItemState state="loading" onRetry={() => {}} />;
  const stored = data.calculation.data?.calculation ?? null;
  const saved = stored?.settings ?? DEFAULT_CALCULATION_SETTINGS;
  // The same function, on the same inputs, as the day view: what shows here is what Today then shows.
  const tried = withChoice(withExercise(trying ?? saved, exercise), choice);
  const energy = calculatedTarget(data.inputs, tried);
  const adaptive = adaptiveOfferOf(data.inputs, saved);
  const exerciseOffer = exerciseOfferOf(data.inputs, saved, tried);
  const profile = data.inputs.profile;

  const save = (
    settings: CalculationSettings,
    chosen?: AdaptiveChoice,
    exerciseChosen?: ExerciseSettings,
  ) => {
    setStatus("saving");
    putCalculation(profileId, {
      ...datedRow(stored, today, fresh.current),
      effectiveFrom: today,
      settings: withChoice(withExercise(settings, exerciseChosen), chosen),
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
      breakdown={breakdownFrom(energy, today, me.member.timeZone)}
      target={calculatedKcal(energy)}
      units={data.units}
      status={status}
      offline={!online}
      adaptive={adaptive}
      exercise={exerciseOffer}
      onExercise={setExercise}
      onChange={(settings, chosen) => {
        setTrying(settings);
        setChoice(chosen);
      }}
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
