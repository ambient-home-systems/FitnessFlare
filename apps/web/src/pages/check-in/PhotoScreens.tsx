import type { LocalDate } from "@fitnessflare/schema";
import { ChevronRight, Columns2, Images, Plus, RotateCcw, Trash2, WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card, Rows } from "../../ui/Card";
import { FieldProblem } from "../../ui/Field";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Segmented } from "../../ui/Segmented";
import { Select } from "../../ui/Select";
import { Sheet } from "../../ui/Sheet";
import { EmptyList, ListLoading, OPEN_ROW } from "./ListParts";
import { type Photo, type PhotoPlace, POSES, type Pose } from "./types";

const t = strings.checkIn.photos;

/**
 * What the chooser asks the phone for (§28). HEIC is taken as the iPhone
 * sends it only if T2.7's check on staging passes; until then the page
 * passes the list without it, and the phone gives a JPEG.
 */
export const PHOTO_TYPES = "image/jpeg,image/png,image/heic";

/** A file input dressed as a button: it opens the iPhone's own chooser, to take a photo or pick one. */
function ChooseFile({
  label,
  accept,
  disabled = false,
  children,
  className = "",
  onChoose,
}: {
  label: string;
  accept: string;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
  onChoose: (file: File) => void;
}) {
  return (
    <label
      className={`transition-ff flex min-h-touch cursor-pointer items-center justify-center gap-2 rounded-sm font-semibold text-accent has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus ${className}`}
    >
      <input
        type="file"
        accept={accept}
        aria-label={label}
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onChoose(file);
          event.target.value = "";
        }}
        className="sr-only"
      />
      {children}
    </label>
  );
}

/** A photo at a fixed shape, the whole picture shown. */
function Picture({
  photo,
  alt,
  className = "",
}: {
  photo: Photo;
  alt: string;
  className?: string;
}) {
  return (
    <img
      src={photo.src}
      alt={alt}
      width={photo.width}
      height={photo.height}
      className={`aspect-[3/4] w-full rounded-sm bg-surface-sunk object-contain ${className}`}
    />
  );
}

const PLACE =
  "flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-sm p-2 text-center";

/** One of the day's three places (§28). */
function Place({
  pose,
  date,
  place,
  accept,
  onChoose,
  onOpen,
  onCancel,
  onRetry,
}: {
  pose: Pose;
  date: LocalDate;
  place: PhotoPlace;
  accept: string;
  onChoose: (file: File) => void;
  onOpen: () => void;
  onCancel: () => void;
  onRetry: () => void;
}) {
  const name = t.poses[pose];
  let body: ReactNode;
  if (place.state === "shown") {
    body = (
      <button
        type="button"
        aria-label={t.open(name)}
        onClick={onOpen}
        className="transition-ff block min-h-touch w-full rounded-sm"
      >
        <Picture photo={place.photo} alt={t.alt(name, strings.today.longDay(date))} />
      </button>
    );
  } else if (place.state === "sending") {
    body = (
      <div className={`${PLACE} bg-surface-sunk`}>
        <p className="text-footnote font-semibold" role="status">
          {t.sending(place.percent)}
        </p>
        <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-pill bg-surface">
          <div className="h-full rounded-pill bg-accent" style={{ width: `${place.percent}%` }} />
        </div>
        <Button variant="plain" className="px-2 text-subhead" onClick={onCancel}>
          {t.cancel}
        </Button>
      </div>
    );
  } else {
    body = (
      <div className={`${PLACE} border border-dashed border-rule-strong`}>
        {place.state === "failed" && place.why === "send" ? (
          <Button
            variant="plain"
            className="px-2 text-subhead"
            icon={<RotateCcw aria-hidden="true" size={18} />}
            onClick={onRetry}
          >
            {t.tryAgain}
          </Button>
        ) : (
          <ChooseFile
            label={t.addPose(name)}
            accept={accept}
            onChoose={onChoose}
            className="w-full"
          >
            <Plus aria-hidden="true" size={20} />
            <span>{t.add}</span>
          </ChooseFile>
        )}
      </div>
    );
  }
  return (
    <li className="min-w-0">
      <h2 className="mb-1 text-subhead font-semibold">{name}</h2>
      {body}
      {place.state === "failed" ? <FieldProblem>{t.failed[place.why]}</FieldProblem> : null}
    </li>
  );
}

/** The one card shown in place of photos with no connection: they are never saved on the phone. */
function NeedsConnection() {
  return (
    <Card>
      <p className="flex items-center gap-2 text-body font-semibold">
        <WifiOff aria-hidden="true" size={20} />
        <span>{t.needsConnection}</span>
      </p>
    </Card>
  );
}

