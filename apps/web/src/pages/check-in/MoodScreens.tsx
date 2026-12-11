import { LIMITS, type LocalDate, type LocalTime } from "@fitnessflare/schema";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  History,
  Plus,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card, Rows, SectionTitle } from "../../ui/Card";
import { FIELD, FieldProblem, TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Sheet } from "../../ui/Sheet";
import { EmptyList, groupBy, ListLoading, OPEN_ROW, RowNote } from "./ListParts";
import type { MoodEntry, MoodLevel } from "./types";
import { FutureDay, SheetProblems, type SheetStatus } from "./WeightSheet";

const t = strings.checkIn.mood;
const c = strings.checkIn;

/** The ten tags a new member starts with (§25): this project's own. */
export const STARTING_TAGS = [
  "Work",
  "School",
  "Family",
  "Friends",
  "Exercise",
  "Outdoors",
  "Rest",
  "Travel",
  "Unwell",
  "Stress",
] as const;

const LEVELS: MoodLevel[] = [1, 2, 3, 4, 5];

/**
 * Five buttons, each a number with its word (§25). Pressing the chosen one
 * again clears it, since any part of an entry may be left out.
 */
function Scale({
  label,
  words,
  value,
  onChange,
}: {
  label: string;
  words: Record<number, string>;
  value: MoodLevel | null;
  onChange: (value: MoodLevel | null) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-subhead font-semibold">{label}</legend>
      <div className="grid grid-cols-5 gap-1">
        {LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            aria-pressed={value === level}
            onClick={() => onChange(value === level ? null : level)}
            className={`transition-ff flex min-h-touch flex-col items-center justify-center rounded-sm border px-1 py-2 text-center ${
              value === level
                ? "border-accent bg-accent text-on-accent"
                : "border-rule-strong bg-surface text-ink"
            }`}
          >
            <span className="text-body font-bold tabular-nums">{level}</span>
            <span className="text-caption leading-tight">{words[level]}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** A tag as a button that switches on and off. */
function TagButton({
  name,
  on,
  disabled,
  note,
  onToggle,
}: {
  name: string;
  on: boolean;
  disabled: boolean;
  note?: string;
  onToggle: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={on}
        disabled={disabled}
        onClick={onToggle}
        className={`transition-ff inline-flex min-h-touch items-center gap-1 rounded-pill border px-4 text-subhead font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
          on ? "border-accent bg-accent-tint text-ink" : "border-rule-strong bg-surface text-ink"
        }`}
      >
        {on ? <Check aria-hidden="true" size={16} /> : null}
        <span>{name}</span>
        {note ? <span className="sr-only">{`, ${note}`}</span> : null}
      </button>
    </li>
  );
}

/** One entry's words in a list: its mood and energy, then its tags. */
function entryWords(entry: MoodEntry): string[] {
  return [
    entry.mood === null ? null : t.moodWord(c.moods[entry.mood] ?? ""),
    entry.energy === null ? null : t.energyWord(c.energies[entry.energy] ?? ""),
  ].filter((word): word is string => word !== null);
}

function EntryRow({ entry, onOpen }: { entry: MoodEntry; onOpen: () => void }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className={OPEN_ROW}>
        <span className="sr-only">{t.open(entry.time)}</span>
        <span className="w-14 flex-none self-start pt-px text-subhead text-ink-secondary tabular-nums">
          {entry.time}
        </span>
        <span className="min-w-0 flex-1">
          {entryWords(entry).length > 0 ? (
            <span className="block text-body">{entryWords(entry).join(" · ")}</span>
          ) : null}
          {entry.tags.length > 0 ? <RowNote>{entry.tags.join(", ")}</RowNote> : null}
          {entry.note ? <RowNote>{entry.note}</RowNote> : null}
        </span>
        <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
      </button>
    </li>
  );
}

/**
 * Mood for a day (feature spec §25): mood, energy, tags, a note and the
 * time, then the day's entries. Opened on an entry, it changes or deletes
 * that one. Nothing here judges a mood.
 */
export function MoodSheet({
  date,
  today,
  now,
  entries,
  tagList,
  entry,
  draft,
  tried: triedAtFirst = false,
  status,
  offline,
  links,
  onSave,
  onOpen,
  onDelete,
  onClose,
}: {
  date: LocalDate;
  today: LocalDate;
  now: LocalTime;
  /** The day's entries. */
  entries: MoodEntry[];
  /** The member's tag list, in their order. */
  tagList: string[];
  /** The entry opened, to change or delete. */
  entry?: MoodEntry;
  draft?: Partial<Pick<MoodEntry, "mood" | "energy" | "tags">> & { note?: string };
  tried?: boolean;
  status: SheetStatus;
  offline: boolean;
  links: { editTags: Target; history: Target };
  onSave: (entry: Omit<MoodEntry, "id" | "version" | "date">) => void;
  onOpen: (entry: MoodEntry) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [mood, setMood] = useState<MoodLevel | null>(draft?.mood ?? entry?.mood ?? null);
  const [energy, setEnergy] = useState<MoodLevel | null>(draft?.energy ?? entry?.energy ?? null);
  const [tags, setTags] = useState<string[]>(draft?.tags ?? entry?.tags ?? []);
  const [note, setNote] = useState(draft?.note ?? entry?.note ?? "");
  const [time, setTime] = useState(entry?.time ?? (date === today ? now : ""));
  const [tried, setTried] = useState(triedAtFirst);
  const timeId = useId();
  if (date > today) return <FutureDay title={t.title} onClose={onClose} />;

  // Tags on the entry that the list no longer holds stay shown, as words.
  const gone = tags.filter((tag) => !tagList.includes(tag));
  const full = tags.length >= LIMITS.moodTags;
  const empty = mood === null && energy === null && tags.length === 0 && note.trim() === "";
  const timeBad = time === "" || (date === today && time > now);
  const toggle = (tag: string) =>
    setTags((list) => (list.includes(tag) ? list.filter((x) => x !== tag) : [...list, tag]));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (empty || timeBad) return;
    onSave({ time, mood, energy, tags, note: note.trim() === "" ? null : note.trim() });
  };
  const others = entries
    .filter((other) => other.id !== entry?.id)
    .sort((a, b) => a.time.localeCompare(b.time));

  return (
    <Sheet open onClose={onClose} title={entry ? t.entryTitle(entry.time) : t.title}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-5 px-4">
        <p className="text-subhead text-ink-secondary">
          {c.sheet.forDay(strings.today.longDay(date))}
        </p>
        <Scale label={t.mood} words={c.moods} value={mood} onChange={setMood} />
        <Scale label={t.energy} words={c.energies} value={energy} onChange={setEnergy} />
        <fieldset>
          <legend className="mb-1 text-subhead font-semibold">{t.tags}</legend>
          <ul className="flex flex-wrap gap-2">
            {tagList.map((tag) => (
              <TagButton
                key={tag}
                name={tag}
                on={tags.includes(tag)}
                disabled={full && !tags.includes(tag)}
                onToggle={() => toggle(tag)}
              />
            ))}
            {gone.map((tag) => (
              <TagButton
                key={tag}
                name={tag}
                on
                disabled={false}
                note={t.notInList}
                onToggle={() => toggle(tag)}
              />
            ))}
          </ul>
          {gone.length > 0 ? (
            <p className="mt-2 text-footnote text-ink-secondary">{t.notInListLine(gone)}</p>
          ) : null}
          {full ? <p className="mt-2 text-footnote">{t.tagsAtCap}</p> : null}
          <AppLink
            link={links.editTags}
            className="transition-ff inline-flex min-h-touch items-center gap-2 text-subhead font-semibold no-underline"
          >
            <Tags aria-hidden="true" size={18} />
            <span>{t.editTags}</span>
          </AppLink>
        </fieldset>
        <TextField label={t.note} value={note} onChange={setNote} maxLength={2000} />
        <div>
          <label htmlFor={timeId} className="mb-1 block text-subhead font-semibold">
            {t.time}
          </label>
          <input
            id={timeId}
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            aria-invalid={tried && timeBad ? true : undefined}
            className={FIELD}
          />
          {tried && timeBad ? (
            <FieldProblem>{time === "" ? t.timeNeeded : t.notLater}</FieldProblem>
          ) : date !== today && time === "" ? (
            <p className="mt-1 text-footnote text-ink-secondary">{t.timeNeeded}</p>
          ) : null}
        </div>
        {tried && empty ? <Notice problem>{t.needsOne}</Notice> : null}
        <SheetProblems status={status} offline={offline} />
        <Button
          type="submit"
          full
          busy={status === "saving" ? c.sheet.saving : false}
          disabled={offline}
        >
          {t.save}
        </Button>
        {entry ? (
          <Button
            variant="plain"
            className="self-start text-danger"
            icon={<Trash2 aria-hidden="true" size={20} />}
            disabled={offline}
            onClick={onDelete}
          >
            {t.delete}
          </Button>
        ) : null}
      </form>
      <section aria-labelledby="mood-day" className="mt-6 px-4">
        <h3 id="mood-day" className="text-body font-semibold">
          {t.dayEntries}
        </h3>
        {others.length === 0 ? (
          <p className="text-footnote text-ink-secondary">{t.noEntries}</p>
        ) : (
          <ul className="divide-y divide-rule">
            {others.map((other) => (
              <EntryRow key={other.id} entry={other} onOpen={() => onOpen(other)} />
            ))}
          </ul>
        )}
        <AppLink
          link={links.history}
          className="transition-ff inline-flex min-h-touch items-center gap-2 text-subhead font-semibold no-underline"
        >
          <History aria-hidden="true" size={18} />
          <span>{t.history}</span>
        </AppLink>
      </section>
    </Sheet>
  );
}

/** Every mood entry (feature spec §25), by day, the newest first. */
export function MoodHistoryScreen({
  entries,
  onOpen,
  onRetry,
}: {
  entries: MoodEntry[] | "loading" | "failed";
  onOpen: (entry: MoodEntry) => void;
  onRetry: () => void;
}) {
  if (entries === "loading") return <ListLoading words={t.loading} />;
  if (entries === "failed") {
    return <ScreenProblem title={t.failed.title} body={t.failed.body} onRetry={onRetry} />;
  }
  if (entries.length === 0) return <EmptyList title={t.historyEmpty} hint={t.historyHint} />;
  const sorted = [...entries].sort(
    (a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time),
  );
  return (
    <>
      {groupBy(sorted, (entry) => entry.date).map(([date, items]) => (
        <section key={date} aria-label={strings.today.longDay(date)}>
          <SectionTitle>{strings.today.shortDay(date)}</SectionTitle>
          <Card flush>
            <Rows>
              {items.map((entry) => (
                <EntryRow key={entry.id} entry={entry} onOpen={() => onOpen(entry)} />
              ))}
            </Rows>
          </Card>
        </section>
      ))}
    </>
  );
}

/**
 * Mood tags under More (feature spec §29.3): add, rename, remove and
 * reorder, at most 30. Changing the list changes no entry already logged.
 * "Use the starting list" puts the ten back beside the member's own.
 */
export function MoodTagsScreen({
  tags,
  status,
  offline,
  onSave,
}: {
  tags: string[];
  status: "ready" | "saving" | "failed";
  offline: boolean;
  onSave: (tags: string[]) => void;
}) {
  const s = c.tags;
  // Each row keeps its own key, so renaming a tag does not draw its field again.
  const [items, setItems] = useState(() => tags.map((name, key) => ({ key, name })));
  const [nextKey, setNextKey] = useState(tags.length);
  const list = items.map((item) => item.name);
  const [typed, setTyped] = useState("");
  const [tried, setTried] = useState(false);
  const atCap = list.length >= LIMITS.moodTagList;
  const clean = typed.trim();
  const typedProblem =
    clean.length > LIMITS.moodTagLength
      ? s.tooLong
      : list.some((tag) => tag.toLowerCase() === clean.toLowerCase())
        ? s.twice
        : null;
  const move = (from: number, to: number) =>
    setItems((l) => {
      const next = [...l];
      const [item] = next.splice(from, 1);
      if (item !== undefined) next.splice(to, 0, item);
      return next;
    });
  const add = () => {
    setTried(true);
    if (clean === "" || typedProblem || atCap) return;
    setItems((l) => [...l, { key: nextKey, name: clean }]);
    setNextKey((k) => k + 1);
    setTyped("");
    setTried(false);
  };
  const starting = () => {
    const lower = new Set(list.map((tag) => tag.toLowerCase()));
    const missing = STARTING_TAGS.filter((tag) => !lower.has(tag.toLowerCase()));
    setItems((l) =>
      [...l, ...missing.map((name, i) => ({ key: nextKey + i, name }))].slice(
        0,
        LIMITS.moodTagList,
      ),
    );
    setNextKey((k) => k + missing.length);
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave(list.map((tag) => tag.trim()).filter((tag) => tag !== ""));
      }}
      className="flex flex-col gap-3"
    >
      <p className="px-1 text-subhead text-ink-secondary">{s.intro}</p>
      <Card flush>
        {list.length === 0 ? (
          <p className="p-4 text-subhead text-ink-secondary">{s.empty}</p>
        ) : (
          <ul className="[&>li+li]:border-t [&>li+li]:border-rule [&>li]:ml-4 [&>li]:pr-2">
            {items.map(({ key, name: tag }, index) => (
              <li key={key} className="flex items-center gap-1 py-1">
                <input
                  aria-label={s.name(index + 1)}
                  value={tag}
                  maxLength={LIMITS.moodTagLength}
                  onChange={(event) =>
                    setItems((l) =>
                      l.map((x, i) => (i === index ? { ...x, name: event.target.value } : x)),
                    )
                  }
                  className="transition-ff min-h-touch min-w-0 flex-1 rounded-sm bg-transparent px-1 text-body"
                />
                <IconButton
                  label={s.up(tag)}
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp aria-hidden="true" size={20} />
                </IconButton>
                <IconButton
                  label={s.down(tag)}
                  disabled={index === list.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown aria-hidden="true" size={20} />
                </IconButton>
                <IconButton
                  label={s.remove(tag)}
                  onClick={() => setItems((l) => l.filter((_, i) => i !== index))}
                >
                  <X aria-hidden="true" size={20} />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        {atCap ? (
          <p className="text-subhead">{s.atCap}</p>
        ) : (
          <div className="flex items-end gap-2">
            <TextField
              className="flex-1"
              label={s.newTag}
              value={typed}
              onChange={setTyped}
              problem={tried && typedProblem ? typedProblem : undefined}
            />
            <Button
              variant="secondary"
              icon={<Plus aria-hidden="true" size={20} />}
              onClick={add}
              disabled={clean === ""}
            >
              {s.add}
            </Button>
          </div>
        )}
        <Button variant="plain" className="-ml-4 mt-2" onClick={starting} disabled={atCap}>
          {s.starting}
        </Button>
        <p className="text-footnote text-ink-secondary">{s.startingHint}</p>
      </Card>
      {status === "failed" ? <Notice problem>{c.settings.failed}</Notice> : null}
      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{c.settings.needsConnection}</p>
      ) : null}
      <Button
        type="submit"
        full
        busy={status === "saving" ? c.settings.saving : false}
        disabled={offline}
      >
        {strings.settings.save}
      </Button>
    </form>
  );
}

function IconButton({
  label,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="transition-ff grid min-h-touch min-w-touch place-items-center rounded-sm text-accent hover:bg-surface-sunk disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}
