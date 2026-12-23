import { type LocalDate, metresFrom, SHOE_SPORTS, type Sport } from "@fitnessflare/schema";
import { ChevronRight, Footprints, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { strings } from "../../../strings";
import { AppLink, type Target } from "../../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../../ui/Button";
import { Card, Rows, SectionTitle } from "../../../ui/Card";
import { TextField } from "../../../ui/Field";
import { Notice } from "../../../ui/Notice";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { Select } from "../../../ui/Select";
import { Sheet } from "../../../ui/Sheet";
import { Skeleton } from "../../../ui/Skeleton";
import { DiscardSheet } from "../../foods/FoodEditorScreen";
import type { EditorStatus } from "../types";
import { distanceText, rowText } from "./format";
import type { ActivitySummary, ActivityUnits, ShoeDraft, ShoePair } from "./types";

const t = strings.activities.shoes;

/** Pairs a member may keep, retired ones included (§60.7). */
export const SHOE_CAP = 50;

/** "Past its 500 mi target by 12 mi.", or null for a pair within its target or with none. */
export function pastTarget(pair: Pick<ShoePair, "distanceM" | "targetM">, unit: "mi" | "km") {
  if (pair.targetM === null || pair.distanceM <= pair.targetM) return null;
  return t.past(
    distanceText(pair.targetM, unit),
    distanceText(pair.distanceM - pair.targetM, unit),
  );
}

function PairRow({ pair, unit }: { pair: ShoePair; unit: "mi" | "km" }) {
  const past = pastTarget(pair, unit);
  return (
    <li>
      <AppLink
        link={pair.link}
        className="transition-ff flex min-h-touch items-center gap-3 py-2 text-ink no-underline"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-body">{pair.name}</span>
          <span className="block text-footnote text-ink-secondary">
            {pair.retired
              ? t.retiredOn(strings.today.shortDay(pair.retired))
              : t.distanceOf(
                  distanceText(pair.distanceM, unit),
                  pair.targetM === null ? null : distanceText(pair.targetM, unit),
                )}
          </span>
          {past && !pair.retired ? (
            <span className="block text-footnote font-semibold">{past}</span>
          ) : null}
          {pair.usualFor && !pair.retired ? (
            <span className="block text-footnote text-ink-secondary">{t.usual(pair.usualFor)}</span>
          ) : null}
        </span>
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </AppLink>
    </li>
  );
}

/**
 * Shoes (feature spec §68): pairs in use, the most recently used first, each
 * with its distance and its target; retired pairs under their own heading.
 * A pair past its target says so once, plainly, and nothing else happens.
 */
export function ShoesScreen({
  pairs,
  units,
  offline,
  links,
  onRetry,
}: {
  pairs: ShoePair[] | "loading" | "failed";
  units: ActivityUnits;
  offline: boolean;
  links: { new: Target };
  onRetry: () => void;
}) {
  if (pairs === "loading") {
    return (
      <Card>
        <span className="sr-only">{strings.common.loading}</span>
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="mt-3 h-5 w-1/2" />
      </Card>
    );
  }
  if (pairs === "failed") {
    return <ScreenProblem title={t.failed.title} body={t.failed.body} onRetry={onRetry} />;
  }
  const unit = units.distance;
  const inUse = pairs.filter((p) => p.retired === null);
  const retired = pairs.filter((p) => p.retired !== null);
  const atCap = pairs.length >= SHOE_CAP;
  return (
    <>
      {atCap ? <Notice>{t.atCap}</Notice> : null}
      {offline || atCap ? (
        <Button variant="secondary" full disabled icon={<Plus aria-hidden="true" size={20} />}>
          {t.newPair}
        </Button>
      ) : (
        <AppLink link={links.new} className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} w-full`}>
          <Plus aria-hidden="true" size={20} />
          {t.newPair}
        </AppLink>
      )}
      {pairs.length === 0 ? (
        <Card>
          <Footprints aria-hidden="true" size={28} className="text-ink-secondary" />
          <p className="mt-2 text-subhead text-ink-secondary">{t.empty}</p>
        </Card>
      ) : null}
      {inUse.length > 0 ? (
        <>
          <SectionTitle>{t.inUse}</SectionTitle>
          <Card flush>
            <Rows>
              {inUse.map((pair) => (
                <PairRow key={pair.id} pair={pair} unit={unit} />
              ))}
            </Rows>
          </Card>
        </>
      ) : null}
      {retired.length > 0 ? (
        <>
          <SectionTitle>{t.retired}</SectionTitle>
          <Card flush>
            <Rows>
              {retired.map((pair) => (
                <PairRow key={pair.id} pair={pair} unit={unit} />
              ))}
            </Rows>
          </Card>
        </>
      ) : null}
    </>
  );
}

/** "Retire this pair?", with the day, today unless changed (§68). */
function RetireSheet({
  today,
  onKeep,
  onRetire,
}: {
  today: LocalDate;
  onKeep: () => void;
  onRetire: (day: LocalDate) => void;
}) {
  const [day, setDay] = useState<string>(today);
  return (
    <Sheet open onClose={onKeep} title={t.retireTitle}>
      <div className="flex flex-col gap-3 px-4">
        <p className="text-subhead text-ink-secondary">{t.retireBody}</p>
        <TextField label={t.retireDay} type="date" value={day} max={today} onChange={setDay} />
        <Button full onClick={() => onRetire(day as LocalDate)}>
          {t.retireConfirm}
        </Button>
        <Button variant="secondary" full onClick={onKeep}>
          {t.keep}
        </Button>
      </div>
    </Sheet>
  );
}

function DeletePairSheet({
  pair,
  onKeep,
  onDelete,
}: {
  pair: ShoePair;
  onKeep: () => void;
  onDelete: () => void;
}) {
  return (
    <Sheet open onClose={onKeep} title={t.deleteTitle}>
      <div className="flex flex-col gap-3 px-4">
        <p className="text-subhead text-ink-secondary">{t.deleteBody(pair.activities)}</p>
        <p className="text-footnote text-ink-secondary">{t.deleteHint}</p>
        <Button variant="danger" full onClick={onDelete}>
          {t.deleteConfirm}
        </Button>
        <Button variant="secondary" full onClick={onKeep}>
          {t.keep}
        </Button>
      </div>
    </Sheet>
  );
}

/**
 * A pair (feature spec §68): its distance, its target, the usual sport, and
 * the activities that name it, the newest first. Retire, Use again, Edit and
 * Delete.
 */
export function ShoeScreen({
  pair,
  activities,
  units,
  today,
  sheet,
  offline,
  links,
  onAskRetire,
  onRetire,
  onUseAgain,
  onAskDelete,
  onDelete,
  onCloseSheet,
}: {
  pair: ShoePair;
  activities: ActivitySummary[];
  units: ActivityUnits;
  today: LocalDate;
  sheet: "retire" | "delete" | null;
  offline: boolean;
  links: { edit: Target };
  onAskRetire: () => void;
  onRetire: (day: LocalDate) => void;
  onUseAgain: () => void;
  onAskDelete: () => void;
  onDelete: () => void;
  onCloseSheet: () => void;
}) {
  const unit = units.distance;
  const past = pastTarget(pair, unit);
  return (
    <>
      <Card>
        <p className="text-title2 font-bold tabular-nums">
          {t.distanceOf(
            distanceText(pair.distanceM, unit),
            pair.targetM === null ? null : distanceText(pair.targetM, unit),
          )}
        </p>
        {past ? <p className="mt-1 text-subhead font-semibold">{past}</p> : null}
        <p className="mt-2 text-footnote text-ink-secondary">
          {pair.startM > 0
            ? t.sinceStart(distanceText(pair.startM, unit), strings.today.shortDay(pair.firstUsed))
            : t.firstUsed(strings.today.shortDay(pair.firstUsed))}
        </p>
        {pair.usualFor && !pair.retired ? (
          <p className="text-footnote text-ink-secondary">{t.usual(pair.usualFor)}</p>
        ) : null}
        {pair.retired ? (
          <p className="text-footnote text-ink-secondary">
            {t.retiredOn(strings.today.shortDay(pair.retired))}
          </p>
        ) : null}
      </Card>
      <SectionTitle>{t.activities}</SectionTitle>
      {activities.length === 0 ? (
        <Card>
          <p className="text-subhead text-ink-secondary">{t.noActivities}</p>
        </Card>
      ) : (
        <Card flush>
          <Rows>
            {activities.map((activity) => (
              <li key={activity.id}>
                <AppLink
                  link={activity.link}
                  className="transition-ff flex min-h-touch items-center gap-3 py-2 text-ink no-underline"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-body">
                      {rowText(activity.name, activity.distanceM, activity.movingS, unit)}
                    </span>
                    <span className="block text-footnote text-ink-secondary">
                      {strings.today.shortDay(activity.date)}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    size={20}
                    className="flex-none text-ink-secondary"
                  />
                </AppLink>
              </li>
            ))}
          </Rows>
        </Card>
      )}
      <div className="flex flex-col gap-2">
        {offline ? (
          <Button variant="secondary" full disabled>
            {t.edit}
          </Button>
        ) : (
          <AppLink
            link={links.edit}
            className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} w-full`}
          >
            {t.edit}
          </AppLink>
        )}
        {pair.retired ? (
          <Button variant="secondary" full disabled={offline} onClick={onUseAgain}>
            {t.useAgain}
          </Button>
        ) : (
          <Button variant="secondary" full disabled={offline} onClick={onAskRetire}>
            {t.retire}
          </Button>
        )}
        <Button
          variant="secondary"
          full
          className="text-danger"
          disabled={offline}
          icon={<Trash2 aria-hidden="true" size={20} />}
          onClick={onAskDelete}
        >
          {t.delete}
        </Button>
      </div>
      {sheet === "retire" ? (
        <RetireSheet today={today} onKeep={onCloseSheet} onRetire={onRetire} />
      ) : null}
      {sheet === "delete" ? (
        <DeletePairSheet pair={pair} onKeep={onCloseSheet} onDelete={onDelete} />
      ) : null}
    </>
  );
}

