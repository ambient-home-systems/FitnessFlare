import { CircleCheck, Download, ExternalLink, RefreshCw } from "lucide-react";
import { strings } from "../../../strings";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Notice } from "../../../ui/Notice";
import { Sheet } from "../../../ui/Sheet";
import type { CatalogImport, CatalogSource } from "../types";

const t = strings.training;
const s = t.sources;
const c = t.credits;

const count = (n: number) => n.toLocaleString("en-US");

function OutLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-touch items-center gap-1.5 text-subhead font-semibold"
    >
      {children}
      <ExternalLink aria-hidden="true" size={16} />
    </a>
  );
}

/** A source's card: its name, what it gives, its license and when it was last brought in (§55.1). */
function SourceCard({ source }: { source: CatalogSource }) {
  return (
    <Card>
      <h2 className="text-body font-bold">{t.sourceNames[source.source]}</h2>
      <p className="text-subhead text-ink-secondary">
        {source.pictures ? s.gives.wordsAndPictures : s.gives.words}
      </p>
      <p className="mt-1 text-subhead">{s.license(t.licenses[source.license])}</p>
      <OutLink href={source.licenseUrl}>{s.licenseLink}</OutLink>
      <p className="text-footnote text-ink-secondary">
        {source.last
          ? s.last(source.last.day, source.last.exercises, source.last.pictures)
          : s.never}
      </p>
    </Card>
  );
}

