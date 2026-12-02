import type { LocalDate } from "@fitnessflare/schema";
import { type FormEvent, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { FIELD, FieldProblem } from "../../ui/Field";
import { Notice } from "../../ui/Notice";
import { Segmented } from "../../ui/Segmented";
import { Select } from "../../ui/Select";
import { energyAmount } from "../today/format";
import type { ActivityLevel, TodayUnits } from "../today/types";
import { HeightInput, heightRange, WeightInput, weightRange } from "./BodyFields";
import { missingWords } from "./GoalsScreen";
import { ageOn, RANGES, within } from "./goals";
import type { Missing, Sex } from "./types";

const t = strings.goals.firstRun;

export type FirstRunValues = {
  birthDate: LocalDate | null;
  sex: Sex | null;
  heightCm: number | null;
  weightKg: number | null;
  activity: ActivityLevel;
};

const LEVELS: ActivityLevel[] = ["sitting", "light", "active", "very", "extreme"];

/**
 * The first-run profile (feature spec §12): offered once after signing up,
 * with Not now. Every field may be left out. Save shows the target it comes
 * to, and the way to how it is worked out, then Today.
 */
export function FirstRunScreen({
  initial,
  today,
  units,
  status,
  showProblems = false,
  result,
  links,
  onSave,
  onHow,
}: {
  initial: FirstRunValues;
  /** The phone's today: a birth date cannot be after it, and it decides under 18. */
  today: LocalDate;
  units: TodayUnits;
  status: "ready" | "saving" | "failed";
  showProblems?: boolean;
  /** After Save: the target it comes to, or what is still missing. */
  result: { target: number | null; missing: Missing[] } | null;
  links: { today: Target };
  onSave: (values: FirstRunValues) => void;
  onHow: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [tried, setTried] = useState(showProblems);
  const set = (next: Partial<FirstRunValues>) => setValues((v) => ({ ...v, ...next }));
  const birthBad = values.birthDate !== null && values.birthDate > today;
  const heightBad = values.heightCm !== null && !within(values.heightCm, RANGES.heightCm);
  const weightBad = values.weightKg !== null && !within(values.weightKg, RANGES.weightKg);
  const under18 = values.birthDate !== null && !birthBad && ageOn(values.birthDate, today) < 18;

  if (result) {
    return (
      <>
        <Card>
          <h2 className="text-subhead font-semibold text-ink-secondary">{t.result}</h2>
          {result.target === null ? (
            <p className="mt-1 text-body">{t.missing(missingWords(result.missing))}</p>
          ) : (
            <>
              <p className="mt-1 text-title1 font-extrabold">
                {t.resultIs(energyAmount(result.target, units.energy))}
              </p>
              <Button variant="plain" className="-ml-4 mt-1" onClick={onHow}>
                {t.how}
              </Button>
            </>
          )}
        </Card>
        <AppLink link={links.today} className={`${BUTTON_BASE} ${BUTTON_VARIANTS.primary} w-full`}>
          {t.toToday}
        </AppLink>
      </>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (birthBad || heightBad || weightBad) return;
    onSave(values);
  };
  const sexValue = values.sex ?? "none";

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {status === "failed" ? <Notice problem>{t.failed}</Notice> : null}
      <Card>
        <div className="flex flex-col gap-4">
          <div>
            <label htmlFor="first-birth" className="mb-1 block text-subhead font-semibold">
              {t.birthDate}
            </label>
            <input
              id="first-birth"
              type="date"
              max={today}
              value={values.birthDate ?? ""}
              aria-invalid={tried && birthBad ? true : undefined}
              onChange={(event) =>
                set({ birthDate: (event.target.value || null) as LocalDate | null })
              }
              className={FIELD}
            />
            {tried && birthBad ? <FieldProblem>{t.futureBirth}</FieldProblem> : null}
          </div>
          {under18 ? <Notice>{strings.goals.calc.under18}</Notice> : null}
          <div>
            <p id="first-sex" className="mb-1 text-subhead font-semibold">
              {t.sex}
            </p>
            <Segmented
              label={t.sex}
              value={sexValue}
              options={(["female", "male", "none"] as const).map((s) => ({
                value: s,
                label: t.sexes[s],
              }))}
              onChange={(s) => set({ sex: s === "none" ? null : s })}
            />
            <p className="mt-1 text-footnote text-ink-secondary">{t.sexHint}</p>
          </div>
          <HeightInput
            label={t.height}
            unit={units.height}
            cm={values.heightCm}
            problem={
              tried && heightBad
                ? t.heightRange(...heightRange(units.height, RANGES.heightCm))
                : undefined
            }
            onChange={(heightCm) => set({ heightCm })}
          />
          <WeightInput
            label={t.weight}
            unit={units.weight}
            kg={values.weightKg}
            hint={t.weightHint}
            problem={
              tried && weightBad
                ? t.weightRange(...weightRange(units.weight, RANGES.weightKg))
                : undefined
            }
            onChange={(weightKg) => set({ weightKg })}
          />
          <Select
            label={t.activity}
            value={values.activity}
            onChange={(activity) => set({ activity: activity as ActivityLevel })}
            options={LEVELS.map((level) => ({
              value: level,
              label: strings.today.breakdown.levels[level],
            }))}
          />
        </div>
      </Card>
      <Button type="submit" full busy={status === "saving" ? t.saving : false}>
        {t.save}
      </Button>
      <AppLink link={links.today} className={`${BUTTON_BASE} ${BUTTON_VARIANTS.plain} w-full`}>
        {t.notNow}
      </AppLink>
    </form>
  );
}
