import { addDays, type LocalDate } from "@fitnessflare/schema";
import { Download, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Switch } from "../../ui/Switch";
import { ListLoading } from "../check-in/ListParts";
import { JobAtWork, NeedsConnection } from "./ImportScreens";
import type { ExportState } from "./types";

const t = strings.exports;

/** A question asked in place of the buttons, as Replace and Delete ask on a photo (§28). */
function Ask({
  title,
  body,
  confirm,
  danger,
  busy,
  onCancel,
  onConfirm,
}: {
  title: string;
  body: string;
  confirm: string;
  danger: boolean;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <section aria-labelledby="export-ask" className="flex flex-col gap-3">
      <h2 id="export-ask" className="text-body font-bold">
        {title}
      </h2>
      <p className="text-subhead">{body}</p>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={onCancel}>
          {t.cancelAsk}
        </Button>
        <Button
          variant={danger ? "danger" : "primary"}
          busy={busy ? t.starting : false}
          onClick={onConfirm}
        >
          {confirm}
        </Button>
      </div>
    </section>
  );
}

/**
 * The export (feature spec §32): what it holds, "Include progress photos"
 * (off), and "Make export", which starts a job the member can leave. A ready
 * export shows its size and the day it is removed, with "Download" and
 * "Delete now". One at a time: making another replaces it, and asks first.
 * Nothing is sent anywhere; the member comes back for the file.
 */
