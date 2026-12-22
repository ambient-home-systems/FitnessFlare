import { CircleCheck, FileUp, Keyboard, TriangleAlert } from "lucide-react";
import { strings } from "../../../strings";
import { AppLink, type Target } from "../../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../../ui/Button";
import { Rows } from "../../../ui/Card";
import { Notice } from "../../../ui/Notice";
import { Sheet } from "../../../ui/Sheet";
import type { PendingFile } from "./types";

const t = strings.activities.add;

/** What a file's row says under its name. */
export function fileLine(file: PendingFile): string {
  switch (file.state) {
    case "refused":
      return file.reason === "room" ? t.refused.room(file.roomLeft ?? 0) : t.refused[file.reason];
    case "sending":
      return t.sending(file.percent);
    case "reading":
      return t.reading;
    case "ready":
      return t.ready;
    case "duplicate":
      return t.duplicate;
    case "failed":
      return t.failed(file.reason);
  }
}

function FileRow({ file, onRemove }: { file: PendingFile; onRemove: (id: string) => void }) {
  const problem = file.state === "refused" || file.state === "failed";
  const busy = file.state === "sending" || file.state === "reading";
  return (
    <li className="flex min-h-touch items-center gap-3 py-2">
      <span className="flex-none">
        {problem ? (
          <TriangleAlert aria-hidden="true" size={20} className="text-warn" />
        ) : file.state === "ready" ? (
          <CircleCheck aria-hidden="true" size={20} className="text-accent" />
        ) : (
          <FileUp aria-hidden="true" size={20} className="text-ink-secondary" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body">{file.name}</span>
        <span
          className={`block text-footnote ${problem ? "font-semibold text-ink" : "text-ink-secondary"}`}
          aria-live={busy ? "polite" : undefined}
        >
          {fileLine(file)}
        </span>
        {file.state === "sending" ? (
          <span aria-hidden="true" className="mt-1 block h-1 rounded-pill bg-surface-sunk">
            <span
              className="block h-full rounded-pill bg-accent"
              style={{ width: `${file.percent}%` }}
            />
          </span>
        ) : null}
      </span>
      {file.state === "ready" ? (
        <AppLink
          link={file.link}
          className="transition-ff inline-flex min-h-touch flex-none items-center px-2 font-semibold"
        >
          {t.review}
        </AppLink>
      ) : file.state === "duplicate" ? (
        <AppLink
          link={file.link}
          className="transition-ff inline-flex min-h-touch flex-none items-center px-2 font-semibold"
        >
          {t.duplicateOpen}
        </AppLink>
      ) : problem ? (
        <Button variant="plain" className="flex-none px-2" onClick={() => onRemove(file.id)}>
          {t.remove}
        </Button>
      ) : null}
    </li>
  );
}

/**
 * Adding an activity (feature spec §63.1, §63.2): "From a file" opens the
 * iPhone's own chooser for one file or several, and "Type one" the typed
 * activity. Each file is listed as it is sent and read; the member can
 * leave at any point. Refusals on the phone come before anything is sent.
 */
export function AddActivitySheet({
  files,
  full,
  offline,
  links,
  onChoose,
  onRemove,
  onClose,
}: {
  files: PendingFile[];
  /** Ten files are waiting for review: no more can be chosen. */
  full: boolean;
  offline: boolean;
  links: { typed: Target };
  onChoose: (files: File[]) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}) {
  const busy = files.some((f) => f.state === "sending" || f.state === "reading");
  const blocked = offline || full;
  return (
    <Sheet open onClose={onClose} title={t.title}>
      <div className="flex flex-col gap-3 px-4">
        {offline ? <Notice>{t.needsConnection}</Notice> : null}
        {full && !offline ? <Notice>{t.full}</Notice> : null}
        <div>
          <label
            className={`${BUTTON_BASE} ${BUTTON_VARIANTS.primary} w-full cursor-pointer has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus`}
          >
            <input
              type="file"
              multiple
              aria-label={t.chooseLabel}
              disabled={blocked}
              onChange={(event) => {
                const chosen = [...(event.target.files ?? [])];
                if (chosen.length > 0) onChoose(chosen);
                event.target.value = "";
              }}
              className="sr-only"
            />
            <FileUp aria-hidden="true" size={20} />
            {t.fromFile}
          </label>
          <p className="mt-1 px-1 text-footnote text-ink-secondary">{t.fromFileHint}</p>
        </div>
        {offline ? (
          <Button
            variant="secondary"
            full
            disabled
            icon={<Keyboard aria-hidden="true" size={20} />}
          >
            {t.typeOne}
          </Button>
        ) : (
          <AppLink
            link={links.typed}
            className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} w-full`}
          >
            <Keyboard aria-hidden="true" size={20} />
            {t.typeOne}
          </AppLink>
        )}
        {files.length > 0 ? (
          <section aria-label={t.files}>
            <h3 className="mt-2 text-subhead font-semibold">{t.files}</h3>
            <div className="-mx-4">
              <Rows>
                {files.map((file) => (
                  <FileRow key={file.id} file={file} onRemove={onRemove} />
                ))}
              </Rows>
            </div>
            {busy ? <p className="mt-1 text-footnote text-ink-secondary">{t.leave}</p> : null}
          </section>
        ) : null}
      </div>
    </Sheet>
  );
}
