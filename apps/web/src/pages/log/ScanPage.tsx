import {
  DEFAULT_SETTINGS,
  type Food,
  type LocalDate,
  type MeResponse,
  type ProviderFood,
} from "@fitnessflare/schema";
import { useCallback, useEffect, useRef, useState } from "react";
import { libraryByBarcode, providerByBarcode } from "../../api/log";
import { useSettings } from "../../api/today";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { useToday } from "../today/useToday";
import { type Camera, openCamera } from "./camera";
import { foodChoice, providerChoice } from "./fromLibrary";
import { LogSheet } from "./LogSheet";
import { formatBarcode, upcEToA } from "./logging";
import { OtherSourcesSheet } from "./OtherSourcesSheet";
import { ScanScreen, type ScanState } from "./ScanScreen";
import { digitsOf, makeReader, type Reader } from "./scanner";
import type { Choice, FoodChoice, SourceAnswer } from "./types";
import { useLogSheet, useLogTarget } from "./useLogSheet";

/** How often a frame is read while scanning, in milliseconds. */
const READ_EVERY_MS = 200;

/** What a barcode was found as: the digits looked up, and the library's foods with them. */
type Found = { code: string; library: Food[] };

/**
 * Looks a barcode up (feature spec §6): the member's own foods and the
 * household's, then Open Food Facts. A typed 8-digit number that finds
 * nothing is tried again as a UPC-E, widened.
 */
async function lookUp(
  profileId: string,
  digits: string,
): Promise<
  | { kind: "library"; found: Found }
  | { kind: "provider"; found: Found; food: ProviderFood }
  | { kind: "none"; code: string }
> {
  const tries = [digits, ...(digits.length === 8 ? [upcEToA(digits)] : [])].filter(
    (d): d is string => d !== null,
  );
  for (const code of tries) {
    const { foods } = await libraryByBarcode(profileId, code);
    if (foods.length > 0) return { kind: "library", found: { code, library: foods } };
    const off = await providerByBarcode("off", code);
    const first = off.status === "ok" ? off.foods[0] : undefined;
    if (first) return { kind: "provider", found: { code, library: [] }, food: first };
  }
  return { kind: "none", code: digits };
}

/** One provider's part of Other sources. */
async function sourceAnswer(
  provider: "off" | "usda",
  code: string,
): Promise<{ answer: SourceAnswer; food: ProviderFood | null }> {
  const source = provider === "off" ? "openFoodFacts" : "usda";
  try {
    const answer = await providerByBarcode(provider, code);
    const food = answer.status === "ok" ? (answer.foods[0] ?? null) : null;
    return {
      answer: {
        source,
        answer: answer.status !== "ok" ? "failed" : food ? providerChoice(food) : "none",
      },
      food,
    };
  } catch {
    return { answer: { source, answer: "failed" }, food: null };
  }
}

