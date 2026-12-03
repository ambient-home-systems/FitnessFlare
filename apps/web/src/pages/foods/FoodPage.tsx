import type { MeResponse } from "@fitnessflare/schema";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { deleteFood, useFood } from "../../api/foods";
import { starFood } from "../../api/log";
import { useMe } from "../../api/queries";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { LogSheet } from "../log/LogSheet";
import { useLogSheet, useLogTarget } from "../log/useLogSheet";
import { useToday } from "../today/useToday";
import { DeleteSheet, FoodScreen } from "./FoodScreen";
import { libraryFood } from "./fromServer";
import { foodsLinks, useRefresh, useUnits } from "./shared";

const t = strings.foods;

/** Deleting: asked, then under way, or refused by the server or the connection. */
type Removing = "asking" | "busy" | "failed";

function FoodContent({ me, id }: { me: MeResponse; id: string }) {
  const profileId = me.member.id;
  const online = useOnline();
  const today = useToday();
  const navigate = useNavigate();
  const refresh = useRefresh(profileId);
  const { units } = useUnits(profileId);
  const { meals, target } = useLogTarget(profileId, today, {});
  const logSheet = useLogSheet(profileId, today);
  const answer = useFood(profileId, id);
  const [removing, setRemoving] = useState<Removing | null>(null);

  const food =
    answer.data === undefined
      ? answer.isError
        ? ("failed" as const)
        : ("loading" as const)
      : answer.data === null
        ? ("gone" as const)
        : libraryFood(answer.data.food, answer.data.inMyMeals ?? 0);

  const remove = () => {
    setRemoving("busy");
    deleteFood(profileId, id)
      .then(() => {
        void refresh();
        void navigate({ to: "/foods", replace: true });
      })
      .catch(() => setRemoving("failed"));
  };

  const sheet = logSheet.sheet;
  return (
    <FoodScreen
      food={food}
      unit={units.energy}
      offline={!online}
      links={{ edit: foodsLinks.editFood(id), copy: foodsLinks.copyFood(id) }}
      onLog={() => typeof food === "object" && logSheet.open(food, null)}
      onStar={() => {
        if (typeof food !== "object") return;
        void starFood(profileId, id, !food.favourite).then(refresh, () => {});
      }}
      onDelete={() => setRemoving("asking")}
      onRetry={() => void answer.refetch()}
      sheets={
        sheet ? (
          <LogSheet
            key={sheet.choice.id}
            choice={sheet.choice}
            meals={meals}
            target={target}
            units={units}
            status={sheet.status}
            offline={!online}
            onLog={logSheet.onLog}
            onSave={logSheet.onSave}
            onStar={logSheet.onStar}
            onClose={logSheet.close}
          />
        ) : removing && typeof food === "object" ? (
          <DeleteSheet
            title={t.remove.foodTitle(food.food.name)}
            lines={[
              ...(removing === "failed" ? [t.remove.failed] : []),
              t.remove.keepsDiary,
              t.remove.leavesMeals(food.inMyMeals),
              t.remove.othersMeals,
            ]}
            busy={removing === "busy"}
            onConfirm={remove}
            onClose={() => setRemoving(null)}
          />
        ) : null
      }
    />
  );
}

/** A food from the library (feature spec §7), as the signed-in member sees it, titled with its name. */
export function FoodPage({ id }: { id: string }) {
  const me = useMe();
  const profileId = me.data?.member.id ?? "";
  const answer = useFood(profileId, id, profileId !== "");
  return (
    <SignedInFrame
      place="foods"
      title={answer.data?.food.name ?? t.item.back}
      back={{ label: t.item.back, target: foodsLinks.library() }}
    >
      {(me) => <FoodContent key={me.member.id} me={me} id={id} />}
    </SignedInFrame>
  );
}
