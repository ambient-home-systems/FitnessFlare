import { type MeResponse, newId } from "@fitnessflare/schema";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { deleteMeal, logMeal, starMeal, useMeal } from "../../api/foods";
import { useMe } from "../../api/queries";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { useLogTarget } from "../log/useLogSheet";
import { useToday } from "../today/useToday";
import { DeleteSheet } from "./FoodScreen";
import { libraryMeal } from "./fromServer";
import { MealLogSheet, MealScreen } from "./MealScreen";
import { foodsLinks, useRefresh, useUnits } from "./shared";
import type { MealLogRequest } from "./types";

const t = strings.foods;

/** The meal's log sheet while it is open, with the key that makes sending it twice log once. */
type Logging = { status: "ready" | "logging" | "failed"; key: string };

function MealContent({ me, id }: { me: MeResponse; id: string }) {
  const profileId = me.member.id;
  const online = useOnline();
  const today = useToday();
  const navigate = useNavigate();
  const refresh = useRefresh(profileId);
  const { units } = useUnits(profileId);
  const { meals, target } = useLogTarget(profileId, today, {});
  const answer = useMeal(profileId, id);
  const [logging, setLogging] = useState<Logging | null>(null);
  const [removing, setRemoving] = useState<"asking" | "busy" | "failed" | null>(null);

  const meal =
    answer.data === undefined
      ? answer.isError
        ? ("failed" as const)
        : ("loading" as const)
      : answer.data === null
        ? ("gone" as const)
        : libraryMeal(answer.data.meal);

  const log = (request: MealLogRequest & { mealTypeId: string }) => {
    if (!logging) return;
    setLogging({ ...logging, status: "logging" });
    logMeal(
      profileId,
      id,
      { localDate: request.date, mealTypeId: request.mealTypeId, servings: request.servings },
      logging.key,
    )
      .then(() => {
        void refresh();
        // Today shows the meal as one row under its name (feature spec §9.3).
        void navigate({
          to: "/today",
          search: request.date === today ? {} : { date: request.date },
        } as never);
      })
      .catch(() => setLogging((now) => (now ? { ...now, status: "failed" } : now)));
  };

  const remove = () => {
    setRemoving("busy");
    deleteMeal(profileId, id)
      .then(() => {
        void refresh();
        void navigate({ ...foodsLinks.library("meals"), replace: true } as never);
      })
      .catch(() => setRemoving("failed"));
  };

  return (
    <MealScreen
      meal={meal}
      unit={units.energy}
      offline={!online}
      links={{ edit: foodsLinks.editMeal(id), copy: foodsLinks.copyMeal(id) }}
      onLog={() => setLogging({ status: "ready", key: newId() })}
      onStar={() => {
        if (typeof meal !== "object") return;
        void starMeal(profileId, id, !meal.favourite).then(refresh, () => {});
      }}
      onDelete={() => setRemoving("asking")}
      onRetry={() => void answer.refetch()}
      sheets={
        typeof meal !== "object" ? null : logging ? (
          <MealLogSheet
            meal={meal}
            meals={meals}
            target={target}
            units={units}
            status={logging.status}
            offline={!online}
            onLog={log}
            onClose={() => setLogging(null)}
          />
        ) : removing ? (
          <DeleteSheet
            title={t.remove.mealTitle(meal.name)}
            lines={[...(removing === "failed" ? [t.remove.failed] : []), t.remove.keepsDiary]}
            busy={removing === "busy"}
            onConfirm={remove}
            onClose={() => setRemoving(null)}
          />
        ) : null
      }
    />
  );
}

/** A meal (feature spec §9.1), as the signed-in member sees it, titled with its name. */
export function MealPage({ id }: { id: string }) {
  const me = useMe();
  const profileId = me.data?.member.id ?? "";
  const answer = useMeal(profileId, id, profileId !== "");
  return (
    <SignedInFrame
      place="foods"
      title={answer.data?.meal.name ?? t.item.back}
      back={{ label: t.item.back, target: foodsLinks.library("meals") }}
    >
      {(me) => <MealContent key={me.member.id} me={me} id={id} />}
    </SignedInFrame>
  );
}