const amount = (text: string): number | null => {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : Number.NaN;
};

/**
 * A pair, new or changed (feature spec §68): a name, the day it was first
 * used, the distance on it that day, a target (the app suggests none), and
 * the sport it is the usual pair for. Choosing a sport another pair holds
 * moves it, and says so.
 */
export function ShoeEditorScreen({
  initial,
  units,
  today,
  usualHeld,
  savedUsual = initial.usualFor,
  status,
  showProblems = false,
  offline,
  confirmDiscard = false,
  onChange,
  onSave,
  onKeepEditing,
  onDiscard,
}: {
  initial: ShoeDraft;
  units: ActivityUnits;
  today: LocalDate;
  /** The other pair that is each sport's usual one now, by name. */
  usualHeld: Partial<Record<Sport, string>>;
  /** The sport the pair is the usual one for as saved; a different choice may move it from another pair. */
  savedUsual?: Sport | null;
  status: EditorStatus;
  showProblems?: boolean;
  offline: boolean;
  confirmDiscard?: boolean;
  onChange?: (draft: ShoeDraft) => void;
  onSave: (draft: ShoeDraft) => void;
  onKeepEditing: () => void;
  onDiscard: () => void;
}) {
  const e = t.editor;
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(showProblems);
  useEffect(() => onChange?.(draft), [draft, onChange]);
  const set = <K extends keyof ShoeDraft>(key: K, value: ShoeDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const unit = units.distance;
  const cap = 20_000_000;
  const start = amount(draft.start);
  const target = amount(draft.target);
  const startM = start === null || Number.isNaN(start) ? start : metresFrom(start, unit);
  const targetM = target === null || Number.isNaN(target) ? target : metresFrom(target, unit);
  const problems = {
    name: draft.name.trim() === "" ? e.nameMissing : undefined,
    start:
      startM !== null && (Number.isNaN(startM) || startM < 0 || startM > cap) ? e.range : undefined,
    target:
      targetM !== null && (Number.isNaN(targetM) || targetM <= 0 || targetM > cap)
        ? e.range
        : undefined,
  };
  const shown = tried
    ? problems
    : { name: undefined, start: problems.start, target: problems.target };
  const moved =
    draft.usualFor && draft.usualFor !== savedUsual ? usualHeld[draft.usualFor] : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (problems.name || problems.start || problems.target || offline) return;
    onSave(draft);
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {offline ? <Notice>{e.needsConnection}</Notice> : null}
      {status === "conflict" ? <Notice problem>{e.conflict}</Notice> : null}
      {status === "failed" ? <Notice problem>{e.failed}</Notice> : null}
      <Card>
        <div className="flex flex-col gap-4">
          <TextField
            label={e.name}
            value={draft.name}
            onChange={(value) => set("name", value)}
            maxLength={200}
            autoComplete="off"
            problem={shown.name}
          />
          <TextField
            label={e.firstUsed}
            type="date"
            value={draft.firstUsed}
            max={today}
            onChange={(value) => set("firstUsed", value as LocalDate)}
          />
          <TextField
            label={e.startDistance(unit)}
            inputMode="decimal"
            value={draft.start}
            onChange={(value) => set("start", value)}
            hint={e.startHint}
            problem={shown.start}
          />
          <TextField
            label={e.target(unit)}
            inputMode="decimal"
            value={draft.target}
            onChange={(value) => set("target", value)}
            hint={e.targetHint}
            problem={shown.target}
          />
          <div>
            <Select
              label={e.usual}
              value={draft.usualFor ?? ""}
              onChange={(value) => set("usualFor", value === "" ? null : (value as Sport))}
              options={[
                { value: "", label: e.usualNone },
                ...SHOE_SPORTS.map((sport) => ({
                  value: sport,
                  label: strings.activities.sports[sport],
                })),
              ]}
            />
            {moved && draft.usualFor ? (
              <p className="mt-1 text-footnote text-ink-secondary" aria-live="polite">
                {e.usualMoved(moved, draft.usualFor)}
              </p>
            ) : null}
          </div>
        </div>
      </Card>
      <Button type="submit" full disabled={offline} busy={status === "saving" ? e.saving : false}>
        {e.save}
      </Button>
      {confirmDiscard ? <DiscardSheet onKeep={onKeepEditing} onDiscard={onDiscard} /> : null}
    </form>
  );
}