const linkClass =
  "transition-ff inline-flex min-h-touch items-center gap-2 font-semibold no-underline";

/**
 * A day's photos (feature spec §28): front, side and back, each named. An
 * empty place opens the iPhone's own chooser. Sending shows its progress
 * and can be cancelled; a failure leaves the place empty with what went
 * wrong. Never saved on the phone: with no connection nothing is drawn.
 */
export function DayPhotosScreen({
  date,
  places,
  accept = PHOTO_TYPES,
  offline,
  links,
  onChoose,
  onOpen,
  onCancel,
  onRetry,
}: {
  date: LocalDate;
  places: Record<Pose, PhotoPlace>;
  accept?: string;
  offline: boolean;
  links: { all: Target; compare: Target };
  onChoose: (pose: Pose, file: File) => void;
  onOpen: (pose: Pose) => void;
  onCancel: (pose: Pose) => void;
  onRetry: (pose: Pose) => void;
}) {
  return (
    <>
      <p className="px-1 text-subhead text-ink-secondary">
        {strings.checkIn.sheet.forDay(strings.today.longDay(date))}
      </p>
      {offline ? (
        <NeedsConnection />
      ) : (
        <Card>
          <ul className="grid grid-cols-3 gap-3">
            {POSES.map((pose) => (
              <Place
                key={pose}
                pose={pose}
                date={date}
                place={places[pose]}
                accept={accept}
                onChoose={(file) => onChoose(pose, file)}
                onOpen={() => onOpen(pose)}
                onCancel={() => onCancel(pose)}
                onRetry={() => onRetry(pose)}
              />
            ))}
          </ul>
        </Card>
      )}
      <p className="px-1 text-footnote text-ink-secondary">{t.who}</p>
      <div className="flex flex-wrap gap-x-6 px-1">
        <AppLink link={links.all} className={linkClass}>
          <Images aria-hidden="true" size={20} />
          <span>{t.all}</span>
        </AppLink>
        <AppLink link={links.compare} className={linkClass}>
          <Columns2 aria-hidden="true" size={20} />
          <span>{t.compare}</span>
        </AppLink>
      </div>
    </>
  );
}

/**
 * A photo opened across the screen (§28), with "Replace" and "Delete".
 * Both ask first, because the old photo is removed for good: there is no
 * Undo here.
 */
