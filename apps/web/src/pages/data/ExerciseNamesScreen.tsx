import { CircleCheck, CircleSlash, TriangleAlert, UserRound } from "lucide-react";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card, SectionTitle } from "../../ui/Card";
import { FieldProblem, TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Sheet } from "../../ui/Sheet";
import { NeedsConnection } from "./ImportScreens";
import type { ExerciseAnswer, ExerciseName, ExerciseNames, ExerciseOption } from "./types";

/*
 * A workout file's exercise names (T3.26, feature spec §74.2): each
 * different name, matched by name to one of the member's own exercises
 * or the catalog's, whatever the capitals or accents. Nothing else is
 * guessed: every other name is the member's to answer, with an exercise
 * from the library, "Make my own" or "Leave these rows out". "Continue"
 * waits for every name.
 */

const t = strings.imports.names;

/** How many of a name's rows would not fit the answer, or 0. */
export function notFittingFor(
  name: ExerciseName,
  answer: ExerciseAnswer,
  library: readonly ExerciseOption[],
): { rows: number; records: ExerciseOption["records"] } | null {
  if (answer === null || answer === "skip") return null;
  const records =
    answer === "own" ? name.records : library.find((e) => e.ref === answer.ref)?.records;
  if (!records) return null;
  const rows = name.notFitting[records] ?? 0;
  return rows > 0 ? { rows, records } : null;
}

/** Whole words of a name matched at the start of any word: "bench" finds "Barbell bench press". */
function matches(option: ExerciseOption, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const name = option.name.toLowerCase();
  return words.every((w) => name.split(/[\s-]+/).some((part) => part.startsWith(w)));
}

