import { zoneRanges } from "@fitnessflare/schema";
import { ChevronRight, CloudOff, Trash2, TriangleAlert } from "lucide-react";
import { type ReactNode, useState } from "react";
import { strings } from "../../../strings";
import { AppLink, type Target } from "../../../ui/AppLink";
import { Button } from "../../../ui/Button";
import { Card, Rows } from "../../../ui/Card";
import { TraceChart } from "../../../ui/charts/TraceChart";
import { ScreenProblem } from "../../../ui/ScreenProblem";
import { Sheet } from "../../../ui/Sheet";
import { Skeleton } from "../../../ui/Skeleton";
import {
  climbText,
  clockText,
  dayMonth,
  distanceText,
  energyText,
  paceText,
  showsSpeed,
} from "./format";
import { TrackCard } from "./TrackCard";
import { type Sample, samplesOf } from "./trackGeometry";
import type { ActivitySheet, ActivityUnits, ActivityView, MapState, ZonesState } from "./types";

const t = strings.activities.activity;

/** How many moments the profile and the heart-rate chart share. */
const SAMPLES = 90;

function Big({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-footnote text-ink-secondary">{label}</dt>
      <dd className="text-title2 font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-touch items-center justify-between gap-3 py-2">
      <dt className="text-body">{label}</dt>
      <dd className="text-right text-body text-ink-secondary tabular-nums">{value}</dd>
    </div>
  );
}

function LinkRow({ label, value, link }: { label: string; value: string; link: Target }) {
  return (
    <li>
      <AppLink
        link={link}
        className="transition-ff flex min-h-touch items-center gap-3 py-2 text-ink no-underline"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-footnote text-ink-secondary">{label}</span>
          <span className="block text-body">{value}</span>
        </span>
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </AppLink>
    </li>
  );
}

/** Time in zones (§64, §67.3): five rows with their bounds, below zone 1, and which zones they were. */
function ZonesCard({
  zones,
  offline,
  onAgain,
}: {
  zones: ZonesState;
  offline: boolean;
  onAgain: () => void;
}) {
  if (zones.kind !== "kept") {
    return (
      <Card>
        <h2 className="text-body font-bold">{t.zones}</h2>
        <p className="mt-2 text-subhead text-ink-secondary">
          {zones.kind === "notSetUp" ? t.zonesNotSetUp : t.zonesOffer}
        </p>
        {zones.kind === "offer" ? (
          // Zones exist now: this activity's are worked out from its file (§67.3).
          <Button variant="plain" className="px-0" disabled={offline} onClick={onAgain}>
            {t.zonesAgain}
          </Button>
        ) : (
          <AppLink
            link={zones.link}
            className="mt-1 inline-flex min-h-touch items-center font-semibold"
          >
            {t.zonesSetUp}
          </AppLink>
        )}
      </Card>
    );
  }
  const { seconds } = zones;
  const counted = seconds.zones.reduce((a, b) => a + b, 0) + seconds.below;
  const share = (s: number) => (counted > 0 ? Math.round((s / counted) * 100) : 0);
  // Zone 5 runs from its bound up: the maximum the zones came from is not kept with them.
  const ranges = zoneRanges(seconds.bounds, null);
  const row = (key: string, label: string, bounds: string | null, s: number) => (
    <li key={key} className="py-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-body">
          {label}
          {bounds ? <span className="ml-2 text-footnote text-ink-secondary">{bounds}</span> : null}
        </span>
        <span className="text-subhead text-ink-secondary tabular-nums">
          {t.zoneShare(clockText(s), share(s))}
        </span>
      </div>
      <div aria-hidden="true" className="mt-1 h-1.5 rounded-pill bg-surface-sunk">
        <div className="h-full rounded-pill bg-ink-secondary" style={{ width: `${share(s)}%` }} />
      </div>
    </li>
  );
  return (
    <Card>
      <h2 className="text-body font-bold">{t.zones}</h2>
      <ul className="mt-1">
        {[...ranges]
          .reverse()
          .map((range) =>
            row(
              `z${range.zone}`,
              t.zone(range.zone),
              strings.activities.beatsRange(range.from, range.to),
              seconds.zones[range.zone - 1] ?? 0,
            ),
          )}
        {row("below", t.below, null, seconds.below)}
      </ul>
      <p className="mt-2 text-footnote text-ink-secondary">{t.zonesFrom(dayMonth(seconds.day))}</p>
      {zones.working ? (
        <p role="status" className="mt-2 text-subhead font-semibold">
          {t.zonesWorking}
        </p>
      ) : zones.changed ? (
        <Button variant="plain" className="px-0" disabled={offline} onClick={onAgain}>
          {t.zonesAgain}
        </Button>
      ) : null}
    </Card>
  );
}