export function ExportScreen({
  current,
  photoCount,
  trackCount,
  today,
  timeZone,
  initialPhotos = false,
  initialTracks = false,
  asking,
  busy,
  loading,
  loadFailed,
  offline,
  readOnly,
  pressFailed = false,
  downloadHref,
  onAsk,
  onMake,
  onDelete,
  onRetry,
}: {
  current: ExportState;
  photoCount: number;
  /**
   * Activities with a track (T3.26, feature spec §74.3): "Include tracks"
   * is drawn only when this is given, which the page does once the owner
   * has approved it.
   */
  trackCount?: number;
  /** The phone's today, for "removed tomorrow". */
  today: LocalDate;
  timeZone: string;
  initialPhotos?: boolean;
  initialTracks?: boolean;
  asking: "replace" | "delete" | null;
  /** A press is being sent. */
  busy: boolean;
  loading: boolean;
  loadFailed: boolean;
  offline: boolean;
  /** A read-only sign-in, which cannot make an export. */
  readOnly: boolean;
  /** The last press (make, replace or delete) did not reach the server. */
  pressFailed?: boolean;
  /** Where "Download" leads: the export's own route, which needs a full sign-in. */
  downloadHref: string;
  onAsk: (asking: "replace" | "delete" | null) => void;
  onMake: (withPhotos: boolean, withTracks: boolean) => void;
  onDelete: () => void;
  onRetry: () => void;
}) {
  const [photos, setPhotos] = useState(initialPhotos);
  const [tracks, setTracks] = useState(initialTracks);
  const intro = <p className="px-1 text-subhead text-ink-secondary">{t.intro}</p>;
  if (offline) {
    return (
      <div className="flex flex-col gap-3">
        {intro}
        <NeedsConnection words={t.needsConnection} />
      </div>
    );
  }
  if (loading) return <ListLoading words={t.loading} />;
  if (loadFailed) {
    return <ScreenProblem title={t.loadFailed.title} body={t.loadFailed.body} onRetry={onRetry} />;
  }

  const choices = (
    <Card>
      <h2 className="text-body font-bold">{t.holds}</h2>
      <ul className="mt-1 list-disc pl-5 text-subhead">
        {t.holdsLines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="mt-2 text-footnote text-ink-secondary">{t.yoursOnly}</p>
      <div className="mt-3">
        <Switch
          label={t.photos}
          checked={photos}
          onChange={setPhotos}
          disabled={photoCount === 0 || current.state === "making"}
          hint={t.photosHint(photoCount)}
        />
      </div>
      {trackCount !== undefined ? (
        <div className="mt-3">
          <Switch
            label={t.tracks}
            checked={tracks}
            onChange={setTracks}
            disabled={trackCount === 0 || current.state === "making"}
            hint={t.tracksHint(trackCount)}
          />
        </div>
      ) : null}
    </Card>
  );
  const make = (
    <Button
      full
      disabled={readOnly}
      busy={busy && asking === null ? t.starting : false}
      onClick={() => onMake(photos, tracks)}
    >
      {t.make}
    </Button>
  );
  const readOnlyLine = readOnly ? (
    <Notice>{t.readOnly}</Notice>
  ) : pressFailed ? (
    <Notice problem>{t.pressFailed}</Notice>
  ) : null;

  switch (current.state) {
    case "none":
      return (
        <div className="flex flex-col gap-3">
          {intro}
          {current.removedOn ? (
            <p className="px-1 text-subhead">
              {t.removedLine(strings.today.longDay(current.removedOn))}
            </p>
          ) : (
            <p className="px-1 text-subhead">{t.nothingYet}</p>
          )}
          {choices}
          {readOnlyLine}
          {make}
        </div>
      );
    case "making":
      return (
        <div className="flex flex-col gap-3">
          {intro}
          <JobAtWork
            title={t.making}
            line={
              current.withPhotos && current.withTracks
                ? t.makingWithBoth
                : current.withPhotos
                  ? t.makingWithPhotos
                  : current.withTracks
                    ? t.makingWithTracks
                    : undefined
            }
            share={null}
            hint={t.makingHint}
          />
        </div>
      );
    case "failed":
      return (
        <div className="flex flex-col gap-3">
          {intro}
          <Card>
            <div role="alert" className="flex items-start gap-3">
              <TriangleAlert aria-hidden="true" size={24} className="mt-0.5 flex-none text-warn" />
              <div className="min-w-0">
                <h2 className="text-body font-bold">{t.failed}</h2>
                <p className="mt-1 text-subhead">{t.failures[current.failure]}</p>
              </div>
            </div>
          </Card>
          {choices}
          {readOnlyLine}
          <Button
            full
            disabled={readOnly}
            busy={busy ? t.starting : false}
            onClick={() => onMake(photos, tracks)}
          >
            {t.retry}
          </Button>
        </div>
      );
    case "ready": {
      const lastDay = current.removesOn === addDays(today, 1);
      return (
        <div className="flex flex-col gap-3">
          {intro}
          <Card>
            <h2 className="text-title3 font-bold">{t.ready}</h2>
            <p className="mt-1 text-subhead">
              {t.readyLine(
                strings.fileSize(current.bytes),
                strings.formatDayTime(current.madeAt, timeZone),
              )}
            </p>
            {current.withPhotos ? (
              <p className="text-subhead text-ink-secondary">{t.makingWithPhotos}</p>
            ) : null}
            {current.withTracks ? (
              <p className="text-subhead text-ink-secondary">{t.makingWithTracks}</p>
            ) : null}
            <p className={`mt-1 text-subhead ${lastDay ? "font-semibold" : ""}`}>
              {lastDay ? t.removesTomorrow : t.removes(strings.today.longDay(current.removesOn))}
            </p>
            {asking === "delete" ? (
              <div className="mt-4">
                <Ask
                  title={t.deleteTitle}
                  body={t.deleteBody}
                  confirm={t.delete}
                  danger
                  busy={busy}
                  onCancel={() => onAsk(null)}
                  onConfirm={onDelete}
                />
              </div>
            ) : (
              <>
                <a
                  href={readOnly ? undefined : downloadHref}
                  aria-disabled={readOnly ? true : undefined}
                  download
                  className={`transition-ff mt-4 inline-flex min-h-touch w-full items-center justify-center gap-2 rounded-sm bg-accent px-4 py-2 text-body font-semibold text-on-accent no-underline hover:bg-accent-press ${
                    readOnly ? "pointer-events-none opacity-40" : ""
                  }`}
                >
                  <Download aria-hidden="true" size={20} />
                  <span>{t.download}</span>
                </a>
                <p className="mt-2 text-footnote text-ink-secondary">{t.plainText}</p>
                <Button
                  variant="plain"
                  full
                  className="mt-2 text-danger"
                  disabled={readOnly}
                  onClick={() => onAsk("delete")}
                >
                  {t.deleteNow}
                </Button>
              </>
            )}
          </Card>
          {choices}
          {readOnlyLine}
          {asking === "replace" ? (
            <Card>
              <Ask
                title={t.replaceTitle}
                body={t.replaceBody}
                confirm={t.replace}
                danger={false}
                busy={busy}
                onCancel={() => onAsk(null)}
                onConfirm={() => onMake(photos, tracks)}
              />
            </Card>
          ) : (
            <Button variant="secondary" full disabled={readOnly} onClick={() => onAsk("replace")}>
              {t.makeAnother}
            </Button>
          )}
        </div>
      );
    }
  }
}