/** A job's progress, as a bar with its words (§18.1). */
function Progress({ label, done, total }: { label: string; done: number; total: number }) {
  return (
    <div>
      <p className="text-subhead">{label}</p>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="mt-2 h-1.5 overflow-hidden rounded-pill bg-rule"
      >
        <div
          className="h-full rounded-pill bg-accent"
          style={{ width: `${(done / total) * 100}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Exercise library, under More, for the owner and admins (feature spec
 * §55.1): a card a source, "Bring in the library" or "Update", which says
 * first what will happen, the job's progress, its result with what was left
 * out and why, and a failure that goes on from where it stopped.
 */
export function SourcesScreen({
  sources,
  job,
  offline,
  onStart,
  onConfirm,
  onCancel,
  onRetry,
}: {
  sources: CatalogSource[];
  job: CatalogImport;
  offline: boolean;
  onStart: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  onRetry: () => void;
}) {
  const update = sources.some((source) => source.last !== null);
  const working = job.state === "reading" || job.state === "pictures";
  return (
    <>
      <p className="px-1 text-subhead text-ink-secondary">{s.intro}</p>
      {sources.map((source) => (
        <SourceCard key={source.source} source={source} />
      ))}

      {working ? (
        <Card>
          <h2 className="text-body font-bold">{s.working.title}</h2>
          <div className="mt-3">
            {job.state === "reading" ? (
              <Progress
                label={s.working.reading(count(job.done), count(job.total))}
                done={job.done}
                total={job.total}
              />
            ) : (
              <Progress
                label={s.working.pictures(count(job.done), count(job.total))}
                done={job.done}
                total={job.total}
              />
            )}
          </div>
          <p className="mt-3 text-footnote text-ink-secondary">{s.working.leave}</p>
        </Card>
      ) : null}

      {job.state === "done" ? (
        <Card>
          <h2 className="flex items-center gap-2 text-body font-bold">
            <CircleCheck aria-hidden="true" size={20} className="text-accent" />
            {s.result.title}
          </h2>
          <ul className="mt-2 flex flex-col gap-1 text-subhead">
            <li>{s.result.added(job.added)}</li>
            {job.updated > 0 ? <li>{s.result.updated(job.updated)}</li> : null}
            <li>{s.result.pictures(job.pictures)}</li>
            {job.retired > 0 ? <li>{s.result.retired(job.retired)}</li> : null}
          </ul>
          {job.leftOut.license + job.leftOut.notImage > 0 ? (
            <>
              <h3 className="mt-3 text-subhead font-semibold">{s.result.leftOut}</h3>
              <ul className="mt-1 flex flex-col gap-1 text-subhead text-ink-secondary">
                {job.leftOut.license > 0 ? <li>{s.result.license(job.leftOut.license)}</li> : null}
                {job.leftOut.notImage > 0 ? (
                  <li>{s.result.notImage(job.leftOut.notImage)}</li>
                ) : null}
              </ul>
              <p className="mt-2 text-footnote text-ink-secondary">{s.result.leftOutHint}</p>
            </>
          ) : null}
        </Card>
      ) : null}

      {job.state === "failed" ? (
        <Card>
          <div role="alert">
            <h2 className="text-body font-bold">{s.failed.title}</h2>
            <p className="mt-1 text-subhead text-ink-secondary">
              {s.failed.body(s.failed.stage[job.stage], s.failed.kept(job.kept))}
            </p>
          </div>
          <Button variant="secondary" full className="mt-4" disabled={offline} onClick={onRetry}>
            {strings.common.tryAgain}
          </Button>
        </Card>
      ) : null}

      {job.state === "stopped" ? <Notice problem>{s.noLongerAdmin}</Notice> : null}

      {working || job.state === "failed" ? null : (
        <>
          <Button
            full
            disabled={offline}
            icon={
              update ? (
                <RefreshCw aria-hidden="true" size={20} />
              ) : (
                <Download aria-hidden="true" size={20} />
              )
            }
            onClick={onStart}
          >
            {update ? s.update : s.bringIn}
          </Button>
          {offline ? <p className="px-1 text-footnote text-ink-secondary">{s.offline}</p> : null}
        </>
      )}

      {job.state === "confirming" ? (
        <Sheet open onClose={onCancel} title={update ? s.confirm.updateTitle : s.confirm.title}>
          <div className="flex flex-col gap-3 px-4">
            <p className="text-subhead text-ink-secondary">{s.confirm.body}</p>
            <Button full onClick={onConfirm}>
              {update ? s.confirm.goUpdate : s.confirm.go}
            </Button>
            <Button variant="secondary" full onClick={onCancel}>
              {s.confirm.cancel}
            </Button>
          </div>
        </Sheet>
      ) : null}
    </>
  );
}

/**
 * Credits, under More, for every member (feature spec §55.2): each source
 * the library was brought in from, with its license and what it gave, and a
 * line for anything else the app shows under a license that asks to be named.
 */
export function CreditsScreen({
  sources,
  mapCredit = null,
  weather = false,
}: {
  sources: CatalogSource[];
  /** The map's credit line, when the install shows a map (T3.24, feature spec §66.2). */
  mapCredit?: string | null;
  /** Whether the install has weather on, so its credit is named (T3.27, feature spec §75.2). */
  weather?: boolean;
}) {
  const brought = sources.filter((source) => source.last !== null);
  return (
    <>
      {brought.length === 0 ? (
        <Card>
          <p className="text-subhead text-ink-secondary">{c.none}</p>
        </Card>
      ) : (
        <>
          <p className="px-1 text-subhead text-ink-secondary">{c.intro}</p>
          {brought.map((source) => (
            <Card key={source.source}>
              <h2 className="text-body font-bold">{t.sourceNames[source.source]}</h2>
              <p className="text-subhead">{c.license(t.licenses[source.license])}</p>
              {source.last ? (
                <p className="text-subhead text-ink-secondary">
                  {c.gave(source.last.exercises, source.last.pictures)}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-x-4">
                <OutLink href={source.licenseUrl}>{c.licenseLink}</OutLink>
                <OutLink href={source.url}>{c.sourceLink(t.sourceNames[source.source])}</OutLink>
              </div>
            </Card>
          ))}
        </>
      )}
      <h2 className="px-1 pt-3 text-title3 font-bold">{c.else}</h2>
      <Card>
        <p className="text-subhead">{c.icons}</p>
      </Card>
      {mapCredit ? (
        <Card>
          <p className="text-subhead">{c.map(mapCredit)}</p>
        </Card>
      ) : null}
      {weather ? (
        <Card>
          <p className="text-subhead">{strings.weather.credit}</p>
        </Card>
      ) : null}
    </>
  );
}
