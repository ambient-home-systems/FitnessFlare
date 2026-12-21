import { convert, SET_RECORDS, usualStepKg } from "@fitnessflare/schema";
import { ChevronLeft, ChevronRight, CircleSlash, Copy, Pencil, Star, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { strings } from "../../../strings";
import { AppLink, type Target } from "../../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { TextField } from "../../../ui/Field";
import { Notice } from "../../../ui/Notice";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { Select } from "../../../ui/Select";
import { Sheet } from "../../../ui/Sheet";
import { Skeleton } from "../../../ui/Skeleton";
import { clock, liftAmount, liftNumber } from "../format";
import { MuscleDiagram } from "../MuscleDiagram";
import type {
  Credit,
  ExerciseDetail,
  ExercisePicture,
  ExerciseSettingsView,
  SettingsStatus,
  TrainingUnits,
} from "../types";

const t = strings.training;
const x = t.exercise;
const s = t.settings;

/** The usual rests offered for an exercise, in seconds (Default). */
export const REST_CHOICES = [30, 45, 60, 90, 120, 150, 180, 240, 300] as const;

/** A credit in a line: "From wger, by A. Author, CC BY-SA 4.0". */
export function creditLine(credit: Credit): string {
  return x.credit(t.sourceNames[credit.source], credit.author, t.licenses[credit.license]);
}

/** The pictures, one at a time, stepped with buttons or swiped, each with its credit under it. */
function Pictures({ pictures, name }: { pictures: ExercisePicture[]; name: string }) {
  const [index, setIndex] = useState(0);
  const picture = pictures[index] as ExercisePicture;
  const many = pictures.length > 1;
  const [touchX, setTouchX] = useState<number | null>(null);
  const step = (by: number) => setIndex((i) => (i + by + pictures.length) % pictures.length);
  return (
    <Card flush label={x.pictures}>
      <figure className="m-0">
        <div
          className="overflow-hidden rounded-t-md bg-surface-sunk"
          onTouchStart={(event) => setTouchX(event.touches[0]?.clientX ?? null)}
          onTouchEnd={(event) => {
            const end = event.changedTouches[0]?.clientX;
            if (touchX !== null && end !== undefined && Math.abs(end - touchX) > 40) {
              step(end < touchX ? 1 : -1);
            }
            setTouchX(null);
          }}
        >
          <img
            src={picture.src}
            alt={many ? `${name}. ${x.picture(index + 1, pictures.length)}` : name}
            className="mx-auto aspect-[4/3] w-full object-contain"
          />
        </div>
        <figcaption className="px-4 pt-2 text-footnote text-ink-secondary">
          <span className="block">
            {x.pictureCredit(picture.credit.author, t.licenses[picture.credit.license])}
          </span>
          {picture.credit.url ? (
            <a
              href={picture.credit.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-touch items-center font-semibold"
            >
              {x.atSource}
            </a>
          ) : null}
        </figcaption>
      </figure>
      {many ? (
        <div className="flex items-center justify-between px-1 pb-1">
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label={x.previous}
            className="grid min-h-touch min-w-touch place-items-center rounded-sm text-accent"
          >
            <ChevronLeft aria-hidden="true" size={24} />
          </button>
          <p className="text-footnote text-ink-secondary" aria-live="polite">
            {x.picture(index + 1, pictures.length)}
          </p>
          <button
            type="button"
            onClick={() => step(1)}
            aria-label={x.next}
            className="grid min-h-touch min-w-touch place-items-center rounded-sm text-accent"
          >
            <ChevronRight aria-hidden="true" size={24} />
          </button>
        </div>
      ) : (
        <div className="pb-3" />
      )}
    </Card>
  );
}

/** The member's own settings for the exercise (§41.3): each saves as it is changed. */
function SettingsCard({
  exercise,
  units,
  status,
  offline,
  onSave,
}: {
  exercise: ExerciseDetail;
  units: TrainingUnits;
  status: SettingsStatus;
  offline: boolean;
  onSave: (settings: ExerciseSettingsView) => void;
}) {
  const current = exercise.settings;
  const [step, setStep] = useState(
    current.stepKg === null ? "" : liftNumber(current.stepKg, units.lift),
  );
  const [note, setNote] = useState(current.note ?? "");
  const USUAL = "usual";
  const OWN = "own";
  const save = (change: Partial<ExerciseSettingsView>) => onSave({ ...current, ...change });
  return (
    <Card>
      <h2 className="text-body font-bold">{s.title}</h2>
      <p className="text-footnote text-ink-secondary">{s.hint}</p>
      <fieldset disabled={offline} className="mt-3 flex flex-col gap-4">
        <div>
          <Select
            label={s.records}
            value={current.records ?? OWN}
            onChange={(value) =>
              save({ records: value === OWN ? null : (value as ExerciseSettingsView["records"]) })
            }
            options={[
              { value: OWN, label: s.recordsOwn(t.records[exercise.records]) },
              ...SET_RECORDS.filter((r) => r !== exercise.records).map((r) => ({
                value: r,
                label: t.records[r],
              })),
            ]}
          />
          <p className="mt-1 text-footnote text-ink-secondary">{s.recordsHint}</p>
        </div>
        <Select
          label={s.rest}
          value={current.restSeconds === null ? USUAL : String(current.restSeconds)}
          onChange={(value) => save({ restSeconds: value === USUAL ? null : Number(value) })}
          options={[
            { value: USUAL, label: s.restUsual(clock(units.restSeconds)) },
            ...REST_CHOICES.map((seconds) => ({ value: String(seconds), label: clock(seconds) })),
          ]}
        />
        <TextField
          label={s.step(t.units[units.lift])}
          inputMode="decimal"
          value={step}
          onChange={setStep}
          onBlur={() => {
            const typed = Number(step);
            const kg = units.lift === "kg" ? typed : convert(typed, "lb", "kg");
            save({ stepKg: step.trim() === "" || !(typed > 0) ? null : kg });
          }}
          hint={s.stepHint(liftAmount(usualStepKg(units.lift), units.lift))}
        />
        <TextField
          label={s.note}
          value={note}
          onChange={setNote}
          onBlur={() => save({ note: note.trim() === "" ? null : note.trim() })}
          hint={s.noteHint}
          maxLength={2000}
        />
      </fieldset>
      <div aria-live="polite" className="mt-3 text-footnote">
        {offline ? (
          <p className="text-ink-secondary">{s.offline}</p>
        ) : status === "saving" ? (
          <p className="text-ink-secondary">{s.saving}</p>
        ) : status === "saved" ? (
          <p className="font-semibold text-accent">{s.saved}</p>
        ) : null}
      </div>
      {status === "failed" ? <Notice problem>{s.failed}</Notice> : null}
    </Card>
  );
}

/** "Delete …?" for a member's own exercise (§41.4). */
export function DeleteExerciseSheet({
  name,
  onKeep,
  onDelete,
}: {
  name: string;
  onKeep: () => void;
  onDelete: () => void;
}) {
  return (
    <Sheet open onClose={onKeep} title={x.deleteSheet.title(name)}>
      <div className="flex flex-col gap-3 px-4">
        <p className="text-subhead text-ink-secondary">{x.deleteSheet.body}</p>
        <Button variant="danger" full onClick={onDelete}>
          {x.deleteSheet.confirm}
        </Button>
        <Button variant="secondary" full onClick={onKeep}>
          {x.deleteSheet.cancel}
        </Button>
      </div>
    </Sheet>
  );
}

function Loading() {
  return (
    <Card>
      <p className="sr-only">{strings.common.loading}</p>
      <div aria-hidden="true" className="flex flex-col gap-3">
        <Skeleton className="aspect-[4/3] w-full" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    </Card>
  );
}

/**
 * An exercise (feature spec §41.2): its mark, its pictures with their
 * credits or the muscle diagram, its instructions, details and source, the
 * member's own settings, their history (`history`, the workout screens'
 * part) and what they may do with it. Never opened and with no connection,
 * everything but the instructions is drawn from the phone.
 */
export function ExerciseScreen({
  exercise,
  units,
  settingsStatus,
  offline,
  confirmDelete = false,
  history,
  links,
  onStar,
  onSaveSettings,
  onAskDelete,
  onDelete,
  onKeep,
  onRetry,
}: {
  exercise: ExerciseDetail | "loading" | "failed" | "gone";
  units: TrainingUnits;
  settingsStatus: SettingsStatus;
  offline: boolean;
  confirmDelete?: boolean;
  /** The member's history and records of this exercise (§41.2, §47), drawn by the workout screens. */
  history?: ReactNode;
  links: { edit: Target; copy: Target };
  onStar: () => void;
  onSaveSettings: (settings: ExerciseSettingsView) => void;
  /** Opens the question before deleting. */
  onAskDelete: () => void;
  onDelete: () => void;
  onKeep: () => void;
  onRetry: () => void;
}) {
  if (exercise === "loading") return <Loading />;
  if (exercise === "failed") {
    return <ScreenProblem title={x.loadFailed.title} body={x.loadFailed.body} onRetry={onRetry} />;
  }
  if (exercise === "gone") return <ScreenProblem title={x.gone.title} body={x.gone.body} />;

  const own = exercise.mark === "yours" || exercise.mark === "private";
  return (
    <>
      <div className="flex items-start gap-3 px-1">
        <div className="min-w-0 flex-1">
          {exercise.mark ? (
            <p className="text-subhead font-semibold">{t.marks[exercise.mark]}</p>
          ) : null}
          <p className="text-footnote text-ink-secondary">
            {exercise.mark ? x.ownHint[exercise.mark] : x.catalogHint}
          </p>
        </div>
        <button
          type="button"
          onClick={onStar}
          disabled={offline}
          aria-pressed={exercise.starred}
          aria-label={x.star}
          className="grid min-h-touch min-w-touch flex-none place-items-center rounded-sm text-accent disabled:opacity-40"
        >
          <Star aria-hidden="true" size={24} className={exercise.starred ? "fill-accent" : ""} />
        </button>
      </div>
      {exercise.retired ? (
        <Notice icon={<CircleSlash aria-hidden="true" size={20} />}>{x.retired}</Notice>
      ) : null}

      {exercise.pictures.length > 0 ? (
        <Pictures pictures={exercise.pictures} name={exercise.name} />
      ) : (
        <Card label={x.diagram}>
          <MuscleDiagram primary={exercise.primaryMuscles} secondary={exercise.secondaryMuscles} />
        </Card>
      )}

      <Card>
        <h2 className="text-body font-bold">{x.instructions}</h2>
        {exercise.instructions === "offline" ? (
          <p className="mt-1 text-subhead text-ink-secondary">{x.needsConnection}</p>
        ) : exercise.instructions.kind === "steps" ? (
          exercise.instructions.steps.length === 0 ? (
            <p className="mt-1 text-subhead text-ink-secondary">{x.noInstructions}</p>
          ) : (
            <ol className="mt-2 flex list-decimal flex-col gap-2 pl-6 text-subhead">
              {exercise.instructions.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          )
        ) : exercise.instructions.text.trim() === "" ? (
          <p className="mt-1 text-subhead text-ink-secondary">{x.noInstructions}</p>
        ) : (
          <p className="mt-1 text-subhead whitespace-pre-line">{exercise.instructions.text}</p>
        )}
      </Card>

      <Card>
        <h2 className="text-body font-bold">{x.details}</h2>
        <dl className="mt-1 [&>div+div]:border-t [&>div+div]:border-rule">
          {(
            [
              [x.detail.equipment, t.equipment[exercise.equipment]],
              [x.detail.category, t.categories[exercise.category]],
              [x.detail.records, t.records[exercise.records]],
              ...(exercise.level ? [[x.detail.level, t.levels[exercise.level]] as const] : []),
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 py-2">
              <dt className="text-subhead">{label}</dt>
              <dd className="text-right text-subhead text-ink-secondary">{value}</dd>
            </div>
          ))}
        </dl>
        {exercise.pictures.length > 0 ? (
          <p className="mt-2 text-subhead">
            {x.works(
              exercise.primaryMuscles.map((m) => t.muscles[m]),
              exercise.secondaryMuscles.map((m) => t.muscles[m]),
            )}
          </p>
        ) : null}
      </Card>

      {exercise.credit ? (
        <Card>
          <h2 className="text-body font-bold">{x.from}</h2>
          <p className="mt-1 text-subhead">{creditLine(exercise.credit)}</p>
          {exercise.credit.url ? (
            <a
              href={exercise.credit.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-touch items-center text-subhead font-semibold"
            >
              {x.atSource}
            </a>
          ) : null}
        </Card>
      ) : null}

      <SettingsCard
        exercise={exercise}
        units={units}
        status={settingsStatus}
        offline={offline}
        onSave={onSaveSettings}
      />

      {history}

      <div className="flex flex-col gap-2 pt-1">
        {own ? (
          <div className="flex gap-3">
            {offline ? (
              <Button
                variant="secondary"
                disabled
                className="flex-1"
                icon={<Pencil aria-hidden="true" size={20} />}
              >
                {x.actions.edit}
              </Button>
            ) : (
              <AppLink
                link={links.edit}
                className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} flex-1`}
              >
                <Pencil aria-hidden="true" size={20} />
                {x.actions.edit}
              </AppLink>
            )}
            <Button
              variant="secondary"
              className="flex-1 text-danger"
              disabled={offline}
              icon={<Trash2 aria-hidden="true" size={20} />}
              onClick={onAskDelete}
            >
              {x.actions.delete}
            </Button>
          </div>
        ) : (
          <>
            {offline ? (
              <Button
                variant="secondary"
                full
                disabled
                icon={<Copy aria-hidden="true" size={20} />}
              >
                {x.actions.copy}
              </Button>
            ) : (
              <AppLink
                link={links.copy}
                className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} w-full`}
              >
                <Copy aria-hidden="true" size={20} />
                {x.actions.copy}
              </AppLink>
            )}
            <p className="px-1 text-footnote text-ink-secondary">{x.actions.copyHint}</p>
          </>
        )}
      </div>

      {confirmDelete ? (
        <DeleteExerciseSheet name={exercise.name} onKeep={onKeep} onDelete={onDelete} />
      ) : null}
    </>
  );
}