/** Splits a mile or a kilometre (§64): a real table. The last, shorter one says its distance. */
function SplitsCard({ view, units }: { view: ActivityView; units: ActivityUnits }) {
  const unit = units.distance;
  const splits = view.splits?.[unit] ?? [];
  if (splits.length === 0) return null;
  const hasHr = splits.some((s) => s.avgHr !== null);
  const hasClimb = splits.some((s) => s.ascentM !== null);
  const full = unit === "mi" ? 1609.344 : 1000;
  return (
    <Card>
      <h2 className="text-body font-bold">{t.splits}</h2>
      <table className="mt-2 w-full text-left text-subhead tabular-nums">
        <caption className="sr-only">{t.splitsCaption(unit)}</caption>
        <thead className="text-footnote text-ink-secondary">
          <tr>
            <th scope="col" className="py-1 font-normal">
              {t.splitColumns.split}
            </th>
            <th scope="col" className="py-1 font-normal">
              {t.splitColumns.time}
            </th>
            {hasClimb ? (
              <th scope="col" className="py-1 font-normal">
                {t.splitColumns.climb}
              </th>
            ) : null}
            {hasHr ? (
              <th scope="col" className="py-1 text-right font-normal">
                {t.splitColumns.hr}
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {splits.map((split, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a split is its place along the activity.
            <tr key={i} className="border-t border-rule">
              <th scope="row" className="py-2 font-normal">
                {split.metres < full - 1 ? t.lastSplit(distanceText(split.metres, unit)) : i + 1}
              </th>
              <td className="py-2">{clockText(split.seconds)}</td>
              {hasClimb ? (
                <td className="py-2">
                  {split.ascentM === null ? "" : climbText(split.ascentM, unit)}
                </td>
              ) : null}
              {hasHr ? (
                <td className="py-2 text-right">
                  {split.avgHr === null ? "" : Math.round(split.avgHr)}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** Laps as the device marked them, when it marked two or more (§64). */
function LapsCard({ view, units }: { view: ActivityView; units: ActivityUnits }) {
  if (view.laps.length < 2) return null;
  const hasHr = view.laps.some((lap) => lap.avgHr !== null);
  return (
    <Card>
      <h2 className="text-body font-bold">{t.laps}</h2>
      <table className="mt-2 w-full text-left text-subhead tabular-nums">
        <caption className="sr-only">{t.lapsCaption}</caption>
        <thead className="text-footnote text-ink-secondary">
          <tr>
            <th scope="col" className="py-1 font-normal">
              {t.lapColumns.lap}
            </th>
            <th scope="col" className="py-1 font-normal">
              {t.lapColumns.distance}
            </th>
            <th scope="col" className="py-1 font-normal">
              {t.lapColumns.time}
            </th>
            {hasHr ? (
              <th scope="col" className="py-1 text-right font-normal">
                {t.lapColumns.hr}
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {view.laps.map((lap, i) => (
            <tr key={lap.startS} className="border-t border-rule">
              <th scope="row" className="py-2 font-normal">
                {i + 1}
              </th>
              <td className="py-2">
                {lap.metres === null ? "" : distanceText(lap.metres, units.distance)}
              </td>
              <td className="py-2">{clockText(lap.seconds)}</td>
              {hasHr ? (
                <td className="py-2 text-right">
                  {lap.avgHr === null ? "" : Math.round(lap.avgHr)}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** The heart rate over the activity (§64), sharing its moments with the profile and the line. */
function HeartRateCard({
  view,
  samples,
  mark,
  onMark,
}: {
  view: ActivityView;
  samples: Sample[];
  mark: number | null;
  onMark: (slot: number | null) => void;
}) {
  const values = samples.map((s) => s.hr);
  if (!values.some((v) => v !== null) || view.avgHr === null || view.maxHr === null) return null;
  const last = samples.at(-1)?.seconds ?? 0;
  return (
    <Card>
      <h2 className="mb-2 text-body font-bold">{t.heartRate}</h2>
      <TraceChart
        values={values}
        tick={(value) => String(Math.round(value))}
        summary={t.heartRateSummary(Math.round(view.avgHr), Math.round(view.maxHr))}
        dates={[clockText(0), clockText(last / 2), clockText(last)]}
        mark={mark}
        onMark={onMark}
      />
    </Card>
  );
}

/** The track's place on the screen when it is not drawn: loading, failed, or offline (§64). */
function TrackMissing({
  kind,
  onRetry,
}: {
  kind: "loading" | "failed" | "offline";
  onRetry: () => void;
}) {
  if (kind === "loading") {
    return (
      <Card>
        <span className="sr-only">{strings.common.loading}</span>
        <Skeleton className="h-48 w-full" />
      </Card>
    );
  }
  return (
    <Card>
      <p className="flex items-start gap-2 text-subhead">
        {kind === "offline" ? (
          <CloudOff aria-hidden="true" size={20} className="mt-0.5 flex-none text-ink-secondary" />
        ) : (
          <TriangleAlert aria-hidden="true" size={20} className="mt-0.5 flex-none text-warn" />
        )}
        <span>{kind === "offline" ? t.offline : t.trackFailed}</span>
      </p>
      {kind === "failed" ? (
        <Button variant="plain" className="px-0" onClick={onRetry}>
          {strings.common.tryAgain}
        </Button>
      ) : null}
    </Card>
  );
}

/** "Delete this run?", saying what goes with it (§64). */
function DeleteSheet({
  view,
  onKeep,
  onDelete,
}: {
  view: ActivityView;
  onKeep: () => void;
  onDelete: () => void;
}) {
  const lines = [
    view.source === "file" ? t.deleteFile : t.deleteTyped,
    view.session ? t.deleteSession(view.session.name) : null,
    view.test ? t.deleteTest : null,
    view.shoes && view.distanceM !== null ? t.deleteShoes(view.shoes.name) : null,
  ].filter((line): line is string => line !== null);
  return (
    <Sheet open onClose={onKeep} title={t.deleteTitle(view.sport)}>
      <div className="flex flex-col gap-3 px-4">
        {lines.map((line) => (
          <p key={line} className="text-subhead text-ink-secondary">
            {line}
          </p>
        ))}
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

export type ActivityActions = {
  onEdit: () => void;
  onAskDelete: () => void;
  onDelete: () => void;
  onCloseSheet: () => void;
  onZonesAgain: () => void;
  onUseAsTest: () => void;
  onUseForSession: () => void;
  onRetryTrack: () => void;
  onRetry: () => void;
  onMap: (view: "map" | "lineOnly") => void;
};

/**
 * An activity (feature spec §64), from top to bottom: its sport, day and
 * start, three numbers large, the rest as a short list, the track with its
 * profile, heart rate, time in zones, splits, laps, and what it names. A
 * part is drawn only when the activity has it; nothing says "none" for a
 * thing a file did not record. Nothing grades it.
 */
export function ActivityScreen({
  activity,
  units,
  timeZone,
  map = null,
  mapLayer,
  sheet,
  offline,
  firstMark = null,
  actions,
}: {
  activity: ActivityView | "loading" | "failed";
  units: ActivityUnits;
  timeZone: string;
  map?: MapState;
  mapLayer?: ReactNode;
  sheet: ActivitySheet;
  offline: boolean;
  /** A moment marked when the screen opens, for the mock harness. */
  firstMark?: number | null;
  actions: ActivityActions;
}) {
  const [mark, setMark] = useState<number | null>(firstMark);
  if (activity === "loading") {
    return (
      <Card>
        <span className="sr-only">{strings.common.loading}</span>
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="mt-3 h-10 w-full" />
        <Skeleton className="mt-3 h-48 w-full" />
      </Card>
    );
  }
  if (activity === "failed") {
    return <ScreenProblem title={t.failed.title} body={t.failed.body} onRetry={actions.onRetry} />;
  }
  const view = activity;
  const unit = units.distance;
  const pace = paceText(view.sport, view.distanceM, view.movingS, unit);
  const shown = view.track?.kind === "shown" ? view.track.track : null;
  const samples = shown ? samplesOf(shown, SAMPLES) : [];

  const details: [string, string][] = [];
  if (view.elapsedS - view.movingS >= 1) details.push([t.elapsed, clockText(view.elapsedS)]);
  if (view.ascentM !== null) details.push([t.climb, climbText(view.ascentM, unit)]);
  if (view.descentM !== null) details.push([t.descent, climbText(view.descentM, unit)]);
  if (view.avgHr !== null)
    details.push([t.avgHr, strings.activities.beats(Math.round(view.avgHr))]);
  if (view.maxHr !== null)
    details.push([t.maxHr, strings.activities.beats(Math.round(view.maxHr))]);
  if (view.avgCadence !== null) {
    details.push([t.cadence, strings.activities.cadence(Math.round(view.avgCadence), view.sport)]);
  }
  if (view.avgPower !== null)
    details.push([t.power, strings.activities.power(Math.round(view.avgPower))]);
  if (view.energy) {
    details.push([
      t.energy,
      t.energyLine(energyText(view.energy.kcal, units.energy), t.energySource[view.energy.source]),
    ]);
  }

  const named: ReactNode[] = [];
  if (view.shoes)
    named.push(
      <LinkRow key="shoes" label={t.shoes} value={view.shoes.name} link={view.shoes.link} />,
    );
  if (view.session) {
    named.push(
      <LinkRow
        key="session"
        label={t.session}
        value={view.session.name}
        link={view.session.link}
      />,
    );
  }
  if (view.test)
    named.push(<LinkRow key="test" label={t.test} value={view.test.name} link={view.test.link} />);

  return (
    <>
      <p className="px-1 text-subhead text-ink-secondary">
        {strings.activities.sports[view.sport]} ·{" "}
        {t.started(strings.today.longDay(view.date), strings.today.time(view.startedAt, timeZone))}
      </p>
      <Card label={t.numbers}>
        <dl className="grid grid-cols-3 gap-3">
          {view.distanceM !== null ? (
            <Big label={t.distance} value={distanceText(view.distanceM, unit)} />
          ) : null}
          <Big label={t.time} value={clockText(view.movingS)} />
          {pace ? <Big label={showsSpeed(view.sport) ? t.speed : t.pace} value={pace} /> : null}
        </dl>
      </Card>
      {details.length > 0 ? (
        <Card flush label={t.details}>
          <dl className="[&>div+div]:border-t [&>div+div]:border-rule [&>div]:mx-4">
            {details.map(([label, value]) => (
              <Detail key={label} label={label} value={value} />
            ))}
          </dl>
        </Card>
      ) : null}
      {view.track === null ? null : shown ? (
        <TrackCard
          track={shown}
          samples={samples}
          sport={view.sport}
          distanceM={view.distanceM}
          ascentM={view.ascentM}
          units={units}
          mark={mark}
          onMark={setMark}
          map={map}
          mapLayer={mapLayer}
          onMap={actions.onMap}
        />
      ) : (
        <TrackMissing
          kind={view.track.kind as "loading" | "failed" | "offline"}
          onRetry={actions.onRetryTrack}
        />
      )}
      {shown ? <HeartRateCard view={view} samples={samples} mark={mark} onMark={setMark} /> : null}
      {view.zones ? (
        <ZonesCard zones={view.zones} offline={offline} onAgain={actions.onZonesAgain} />
      ) : null}
      <SplitsCard view={view} units={units} />
      <LapsCard view={view} units={units} />
      {named.length > 0 ? (
        <Card flush>
          <Rows>{named}</Rows>
        </Card>
      ) : null}
      {view.weather ? (
        <Card>
          <p className="text-footnote text-ink-secondary">{t.weather}</p>
          <p className="text-body">{view.weather}</p>
          <p className="mt-1 text-footnote text-ink-secondary">{strings.weather.credit}</p>
        </Card>
      ) : null}
      {view.note ? (
        <Card>
          <p className="text-footnote text-ink-secondary">{t.note}</p>
          <p className="text-body whitespace-pre-line">{view.note}</p>
        </Card>
      ) : null}
      <div className="flex flex-col gap-2">
        {view.offers.test ? (
          <Button variant="secondary" full disabled={offline} onClick={actions.onUseAsTest}>
            {t.useAsTest}
          </Button>
        ) : null}
        {view.offers.session ? (
          <Button variant="secondary" full disabled={offline} onClick={actions.onUseForSession}>
            {t.useForSession}
          </Button>
        ) : null}
        <Button variant="secondary" full disabled={offline} onClick={actions.onEdit}>
          {t.edit}
        </Button>
        <Button
          variant="secondary"
          full
          className="text-danger"
          disabled={offline}
          icon={<Trash2 aria-hidden="true" size={20} />}
          onClick={actions.onAskDelete}
        >
          {t.delete}
        </Button>
      </div>
      {sheet === "delete" ? (
        <DeleteSheet view={view} onKeep={actions.onCloseSheet} onDelete={actions.onDelete} />
      ) : null}
    </>
  );
}
