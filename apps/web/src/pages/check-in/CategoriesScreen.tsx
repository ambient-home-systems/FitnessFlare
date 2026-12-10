import { Archive, ArchiveRestore, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card, Rows, SectionTitle } from "../../ui/Card";
import { TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { Segmented } from "../../ui/Segmented";
import { Sheet } from "../../ui/Sheet";
import { Skeleton } from "../../ui/Skeleton";
import type { Category } from "./types";

const t = strings.checkIn.categories;

/** At most 30 categories, archived ones included (§18.7). */
export const CATEGORY_CAP = 30;
const UNIT_MAX = 12;

/** A new category as the sheet sends it. */
export type NewCategory = Pick<Category, "name" | "unit" | "type" | "often">;

const iconButton =
  "transition-ff grid min-h-touch min-w-touch flex-none place-items-center rounded-sm hover:bg-surface-sunk disabled:opacity-30";

function CategoryRow({
  category,
  offline,
  onArchive,
  onDelete,
}: {
  category: Category;
  offline: boolean;
  onArchive: (archived: boolean) => void;
  onDelete: () => void;
}) {
  return (
    <li className="flex items-center gap-1 py-1">
      <span className="min-w-0 flex-1">
        <span className="block text-body">{category.name}</span>
        <span className="block text-footnote text-ink-secondary">
          {t.details(
            category.type === "number" ? t.number : t.text,
            category.often === "daily" ? t.daily : t.several,
            category.unit,
          )}
        </span>
      </span>
      <button
        type="button"
        disabled={offline}
        aria-label={`${category.archived ? t.restore : t.archive}: ${category.name}`}
        onClick={() => onArchive(!category.archived)}
        className={`${iconButton} text-accent`}
      >
        {category.archived ? (
          <ArchiveRestore aria-hidden="true" size={20} />
        ) : (
          <Archive aria-hidden="true" size={20} />
        )}
      </button>
      <button
        type="button"
        disabled={offline}
        aria-label={`${t.delete}: ${category.name}`}
        onClick={onDelete}
        className={`${iconButton} text-danger`}
      >
        <Trash2 aria-hidden="true" size={20} />
      </button>
    </li>
  );
}

/** A new category (§29.2): name, unit label, number or text, how often. */
function NewCategorySheet({
  busy,
  onCreate,
  onClose,
}: {
  busy: boolean;
  onCreate: (category: NewCategory) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [type, setType] = useState<Category["type"]>("number");
  const [often, setOften] = useState<Category["often"]>("daily");
  const [tried, setTried] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (name.trim() !== "") onCreate({ name: name.trim(), unit: unit.trim(), type, often });
  };
  return (
    <Sheet open onClose={onClose} title={t.newTitle}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-4">
        <TextField
          label={t.name}
          value={name}
          maxLength={60}
          onChange={setName}
          problem={tried && name.trim() === "" ? t.nameNeeded : undefined}
        />
        <TextField
          label={t.unit}
          value={unit}
          maxLength={UNIT_MAX}
          hint={t.unitHint}
          onChange={setUnit}
        />
        <div>
          <p className="mb-1 text-subhead font-semibold">{t.type}</p>
          <Segmented
            label={t.type}
            value={type}
            options={[
              { value: "number", label: t.number },
              { value: "text", label: t.text },
            ]}
            onChange={setType}
          />
        </div>
        <div>
          <p className="mb-1 text-subhead font-semibold">{t.often}</p>
          <Segmented
            label={t.often}
            value={often}
            options={[
              { value: "daily", label: t.oftenDaily },
              { value: "several", label: t.oftenSeveral },
            ]}
            onChange={setOften}
          />
        </div>
        <p className="text-footnote text-ink-secondary">{t.fixed}</p>
        <Button type="submit" full busy={busy ? strings.checkIn.settings.saving : false}>
          {t.create}
        </Button>
      </form>
    </Sheet>
  );
}

/** Deleting asks first, and offers archiving, which loses nothing (§29.2). */
function DeleteCategorySheet({
  category,
  onArchive,
  onDelete,
  onClose,
}: {
  category: Category;
  onArchive: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open onClose={onClose} title={t.deleteTitle(category.name)} describedBy="delete-body">
      <div className="flex flex-col gap-3 px-4">
        <p id="delete-body" className="text-subhead">
          {t.deleteBody(category.readings)}
        </p>
        {category.archived ? null : (
          <>
            <Button variant="secondary" full onClick={onArchive}>
              {t.archiveInstead}
            </Button>
            <p className="text-footnote text-ink-secondary">{t.archiveHint}</p>
          </>
        )}
        <Button variant="danger" full onClick={onDelete}>
          {t.confirmDelete}
        </Button>
        <Button variant="plain" full onClick={onClose}>
          {t.cancel}
        </Button>
      </div>
    </Sheet>
  );
}

/**
 * Measurement categories, under More (feature spec §29.2): the member's
 * own things to measure, at most 30. Each shows its type, how often and its
 * unit, which are fixed once made. Archive is offered first; delete asks.
 */
export function CategoriesScreen({
  categories,
  sheet,
  status,
  offline,
  onOpenNew,
  onCreate,
  onArchive,
  onAskDelete,
  onDelete,
  onCloseSheet,
  onRetry,
}: {
  categories: Category[] | "loading" | "failed";
  /** The sheet open: a new category, or a delete asking about one. */
  sheet: { kind: "new" } | { kind: "delete"; id: string } | null;
  status: "ready" | "saving" | "failed";
  offline: boolean;
  onOpenNew: () => void;
  onCreate: (category: NewCategory) => void;
  onArchive: (id: string, archived: boolean) => void;
  onAskDelete: (id: string) => void;
  onDelete: (id: string) => void;
  onCloseSheet: () => void;
  onRetry: () => void;
}) {
  if (categories === "loading") {
    return (
      <Card>
        <p className="sr-only">{t.loading}</p>
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="mt-4 h-4 w-1/2" />
      </Card>
    );
  }
  if (categories === "failed") {
    return <ScreenProblem title={t.failed.title} body={t.failed.body} onRetry={onRetry} />;
  }

  const active = categories.filter((category) => !category.archived);
  const archived = categories.filter((category) => category.archived);
  const atCap = categories.length >= CATEGORY_CAP;
  const deleting = sheet?.kind === "delete" ? categories.find((x) => x.id === sheet.id) : undefined;

  return (
    <>
      <p className="px-1 text-subhead text-ink-secondary">{t.intro}</p>
      {categories.length === 0 ? (
        <Card>
          <p className="text-body font-semibold">{t.empty}</p>
          <p className="mt-1 text-subhead text-ink-secondary">{t.emptyHint}</p>
        </Card>
      ) : null}
      {active.length > 0 ? (
        <Card flush>
          <Rows>
            {active.map((category) => (
              <CategoryRow
                key={category.id}
                category={category}
                offline={offline}
                onArchive={(on) => onArchive(category.id, on)}
                onDelete={() => onAskDelete(category.id)}
              />
            ))}
          </Rows>
        </Card>
      ) : null}
      {archived.length > 0 ? (
        <>
          <SectionTitle>{t.archived}</SectionTitle>
          <Card flush>
            <Rows>
              {archived.map((category) => (
                <CategoryRow
                  key={category.id}
                  category={category}
                  offline={offline}
                  onArchive={(on) => onArchive(category.id, on)}
                  onDelete={() => onAskDelete(category.id)}
                />
              ))}
            </Rows>
          </Card>
        </>
      ) : null}
      {status === "failed" ? <Notice problem>{strings.checkIn.settings.failed}</Notice> : null}
      {atCap ? <p className="px-1 text-footnote">{t.atCap}</p> : null}
      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">
          {strings.checkIn.settings.needsConnection}
        </p>
      ) : null}
      <Button
        variant="secondary"
        full
        icon={<Plus aria-hidden="true" size={20} />}
        disabled={atCap || offline}
        onClick={onOpenNew}
      >
        {t.add}
      </Button>

      {sheet?.kind === "new" ? (
        <NewCategorySheet busy={status === "saving"} onCreate={onCreate} onClose={onCloseSheet} />
      ) : null}
      {deleting ? (
        <DeleteCategorySheet
          category={deleting}
          onArchive={() => onArchive(deleting.id, true)}
          onDelete={() => onDelete(deleting.id)}
          onClose={onCloseSheet}
        />
      ) : null}
    </>
  );
}
