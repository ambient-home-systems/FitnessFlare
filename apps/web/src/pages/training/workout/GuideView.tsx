import { parseExerciseRef } from "@fitnessflare/schema";
import { useState } from "react";
import { catalogImageUrl, useCatalogExercise } from "../../../api/training";
import { strings } from "../../../strings";
import { catalogDetail, ownDetail } from "../fromServer";
import { MuscleDiagram } from "../MuscleDiagram";
import type { ExerciseDetail, ExercisePicture } from "../types";
import type { useTrainingData } from "../useTrainingData";
import { type GuideActions, GuideScreen } from "./GuideScreen";
import type { GuidePlace } from "./guide";
import type { TrainingUnits } from "./types";

/*
 * The guide's set on real data (T3.15; feature spec §52): the exercise's
 * first picture with its credit, or the muscle diagram where it has none or
 * the picture cannot be had (never opened, and no connection); its
 * instructions, the first one shown until "More"; and the set to do.
 */

const t = strings.training;
const x = t.exercise;

/** The exercise's first picture, falling back to the diagram when it does not load. */
function Visual({ detail }: { detail: ExerciseDetail | null }) {
  const [failed, setFailed] = useState(false);
  const picture: ExercisePicture | undefined = detail?.pictures[0];
  if (picture && !failed) {
    return (
      <figure className="m-0">
        <div className="bg-surface-sunk">
          <img
            src={picture.src}
            alt={detail?.name ?? ""}
            onError={() => setFailed(true)}
            className="mx-auto aspect-[4/3] w-full object-contain"
          />
        </div>
        <figcaption className="pt-1 text-footnote text-ink-secondary">
          {x.pictureCredit(picture.credit.author, t.licenses[picture.credit.license])}
        </figcaption>
      </figure>
    );
  }
  return (
    <div className="bg-surface-sunk py-4">
      <MuscleDiagram
        primary={detail?.primaryMuscles ?? []}
        secondary={detail?.secondaryMuscles ?? []}
      />
    </div>
  );
}

/** The instructions as lines: a catalog exercise's steps, or a member's own text a line a step. */
function linesOf(detail: ExerciseDetail | null): string[] {
  if (!detail || detail.instructions === "offline") return [];
  if (detail.instructions.kind === "steps") return detail.instructions.steps;
  return detail.instructions.text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

export function GuideView({
  memberId,
  exerciseRef,
  place,
  data,
  units,
  now,
  actions,
}: {
  memberId: string;
  exerciseRef: string;
  place: GuidePlace;
  data: ReturnType<typeof useTrainingData>;
  units: TrainingUnits;
  now: string;
  actions: Omit<GuideActions, "onMoreInstructions">;
}) {
  const parts = parseExerciseRef(exerciseRef);
  const catalogId = parts?.kind === "catalog" ? parts.id : "";
  const whole = useCatalogExercise(memberId, catalogId, catalogId !== "");
  const [open, setOpen] = useState<string | null>(null);
  const row = data.byRef.get(exerciseRef);

  const detail: ExerciseDetail | null = (() => {
    if (parts?.kind === "catalog") {
      if (whole.data) {
        return catalogDetail(whole.data.exercise, row, (id) => catalogImageUrl(memberId, id));
      }
      // With no connection, the short form the phone keeps: the diagram, and no instructions.
      const summary = data.catalog.data?.exercises.find((each) => each.ref === exerciseRef);
      return summary ? catalogDetail(summary, row, () => "") : null;
    }
    const own = data.exercises.data?.exercises.find((each) => each.ref === exerciseRef);
    return own ? ownDetail(own, row) : null;
  })();

  return (
    <GuideScreen
      step={{
        kind: "set",
        exercise: place.exercise,
        set: place.set,
        number: place.number,
        of: place.of,
        visual: <Visual key={exerciseRef} detail={detail} />,
        instructions: linesOf(detail),
        instructionsOpen: open === exerciseRef,
        ...(place.round ? { round: place.round } : {}),
      }}
      units={units}
      now={now}
      actions={{ ...actions, onMoreInstructions: () => setOpen(exerciseRef) }}
    />
  );
}