function ScanContent({
  me,
  asked,
}: {
  me: MeResponse;
  asked: { date?: LocalDate; meal?: string };
}) {
  const profileId = me.member.id;
  const today = useToday();
  const online = useOnline();
  const settings = useSettings(profileId);
  const units = (settings.data?.settings ?? DEFAULT_SETTINGS).units;
  const { meals, target } = useLogTarget(profileId, today, asked);
  const logSheet = useLogSheet(profileId, today);

  const [state, setState] = useState<ScanState>("asking");
  const [code, setCode] = useState<string | null>(null);
  const [several, setSeveral] = useState<Choice[]>([]);
  const [light, setLight] = useState<boolean | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [sources, setSources] = useState<SourceAnswer[] | null>(null);
  const providerFoods = useRef(new Map<string, ProviderFood>());

  const video = useRef<HTMLVideoElement>(null);
  const camera = useRef<Camera | null>(null);
  const reader = useRef<Reader | null>(null);
  const reading = useRef(false);
  /** Bumped by each scan, so an answer for an earlier one is dropped. */
  const run = useRef(0);

  const stopReading = useCallback(() => {
    reading.current = false;
  }, []);

  const showFound = useCallback(
    async (digits: string) => {
      const mine = ++run.current;
      stopReading();
      setCode(digits);
      setState("looking");
      setSources(null);
      try {
        const answer = await lookUp(profileId, digits);
        if (mine !== run.current) return;
        if (answer.kind === "none") {
          setCode(answer.code);
          setState("notFound");
          return;
        }
        setCode(answer.found.code);
        setFound(answer.found);
        if (answer.kind === "provider") {
          const choice = providerChoice(answer.food);
          providerFoods.current.set(choice.id, answer.food);
          logSheet.open(choice, answer.food);
          setState("scanning");
        } else if (answer.found.library.length === 1) {
          logSheet.open(foodChoice(answer.found.library[0] as Food), null);
          setState("scanning");
        } else {
          setSeveral(answer.found.library.map((food) => foodChoice(food)));
          setState("several");
        }
      } catch {
        if (mine === run.current) setState("notFound");
      }
    },
    [profileId, logSheet.open, stopReading],
  );
  // The reading loop and the camera outlive a render, so they reach the latest through a ref.
  const latestFound = useRef(showFound);
  latestFound.current = showFound;

  /** Reads frames until a food's barcode is found. */
  const startReading = useCallback(() => {
    if (reading.current) return;
    reading.current = true;
    const tick = async () => {
      if (!reading.current) return;
      const frame = video.current;
      if (reader.current && frame && frame.readyState >= 2) {
        try {
          for (const barcode of await reader.current.detect(frame)) {
            const digits = digitsOf(barcode);
            if (digits && reading.current) {
              void latestFound.current(digits);
              return;
            }
          }
        } catch {
          // A frame that could not be read is skipped.
        }
      }
      window.setTimeout(() => void tick(), READ_EVERY_MS);
    };
    void tick();
  }, []);

  // The camera is asked for when the screen opens: the member pressed Scan.
  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const opened = await openCamera();
        if (gone) {
          opened.stop();
          return;
        }
        camera.current = opened;
        setLight(opened.hasLight ? false : null);
        if (video.current) {
          video.current.srcObject = opened.stream;
          void video.current.play().catch(() => {});
        }
        setState("scanning");
        reader.current = await makeReader();
        if (!gone) startReading();
      } catch {
        if (gone) return;
        // No camera, or permission refused: typing the number still works.
        if (camera.current === null) setState("refused");
      }
    })();
    return () => {
      gone = true;
      reading.current = false;
      camera.current?.stop();
      camera.current = null;
    };
  }, [startReading]);

  const scanAgain = () => {
    run.current += 1;
    logSheet.close();
    setSources(null);
    setFound(null);
    setCode(null);
    setState(camera.current ? "scanning" : "refused");
    if (camera.current) startReading();
  };

  const openSources = async () => {
    const at = found;
    const current = logSheet.sheet?.choice;
    if (!at || !current) return;
    const mine = run.current;
    const [off, usda] = await Promise.all([
      sourceAnswer("off", at.code),
      sourceAnswer("usda", at.code),
    ]);
    if (mine !== run.current) return;
    for (const { food } of [off, usda]) {
      if (food) providerFoods.current.set(`${food.provider}:${food.sourceId}`, food);
    }
    const first = at.library[0];
    const libraryAnswer: SourceAnswer[] = first
      ? [{ source: foodChoice(first).mark, answer: foodChoice(first) }]
      : [];
    setSources([...libraryAnswer, off.answer, usda.answer]);
  };

  const sheet = logSheet.sheet;
  return (
    <ScanScreen
      state={state}
      code={code}
      several={several}
      light={light}
      offline={!online}
      unit={units.energy}
      links={{
        searchByName: { to: "/log", search: { date: target.date, meal: target.mealId } },
        // The food editor and a meal's own screen are connected with T1.18.
        newFood: () => ({ to: "/foods" }),
        meal: () => ({ to: "/foods" }),
      }}
      picture={
        // The picture stays on the phone: it is only read here, never sent.
        <video
          ref={video}
          muted
          playsInline
          autoPlay
          className="absolute inset-0 h-full w-full object-cover"
        />
      }
      onLight={() => {
        const now = camera.current;
        if (!now || light === null) return;
        void now.setLight(!light).then(setLight);
      }}
      onLookUp={(digits) => void showFound(digits)}
      onScanAgain={scanAgain}
      onPick={(choice: FoodChoice) => logSheet.open(choice, null)}
      sheets={
        sheet ? (
          <>
            <LogSheet
              key={sheet.choice.id}
              choice={sheet.choice}
              meals={meals}
              target={target}
              units={units}
              status={sheet.status}
              offline={!online}
              onLog={logSheet.onLog}
              onSave={logSheet.onSave}
              onStar={logSheet.onStar}
              onOtherSources={found ? () => void openSources() : undefined}
              // From several matches, back to the list; otherwise scanning starts again.
              onClose={state === "several" ? logSheet.close : scanAgain}
            />
            {sources && code ? (
              <OtherSourcesSheet
                code={formatBarcode(code)}
                answers={sources}
                current={sheet.choice.id}
                units={units}
                onChoose={(choice) => {
                  setSources(null);
                  if (choice.id !== sheet.choice.id) {
                    logSheet.open(choice, providerFoods.current.get(choice.id) ?? null);
                  }
                }}
                onClose={() => setSources(null)}
              />
            ) : null}
          </>
        ) : null
      }
    />
  );
}

/** Scanning a barcode (feature spec §6), on the signed-in member's own data. */
export function ScanPage(asked: { date?: LocalDate; meal?: string }) {
  // Back to Add food on the same meal and day.
  const search = {
    ...(asked.date ? { date: asked.date } : {}),
    ...(asked.meal ? { meal: asked.meal } : {}),
  };
  return (
    <SignedInFrame
      place="log"
      title={strings.log.scan.title}
      back={{ label: strings.log.scan.back, target: { to: "/log", search } }}
    >
      {(me) => <ScanContent key={me.member.id} me={me} asked={asked} />}
    </SignedInFrame>
  );
}
