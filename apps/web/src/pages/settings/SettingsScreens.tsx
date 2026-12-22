import {
  convert,
  type LocalDate,
  type LocalTime,
  NUTRIENTS,
  type TabChoice,
} from "@fitnessflare/schema";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { ChoiceList } from "../../ui/ChoiceList";
import { FIELD, TextField } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Segmented } from "../../ui/Segmented";
import { Select } from "../../ui/Select";
import { Sheet } from "../../ui/Sheet";
import { Switch } from "../../ui/Switch";
import { HeightInput, heightRange } from "../goals/BodyFields";
import { RANGES, within } from "../goals/goals";
import type { Profile, Sex } from "../goals/types";
import { nutrientName, percent, waterAmount } from "../today/format";
import type { NutrientSetting, TodayUnits, WaterContainer } from "../today/types";

const t = strings.settings;

export type SaveStatus = "ready" | "saving" | "saved" | "failed";

/** The foot of a settings screen: what saving needs, Save, and what became of the last save. */
function SaveBar({
  status,
  offline,
  disabled = false,
}: {
  status: SaveStatus;
  offline: boolean;
  disabled?: boolean;
}) {
  return (
    <>
      {status === "failed" ? <Notice problem>{t.failed}</Notice> : null}
      {offline ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.needsConnection}</p>
      ) : null}
      <Button
        type="submit"
        full
        busy={status === "saving" ? t.saving : false}
        disabled={offline || disabled}
      >
        {status === "saved" ? t.saved : t.save}
      </Button>
    </>
  );
}

const iconButton =
  "transition-ff grid min-h-touch min-w-touch flex-none place-items-center rounded-sm text-ink-secondary hover:bg-surface-sunk disabled:opacity-30";

/** Up, down and delete for a row of an ordered list. */
function RowTools({
  index,
  count,
  name,
  labels,
  onMove,
  onDelete,
}: {
  index: number;
  count: number;
  name: string;
  labels: { up: (n: string) => string; down: (n: string) => string; delete: (n: string) => string };
  onMove: (by: -1 | 1) => void;
  onDelete?: () => void;
}) {
  return (
    <div className="flex flex-none">
      <button
        type="button"
        disabled={index === 0}
        onClick={() => onMove(-1)}
        aria-label={labels.up(name)}
        className={iconButton}
      >
        <ArrowUp aria-hidden="true" size={20} />
      </button>
      <button
        type="button"
        disabled={index === count - 1}
        onClick={() => onMove(1)}
        aria-label={labels.down(name)}
        className={iconButton}
      >
        <ArrowDown aria-hidden="true" size={20} />
      </button>
      {onDelete ? (
        <button
          type="button"
          onClick={onDelete}
          aria-label={labels.delete(name)}
          className={`${iconButton} text-danger`}
        >
          <Trash2 aria-hidden="true" size={20} />
        </button>
      ) : null}
    </div>
  );
}

function move<T>(list: T[], index: number, by: -1 | 1): T[] {
  const next = [...list];
  const [item] = next.splice(index, 1);
  if (item !== undefined) next.splice(index + by, 0, item);
  return next;
}

// Profile (feature spec §13.1)

