import {
  type LocalDate,
  normalHeader,
  SET_KINDS,
  TRAINING_FILES,
  TRANSFER_COLUMNS,
  TRANSFER_FILES,
  type TransferFile,
} from "@fitnessflare/schema";
import {
  ChevronRight,
  FileText,
  LoaderCircle,
  Pencil,
  Trash2,
  TriangleAlert,
  WifiOff,
} from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { Card, Rows, SectionTitle } from "../../ui/Card";
import { ChoiceList } from "../../ui/ChoiceList";
import { ChooseFile } from "../../ui/ChooseFile";
import { FieldProblem, TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Select } from "../../ui/Select";
import { Switch } from "../../ui/Switch";
import { EmptyList, ListLoading, OPEN_ROW } from "../check-in/ListParts";
import type {
  BadReason,
  ChooseState,
  ChosenFile,
  ImportJob,
  ImportStatus,
  ImportSummary,
  Mapping,
  MappingQuestion,
  MealName,
  Review,
  ReviewChoices,
  SetKindName,
} from "./types";

/*
 * Importing (T2.12, feature spec §31): the Import screen, choosing a file,
 * mapping its columns, review, and the job's progress, result and undo.
 * Each is given what it shows; T2.14 builds the job and connects them.
 */

const t = strings.imports;

/** The statuses of an import that is not finished: a member has one at a time (§31.1). */
export const OPEN_STATUSES: readonly ImportStatus[] = [
  "reading",
  "mapping",
  "review",
  "importing",
  "undoing",
];

/** The one card shown in place of importing with no connection (§18.1). */
export function NeedsConnection({ words }: { words: string }) {
  return (
    <Card>
      <p className="flex items-center gap-2 text-body font-semibold">
        <WifiOff aria-hidden="true" size={20} className="flex-none" />
        <span>{words}</span>
      </p>
    </Card>
  );
}

/** A job at work (§18.1): what it is doing, how far it has got, and that the member can leave. */
export function JobAtWork({
  title,
  line,
  share,
  hint,
  children,
}: {
  title: string;
  line?: string;
  /** From 0 to 1, or null when how far is not known yet. */
  share: number | null;
  hint: string;
  children?: ReactNode;
}) {
  return (
    <Card>
      <div role="status" className="flex flex-col gap-3">
        <p className="flex items-center gap-2 text-body font-bold">
          <LoaderCircle aria-hidden="true" size={20} className="flex-none animate-spin" />
          <span>{title}</span>
        </p>
        {share !== null ? (
          <div
            role="progressbar"
            aria-label={title}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(share * 100)}
            className="h-2 overflow-hidden rounded-pill bg-surface-sunk"
          >
            <div
              className="transition-ff h-full rounded-pill bg-accent"
              style={{ width: `${Math.round(share * 100)}%` }}
            />
          </div>
        ) : null}
        {line ? <p className="text-subhead">{line}</p> : null}
        <p className="text-footnote text-ink-secondary">{hint}</p>
      </div>
      {children}
    </Card>
  );
}

const linkButton =
  "transition-ff inline-flex min-h-touch w-full items-center justify-center gap-2 rounded-sm bg-accent px-4 py-2 text-body font-semibold text-on-accent no-underline hover:bg-accent-press";

// ---------------------------------------------------------------------------
// The Import screen (§31.1).

/**
 * The member's imports, the newest first, each opening at the step it is
 * on, and "Import a file", which leads to the open import when there is one.
 */
