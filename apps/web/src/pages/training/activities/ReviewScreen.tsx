import { type LocalDate, SPORTS, type Sport, wearsShoes } from "@fitnessflare/schema";
import { Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { strings } from "../../../strings";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { FIELD, TextField } from "../../../ui/Field";
import { Notice } from "../../../ui/Notice";
import { Select } from "../../../ui/Select";
import { Sheet } from "../../../ui/Sheet";
import { Switch } from "../../../ui/Switch";
import { climbText, clockText, distanceText, energyText } from "./format";
import { TrackLine } from "./TrackCard";
import type { ActivityUnits, ReviewView, ShoeChoice } from "./types";

const t = strings.activities.review;

/** What review saves, as the member left it. */
export type ReviewDraft = Pick<
  ReviewView,
  "name" | "sport" | "date" | "startTime" | "shoesId" | "note"
> & { sessionTicked: boolean };

/** "Remove this file?": nothing from it is saved (§63.3). */
function RemoveSheet({ onKeep, onRemove }: { onKeep: () => void; onRemove: () => void }) {
  return (
    <Sheet open onClose={onKeep} title={t.removeTitle}>
      <div className="flex flex-col gap-3 px-4">
        <p className="text-subhead text-ink-secondary">{t.removeBody}</p>
        <Button variant="danger" full onClick={onRemove}>
          {t.removeConfirm}
        </Button>
        <Button variant="secondary" full onClick={onKeep}>
          {t.keep}
        </Button>
      </div>
    </Sheet>
  );
}

/** A labelled box of several lines. */
function NoteField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-subhead font-semibold">
        {t.note}
      </label>
      <textarea
        id={id}
        value={value}
        rows={3}
        maxLength={2000}
        onChange={(event) => onChange(event.target.value)}
        className={`${FIELD} py-2`}
      />
    </div>
  );
}

/**
 * Review (feature spec §63.3): what a file will save, before it is. The line
 * of the track, small, so the member can tell it is the one they mean; what
 * the file says, not changed here; and what the member can change: the name,
 * the sport, the day and start, shoes, a note, and a program session.
 */