export function ProfileSettingsScreen({
  profile,
  initialDraft,
  units,
  today,
  phoneZone,
  zones,
  status,
  offline,
  onSave,
}: {
  profile: Profile;
  /** What the fields start at, when a change is already typed. */
  initialDraft?: Profile;
  units: TodayUnits;
  today: LocalDate;
  /** The phone's own time zone, offered first. */
  phoneZone: string;
  zones: string[];
  status: SaveStatus;
  offline: boolean;
  onSave: (profile: Profile) => void;
}) {
  const [draft, setDraft] = useState(initialDraft ?? profile);
  // The profile the fields were filled from. A newer one from the server (the
  // saved copy shown first, then the answer) fills them again unless the
  // member has typed a change; otherwise it would read as theirs.
  const [filledFrom, setFilledFrom] = useState(profile);
  if (JSON.stringify(profile) !== JSON.stringify(filledFrom)) {
    setFilledFrom(profile);
    if (JSON.stringify(draft) === JSON.stringify(filledFrom)) setDraft(profile);
  }
  const changed = JSON.stringify(draft) !== JSON.stringify(profile);
  const heightBad = draft.heightCm !== null && !within(draft.heightCm, RANGES.heightCm);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!heightBad) onSave(draft);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Card>
        <div className="flex flex-col gap-4">
          <div>
            <label htmlFor="profile-birth" className="mb-1 block text-subhead font-semibold">
              {t.profile.birthDate}
            </label>
            <input
              id="profile-birth"
              type="date"
              max={today}
              value={draft.birthDate ?? ""}
              onChange={(e) =>
                setDraft((d) => ({ ...d, birthDate: (e.target.value || null) as LocalDate | null }))
              }
              className={FIELD}
            />
          </div>
          <div>
            <p className="mb-1 text-subhead font-semibold">{t.profile.sex}</p>
            <Segmented
              label={t.profile.sex}
              value={draft.sex ?? "none"}
              options={(["female", "male", "none"] as const).map((s) => ({
                value: s,
                label: t.profile.sexes[s],
              }))}
              onChange={(s) => setDraft((d) => ({ ...d, sex: s === "none" ? null : (s as Sex) }))}
            />
            <p className="mt-1 text-footnote text-ink-secondary">{t.profile.sexHint}</p>
          </div>
          <HeightInput
            label={t.profile.height}
            unit={units.height}
            cm={draft.heightCm}
            problem={
              heightBad
                ? strings.goals.firstRun.heightRange(...heightRange(units.height, RANGES.heightCm))
                : undefined
            }
            onChange={(heightCm) => setDraft((d) => ({ ...d, heightCm }))}
          />
          <div>
            <Select
              label={t.profile.timeZone}
              value={draft.timeZone}
              onChange={(timeZone) => setDraft((d) => ({ ...d, timeZone }))}
              options={[
                { value: phoneZone, label: t.profile.phoneZone(phoneZone) },
                ...zones.filter((z) => z !== phoneZone).map((z) => ({ value: z, label: z })),
              ]}
            />
            <p className="mt-1 text-footnote text-ink-secondary">{t.profile.timeZoneHint}</p>
          </div>
        </div>
      </Card>
      {changed ? <Notice>{t.profile.changesTarget}</Notice> : null}
      <SaveBar status={status} offline={offline} disabled={!changed && status !== "saving"} />
    </form>
  );
}

// Units (feature spec §13.2)

export type UnitSettings = TodayUnits & {
  weekStart: "sunday" | "monday";
  dates: "dayMonth" | "monthDay";
  /**
   * The three Phase 2 adds (feature spec §18.3). Drawn only when given: the
   * mock gives them (T2.10), and the page does once Check-in is connected.
   */
  tape?: "in" | "cm";
  temperature?: "f" | "c";
  glucose?: "mgdl" | "mmoll";
};