export function ImportsScreen({
  imports,
  timeZone,
  loading,
  failed,
  offline,
  links,
  onRetry,
}: {
  imports: ImportSummary[];
  timeZone: string;
  loading: boolean;
  failed: boolean;
  offline: boolean;
  links: { start: Target; open: (id: string) => Target };
  onRetry: () => void;
}) {
  const open = imports.find((i) => OPEN_STATUSES.includes(i.status));
  let body: ReactNode;
  if (offline) body = <NeedsConnection words={t.needsConnection} />;
  else if (loading) body = <ListLoading words={t.loading} />;
  else if (failed)
    body = <ScreenProblem title={t.loadFailed.title} body={t.loadFailed.body} onRetry={onRetry} />;
  else
    body = (
      <>
        <AppLink link={open ? links.open(open.id) : links.start} className={linkButton}>
          {open ? t.continueOpen : t.start}
        </AppLink>
        {open ? <p className="px-1 text-footnote text-ink-secondary">{t.oneAtATime}</p> : null}
        <SectionTitle>{t.yours}</SectionTitle>
        {imports.length === 0 ? (
          <EmptyList title={t.none} hint={t.noneHint} />
        ) : (
          <Card flush>
            <Rows>
              {imports.map((item) => (
                <li key={item.id}>
                  <AppLink
                    link={links.open(item.id)}
                    className={`${OPEN_ROW} text-ink no-underline`}
                  >
                    <FileText
                      aria-hidden="true"
                      size={22}
                      className="flex-none text-ink-secondary"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-semibold">
                        {item.fileName}
                      </span>
                      <span className="block text-footnote text-ink-secondary">
                        {t.entry(
                          t.kinds[item.kind],
                          strings.formatDayTime(item.createdAt, timeZone),
                        )}
                      </span>
                      {item.expired ? (
                        <span className="block text-footnote text-ink-secondary">{t.expired}</span>
                      ) : null}
                    </span>
                    <span className="flex-none text-right text-subhead">
                      <span
                        className={`block font-semibold ${item.status === "failed" ? "text-warn" : ""}`}
                      >
                        {t.statuses[item.status]}
                      </span>
                      {item.progress ? (
                        <span className="block text-footnote text-ink-secondary">
                          {t.progress(item.progress.done, item.progress.total)}
                        </span>
                      ) : null}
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
      </>
    );
  return (
    <div className="flex flex-col gap-3">
      <p className="px-1 text-subhead text-ink-secondary">{t.intro}</p>
      {body}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Choosing a file (§31.2).

/** The kinds of file offered: training's three (§74) only when they are. */
export function offeredKinds(training: boolean): TransferFile[] {
  return TRANSFER_FILES.filter(
    (k) => training || !(TRAINING_FILES as readonly string[]).includes(k),
  );
}

/**
 * What the file holds and the file itself, then "Read file". A file in this
 * app's own format fills in what it holds. Fasts are listed and not offered
 * under 18.
 */
export function ChooseFileScreen({
  initialKind,
  detected,
  file,
  state,
  under18,
  training = false,
  offline,
  onChoose,
  onRead,
}: {
  initialKind: TransferFile | null;
  /** What the file holds, read from its first row when it is in this app's format. */
  detected: TransferFile | null;
  file: ChosenFile | null;
  state: ChooseState;
  under18: boolean;
  /** Workouts, activities and exercises are offered (§74); off until their screens are approved. */
  training?: boolean;
  offline: boolean;
  onChoose: (file: File) => void;
  onRead: (kind: TransferFile) => void;
}) {
  const c = t.choose;
  const [kind, setKind] = useState<TransferFile | null>(detected ?? initialKind);
  const [unchosen, setUnchosen] = useState(false);
  if (offline) {
    return <NeedsConnection words={t.needsConnection} />;
  }
  if (state.step === "reading") {
    return (
      <JobAtWork
        title={c.reading}
        line={file ? c.chosen(file.name, strings.fileSize(file.bytes)) : undefined}
        share={null}
        hint={c.readingHint}
      />
    );
  }
  const sending = state.step === "sending";
  const refusal = state.step === "refused" ? state.refusal : null;
  const sendFailed = state.step === "failed";
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!kind) {
      setUnchosen(true);
      return;
    }
    onRead(kind);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {sendFailed ? <Notice problem>{c.failed}</Notice> : null}
      <Card>
        <h2 className="text-body font-bold">{c.file}</h2>
        <p className="text-footnote text-ink-secondary">{c.fileHint}</p>
        {file ? (
          <p className="mt-3 flex items-center gap-2 text-body">
            <FileText aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
            <span className="min-w-0 break-words">
              {c.chosen(file.name, strings.fileSize(file.bytes))}
            </span>
          </p>
        ) : null}
        {refusal ? (
          <FieldProblem>
            {refusal.why === "tooLarge"
              ? c.refused.tooLarge(strings.fileSize(refusal.bytes))
              : c.refused[refusal.why]}
          </FieldProblem>
        ) : null}
        <ChooseFile
          label={file ? c.pickAgain : c.pick}
          accept=".csv,text/csv"
          disabled={sending}
          onChoose={onChoose}
          className="mt-3 border border-rule-strong px-4 hover:bg-surface-sunk"
        >
          {file ? c.pickAgain : c.pick}
        </ChooseFile>
        <p className="mt-2 text-footnote text-ink-secondary">{c.zip}</p>
      </Card>

      <Card>
        <h2 className="text-body font-bold">{c.holds}</h2>
        {detected ? (
          <p className="text-footnote text-ink-secondary">{c.ownFormat(t.kinds[detected])}</p>
        ) : null}
        <ChoiceList
          label={c.holds}
          value={kind ?? ("" as TransferFile)}
          onChange={(next) => {
            setKind(next);
            setUnchosen(false);
          }}
          options={offeredKinds(training).map((k) => ({
            value: k,
            label: t.kinds[k],
            disabled: k === "fasts" && under18 ? t.under18 : undefined,
          }))}
        />
        {unchosen ? <FieldProblem>{c.needsKind}</FieldProblem> : null}
      </Card>

      <Button
        type="submit"
        full
        disabled={!file || refusal !== null}
        busy={sending ? c.sending(`${Math.round(state.share * 100)}%`) : false}
      >
        {c.read}
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Mapping (§31.3).

type Answers = Record<string, string | null>;

function questionKey(q: MappingQuestion): string {
  return q.kind === "unit" ? `unit:${q.field}` : q.kind;
}

/**
 * The questions to ask with the columns as they are now chosen: a unit is
 * asked for a field only while a column is matched to it, and not when that
 * column's header already names this app's field, which says its unit
 * (`weight_kg`). The header shown is the column's.
 */
export function shownQuestions(
  questions: readonly MappingQuestion[],
  columns: readonly { header: string }[],
  fields: readonly (string | null)[],
): MappingQuestion[] {
  return questions.flatMap((q): MappingQuestion[] => {
    if (q.kind !== "unit") return [q];
    const at = fields.indexOf(q.field);
    const header = columns[at]?.header;
    if (at < 0 || header === undefined || normalHeader(header) === normalHeader(q.field)) return [];
    return [{ ...q, header }];
  });
}

/** What the member has chosen on the mapping screen, as it stands. */
export type MappingChoice = {
  columns: (string | null)[];
  answers: Answers;
  mealNames: MealName[];
  /** A workout file: each word for a kind of set, answered (§74.2). */
  setKindNames: SetKindName[];
};

/** A saved mapping being renamed or deleted, asked in its row. */
type SavedEdit = { id: string; mode: "rename"; name: string } | { id: string; mode: "delete" };

/** One question the file cannot answer, as a picker. */
function Question({
  question,
  value,
  onChange,
}: {
  question: MappingQuestion;
  value: string | null;
  onChange: (value: string) => void;
}) {
  const m = t.mapping;
  let label: string;
  let options: { value: string; label: string }[];
  if (question.kind === "dateOrder") {
    label = m.dateOrder(question.example);
    options = (["dmy", "mdy", "ymd"] as const)
      .filter((order) => question.reads[order])
      .map((order) => ({
        value: order,
        label: `${m.dateOrders[order]}: ${m.dateOrderExample(question.example, question.reads[order] ?? "")}`,
      }));
  } else if (question.kind === "decimal") {
    label = m.decimal(question.example);
    options = [
      { value: "point", label: m.decimals.point },
      { value: "comma", label: m.decimals.comma },
    ];
  } else {
    label = m.unit(question.label, question.header);
    options = question.choices;
  }
  return (
    <Select
      label={label}
      value={value ?? ""}
      onChange={onChange}
      options={[{ value: "", label: m.choose }, ...options]}
    />
  );
}

/**
 * Each of the file's columns with its first values and a picker; what the
 * kind needs, marked when missing; the questions the file cannot answer;
 * a diary's meal names; and the household's saved mappings. "Continue"
 * waits for what is needed and every answer.
 */
export function MappingScreen({
  mapping,
  canSave,
  status,
  savedName,
  savingMapping,
  savedProblem = false,
  offline,
  onUseSaved,
  onRenameSaved,
  onDeleteSaved,
  onSaveMapping,
  onContinue,
  onCancel,
}: {
  mapping: Mapping;
  /** The owner or an admin, who can save a mapping for the household. */
  canSave: boolean;
  status: "ready" | "continuing" | "failed";
  /** The name a mapping was just saved under. */
  savedName: string | null;
  /** Saving, renaming or deleting a saved mapping, or using one, was busy. */
  savingMapping: boolean;
  /** Saving, renaming or deleting a saved mapping failed. */
  savedProblem?: boolean;
  offline: boolean;
  onUseSaved: (id: string) => void;
  onRenameSaved: (id: string, name: string) => void;
  onDeleteSaved: (id: string) => void;
  /** Saves the columns and answers as they stand, under a name. */
  onSaveMapping: (name: string, current: MappingChoice) => void;
  onContinue: (answer: MappingChoice) => void;
  onCancel: () => void;
}) {
  const m = t.mapping;
  const [fields, setFields] = useState(() => mapping.columns.map((c) => c.field));
  const [answers, setAnswers] = useState<Answers>(() =>
    Object.fromEntries(mapping.questions.map((q) => [questionKey(q), q.answer])),
  );
  const [meals, setMeals] = useState(mapping.mealNames);
  const [setKinds, setSetKinds] = useState(mapping.setKindNames);
  const [name, setName] = useState("");
  const [tried, setTried] = useState(false);
  const [edit, setEdit] = useState<SavedEdit | null>(null);
  if (offline) return <NeedsConnection words={t.needsConnection} />;

  const questions = shownQuestions(mapping.questions, mapping.columns, fields);
  const missingNeeds = mapping.needs.filter((need) => !fields.includes(need.name));
  const unanswered =
    questions.some((q) => !answers[questionKey(q)]) ||
    meals.some((meal) => meal.mealType === null) ||
    setKinds.some((word) => word.setKind === null);
  const newTypes = meals.filter((meal) => meal.mealType === "new").length;
  const roomLeft = mapping.mealTypeRoom - newTypes;
  const fieldOptions = [
    { value: "", label: m.leaveOut },
    ...mapping.fields.map((f) => ({ value: f.name, label: f.label })),
  ];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (missingNeeds.length > 0 || unanswered) return;
    onContinue({ columns: fields, answers, mealNames: meals, setKindNames: setKinds });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <p className="px-1 text-subhead text-ink-secondary">
        {m.intro(mapping.fileName, t.kinds[mapping.kind])}
      </p>
      {status === "failed" ? <Notice problem>{m.failed}</Notice> : null}

      {mapping.saved.length > 0 ? (
        <Card>
          <h2 className="text-body font-bold">{m.useSaved}</h2>
          <p className="mb-2 text-footnote text-ink-secondary">{m.useSavedHint}</p>
          <Select
            label={m.saved}
            value={mapping.applied?.id ?? ""}
            onChange={(id) => (id ? onUseSaved(id) : undefined)}
            options={[
              { value: "", label: m.choose },
              ...mapping.saved.map((s) => ({ value: s.id, label: s.name })),
            ]}
          />
          {mapping.applied ? (
            <div className="mt-2 flex flex-col gap-1 text-subhead">
              <p>{m.applied(mapping.applied.name)}</p>
              {mapping.applied.missing.length > 0 ? (
                <FieldProblem>
                  {m.appliedMissing(mapping.applied.missing.map((h) => `"${h}"`).join(", "))}
                </FieldProblem>
              ) : null}
            </div>
          ) : null}
          {canSave ? (
            <ul className="mt-2 [&>li+li]:border-t [&>li+li]:border-rule">
              {mapping.saved.map((s) =>
                edit?.id === s.id && edit.mode === "rename" ? (
                  <li key={s.id} className="flex flex-col gap-2 py-2">
                    <TextField
                      label={m.renameLabel(s.name)}
                      value={edit.name}
                      onChange={(next) => setEdit({ ...edit, name: next })}
                      maxLength={60}
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <Button variant="secondary" onClick={() => setEdit(null)}>
                        {m.keep}
                      </Button>
                      <Button
                        disabled={edit.name.trim() === ""}
                        busy={savingMapping ? m.savingMapping : false}
                        onClick={() => {
                          onRenameSaved(s.id, edit.name.trim());
                          setEdit(null);
                        }}
                      >
                        {m.renameSave}
                      </Button>
                    </div>
                  </li>
                ) : edit?.id === s.id && edit.mode === "delete" ? (
                  <li key={s.id} className="flex flex-col gap-2 py-2">
                    <p className="text-subhead">{m.removeAsk(s.name)}</p>
                    <div className="grid grid-cols-2 gap-3">
                      <Button variant="secondary" onClick={() => setEdit(null)}>
                        {m.keep}
                      </Button>
                      <Button
                        variant="danger"
                        busy={savingMapping ? m.savingMapping : false}
                        onClick={() => {
                          onDeleteSaved(s.id);
                          setEdit(null);
                        }}
                      >
                        {m.removeConfirm}
                      </Button>
                    </div>
                  </li>
                ) : (
                  <li key={s.id} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 text-body">{s.name}</span>
                    <button
                      type="button"
                      aria-label={m.rename(s.name)}
                      onClick={() => setEdit({ id: s.id, mode: "rename", name: s.name })}
                      className="transition-ff grid min-h-touch min-w-touch place-items-center rounded-sm text-accent hover:bg-surface-sunk"
                    >
                      <Pencil aria-hidden="true" size={20} />
                    </button>
                    <button
                      type="button"
                      aria-label={m.remove(s.name)}
                      onClick={() => setEdit({ id: s.id, mode: "delete" })}
                      className="transition-ff grid min-h-touch min-w-touch place-items-center rounded-sm text-danger hover:bg-surface-sunk"
                    >
                      <Trash2 aria-hidden="true" size={20} />
                    </button>
                  </li>
                ),
              )}
            </ul>
          ) : null}
          {savedProblem ? <FieldProblem>{m.savedFailed}</FieldProblem> : null}
        </Card>
      ) : null}

      <Card>
        <h2 className="text-body font-bold">{m.needs}</h2>
        <ul className="mt-1 flex flex-col gap-1">
          {mapping.needs.map((need) => {
            const met = fields.includes(need.name);
            return (
              <li
                key={need.name}
                className={`flex items-center gap-2 text-subhead ${met ? "" : "font-semibold text-warn"}`}
              >
                {met ? null : <TriangleAlert aria-hidden="true" size={16} className="flex-none" />}
                <span>{met ? m.needMet(need.label) : m.needMissing(need.label)}</span>
              </li>
            );
          })}
        </ul>
        {mapping.totalsOnly ? (
          <p className="mt-2 text-subhead text-ink-secondary">{m.totalsOnly}</p>
        ) : null}
      </Card>

      <SectionTitle>{m.columns}</SectionTitle>
      <Card flush>
        <ul className="[&>li+li]:border-t [&>li+li]:border-rule">
          {mapping.columns.map((column, index) => {
            const shown = column.samples.filter((s) => s !== "");
            return (
              <li key={column.header} className="flex flex-col gap-1 px-4 py-3">
                <p className="text-body font-semibold break-words">{column.header}</p>
                <p className="text-footnote break-words text-ink-secondary">
                  {shown.length > 0 ? m.columnSamples(shown.join(" · ")) : m.noSamples}
                </p>
                <Select
                  label={m.columnField(column.header)}
                  value={fields[index] ?? ""}
                  onChange={(value) =>
                    setFields((now) => now.map((f, i) => (i === index ? value || null : f)))
                  }
                  options={fieldOptions}
                />
                {column.matched && fields[index] === column.field && column.field ? (
                  <p className="text-footnote text-ink-secondary">{m.matched}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Card>

      {questions.length > 0 ? (
        <>
          <SectionTitle>{m.questions}</SectionTitle>
          <Card>
            <div className="flex flex-col gap-4">
              {questions.map((q) => (
                <Question
                  key={questionKey(q)}
                  question={q}
                  value={answers[questionKey(q)] ?? null}
                  onChange={(value) =>
                    setAnswers((now) => ({ ...now, [questionKey(q)]: value || null }))
                  }
                />
              ))}
            </div>
          </Card>
        </>
      ) : null}

      {meals.length > 0 ? (
        <>
          <SectionTitle>{m.mealNames}</SectionTitle>
          <Card>
            <p className="text-footnote text-ink-secondary">{m.mealNamesIntro}</p>
            <div className="mt-3 flex flex-col gap-4">
              {meals.map((meal, index) => (
                <Select
                  key={meal.name}
                  label={m.mealName(meal.name, meal.rows)}
                  value={meal.mealType ?? ""}
                  onChange={(value) =>
                    setMeals((now) =>
                      now.map((x, i) => (i === index ? { ...x, mealType: value || null } : x)),
                    )
                  }
                  options={[
                    { value: "", label: m.choose },
                    ...mapping.mealTypes.map((type) => ({ value: type.id, label: type.name })),
                    ...(roomLeft > 0 || meal.mealType === "new"
                      ? [{ value: "new", label: m.newMealType }]
                      : []),
                  ]}
                />
              ))}
            </div>
            <p className="mt-2 text-footnote text-ink-secondary">
              {m.mealTypeRoom(Math.max(0, roomLeft))}
            </p>
          </Card>
        </>
      ) : null}

      {setKinds.length > 0 ? (
        <>
          <SectionTitle>{m.setKinds}</SectionTitle>
          <Card>
            <p className="text-footnote text-ink-secondary">{m.setKindsIntro}</p>
            <div className="mt-3 flex flex-col gap-4">
              {setKinds.map((word, index) => (
                <Select
                  key={word.name}
                  label={m.setKindName(word.name, word.rows)}
                  value={word.setKind ?? ""}
                  onChange={(value) =>
                    setSetKinds((now) =>
                      now.map((x, i) =>
                        i === index
                          ? { ...x, setKind: (value || null) as SetKindName["setKind"] }
                          : x,
                      ),
                    )
                  }
                  options={[
                    { value: "", label: m.choose },
                    ...SET_KINDS.map((k) => ({ value: k, label: strings.training.setKinds[k] })),
                  ]}
                />
              ))}
            </div>
          </Card>
        </>
      ) : null}

      {canSave ? (
        <Card>
          <h2 className="text-body font-bold">{m.saveForHousehold}</h2>
          <p className="mb-2 text-footnote text-ink-secondary">{m.saveHint}</p>
          <TextField label={m.saveName} value={name} onChange={setName} maxLength={60} />
          <Button
            variant="secondary"
            full
            className="mt-3"
            disabled={name.trim() === ""}
            busy={savingMapping ? m.savingMapping : false}
            onClick={() =>
              onSaveMapping(name.trim(), {
                columns: fields,
                answers,
                mealNames: meals,
                setKindNames: setKinds,
              })
            }
          >
            {m.save}
          </Button>
          {savedName ? (
            <p role="status" className="mt-2 text-subhead">
              {m.savedNow(savedName)}
            </p>
          ) : null}
          {savedProblem && mapping.saved.length === 0 ? (
            <FieldProblem>{m.savedFailed}</FieldProblem>
          ) : null}
        </Card>
      ) : null}

      {tried && missingNeeds.length > 0 ? <FieldProblem>{m.missingFirst}</FieldProblem> : null}
      {tried && missingNeeds.length === 0 && unanswered ? (
        <FieldProblem>{m.answerFirst}</FieldProblem>
      ) : null}
      <Button type="submit" full busy={status === "continuing" ? m.continuing : false}>
        {m.continue}
      </Button>
      <Button variant="plain" full onClick={onCancel}>
        {m.cancel}
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Review (§31.4).

/** One of this app's column names in plain words: a nutrient by its name. */
export function fieldLabel(name: string): string {
  const named = strings.fieldNames[name];
  if (named) return named;
  for (const columns of Object.values(TRANSFER_COLUMNS)) {
    const nutrient = columns.find((c) => c.name === name)?.nutrient;
    if (nutrient) return strings.nutrients[nutrient];
  }
  return name;
}

/** Why a row cannot be imported, in plain words. */
export function badWords(reason: BadReason): string {
  const r = t.review.reasons;
  const name = fieldLabel;
  switch (reason.why) {
    case "date":
      return r.date;
    case "under18":
      return r.under18;
    case "estimate":
      return r.estimate;
    case "records":
      return r.records;
    case "workout":
      return r.workout;
    case "leftOut":
      return r.leftOut;
    case "range":
      return r.range(name(reason.field));
    case "missing":
      return r.missing(name(reason.field));
    case "tooLong":
      return r.tooLong(name(reason.field));
    case "notNumber":
      return r.notNumber(name(reason.field));
  }
}

/** Rows the range keeps, from the rows in each day. */
export function rowsInRange(
  rowsByDay: [LocalDate, number][],
  from: LocalDate | null,
  to: LocalDate | null,
): number {
  return rowsByDay
    .filter(([day]) => (from === null || day >= from) && (to === null || day <= to))
    .reduce((sum, [, n]) => sum + n, 0);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const dayOrNull = (text: string): LocalDate | null => (DATE.test(text) ? text : null);

/**
 * What will be written, before anything is: counts, a sample, the rows that
 * cannot be imported, days that already have something, a range, and, for
 * a diary, whether to make foods. "Import" starts the writing.
 */
export function ReviewScreen({
  review,
  status,
  offline,
  initial,
  onImport,
  onCancel,
  onDownloadBad,
}: {
  review: Review;
  status: "ready" | "starting" | "failed";
  offline: boolean;
  initial?: Partial<ReviewChoices>;
  onImport: (choices: ReviewChoices) => void;
  onCancel: () => void;
  onDownloadBad: () => void;
}) {
  const r = t.review;
  const [addToExisting, setAddToExisting] = useState(initial?.addToExisting ?? false);
  const [makeFoods, setMakeFoods] = useState(initial?.makeFoods ?? false);
  const [from, setFrom] = useState(initial?.from ?? "");
  const [to, setTo] = useState(initial?.to ?? "");
  if (offline) return <NeedsConnection words={t.needsConnection} />;

  const fromDay = dayOrNull(from);
  const toDay = dayOrNull(to);
  const rangeBad = fromDay !== null && toDay !== null && fromDay > toDay;
  const ranged = fromDay !== null || toDay !== null;
  const total = review.counts.reduce((sum, c) => sum + c.rows, 0);
  const isWorkouts = review.workouts !== null;
  const inRange = ranged ? rowsInRange(review.rowsByDay, fromDay, toDay) : total;
  const shownBad = review.bad.first.slice(0, 5);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (rangeBad || inRange === 0) return;
    onImport({ addToExisting, from: fromDay, to: toDay, makeFoods });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <p className="px-1 text-subhead text-ink-secondary">{r.intro(review.fileName)}</p>
      {status === "failed" ? <Notice problem>{r.failed}</Notice> : null}

      <Card>
        <h2 className="text-body font-bold">{r.counts}</h2>
        {total === 0 ? (
          <p className="mt-1 text-subhead">{r.nothing}</p>
        ) : (
          <ul className="mt-1 flex flex-col gap-1 text-subhead">
            {review.workouts !== null ? (
              <li>{r.workoutsLine(review.workouts, total)}</li>
            ) : (
              review.counts.map((c) => <li key={c.label}>{r.countLine(c.label, c.rows)}</li>)
            )}
            {review.first && review.last ? (
              <li className="text-ink-secondary">
                {r.span(
                  strings.today.shortDay(review.first),
                  strings.today.shortDay(review.last),
                  review.days,
                )}
              </li>
            ) : null}
          </ul>
        )}
      </Card>

      {review.sample.rows.length > 0 ? (
        <Card flush>
          <h2 className="px-4 pt-4 pb-2 text-body font-bold">{r.sample}</h2>
          <div className="overflow-x-auto pb-2">
            <table className="w-max min-w-full border-collapse text-subhead">
              <thead>
                <tr className="border-b border-rule text-left text-footnote text-ink-secondary">
                  {review.sample.columns.map((column) => (
                    <th key={column} scope="col" className="px-4 py-2 font-semibold">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="[&>tr+tr]:border-t [&>tr+tr]:border-rule">
                {review.sample.rows.map((row, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a sample row has no identity but its place
                  <tr key={index} aria-label={r.sampleRow(index + 1)}>
                    {row.map((cell, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: cells are in their column's place
                      <td key={i} className="px-4 py-2 whitespace-nowrap">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {review.bad.count > 0 ? (
        <Card>
          <h2 className="text-body font-bold">{r.bad}</h2>
          <p className="mt-1 text-subhead">{r.badCount(review.bad.count)}</p>
          <ul className="mt-2 flex flex-col gap-1 text-subhead text-ink-secondary">
            {shownBad.map((bad) => (
              <li key={bad.line}>{r.badLine(bad.line, badWords(bad.reason))}</li>
            ))}
            {review.bad.count > shownBad.length ? (
              <li>{r.badMore(review.bad.count - shownBad.length)}</li>
            ) : null}
          </ul>
          <Button variant="secondary" full className="mt-3" onClick={onDownloadBad}>
            {r.downloadBad}
          </Button>
          <p className="mt-1 text-footnote text-ink-secondary">{r.downloadBadHint}</p>
        </Card>
      ) : null}

      {review.existingDays > 0 ? (
        <Card>
          <p className="text-subhead">
            {r.existing(review.existingDays, r.existingKinds[review.kind])}
          </p>
          <Switch
            label={r.addToExisting}
            checked={addToExisting}
            onChange={setAddToExisting}
            hint={addToExisting ? r.addToExistingOn : r.addToExistingOff}
          />
        </Card>
      ) : null}

      {total > 0 ? (
        <Card>
          <h2 className="text-body font-bold">{r.range}</h2>
          <p className="text-footnote text-ink-secondary">{r.rangeHint}</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <TextField
              label={r.from}
              type="date"
              value={from}
              min={review.first ?? undefined}
              max={review.last ?? undefined}
              onChange={setFrom}
            />
            <TextField
              label={r.to}
              type="date"
              value={to}
              min={review.first ?? undefined}
              max={review.last ?? undefined}
              onChange={setTo}
            />
          </div>
          {rangeBad ? (
            <FieldProblem>{r.rangeBad}</FieldProblem>
          ) : ranged ? (
            <p className="mt-2 text-subhead">{r.inRange(inRange)}</p>
          ) : null}
        </Card>
      ) : null}

      {review.kind === "diary" && review.distinctFoods !== null && review.distinctFoods > 0 ? (
        <Card>
          <Switch
            label={r.foods(review.distinctFoods)}
            checked={makeFoods}
            onChange={setMakeFoods}
            hint={makeFoods ? r.foodsOn : r.foodsOff}
          />
        </Card>
      ) : null}
      {review.kind === "foods" && total > 0 ? (
        <p className="px-1 text-footnote text-ink-secondary">{r.foodsFile}</p>
      ) : null}
      {review.kind === "workouts" && total > 0 ? (
        <p className="px-1 text-footnote text-ink-secondary">{r.workoutsFile}</p>
      ) : null}
      {review.kind === "activities" && total > 0 ? (
        <p className="px-1 text-footnote text-ink-secondary">{r.activitiesFile}</p>
      ) : null}
      {review.kind === "exercises" && total > 0 ? (
        <p className="px-1 text-footnote text-ink-secondary">{r.exercisesFile}</p>
      ) : null}

      <p className="px-1 text-footnote text-ink-secondary">
        {r.keptUntil(strings.today.longDay(review.keptUntil))}
      </p>
      <Button
        type="submit"
        full
        disabled={total === 0 || rangeBad || inRange === 0}
        busy={status === "starting" ? r.starting : false}
      >
        {inRange > 0 ? (isWorkouts ? r.importSets(inRange) : r.importCount(inRange)) : r.import}
      </Button>
      <Button variant="plain" full onClick={onCancel}>
        {r.cancel}
      </Button>
      <p className="px-1 text-footnote text-ink-secondary">{r.cancelHint}</p>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Importing, the result and undo (§31.5, §31.6).

/** A day written, as a link to it on Today. */
function DayLink({ link, words }: { link: Target; words: string }) {
  return (
    <AppLink
      link={link}
      className="transition-ff flex min-h-touch items-center gap-2 font-semibold no-underline"
    >
      <span className="flex-1">{words}</span>
      <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
    </AppLink>
  );
}

/** "Undo this import?", asked first in place of the button. */
function UndoAsk({
  written,
  foods,
  exercises = false,
  workouts = false,
  busy,
  onAsk,
  onUndo,
}: {
  written: number;
  foods: boolean;
  /** The import made exercises of the member's own. */
  exercises?: boolean;
  /** A workout file: a changed workout is kept whole. */
  workouts?: boolean;
  busy: boolean;
  onAsk: (asking: boolean) => void;
  onUndo: () => void;
}) {
  const j = t.job;
  return (
    <section aria-labelledby="undo-ask" className="flex flex-col gap-3">
      <h2 id="undo-ask" className="text-body font-bold">
        {j.undoTitle}
      </h2>
      <p className="text-subhead">{j.undoBody(written)}</p>
      {foods ? <p className="text-subhead">{j.undoFoods}</p> : null}
      {workouts ? <p className="text-subhead">{j.undoWorkouts}</p> : null}
      {exercises ? <p className="text-subhead">{j.undoExercises}</p> : null}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={() => onAsk(false)}>
          {j.keep}
        </Button>
        <Button variant="danger" busy={busy ? j.undoing : false} onClick={onUndo}>
          {j.undoConfirm}
        </Button>
      </div>
    </section>
  );
}

/**
 * An import past review (§31.5): writing, with how far and "Stop"; done or
 * stopped, with what was written and skipped and links to the first and last
 * day; failed, with what failed and "Try again"; and undo (§31.6), asked
 * first, with its own progress and how many rows were kept.
 */
export function ImportJobScreen({
  fileName,
  kind,
  job,
  asking,
  busy,
  offline,
  links,
  onStop,
  onAsk,
  onUndo,
  onRetry,
  onAgain,
}: {
  fileName: string;
  kind: TransferFile;
  job: ImportJob;
  /** "Undo this import?" is open. */
  asking: boolean;
  /** A press is being sent. */
  busy: boolean;
  offline: boolean;
  links: { day: (date: LocalDate) => Target; imports: Target };
  onStop: () => void;
  onAsk: (asking: boolean) => void;
  onUndo: () => void;
  onRetry: () => void;
  /** "Import it again": a new import of the same file, while it is kept (§31.6). */
  onAgain: () => void;
}) {
  const j = t.job;
  const head = (
    <p className="px-1 text-subhead text-ink-secondary">{t.entry(fileName, t.kinds[kind])}</p>
  );
  if (offline) {
    return (
      <div className="flex flex-col gap-3">
        {head}
        <NeedsConnection words={t.needsConnection} />
      </div>
    );
  }
  let body: ReactNode;
  switch (job.state) {
    case "importing":
      body = (
        <JobAtWork
          title={j.importing}
          line={j.written(job.written, job.total)}
          share={job.total > 0 ? job.written / job.total : 0}
          hint={j.canLeave}
        >
          <Button
            variant="secondary"
            full
            className="mt-4"
            busy={job.stopping ? j.stopping : false}
            onClick={onStop}
          >
            {j.stop}
          </Button>
          <p className="mt-1 text-footnote text-ink-secondary">{j.stopHint}</p>
        </JobAtWork>
      );
      break;
    case "done": {
      const oneDay = job.first !== null && job.first === job.last;
      body = (
        <>
          <Card>
            <h2 className="text-title3 font-bold">{job.stopped ? j.stopped : j.done}</h2>
            {job.stopped ? <p className="mt-1 text-subhead">{j.stoppedIntro}</p> : null}
            <ul className="mt-2 flex flex-col gap-1 text-subhead">
              <li className="font-semibold">{j.wrote(job.written)}</li>
              {job.skippedExisting > 0 ? <li>{j.skippedExisting(job.skippedExisting)}</li> : null}
              {job.skippedRange > 0 ? <li>{j.skippedRange(job.skippedRange)}</li> : null}
              {job.bad > 0 ? <li>{j.couldNot(job.bad)}</li> : null}
              {job.foodsMade > 0 ? <li>{j.foodsMade(job.foodsMade)}</li> : null}
              {job.exercisesMade > 0 ? <li>{j.exercisesMade(job.exercisesMade)}</li> : null}
            </ul>
          </Card>
          {job.first && job.last ? (
            <Card flush>
              <h2 className="px-4 pt-4 text-body font-bold">{j.daysWritten}</h2>
              <p className="px-4 text-footnote text-ink-secondary">{j.seeDay}</p>
              <Rows>
                {oneDay ? (
                  <li>
                    <DayLink
                      link={links.day(job.first)}
                      words={j.oneDay(strings.today.longDay(job.first))}
                    />
                  </li>
                ) : (
                  <>
                    <li>
                      <DayLink
                        link={links.day(job.first)}
                        words={j.firstDay(strings.today.longDay(job.first))}
                      />
                    </li>
                    <li>
                      <DayLink
                        link={links.day(job.last)}
                        words={j.lastDay(strings.today.longDay(job.last))}
                      />
                    </li>
                  </>
                )}
              </Rows>
            </Card>
          ) : null}
          {job.written > 0 ? (
            <Card>
              {asking ? (
                <UndoAsk
                  written={job.written}
                  foods={job.foodsMade > 0}
                  exercises={job.exercisesMade > 0}
                  workouts={kind === "workouts"}
                  busy={busy}
                  onAsk={onAsk}
                  onUndo={onUndo}
                />
              ) : (
                <Button variant="secondary" full onClick={() => onAsk(true)}>
                  {j.undo}
                </Button>
              )}
            </Card>
          ) : null}
        </>
      );
      break;
    }
    case "failed":
      body = (
        <>
          <Card>
            <div role="alert" className="flex items-start gap-3">
              <TriangleAlert aria-hidden="true" size={24} className="mt-0.5 flex-none text-warn" />
              <div className="min-w-0">
                <h2 className="text-body font-bold">{j.failed}</h2>
                <p className="mt-1 text-subhead">{j.failures[job.failure]}</p>
                <p className="mt-1 text-subhead">
                  {job.written > 0 ? j.someWritten(job.written) : j.nothingWritten}
                </p>
              </div>
            </div>
            {job.fileKeptUntil ? (
              <>
                <Button
                  full
                  className="mt-4"
                  busy={busy && !asking ? strings.common.loading : false}
                  onClick={onRetry}
                >
                  {j.retry}
                </Button>
                <p className="mt-1 text-footnote text-ink-secondary">
                  {j.retryHint} {j.fileKept(strings.today.longDay(job.fileKeptUntil))}
                </p>
              </>
            ) : (
              <p className="mt-3 text-footnote text-ink-secondary">{j.fileGone}</p>
            )}
          </Card>
          {job.written > 0 ? (
            <Card>
              {asking ? (
                <UndoAsk
                  written={job.written}
                  foods={false}
                  busy={busy}
                  onAsk={onAsk}
                  onUndo={onUndo}
                />
              ) : (
                <Button variant="secondary" full onClick={() => onAsk(true)}>
                  {j.undo}
                </Button>
              )}
            </Card>
          ) : null}
        </>
      );
      break;
    case "undoing":
      body = (
        <JobAtWork
          title={j.undoing}
          line={j.removed(job.removed, job.total)}
          share={job.total > 0 ? job.removed / job.total : 0}
          hint={j.canLeave}
        />
      );
      break;
    case "undone":
      body = (
        <Card>
          <h2 className="text-title3 font-bold">{j.undone}</h2>
          <ul className="mt-2 flex flex-col gap-1 text-subhead">
            <li className="font-semibold">{j.undoneLine(job.removed)}</li>
            {job.kept > 0 ? <li>{j.keptLine(job.kept)}</li> : null}
          </ul>
          {job.fileKeptUntil ? (
            <>
              <Button
                full
                className="mt-4"
                busy={busy ? strings.common.loading : false}
                onClick={onAgain}
              >
                {j.again}
              </Button>
              <p className="mt-1 text-footnote text-ink-secondary">
                {j.againHint(strings.today.longDay(job.fileKeptUntil))}
              </p>
            </>
          ) : null}
        </Card>
      );
      break;
    case "cancelled":
      body = (
        <Card>
          <h2 className="text-title3 font-bold">{j.cancelled}</h2>
          <p className="mt-1 text-subhead">{j.cancelledLine}</p>
        </Card>
      );
      break;
  }
  return (
    <div className="flex flex-col gap-3">
      {head}
      {body}
      <AppLink
        link={links.imports}
        className="transition-ff inline-flex min-h-touch items-center px-1 font-semibold no-underline"
      >
        {t.yours}
      </AppLink>
    </div>
  );
}