/** The chooser: the library searched on the phone, one exercise picked. */
function ChooseSheet({
  name,
  library,
  onPick,
  onClose,
}: {
  name: string;
  library: readonly ExerciseOption[];
  onPick: (ref: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(name);
  const found = library.filter((option) => matches(option, query)).slice(0, 50);
  return (
    <Sheet open onClose={onClose} title={t.sheetTitle(name)}>
      <div className="flex flex-col gap-3">
        <TextField label={t.search} type="search" value={query} onChange={setQuery} />
        {found.length === 0 ? (
          <p className="text-subhead text-ink-secondary">{t.nothingFound}</p>
        ) : (
          <ul className="[&>li+li]:border-t [&>li+li]:border-rule">
            {found.map((option) => (
              <li key={option.ref}>
                <button
                  type="button"
                  onClick={() => onPick(option.ref)}
                  className="transition-ff flex min-h-touch w-full items-center gap-3 py-2 text-left hover:bg-surface-sunk"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-body">{option.name}</span>
                    <span className="block text-footnote text-ink-secondary">
                      {strings.training.records[option.records]}
                    </span>
                  </span>
                  <span className="flex-none text-footnote text-ink-secondary">
                    {t.sources[option.source]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button variant="secondary" full onClick={onClose}>
          {t.cancelSheet}
        </Button>
      </div>
    </Sheet>
  );
}

/** One name, with what it is matched to, or the three ways to answer it. */
function NameRow({
  name,
  answer,
  library,
  canMakeOwn,
  onAnswer,
  onChoose,
}: {
  name: ExerciseName;
  answer: ExerciseAnswer;
  library: readonly ExerciseOption[];
  canMakeOwn: boolean;
  onAnswer: (answer: ExerciseAnswer) => void;
  onChoose: () => void;
}) {
  const misfit = notFittingFor(name, answer, library);
  const chosen =
    answer !== null && typeof answer === "object"
      ? library.find((e) => e.ref === answer.ref)
      : undefined;
  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <p className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 text-body font-semibold break-words">{name.name}</span>
        <span className="flex-none text-footnote text-ink-secondary">{t.rows(name.rows)}</span>
      </p>
      {answer === null ? (
        <div className="flex flex-col gap-2">
          <Button full onClick={onChoose}>
            {t.choose}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={!canMakeOwn} onClick={() => onAnswer("own")}>
              {t.makeOwn}
            </Button>
            <Button variant="secondary" onClick={() => onAnswer("skip")}>
              {t.leaveOut}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2">
          {answer === "skip" ? (
            <CircleSlash
              aria-hidden="true"
              size={20}
              className="mt-0.5 flex-none text-ink-secondary"
            />
          ) : answer === "own" ? (
            <UserRound aria-hidden="true" size={20} className="mt-0.5 flex-none text-accent" />
          ) : (
            <CircleCheck aria-hidden="true" size={20} className="mt-0.5 flex-none text-accent" />
          )}
          <p className="min-w-0 flex-1 text-subhead">
            {answer === "skip"
              ? t.leftOut
              : answer === "own"
                ? t.madeOwn(strings.training.records[name.records])
                : name.match && name.match.ref === answer.ref
                  ? t.foundAs(name.match.name)
                  : t.chosen(chosen?.name ?? name.name)}
          </p>
          <button
            type="button"
            onClick={() => onAnswer(null)}
            className="transition-ff -my-2 inline-flex min-h-touch min-w-touch flex-none items-center justify-center rounded-sm px-2 font-semibold text-accent hover:bg-surface-sunk"
            aria-label={`${t.change}: ${name.name}`}
          >
            {t.change}
          </button>
        </div>
      )}
      {misfit ? (
        <p className="flex items-start gap-2 text-footnote font-semibold text-warn">
          <TriangleAlert aria-hidden="true" size={16} className="mt-0.5 flex-none" />
          <span>{t.mismatch(misfit.rows, strings.training.records[misfit.records])}</span>
        </p>
      ) : null}
    </li>
  );
}

/**
 * Each name the file holds, the ones found by name first marked so, the
 * rest each answered in its row; "Make my own for all the rest"; and
 * "Continue", which waits for every name.
 */
export function ExerciseNamesScreen({
  names,
  status,
  offline,
  onContinue,
  onCancel,
}: {
  names: ExerciseNames;
  status: "ready" | "continuing" | "failed";
  offline: boolean;
  onContinue: (answers: Record<string, NonNullable<ExerciseAnswer>>) => void;
  onCancel: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, ExerciseAnswer>>(() =>
    Object.fromEntries(names.names.map((n) => [n.name, n.answer])),
  );
  const [choosing, setChoosing] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  if (offline) return <NeedsConnection words={strings.imports.needsConnection} />;

  const answerOf = (name: string) => answers[name] ?? null;
  const set = (name: string, answer: ExerciseAnswer) =>
    setAnswers((now) => ({ ...now, [name]: answer }));
  const made = Object.values(answers).filter((a) => a === "own").length;
  const roomLeft = Math.max(0, names.ownRoom - made);
  const unanswered = names.names.filter((n) => answerOf(n.name) === null);
  const matched = names.names.filter((n) => n.match !== null).length;
  const rows = [...names.names].sort((a, b) => Number(a.match !== null) - Number(b.match !== null));
  const choosingName = names.names.find((n) => n.name === choosing);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (unanswered.length > 0) return;
    const done: Record<string, NonNullable<ExerciseAnswer>> = {};
    for (const n of names.names) {
      const answer = answerOf(n.name);
      if (answer !== null) done[n.name] = answer;
    }
    onContinue(done);
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <p className="px-1 text-subhead text-ink-secondary">{t.intro(names.fileName)}</p>
      {status === "failed" ? <Notice problem>{t.failed}</Notice> : null}

      <Card>
        <ul className="flex flex-col gap-1 text-subhead">
          {matched > 0 ? <li>{t.matched(matched)}</li> : null}
          {unanswered.length > 0 ? (
            <li className="font-semibold">{t.toAnswer(unanswered.length)}</li>
          ) : (
            <li>{t.allMatched}</li>
          )}
          <li className="text-footnote text-ink-secondary">{t.room(roomLeft)}</li>
        </ul>
        {unanswered.length > 1 ? (
          <Button
            variant="secondary"
            full
            className="mt-3"
            disabled={roomLeft < unanswered.length}
            onClick={() =>
              setAnswers((now) => {
                const next = { ...now };
                for (const n of unanswered) next[n.name] = "own";
                return next;
              })
            }
          >
            {t.allTheRest(unanswered.length)}
          </Button>
        ) : null}
        {unanswered.length > 1 && roomLeft < unanswered.length ? (
          <p className="mt-1 text-footnote text-ink-secondary">{t.noRoom}</p>
        ) : null}
      </Card>

      <SectionTitle>{t.title}</SectionTitle>
      <Card flush>
        <ul className="[&>li+li]:border-t [&>li+li]:border-rule">
          {rows.map((name) => (
            <NameRow
              key={name.name}
              name={name}
              answer={answerOf(name.name)}
              library={names.library}
              canMakeOwn={roomLeft > 0}
              onAnswer={(answer) => set(name.name, answer)}
              onChoose={() => setChoosing(name.name)}
            />
          ))}
        </ul>
      </Card>

      {tried && unanswered.length > 0 ? (
        <FieldProblem>{t.answerFirst(unanswered.length)}</FieldProblem>
      ) : null}
      <Button type="submit" full busy={status === "continuing" ? t.continuing : false}>
        {t.continue}
      </Button>
      <Button variant="plain" full onClick={onCancel}>
        {t.cancel}
      </Button>

      {choosingName ? (
        <ChooseSheet
          name={choosingName.name}
          library={names.library}
          onPick={(ref) => {
            set(choosingName.name, { ref });
            setChoosing(null);
          }}
          onClose={() => setChoosing(null)}
        />
      ) : null}
    </form>
  );
}