export function UnitsScreen({
  units,
  status,
  offline,
  onSave,
}: {
  units: UnitSettings;
  status: SaveStatus;
  offline: boolean;
  onSave: (units: UnitSettings) => void;
}) {
  const [draft, setDraft] = useState(units);
  const u = t.units;
  const row = <K extends keyof UnitSettings>(
    key: K,
    label: string,
    names: Record<string, string>,
  ) => (
    <Select
      label={label}
      value={draft[key] ?? ""}
      onChange={(value) => setDraft((d) => ({ ...d, [key]: value }))}
      options={Object.entries(names).map(([value, name]) => ({ value, label: name }))}
    />
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(draft);
      }}
      className="flex flex-col gap-3"
    >
      <Card>
        <div className="flex flex-col gap-4">
          {row("weight", u.weight, u.weights)}
          {row("height", u.height, u.heights)}
          {row("water", u.water, u.waters)}
          {row("energy", u.energy, u.energies)}
          {draft.tape ? row("tape", u.tape, u.tapes) : null}
          {draft.temperature ? row("temperature", u.temperature, u.temperatures) : null}
          {draft.glucose ? row("glucose", u.glucose, u.glucoses) : null}
          {row("weekStart", u.weekStart, u.weekStarts)}
          {row("dates", u.dates, u.dateStyles)}
        </div>
        <p className="mt-3 text-footnote text-ink-secondary">{u.hint}</p>
        <p className="mt-1 text-footnote text-ink-secondary">{u.foodHint}</p>
      </Card>
      <SaveBar status={status} offline={offline} />
    </form>
  );
}

// Food and training (T3.12, feature spec §39)

export type FoodAndTraining = { tab: TabChoice; food: boolean };

/**
 * Whether the member tracks food, and what the tab bar's second place is:
 * Training, or Foods. The owner decided at the design gate that each member
 * chooses, Training unless they do, and that a member may turn food off; with
 * it off, Foods cannot be chosen. The other place is a row under More.
 * `food` is drawn only when given: the switch waits for its mock's approval.
 */
export function FoodAndTrainingScreen({
  tab,
  food,
  status,
  offline,
  onSave,
}: {
  tab: TabChoice;
  food?: boolean;
  status: SaveStatus;
  offline: boolean;
  onSave: (choice: FoodAndTraining) => void;
}) {
  const [draft, setDraft] = useState<FoodAndTraining>({ tab, food: food ?? true });
  const f = t.foodAndTraining;
  const shownTab = draft.food ? draft.tab : "training";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ tab: shownTab, food: draft.food });
      }}
      className="flex flex-col gap-3"
    >
      {food !== undefined ? (
        <Card>
          <Switch
            label={f.food}
            checked={draft.food}
            onChange={(on) => setDraft((d) => ({ ...d, food: on }))}
          />
          <p className="mt-1 text-footnote text-ink-secondary">{f.foodDetail}</p>
        </Card>
      ) : null}
      <Card>
        <ChoiceList
          label={f.legend}
          value={shownTab}
          onChange={(value) => setDraft((d) => ({ ...d, tab: value }))}
          options={(["training", "foods"] as const).map((value) => ({
            value,
            label: f.choices[value].label,
            detail: f.choices[value].detail,
            disabled: value === "foods" && !draft.food ? f.foodsOff : undefined,
          }))}
        />
        <p className="mt-3 text-footnote text-ink-secondary">{f.hint}</p>
      </Card>
      <SaveBar status={status} offline={offline} />
    </form>
  );
}

// Meal types (feature spec §13.3)

export type MealTypeSetting = {
  id: string;
  name: string;
  time: LocalTime | null;
  hidden: boolean;
  builtIn: boolean;
  /** Entries logged to it, for the delete question. */
  entries: number;
};

/** At most 12 meal types, the four built-in ones included (feature spec §1.6). */
export const MEAL_TYPES_MAX = 12;