export function PhotoSheet({
  photo,
  asking,
  accept = PHOTO_TYPES,
  busy,
  onAsk,
  onReplace,
  onDelete,
  onClose,
}: {
  photo: Photo;
  asking: "replace" | "delete" | null;
  accept?: string;
  busy: boolean;
  onAsk: (asking: "replace" | "delete" | null) => void;
  onReplace: (file: File) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const name = t.poses[photo.pose];
  const day = strings.today.longDay(photo.date);
  return (
    <Sheet open onClose={onClose} title={t.alt(name, strings.today.shortDay(photo.date))}>
      <div className="flex flex-col gap-4 px-4">
        <Picture photo={photo} alt={t.alt(name, day)} />
        {asking === "delete" ? (
          <section aria-labelledby="photo-ask" className="flex flex-col gap-3">
            <h3 id="photo-ask" className="text-body font-semibold">
              {t.deleteTitle}
            </h3>
            <p className="text-subhead">{t.forGood}</p>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="secondary" onClick={() => onAsk(null)}>
                {t.cancelAsk}
              </Button>
              <Button
                variant="danger"
                busy={busy ? strings.checkIn.sheet.saving : false}
                onClick={onDelete}
              >
                {t.delete}
              </Button>
            </div>
          </section>
        ) : asking === "replace" ? (
          <section aria-labelledby="photo-ask" className="flex flex-col gap-3">
            <h3 id="photo-ask" className="text-body font-semibold">
              {t.replaceTitle}
            </h3>
            <p className="text-subhead">{t.replaceBody}</p>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="secondary" onClick={() => onAsk(null)}>
                {t.cancelAsk}
              </Button>
              <ChooseFile
                label={t.choose}
                accept={accept}
                onChoose={onReplace}
                className="bg-accent px-4 text-on-accent"
              >
                {t.choose}
              </ChooseFile>
            </div>
          </section>
        ) : (
          <div className="flex flex-wrap justify-between gap-2">
            <Button
              variant="plain"
              icon={<RotateCcw aria-hidden="true" size={20} />}
              onClick={() => onAsk("replace")}
            >
              {t.replace}
            </Button>
            <Button
              variant="plain"
              className="text-danger"
              icon={<Trash2 aria-hidden="true" size={20} />}
              onClick={() => onAsk("delete")}
            >
              {t.delete}
            </Button>
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** A day with photos, for the list of all photos. */
export type PhotoDay = { date: LocalDate; photos: Photo[] };

/**
 * All photos (feature spec §28): the days that have any, the newest first,
 * each with its small copies in pose order.
 */
export function AllPhotosScreen({
  days,
  offline,
  links,
  onOpenDay,
  onRetry,
}: {
  days: PhotoDay[] | "loading" | "failed";
  offline: boolean;
  links: { compare: Target };
  onOpenDay: (date: LocalDate) => void;
  onRetry: () => void;
}) {
  if (offline) return <NeedsConnection />;
  if (days === "loading") return <ListLoading words={t.loading} />;
  if (days === "failed") {
    return <ScreenProblem title={t.loadFailed.title} body={t.loadFailed.body} onRetry={onRetry} />;
  }
  if (days.length === 0) return <EmptyList title={t.allEmpty} hint={t.allHint} />;
  const sorted = [...days].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <AppLink link={links.compare} className={`${linkClass} px-1`}>
        <Columns2 aria-hidden="true" size={20} />
        <span>{t.compare}</span>
      </AppLink>
      <Card flush>
        <Rows>
          {sorted.map((day) => (
            <li key={day.date}>
              <button
                type="button"
                aria-label={t.openDay(strings.today.longDay(day.date))}
                onClick={() => onOpenDay(day.date)}
                className={OPEN_ROW}
              >
                <span className="w-24 flex-none text-body">{strings.today.shortDay(day.date)}</span>
                <span className="flex min-w-0 flex-1 gap-2">
                  {POSES.flatMap((pose) => day.photos.filter((photo) => photo.pose === pose)).map(
                    (photo) => (
                      <img
                        key={photo.id}
                        src={photo.src}
                        alt={t.alt(t.poses[photo.pose], strings.today.shortDay(day.date))}
                        width={photo.width}
                        height={photo.height}
                        className="aspect-[3/4] w-12 rounded-sm bg-surface-sunk object-cover"
                      />
                    ),
                  )}
                </span>
                <ChevronRight
                  aria-hidden="true"
                  size={20}
                  className="flex-none text-ink-secondary"
                />
              </button>
            </li>
          ))}
        </Rows>
      </Card>
    </>
  );
}

/**
 * Comparing (feature spec §28): a pose, and two days that have it, side by
 * side at the same size, the earlier on the left, each under its date. That
 * is all of comparing: no slider, overlay or outline.
 */
export function CompareScreen({
  pose,
  photos,
  left,
  right,
  offline,
  onPose,
  onLeft,
  onRight,
}: {
  pose: Pose;
  /** Every photo of the pose, one a day. */
  photos: Photo[];
  left: LocalDate | null;
  right: LocalDate | null;
  offline: boolean;
  onPose: (pose: Pose) => void;
  onLeft: (date: LocalDate) => void;
  onRight: (date: LocalDate) => void;
}) {
  const name = t.poses[pose];
  const days = photos.map((photo) => photo.date).sort();
  const options = days.map((date) => ({ value: date, label: strings.today.shortDay(date) }));
  const [first, second] = [left, right].sort() as [LocalDate | null, LocalDate | null];
  const shown = [first, second].map((date) => photos.find((photo) => photo.date === date));
  return (
    <>
      <Segmented
        label={t.pose}
        value={pose}
        options={POSES.map((p) => ({ value: p, label: t.poses[p] }))}
        onChange={onPose}
      />
      {offline ? (
        <NeedsConnection />
      ) : days.length === 0 ? (
        <Card>
          <p className="text-body">{t.noneOfPose(name)}</p>
        </Card>
      ) : days.length === 1 ? (
        <Card>
          <p className="text-body">{t.onlyOne(name)}</p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Select label={t.earlier} value={first ?? ""} options={options} onChange={onLeft} />
            <Select label={t.later} value={second ?? ""} options={options} onChange={onRight} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            {shown.map((photo, i) =>
              photo ? (
                <figure key={photo.id}>
                  <Picture photo={photo} alt={t.alt(name, strings.today.longDay(photo.date))} />
                  <figcaption className="mt-1 text-center text-subhead font-semibold">
                    {strings.today.shortDay(photo.date)}
                  </figcaption>
                </figure>
              ) : (
                // biome-ignore lint/suspicious/noArrayIndexKey: the two places are fixed
                <div key={i} className="aspect-[3/4] rounded-sm bg-surface-sunk" />
              ),
            )}
          </div>
        </>
      )}
    </>
  );
}