export function ReviewScreen({
  review,
  shoes,
  units,
  today,
  position,
  status,
  removing,
  offline,
  onSave,
  onSaveAll,
  onAskRemove,
  onRemove,
  onKeep,
}: {
  review: ReviewView;
  /** Pairs in use; empty when the member has none set up. */
  shoes: ShoeChoice[];
  units: ActivityUnits;
  today: LocalDate;
  /** Which of several files this is, when there are several. */
  position: { index: number; total: number } | null;
  status: "ready" | "saving" | "failed";
  removing: boolean;
  offline: boolean;
  onSave: (draft: ReviewDraft) => void;
  onSaveAll: () => void;
  onAskRemove: () => void;
  onRemove: () => void;
  onKeep: () => void;
}) {
  const [draft, setDraft] = useState<ReviewDraft>({
    name: review.name,
    sport: review.sport,
    date: review.date,
    startTime: review.startTime,
    shoesId: review.shoesId,
    note: review.note,
    sessionTicked: review.session?.ticked ?? false,
  });
  const set = <K extends keyof ReviewDraft>(key: K, value: ReviewDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const unit = units.distance;
  const facts: [string, string][] = [];
  if (review.distanceM !== null) facts.push([t.distance, distanceText(review.distanceM, unit)]);
  facts.push([t.time, clockText(review.movingS)]);
  if (review.elapsedS - review.movingS >= 1) facts.push([t.elapsed, clockText(review.elapsedS)]);
  if (review.ascentM !== null) facts.push([t.climb, climbText(review.ascentM, unit)]);
  if (review.avgHr !== null)
    facts.push([t.avgHr, strings.activities.beats(Math.round(review.avgHr))]);
  if (review.maxHr !== null)
    facts.push([t.maxHr, strings.activities.beats(Math.round(review.maxHr))]);
  if (review.deviceKcal !== null) {
    facts.push([t.energy, t.energyDevice(energyText(review.deviceKcal, units.energy))]);
  }
  const onFoot = wearsShoes(draft.sport);
  const blocked = offline || status === "saving";
  const last = position === null || position.index === position.total;

  return (
    <>
      {position ? (
        <div className="flex items-center justify-between gap-3 px-1">
          <p className="text-subhead text-ink-secondary">
            {t.position(position.index, position.total)}
          </p>
          <Button variant="plain" className="px-2" disabled={blocked} onClick={onSaveAll}>
            {t.saveAll}
          </Button>
        </div>
      ) : null}
      {offline ? <Notice>{t.needsConnection}</Notice> : null}
      {status === "failed" ? <Notice problem>{t.failed}</Notice> : null}
      <Card>
        <p className="truncate text-footnote text-ink-secondary">{review.fileName}</p>
        {review.track ? (
          <div className="mt-2">
            <TrackLine
              track={review.track}
              unit={unit}
              small
              summary={strings.activities.track.summary(
                draft.sport,
                distanceText(review.distanceM ?? 0, unit),
                review.ascentM === null ? null : climbText(review.ascentM, unit),
              )}
            />
          </div>
        ) : (
          <p className="mt-2 text-subhead text-ink-secondary">{t.noTrack}</p>
        )}
      </Card>
      {review.leftOut > 0 ? <Notice>{t.leftOut(review.leftOut)}</Notice> : null}
      {review.thinnedKeep !== null ? <Notice>{t.thinned(review.thinnedKeep)}</Notice> : null}
      {review.several ? <Notice>{t.several}</Notice> : null}
      <Card flush label={t.fromFile}>
        <h2 className="px-4 pt-3 text-body font-bold">{t.fromFile}</h2>
        <dl className="[&>div+div]:border-t [&>div+div]:border-rule [&>div]:mx-4">
          {facts.map(([label, value]) => (
            <div key={label} className="flex min-h-touch items-center justify-between gap-3 py-2">
              <dt className="text-body">{label}</dt>
              <dd className="text-body text-ink-secondary tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card>
        <h2 className="text-body font-bold">{t.change}</h2>
        <div className="mt-3 flex flex-col gap-4">
          <TextField
            label={t.name}
            value={draft.name}
            onChange={(value) => set("name", value)}
            maxLength={200}
            autoComplete="off"
          />
          <div>
            <Select
              label={t.sport}
              value={draft.sport}
              onChange={(value) => set("sport", value as Sport)}
              options={SPORTS.map((sport) => ({
                value: sport,
                label: strings.activities.sports[sport],
              }))}
            />
            {review.sportUnknown && draft.sport === review.sport ? (
              <p className="mt-1 text-footnote text-ink-secondary">{t.sportUnknown}</p>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label={t.day}
              type="date"
              value={draft.date}
              max={today}
              onChange={(value) => set("date", value as LocalDate)}
            />
            <TextField
              label={t.start}
              type="time"
              value={draft.startTime}
              onChange={(value) => set("startTime", value)}
            />
          </div>
          {onFoot ? (
            shoes.length > 0 ? (
              <Select
                label={t.shoes}
                value={draft.shoesId ?? ""}
                onChange={(value) => set("shoesId", value === "" ? null : value)}
                options={[
                  { value: "", label: t.noShoes },
                  ...shoes.map((pair) => ({
                    value: pair.id,
                    label: pair.past ? `${pair.name} · ${pair.past}` : pair.name,
                  })),
                ]}
              />
            ) : (
              <p className="text-footnote text-ink-secondary">{t.noPairs}</p>
            )
          ) : null}
          {review.session && onFoot ? (
            <Switch
              label={t.session(review.session.label)}
              checked={draft.sessionTicked}
              onChange={(checked) => set("sessionTicked", checked)}
              hint={t.sessionHint}
            />
          ) : null}
          <NoteField value={draft.note} onChange={(value) => set("note", value)} />
        </div>
      </Card>
      <div className="flex flex-col gap-2">
        <Button
          full
          disabled={offline}
          busy={status === "saving" ? t.saving : false}
          onClick={() => onSave(draft)}
        >
          {last ? t.save : t.saveNext}
        </Button>
        <Button
          variant="secondary"
          full
          className="text-danger"
          disabled={blocked}
          icon={<Trash2 aria-hidden="true" size={20} />}
          onClick={onAskRemove}
        >
          {t.remove}
        </Button>
      </div>
      {removing ? <RemoveSheet onKeep={onKeep} onRemove={onRemove} /> : null}
    </>
  );
}