export function MealTypesScreen({
  types,
  deleting,
  status,
  offline,
  onDelete,
  onCloseDelete,
  onConfirmDelete,
  onSave,
}: {
  types: MealTypeSetting[];
  /** The meal type whose delete question is open. */
  deleting: string | null;
  status: SaveStatus;
  offline: boolean;
  onDelete: (id: string) => void;
  onCloseDelete: () => void;
  onConfirmDelete: (
    id: string,
    then: { kind: "move"; to: string } | { kind: "delete" } | { kind: "hide" },
  ) => void;
  onSave: (types: MealTypeSetting[]) => void;
}) {
  const m = t.mealTypes;
  const [list, setList] = useState(types);
  const [name, setName] = useState("");
  const [time, setTime] = useState("");
  const found = list.find((x) => x.id === deleting);
  // The count is the page's, read once the question is asked: newer than the list's first copy.
  const target = found
    ? { ...found, entries: types.find((x) => x.id === found.id)?.entries ?? found.entries }
    : undefined;
  const [moveTo, setMoveTo] = useState(list.find((x) => x.id !== deleting)?.id ?? "");
  const update = (id: string, next: Partial<MealTypeSetting>) =>
    setList((l) => l.map((x) => (x.id === id ? { ...x, ...next } : x)));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(list);
      }}
      className="flex flex-col gap-3"
    >
      <p className="px-1 text-subhead text-ink-secondary">{m.intro}</p>
      <Card flush>
        <ul className="[&>li+li]:border-t [&>li+li]:border-rule [&>li]:mx-4">
          {list.map((type, index) => (
            <li key={type.id} className="py-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  {type.builtIn ? (
                    <>
                      <p className="flex min-h-touch items-center text-body font-semibold">
                        {type.name}
                      </p>
                      <p className="text-footnote text-ink-secondary">{m.builtIn}</p>
                    </>
                  ) : (
                    <TextField
                      label={m.name}
                      value={type.name}
                      onChange={(v) => update(type.id, { name: v })}
                    />
                  )}
                </div>
                <RowTools
                  index={index}
                  count={list.length}
                  name={type.name}
                  labels={{ up: m.moveUp, down: m.moveDown, delete: m.delete }}
                  onMove={(by) => setList((l) => move(l, index, by))}
                  onDelete={type.builtIn ? undefined : () => onDelete(type.id)}
                />
              </div>
              <div className="mt-2 grid grid-cols-2 items-end gap-3">
                <div>
                  <label
                    htmlFor={`time-${type.id}`}
                    className="mb-1 block text-footnote font-semibold"
                  >
                    {m.time}
                  </label>
                  <input
                    id={`time-${type.id}`}
                    type="time"
                    value={type.time ?? ""}
                    aria-describedby="meal-time-hint"
                    onChange={(e) =>
                      update(type.id, { time: (e.target.value || null) as LocalTime | null })
                    }
                    className={FIELD}
                  />
                </div>
                <Switch
                  label={m.hidden}
                  checked={type.hidden}
                  onChange={(hidden) => update(type.id, { hidden })}
                />
              </div>
            </li>
          ))}
        </ul>
        <p id="meal-time-hint" className="px-4 pb-4 text-footnote text-ink-secondary">
          {m.timeHint}
        </p>
      </Card>

      <Card>
        <h2 className="mb-3 text-body font-bold">{m.add}</h2>
        {list.length >= MEAL_TYPES_MAX ? (
          <p className="text-subhead text-ink-secondary">{m.tooMany}</p>
        ) : (
          <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-end gap-3">
            <TextField label={m.newName} value={name} onChange={setName} />
            <div>
              <label htmlFor="new-meal-time" className="mb-1 block text-subhead font-semibold">
                {m.newTime}
              </label>
              <input
                id="new-meal-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={FIELD}
              />
            </div>
            <Button
              variant="secondary"
              className="col-span-2"
              disabled={name.trim() === ""}
              onClick={() => {
                setList((l) => [
                  ...l,
                  {
                    id: `new-${l.length}`,
                    name: name.trim(),
                    time: (time || null) as LocalTime | null,
                    hidden: false,
                    builtIn: false,
                    entries: 0,
                  },
                ]);
                setName("");
                setTime("");
              }}
            >
              {m.create}
            </Button>
          </div>
        )}
      </Card>

      <SaveBar status={status} offline={offline} />

      {target ? (
        <Sheet open onClose={onCloseDelete} title={m.deleteTitle(target.name)}>
          <div className="flex flex-col gap-3 px-4">
            {target.entries === 0 ? (
              <>
                <p className="text-subhead">{m.deleteEmpty}</p>
                <Button
                  variant="danger"
                  full
                  onClick={() => onConfirmDelete(target.id, { kind: "delete" })}
                >
                  {m.confirm}
                </Button>
              </>
            ) : (
              <>
                <p className="text-subhead">{m.entries(target.entries)}</p>
                <Button full onClick={() => onConfirmDelete(target.id, { kind: "hide" })}>
                  {m.hideInstead}
                </Button>
                <p className="-mt-1 text-center text-footnote text-ink-secondary">{m.hideHint}</p>
                <Select
                  label={m.moveTo}
                  value={moveTo}
                  onChange={setMoveTo}
                  options={list
                    .filter((x) => x.id !== target.id)
                    .map((x) => ({ value: x.id, label: x.name }))}
                />
                <Button
                  variant="secondary"
                  full
                  onClick={() => onConfirmDelete(target.id, { kind: "move", to: moveTo })}
                >
                  {m.moveAndDelete}
                </Button>
                <Button
                  variant="danger"
                  full
                  onClick={() => onConfirmDelete(target.id, { kind: "delete" })}
                >
                  {m.deleteAll}
                </Button>
                <p className="-mt-1 text-center text-footnote text-ink-secondary">
                  {m.deleteAllHint}
                </p>
              </>
            )}
            <Button variant="plain" full onClick={onCloseDelete}>
              {m.keep}
            </Button>
          </div>
        </Sheet>
      ) : null}
    </form>
  );
}

