import { daysBetween, type LocalDate } from "@fitnessflare/schema";
import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { Button } from "../../ui/Button";
import { ChoiceList } from "../../ui/ChoiceList";
import { Sheet } from "../../ui/Sheet";
import { heightText, weightText } from "../today/BreakdownSheet";
import { tapeText } from "./format";
import type { CheckInUnits, EstimateInputs, EstimateMethod, EstimateResults } from "./types";

const t = strings.checkIn.estimate;

/** What each method uses (§22.3). Hips only for a female member. */
type Input = "height" | "weight" | "neck" | "waist" | "hips";

function needs(method: EstimateMethod, sex: EstimateInputs["sex"]): Input[] {
  if (method === "bmi") return ["height", "weight"];
  return sex === "female" ? ["height", "neck", "waist", "hips"] : ["height", "neck", "waist"];
}

/** A measurement or weight more than this many days before the day gets its line (Default). */
const OLD_AFTER_DAYS = 30;

/**
 * Estimating body fat (feature spec §22.3): the method, what goes in with
 * the day each value is from, what is missing and how to add it, and the
 * result with its caution. "Use" fills the body fat field; it is saved with
 * the measurements sheet. Not offered under 18 (§18.5).
 */
export function EstimateSheet({
  date,
  today,
  units,
  inputs,
  results,
  under18,
  method: startMethod = "tape",
  profile,
  onAdd,
  onUse,
  onClose,
}: {
  date: LocalDate;
  today: LocalDate;
  units: CheckInUnits;
  inputs: EstimateInputs;
  /** Each method's figure, worked out by the shared package, or null when something is missing. */
  results: EstimateResults;
  under18: boolean;
  method?: EstimateMethod;
  /** The profile, where height and sex are set. */
  profile: Target;
  /** Back to the measurements sheet, to add what is missing. */
  onAdd: () => void;
  onUse: (value: number, method: EstimateMethod) => void;
  onClose: () => void;
}) {
  const [method, setMethod] = useState<EstimateMethod>(startMethod);

  if (under18) {
    return (
      <Sheet open onClose={onClose} title={t.title}>
        <p className="px-4 text-subhead">{t.under18}</p>
      </Sheet>
    );
  }
  if (inputs.sex === "unsaid") {
    return (
      <Sheet open onClose={onClose} title={t.title}>
        <div className="flex flex-col gap-3 px-4">
          <p className="text-subhead">{t.noSex}</p>
          <AppLink
            link={profile}
            className="transition-ff inline-flex min-h-touch items-center font-semibold no-underline"
          >
            {t.profile}
          </AppLink>
        </div>
      </Sheet>
    );
  }

  const day = (d: LocalDate) => strings.today.shortDay(d);
  const rows: { key: Input; name: string; value: string | null; old: LocalDate | null }[] = [
    {
      key: "height",
      name: t.height,
      value: inputs.heightCm === null ? null : heightText(inputs.heightCm, units.height),
      old: null,
    },
    {
      key: "weight",
      name: t.weight,
      value: inputs.weight
        ? t.from(weightText(inputs.weight.kg, units.weight), day(inputs.weight.date))
        : null,
      old: inputs.weight?.date ?? null,
    },
    ...(["neck", "waist", "hips"] as const).map((key) => {
      const reading = inputs[key];
      return {
        key,
        name: t[key],
        value: reading ? t.from(tapeText(reading.cm, units.tape), day(reading.date)) : null,
        old: reading?.date ?? null,
      };
    }),
  ];
  const used = needs(method, inputs.sex);
  const shown = rows.filter((row) => used.includes(row.key));
  const missing = shown.filter((row) => row.value === null);
  const old = shown.filter(
    (row) => row.old !== null && daysBetween(row.old, date) > OLD_AFTER_DAYS,
  );
  const result = missing.length === 0 ? results[method] : null;

  return (
    <Sheet open onClose={onClose} title={t.title}>
      <div className="flex flex-col gap-4 px-4">
        <ChoiceList
          label={t.method}
          value={method}
          options={(["tape", "bmi"] as const).map((m) => ({ value: m, label: t.methods[m] }))}
          onChange={setMethod}
        />
        <section aria-labelledby="estimate-inputs">
          <h3 id="estimate-inputs" className="text-subhead font-semibold">
            {t.inputs}
          </h3>
          <dl className="mt-1 divide-y divide-rule">
            <div className="flex min-h-touch items-center justify-between gap-3">
              <dt>{t.sex}</dt>
              <dd className="text-ink-secondary">{inputs.sex === "female" ? t.female : t.male}</dd>
            </div>
            {method === "bmi" ? (
              <div className="flex min-h-touch items-center justify-between gap-3">
                <dt>{t.age}</dt>
                <dd className="text-ink-secondary">{t.ageValue(inputs.age)}</dd>
              </div>
            ) : null}
            {shown.map((row) => (
              <div key={row.key} className="flex min-h-touch items-center justify-between gap-3">
                <dt>{row.name}</dt>
                <dd className={row.value ? "text-ink-secondary" : "font-semibold"}>
                  {row.value ?? t.missing(row.name)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
        {missing.length > 0 ? (
          <div className="flex flex-col gap-1">
            {missing.map((row) =>
              row.key === "height" ? (
                <AppLink
                  key={row.key}
                  link={profile}
                  className="transition-ff inline-flex min-h-touch items-center font-semibold no-underline"
                >
                  {t.profile}
                </AppLink>
              ) : (
                <Button key={row.key} variant="secondary" onClick={onAdd}>
                  {t.addIt(row.name)}
                </Button>
              ),
            )}
          </div>
        ) : null}
        {old.map((row) => (
          <p key={row.key} className="flex items-start gap-2 text-footnote">
            <TriangleAlert aria-hidden="true" size={16} className="mt-0.5 flex-none text-warn" />
            <span>{t.old(row.name, strings.formatDay(row.old ?? date))}</span>
          </p>
        ))}
        {result !== null ? (
          <section aria-labelledby="estimate-result" className="rounded-sm bg-surface-sunk p-4">
            <h3 id="estimate-result" className="text-subhead font-semibold">
              {t.result}
            </h3>
            <p className="mt-1 text-title2 font-bold">
              {strings.checkIn.percentValue(result.toFixed(1))}
            </p>
            <p className="mt-1 text-footnote text-ink-secondary">{t.caution}</p>
          </section>
        ) : null}
        <Button
          full
          disabled={result === null}
          onClick={() => result !== null && onUse(result, method)}
        >
          {date === today ? t.useToday : t.use}
        </Button>
      </div>
    </Sheet>
  );
}
