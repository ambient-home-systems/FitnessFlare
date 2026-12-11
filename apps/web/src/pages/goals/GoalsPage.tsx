import { DEFAULT_CALCULATION_SETTINGS, type MeResponse, newId } from "@fitnessflare/schema";
import { useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { deletePreset, putGoal, saveWeight } from "../../api/goals";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { useRefresh } from "../foods/shared";
import { useToday } from "../today/useToday";
import { datedRow, missingOf, planOf, presetsOf, sourceOf } from "./fromServer";
import { GoalsScreen, type GoalsSheet } from "./GoalsScreen";
import { goalsLinks } from "./links";
import { useGoalsData } from "./useGoalsData";

function GoalsContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const refresh = useRefresh(profileId);
  const data = useGoalsData(profileId, today);
  const [sheet, setSheet] = useState<GoalsSheet>(null);
  const day = data.day.data;
  const presets = data.presets.data?.presets ?? [];

  return (
    <GoalsScreen
      today={
        data.state !== "ready" || !day
          ? data.state === "failed"
            ? "failed"
            : "loading"
          : {
              goal: day.goal.values,
              source: sourceOf(day.goal.source, me.member),
              target: day.goal.energy.target,
              missing: missingOf(day.goal.energy),
            }
      }
      date={today}
      presets={presetsOf(presets)}
      plan={planOf(data.plan.data?.plan ?? null, today)}
      body={{
        latest: data.weight.data
          ? { kg: data.weight.data.weightKg, date: data.weight.data.localDate }
          : null,
        goalKg: data.profile.data?.profile?.goalWeightKg ?? null,
      }}
      calc={data.calculation.data?.calculation?.settings ?? DEFAULT_CALCULATION_SETTINGS}
      units={data.units}
      nutrients={data.nutrients}
      offline={!online}
      sheet={sheet}
      links={goalsLinks}
      actions={{
        onWeight: () => setSheet({ kind: "weight" }),
        onSaveWeight: (kg) => {
          setSheet({ kind: "weight", saving: true });
          saveWeight(profileId, { id: newId(), localDate: today, weightKg: kg })
            .then(() => {
              setSheet(null);
              void refresh();
            })
            .catch(() => setSheet({ kind: "weight" }));
        },
        onUsePreset: (id) => {
          const preset = presets.find((p) => p.id === id);
          if (!preset) return;
          // The preset's numbers become the usual goal from today; it keeps its own after.
          void putGoal(profileId, {
            ...datedRow(data.usual.data?.goal, today),
            effectiveFrom: today,
            presetId: preset.id,
            values: preset.values,
          }).then(refresh, () => void refresh());
        },
        onDeletePreset: (id) => setSheet({ kind: "deletePreset", id }),
        onConfirmDeletePreset: (id) => {
          setSheet(null);
          void deletePreset(profileId, id, today).then(refresh, () => void refresh());
        },
        onCloseSheet: () => setSheet(null),
        onRetry: data.retry,
      }}
    />
  );
}

/**
 * Goals (feature spec §10), on the signed-in member's own goals. Under More
 * since T2.20 (§19): back leads to where the member came from, Today's
 * energy card (`?from=today`) or More.
 */
export function GoalsPage() {
  const { from } = useSearch({ from: "/goals" });
  const back =
    from === "today"
      ? { label: strings.shell.places.today, target: { to: "/today" } }
      : { label: strings.shell.places.more, target: { to: "/more" } };
  return (
    <SignedInFrame place="goals" title={strings.goals.title} back={back}>
      {(me) => <GoalsContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}