// Nutrients (feature spec §13.4)

const GROUPS: NutrientSetting["group"][] = ["fat", "carb", "mineral", "vitamin", "other", "custom"];
/** At most 20 of the member's own nutrients (feature spec §1.6). */
export const CUSTOM_NUTRIENTS_MAX = 20;

function usualDirection(setting: NutrientSetting) {
  return NUTRIENTS.find((n) => n.key === setting.key)?.direction;
}

export function NutrientSettingsScreen({
  nutrients,
  shown,
  deleting,
  status,
  offline,
  onDelete,
  onCloseDelete,
  onConfirmDelete,
  onSave,
}: {
  nutrients: NutrientSetting[];
  shown: string[];
  deleting: string | null;
  status: SaveStatus;
  offline: boolean;
  onDelete: (key: string) => void;
  onCloseDelete: () => void;
  onConfirmDelete: (key: string) => void;
  onSave: (nutrients: NutrientSetting[], shown: string[]) => void;
}) {
  const n = t.nutrients;
  const [list, setList] = useState(nutrients);
  const [onToday, setOnToday] = useState(shown);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<"g" | "mg" | "ug">("mg");
  const [tried, setTried] = useState(false);
  const customs = list.filter((x) => x.group === "custom");
  const target = list.find((x) => x.key === deleting);
  const group = (
    title: string,
    items: NutrientSetting[],
    render: (s: NutrientSetting) => ReactNode,
  ) =>
    items.length === 0 ? null : (
      <div key={title}>
        <h3 className="pt-3 text-footnote font-semibold text-ink-secondary">{title}</h3>
        <ul className="[&>li+li]:border-t [&>li+li]:border-rule">
          {items.map((s) => (
            <li key={s.key}>{render(s)}</li>
          ))}
        </ul>
      </div>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(list, onToday);
      }}
      className="flex flex-col gap-3"
    >
      <Card>
        <h2 className="text-body font-bold">{n.shownTitle}</h2>
        <p className="text-footnote text-ink-secondary">{n.shownHint}</p>
        {GROUPS.map((g) =>
          group(
            strings.today.nutrients.groups[g],
            list.filter((s) => s.group === g),
            (s) => (
              <Switch
                label={nutrientName(s)}
                checked={onToday.includes(s.key)}
                onChange={(on) =>
                  setOnToday((keys) => (on ? [...keys, s.key] : keys.filter((k) => k !== s.key)))
                }
              />
            ),
          ),
        )}
      </Card>

      <Card>
        <h2 className="text-body font-bold">{n.directionsTitle}</h2>
        <ul className="mt-1 text-footnote text-ink-secondary">
          {(["minimum", "maximum", "target"] as const).map((d) => (
            <li key={d}>
              <span className="font-semibold">{n.directions[d]}</span> {n.directionHints[d]}
            </li>
          ))}
        </ul>
        {(["energy", "macro", ...GROUPS] as NutrientSetting["group"][]).map((g) =>
          group(
            strings.today.nutrients.groups[g],
            list.filter((s) => s.group === g),
            (s) => {
              const usual = usualDirection(s);
              return (
                <div className="flex items-end gap-2 py-2">
                  <Select
                    className="min-w-0 flex-1"
                    label={nutrientName(s)}
                    value={s.direction}
                    onChange={(d) =>
                      setList((l) =>
                        l.map((x) =>
                          x.key === s.key ? { ...x, direction: d as typeof s.direction } : x,
                        ),
                      )
                    }
                    options={(["minimum", "maximum", "target"] as const).map((d) => ({
                      value: d,
                      label: n.directions[d],
                    }))}
                  />
                  {usual && usual !== s.direction ? (
                    <Button
                      variant="plain"
                      onClick={() =>
                        setList((l) =>
                          l.map((x) => (x.key === s.key ? { ...x, direction: usual } : x)),
                        )
                      }
                    >
                      {n.usual}
                    </Button>
                  ) : null}
                </div>
              );
            },
          ),
        )}
      </Card>

      <Card>
        <h2 className="text-body font-bold">{n.customTitle}</h2>
        <p className="mb-2 text-footnote text-ink-secondary">{n.customHint}</p>
        <ul className="[&>li+li]:border-t [&>li+li]:border-rule">
          {customs.map((c) => (
            <li key={c.key} className="flex min-h-touch items-center gap-3">
              <span className="min-w-0 flex-1 text-body">{nutrientName(c)}</span>
              <span className="text-footnote text-ink-secondary">{strings.units[c.unit]}</span>
              <button
                type="button"
                onClick={() => onDelete(c.key)}
                aria-label={n.deleteCustom(nutrientName(c))}
                className={`${iconButton} text-danger`}
              >
                <Trash2 aria-hidden="true" size={20} />
              </button>
            </li>
          ))}
        </ul>
        {customs.length >= CUSTOM_NUTRIENTS_MAX ? (
          <p className="mt-2 text-subhead text-ink-secondary">{n.tooMany}</p>
        ) : (
          <div className="mt-3 grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-end gap-3">
            <TextField
              label={n.customName}
              value={name}
              onChange={setName}
              problem={tried && name.trim() === "" ? n.nameRequired : undefined}
            />
            <Select
              label={n.customUnit}
              value={unit}
              onChange={(u) => setUnit(u as typeof unit)}
              options={(["g", "mg", "ug"] as const).map((u) => ({
                value: u,
                label: strings.units[u],
              }))}
            />
            <Button
              variant="secondary"
              className="col-span-2"
              onClick={() => {
                setTried(true);
                if (name.trim() === "") return;
                setList((l) => [
                  ...l,
                  {
                    key: `custom:new-${l.length}`,
                    name: name.trim(),
                    unit,
                    direction: "minimum",
                    group: "custom",
                  },
                ]);
                setName("");
                setTried(false);
              }}
            >
              {n.addCustom}
            </Button>
          </div>
        )}
      </Card>

      <SaveBar status={status} offline={offline} />

      {target ? (
        <Sheet open onClose={onCloseDelete} title={n.deleteTitle(nutrientName(target))}>
          <div className="flex flex-col gap-3 px-4">
            <p className="text-subhead">{n.deleteBody}</p>
            <Button variant="danger" full onClick={() => onConfirmDelete(target.key)}>
              {n.confirm}
            </Button>
            <Button variant="secondary" full onClick={onCloseDelete}>
              {n.keep}
            </Button>
          </div>
        </Sheet>
      ) : null}
    </form>
  );
}

