import {
  CameraOff,
  Flashlight,
  FlashlightOff,
  LoaderCircle,
  Plus,
  ScanBarcode,
  Search,
} from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { strings } from "../../strings";
import { AppLink, type Target } from "../../ui/AppLink";
import { BUTTON_BASE, BUTTON_VARIANTS, Button } from "../../ui/Button";
import { Card, Rows } from "../../ui/Card";
import { TextField } from "../../ui/Field";
import type { EnergyUnit } from "../today/types";
import { ChoiceRow } from "./ChoiceRow";
import { formatBarcode, isFoodBarcode } from "./logging";
import type { Choice, FoodChoice } from "./types";

const t = strings.log.scan;

/** Where scanning stands (feature spec §6). One match opens the log sheet over "scanning". */
export type ScanState = "asking" | "scanning" | "looking" | "several" | "notFound" | "refused";

/** The camera's view: the picture fills it, with a frame to aim at. The mock draws it empty. */
function Viewfinder({
  state,
  code,
  light,
  picture,
  onLight,
}: {
  state: "asking" | "scanning" | "looking";
  code: string | null;
  light: boolean | null;
  picture?: ReactNode;
  onLight: () => void;
}) {
  return (
    <section
      aria-label={t.camera}
      className="relative h-[300px] overflow-hidden rounded-md border border-rule bg-camera text-on-camera"
    >
      {picture}
      {state !== "asking" ? (
        <div
          aria-hidden="true"
          className="absolute inset-x-10 top-1/2 h-28 -translate-y-1/2 rounded-md border-2 border-on-camera"
        />
      ) : null}
      {light !== null && state !== "asking" ? (
        <button
          type="button"
          onClick={onLight}
          aria-pressed={light}
          aria-label={light ? t.lightOff : t.light}
          className="absolute top-2 right-2 grid min-h-touch min-w-touch place-items-center rounded-pill"
        >
          {light ? (
            <Flashlight aria-hidden="true" size={24} />
          ) : (
            <FlashlightOff aria-hidden="true" size={24} />
          )}
        </button>
      ) : null}
      <p
        role="status"
        className="absolute inset-x-4 bottom-4 flex items-center justify-center gap-2 text-center text-subhead font-semibold"
      >
        {state === "looking" ? (
          <LoaderCircle aria-hidden="true" size={18} className="flex-none animate-spin" />
        ) : null}
        <span>
          {state === "asking"
            ? t.asking
            : state === "looking"
              ? t.looking(formatBarcode(code ?? ""))
              : t.point}
        </span>
      </p>
    </section>
  );
}

/**
 * Scanning a barcode (feature spec §6): the camera with a frame, the light
 * where the browser allows it, and "Type the number" under it, which always
 * works. A number is looked up in the member's foods, the household's, then
 * Open Food Facts; one match opens the log sheet, several are listed, none
 * offers the ways on. The sheets over it are the page's to draw.
 */
export function ScanScreen({
  state,
  code,
  several,
  light,
  offline,
  unit,
  links,
  sheets,
  picture,
  onLight,
  onLookUp,
  onScanAgain,
  onPick,
}: {
  state: ScanState;
  /** The barcode read or typed, as digits. */
  code: string | null;
  /** The member's and the household's foods with this barcode, when there are several. */
  several: Choice[];
  /** Whether the light is on; null where the browser cannot turn it on. */
  light: boolean | null;
  offline: boolean;
  unit: EnergyUnit;
  links: { searchByName: Target; newFood: (code: string) => Target; meal: (id: string) => Target };
  /** The log sheet or Other sources, over the screen. */
  sheets?: ReactNode;
  /** The camera's live picture, under the frame (T1.17); the mock has none. */
  picture?: ReactNode;
  onLight: () => void;
  onLookUp: (digits: string) => void;
  onScanAgain: () => void;
  onPick: (choice: FoodChoice) => void;
}) {
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | undefined>();
  const printed = formatBarcode(code ?? "");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const digits = typed.replace(/\D/g, "");
    if (!isFoodBarcode(digits)) {
      setProblem(t.badNumber);
      return;
    }
    setProblem(undefined);
    onLookUp(digits);
  };

  return (
    <>
      {offline ? <p className="px-1 text-subhead text-ink-secondary">{t.offline}</p> : null}

      {state === "refused" ? (
        <Card>
          <div role="alert" className="flex items-start gap-3">
            <CameraOff aria-hidden="true" size={24} className="mt-0.5 flex-none text-warn" />
            <div>
              <h2 className="text-body font-bold">{t.refused}</h2>
              <p className="mt-1 text-subhead text-ink-secondary">{t.refusedHow}</p>
            </div>
          </div>
        </Card>
      ) : state === "notFound" ? (
        <Card>
          <h2 className="text-body font-bold">{t.notFound(printed)}</h2>
          <div className="mt-3 flex flex-col gap-2">
            <Button full icon={<ScanBarcode aria-hidden="true" size={20} />} onClick={onScanAgain}>
              {t.scanAgain}
            </Button>
            <AppLink
              link={links.searchByName}
              className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} w-full`}
            >
              <Search aria-hidden="true" size={20} />
              {t.searchByName}
            </AppLink>
            <AppLink
              link={links.newFood(code ?? "")}
              className={`${BUTTON_BASE} ${BUTTON_VARIANTS.secondary} w-full`}
            >
              <Plus aria-hidden="true" size={20} />
              {strings.log.newFood}
            </AppLink>
          </div>
        </Card>
      ) : state === "several" ? (
        <section aria-labelledby="scan-several" className="flex flex-col gap-2">
          <h2 id="scan-several" className="px-1 text-body font-bold">
            {t.several(printed)}
          </h2>
          <p className="px-1 text-subhead text-ink-secondary">{t.severalHint}</p>
          <Card flush>
            <Rows>
              {several.map((choice) => (
                <li key={choice.id}>
                  <ChoiceRow
                    choice={choice}
                    unit={unit}
                    onPick={(c) => {
                      if (c.kind === "food") onPick(c);
                    }}
                    mealLink={links.meal}
                  />
                </li>
              ))}
            </Rows>
          </Card>
          <Button variant="plain" full onClick={onScanAgain}>
            {t.scanAgain}
          </Button>
        </section>
      ) : (
        <Viewfinder state={state} code={code} light={light} picture={picture} onLight={onLight} />
      )}

      <Card>
        <form onSubmit={submit} noValidate className="flex flex-col gap-3">
          <TextField
            label={t.typeNumber}
            hint={t.typeHint}
            inputMode="numeric"
            autoComplete="off"
            value={typed}
            onChange={setTyped}
            problem={problem}
          />
          <Button type="submit" variant="secondary" full>
            {t.lookUp}
          </Button>
        </form>
      </Card>

      {sheets}
    </>
  );
}
