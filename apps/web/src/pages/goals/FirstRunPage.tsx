import {
  type CalculationSettings,
  DEFAULT_CALCULATION_SETTINGS,
  DEFAULT_SETTINGS,
  type EnergyTarget,
  newId,
  type WeightEntry,
} from "@fitnessflare/schema";
import { Navigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { SignedOutError } from "../../api/client";
import {
  putCalculation,
  putProfile,
  saveWeight,
  useCalculation,
  useLatestWeight,
  useProfile,
} from "../../api/goals";
import { useMe } from "../../api/queries";
import { useSettings } from "../../api/today";
import { useOnline } from "../../api/useOnline";
import { PlainFrame } from "../../shell/PlainFrame";
import { strings } from "../../strings";
import { ItemState } from "../foods/FoodScreen";
import { useRefresh } from "../foods/shared";
import { BreakdownSheet } from "../today/BreakdownSheet";
import { breakdownFrom } from "../today/fromDay";
import { useToday } from "../today/useToday";
import { FirstRunScreen, type FirstRunValues } from "./FirstRunScreen";
import { calculatedKcal, calculatedTarget, datedRow, missingOf } from "./fromServer";
import { ageOn } from "./goals";

const t = strings.goals.firstRun;

/**
 * Calculation settings with the activity chosen. Under 18 only the Oxford
 * formula, the usual mode and the standard floor are offered, so those are
 * what is saved; the server refuses anything else.
 */
function settingsFor(
  current: CalculationSettings | null,
  activity: FirstRunValues["activity"],
  under18: boolean,
): CalculationSettings {
  return under18
    ? { ...DEFAULT_CALCULATION_SETTINGS, formula: "oxford", activity }
    : { ...(current ?? DEFAULT_CALCULATION_SETTINGS), activity };
}

function FirstRunContent({ profileId, timeZone }: { profileId: string; timeZone: string }) {
  const today = useToday();
  const refresh = useRefresh(profileId);
  const profile = useProfile(profileId, today);
  const calculation = useCalculation(profileId, today);
  const settings = useSettings(profileId);
  // Opened again from Today or Goals, a weight already kept counts: the
  // field is for a new one, and left empty, the target uses the kept one.
  const latest = useLatestWeight(profileId, today);
  const [status, setStatus] = useState<"ready" | "saving" | "failed">("ready");
  const [energy, setEnergy] = useState<EnergyTarget | null>(null);
  const [how, setHow] = useState(false);
  // Made once, so saving again after a dropped answer makes one of each.
  const ids = useRef({ profile: newId(), weight: newId(), calculation: newId() });

  const parts = [profile, calculation, settings, latest];
  if (parts.some((part) => part.isError && part.data === undefined)) {
    return (
      <ItemState
        state="failed"
        onRetry={() => {
          for (const part of parts) if (part.isError) void part.refetch();
        }}
      />
    );
  }
  if (parts.some((part) => part.data === undefined)) {
    return <ItemState state="loading" onRetry={() => {}} />;
  }
  const units = (settings.data?.settings ?? DEFAULT_SETTINGS).units;
  const current = profile.data?.profile ?? null;
  const stored = calculation.data?.calculation ?? null;
  const breakdown = energy ? breakdownFrom(energy, today, timeZone) : null;
  const target = energy ? calculatedKcal(energy) : null;

  const save = async (values: FirstRunValues) => {
    setStatus("saving");
    try {
      // The profile first: the server checks the settings against the age it gives.
      const { profile: saved } = await putProfile(profileId, {
        ...datedRow(current, today, ids.current.profile),
        effectiveFrom: today,
        birthDate: values.birthDate,
        sex: values.sex,
        heightCm: values.heightCm,
        goalWeightKg: current?.goalWeightKg ?? null,
      });
      let weight: WeightEntry | null = latest.data ?? null;
      if (values.weightKg !== null) {
        ({ entry: weight } = await saveWeight(profileId, {
          id: ids.current.weight,
          localDate: today,
          weightKg: values.weightKg,
        }));
      }
      const under18 = values.birthDate !== null && ageOn(values.birthDate, today) < 18;
      const next = settingsFor(stored?.settings ?? null, values.activity, under18);
      await putCalculation(profileId, {
        ...datedRow(stored, today, ids.current.calculation),
        effectiveFrom: today,
        settings: next,
      });
      void refresh();
      setEnergy(calculatedTarget({ day: today, profile: saved, weight, settings: next }));
    } catch {
      void refresh();
      setStatus("failed");
    }
  };

  return (
    <>
      <FirstRunScreen
        initial={{
          birthDate: current?.birthDate ?? null,
          sex: current?.sex ?? null,
          heightCm: current?.heightCm ?? null,
          weightKg: null,
          activity: stored?.settings.activity ?? DEFAULT_CALCULATION_SETTINGS.activity,
        }}
        today={today}
        units={units}
        status={status}
        result={energy ? { target, missing: missingOf(energy) } : null}
        links={{ today: { to: "/today" } }}
        onSave={(values) => void save(values)}
        onHow={() => setHow(true)}
      />
      {how && breakdown && target !== null ? (
        <BreakdownSheet
          breakdown={breakdown}
          target={target}
          units={units}
          onClose={() => setHow(false)}
        />
      ) : null}
    </>
  );
}

/**
 * The first-run profile (feature spec §12): offered once, straight after
 * signing up and the passkey prompt, with Not now. Every field may be left
 * out; Save shows the target it comes to.
 */
export function FirstRunPage() {
  const me = useMe();
  const online = useOnline();
  if (!me.data && me.error instanceof SignedOutError) return <Navigate to="/sign-in" replace />;
  return (
    <PlainFrame title={t.title} intro={<p>{t.intro}</p>} offline={online ? undefined : t.offline}>
      {me.data ? (
        <FirstRunContent
          key={me.data.member.id}
          profileId={me.data.member.id}
          timeZone={me.data.member.timeZone}
        />
      ) : (
        <ItemState state={me.isError ? "failed" : "loading"} onRetry={() => void me.refetch()} />
      )}
    </PlainFrame>
  );
}