// Water containers (feature spec §13.5)

/** At most 20 water containers (feature spec §1.6). */
export const CONTAINERS_MAX = 20;

export function ContainersScreen({
  containers,
  unit,
  status,
  offline,
  onSave,
}: {
  containers: WaterContainer[];
  unit: TodayUnits["water"];
  status: SaveStatus;
  offline: boolean;
  onSave: (containers: WaterContainer[]) => void;
}) {
  const c = t.containers;
  const [list, setList] = useState(containers);
  const [name, setName] = useState("");
  const [size, setSize] = useState("");
  const [share, setShare] = useState("100");
  const [tried, setTried] = useState(false);
  const sizeValue = Number(size.replace(",", "."));
  const shareValue = Number(share);
  const sizeBad = !(sizeValue > 0);
  const shareBad = !within(shareValue, [1, 100]);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(list);
      }}
      className="flex flex-col gap-3"
    >
      <p className="px-1 text-subhead text-ink-secondary">{c.intro}</p>
      <Card flush>
        {list.length === 0 ? (
          <p className="p-4 text-subhead text-ink-secondary">
            {unit === "floz" ? c.none : c.noneMetric}
          </p>
        ) : (
          <ul className="[&>li+li]:border-t [&>li+li]:border-rule [&>li]:ml-4">
            {list.map((container, index) => (
              <li key={container.id} className="flex items-center gap-2 py-1 pr-1">
                <span className="min-w-0 flex-1">
                  <span className="block text-body">{container.name}</span>
                  <span className="block text-footnote text-ink-secondary">
                    {c.line(waterAmount(container.sizeMl, unit), percent(container.countsAs * 100))}
                  </span>
                </span>
                <RowTools
                  index={index}
                  count={list.length}
                  name={container.name}
                  labels={{ up: c.moveUp, down: c.moveDown, delete: c.delete }}
                  onMove={(by) => setList((l) => move(l, index, by))}
                  onDelete={() => setList((l) => l.filter((x) => x.id !== container.id))}
                />
              </li>
            ))}
          </ul>
        )}
        {list.length > 0 ? (
          <p className="px-4 pb-3 text-footnote text-ink-secondary">{c.deleteHint}</p>
        ) : null}
      </Card>

      <Card>
        <h2 className="mb-3 text-body font-bold">{c.add}</h2>
        {list.length >= CONTAINERS_MAX ? (
          <p className="text-subhead text-ink-secondary">{c.tooMany}</p>
        ) : (
          <div className="flex flex-col gap-3">
            <TextField
              label={c.name}
              value={name}
              onChange={setName}
              problem={tried && name.trim() === "" ? c.nameRequired : undefined}
            />
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label={c.size(strings.units[unit])}
                inputMode="decimal"
                value={size}
                onChange={setSize}
                problem={tried && sizeBad ? c.sizeRange : undefined}
              />
              <TextField
                label={c.countsAs}
                inputMode="numeric"
                value={share}
                onChange={setShare}
                problem={tried && shareBad ? c.shareRange : undefined}
              />
            </div>
            <p className="-mt-1 text-footnote text-ink-secondary">{c.countsAsHint}</p>
            <Button
              variant="secondary"
              onClick={() => {
                setTried(true);
                if (name.trim() === "" || sizeBad || shareBad) return;
                setList((l) => [
                  ...l,
                  {
                    id: `new-${l.length}`,
                    name: name.trim(),
                    sizeMl: convert(sizeValue, unit, "ml"),
                    countsAs: shareValue / 100,
                  },
                ]);
                setName("");
                setSize("");
                setShare("100");
                setTried(false);
              }}
            >
              {c.create}
            </Button>
          </div>
        )}
      </Card>

      <SaveBar status={status} offline={offline} />
    </form>
  );
}
