import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { AddFoodScreen, type ListName } from "../pages/log/AddFoodScreen";
import { LogSheet, type LogSheetStatus } from "../pages/log/LogSheet";
import { formatBarcode } from "../pages/log/logging";
import { OtherSourcesSheet } from "../pages/log/OtherSourcesSheet";
import { ScanScreen, type ScanState } from "../pages/log/ScanScreen";
import type { Choice, FoodChoice, Provider, ProviderAnswer } from "../pages/log/types";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import { me, shellLinks } from "./data";
import {
  CHOICES,
  LISTS,
  LOG_TARGET,
  LOG_UNITS,
  MEAL_OPTIONS,
  OAT_LIBRARY,
  OAT_ONLINE,
  SCAN_SOURCES,
  SCANNED,
  SEVERAL,
  UNKNOWN_CODE,
} from "./log";
import { MockControls } from "./MockControls";
import { parseScene, type SceneOf, sceneSearch } from "./scenes";

type Scene = SceneOf<"log">;

const LOG_PATH = "/mock/log";
const SCAN_PATH = "/mock/scan";

/** What each state has typed in the search. */
function queryFor(scene: Scene): string {
  switch (scene) {
    case "searching":
      return "oa";
    case "library":
    case "offline":
      return "oat";
    case "library-none":
      return "oat milk barista";
    case "online-loading":
    case "online":
    case "provider-down":
    case "both-down":
      return "oat milk";
    case "nothing":
      return "quinoa crunch bar";
    default:
      return "";
  }
}

function onlineFor(scene: Scene): Record<Provider, ProviderAnswer> | null {
  switch (scene) {
    case "online-loading":
      return { openFoodFacts: "loading", usda: "loading" };
    case "online":
      return OAT_ONLINE;
    case "provider-down":
      return { openFoodFacts: OAT_ONLINE.openFoodFacts, usda: "failed" };
    case "both-down":
      return { openFoodFacts: "failed", usda: "failed" };
    case "nothing":
      return { openFoodFacts: [], usda: "failed" };
    default:
      return null;
  }
}

function libraryFor(scene: Scene, query: string): Choice[] | "loading" | null {
  if (query.trim().length < 2) return null;
  if (scene === "searching") return "loading";
  if (scene === "library-none" || scene === "nothing" || scene.startsWith("both")) return [];
  // In the mock, typing filters the invented library by name.
  const all = [...OAT_LIBRARY, ...LISTS.recent, ...LISTS.meals];
  const words = query.trim().toLowerCase();
  const seen = new Set<string>();
  return all.filter((c) => {
    const name = c.kind === "food" ? c.food.name : c.name;
    if (seen.has(c.id) || !name.toLowerCase().includes(words)) return false;
    seen.add(c.id);
    return true;
  });
}

function sheetFor(scene: Scene): { choice: FoodChoice; status: LogSheetStatus } | null {
  switch (scene) {
    case "sheet-portions":
      return { choice: CHOICES.banana, status: "ready" };
    case "sheet-basis":
      return { choice: CHOICES.nuts, status: "ready" };
    case "sheet-count":
      return { choice: CHOICES.oatcakes, status: "ready" };
    case "sheet-note":
      return { choice: CHOICES.oatMilk, status: "ready" };
    case "sheet-provider":
      return { choice: CHOICES.barista, status: "ready" };
    case "sheet-logging":
      return { choice: CHOICES.banana, status: "logging" };
    case "sheet-failed":
      return { choice: CHOICES.banana, status: "failed" };
    case "sheet-offline":
      return { choice: CHOICES.banana, status: "ready" };
    default:
      return null;
  }
}

/** Which list each state shows. */
function listFor(scene: Scene): ListName {
  return scene === "favourites" || scene === "empty-favourites"
    ? "favourites"
    : scene === "meals"
      ? "meals"
      : "recent";
}

/** Add food, in each of its states (feature spec §4.4 and §5). */
export function MockLog() {
  const search = useSearch({ strict: false }) as { scene?: string };
  const scene = parseScene("log", search.scene);
  return <MockLogScene key={scene} scene={scene} />;
}

function MockLogScene({ scene }: { scene: Scene }) {
  const navigate = useNavigate();
  const go = (next: Scene) =>
    navigate({ to: LOG_PATH, search: sceneSearch("log", next), replace: true });
  const [query, setQuery] = useState(queryFor(scene));
  const [list, setList] = useState<ListName>(listFor(scene));
  const [target, setTarget] = useState(LOG_TARGET);
  const offline = scene === "offline" || scene === "sheet-offline";
  const lists = {
    recent:
      scene === "loading"
        ? "loading"
        : scene === "error"
          ? "failed"
          : scene === "empty-recent"
            ? []
            : LISTS.recent,
    favourites: scene === "empty-favourites" ? [] : LISTS.favourites,
    meals: LISTS.meals,
  } as const;
  return (
    <AppShell
      place="log"
      title={strings.log.title}
      me={{ name: me.member.displayName }}
      links={{ ...shellLinks({}), today: { to: "/mock/today" }, log: { to: LOG_PATH } }}
      signInAgain={scene === "signed-out" ? "/mock/sign-in" : undefined}
      offline={offline}
    >
      <AddFoodScreen
        meals={MEAL_OPTIONS}
        target={target}
        query={query}
        list={list}
        lists={{ ...lists, recent: lists.recent as Choice[] | "loading" | "failed" }}
        library={libraryFor(scene, query)}
        online={onlineFor(scene)}
        offline={offline}
        units={LOG_UNITS}
        links={{
          scan: { to: SCAN_PATH },
          newFood: () => ({ to: "/mock/shell/foods" }),
          meal: () => ({ to: "/mock/shell/foods" }),
        }}
        sheet={sheetFor(scene)}
        actions={{
          onTarget: setTarget,
          onQuery: setQuery,
          onList: setList,
          onSearchOnline: () => go("online-loading"),
          onRetryProvider: () => go("online"),
          onRetryLists: () => go("recent"),
          onPick: (choice) =>
            go(
              choice.mark === "openFoodFacts" || choice.mark === "usda"
                ? "sheet-provider"
                : choice.food.basis.unit === "count"
                  ? "sheet-count"
                  : choice.food.portions.length > 0
                    ? "sheet-portions"
                    : "sheet-basis",
            ),
          onLog: () => go("sheet-logging"),
          onSave: () => go("sheet-logging"),
          onStar: () => {},
          onCloseSheet: () => go("recent"),
        }}
      />
      <MockControls screen="log" scene={scene} path={LOG_PATH} />
    </AppShell>
  );
}

/** Scanning a barcode, in each of its states (feature spec §6). */
export function MockScan() {
  const search = useSearch({ strict: false }) as { scene?: string };
  const scene = parseScene("scan", search.scene);
  const navigate = useNavigate();
  const go = (next: SceneOf<"scan">) =>
    navigate({ to: SCAN_PATH, search: sceneSearch("scan", next), replace: true });
  const [light, setLight] = useState(false);
  const state: ScanState =
    scene === "one-match" || scene === "other-sources" || scene === "offline"
      ? "scanning"
      : scene === "not-found"
        ? "notFound"
        : scene;
  const code = scene === "not-found" ? UNKNOWN_CODE : SCANNED;
  const showSheet = scene === "one-match" || scene === "other-sources";
  return (
    <AppShell
      key={scene}
      place="log"
      title={strings.log.scan.title}
      back={{ label: strings.log.scan.back, target: { to: LOG_PATH } }}
      me={{ name: me.member.displayName }}
      links={{ ...shellLinks({}), today: { to: "/mock/today" }, log: { to: LOG_PATH } }}
      offline={scene === "offline"}
    >
      <ScanScreen
        state={state}
        code={code}
        several={SEVERAL}
        light={light}
        offline={scene === "offline"}
        unit={LOG_UNITS.energy}
        links={{
          searchByName: { to: LOG_PATH },
          newFood: () => ({ to: "/mock/shell/foods" }),
          meal: () => ({ to: "/mock/shell/foods" }),
        }}
        onLight={() => setLight((on) => !on)}
        onLookUp={() => go("looking")}
        onScanAgain={() => go("scanning")}
        onPick={() => go("one-match")}
        sheets={
          showSheet ? (
            <>
              <LogSheet
                choice={CHOICES.oatMilk}
                meals={MEAL_OPTIONS}
                target={LOG_TARGET}
                units={LOG_UNITS}
                status="ready"
                offline={false}
                onLog={() => navigate({ to: "/mock/today" })}
                onSave={() => {}}
                onStar={() => {}}
                onOtherSources={() => go("other-sources")}
                onClose={() => go("scanning")}
              />
              {scene === "other-sources" ? (
                <OtherSourcesSheet
                  code={formatBarcode(SCANNED)}
                  answers={SCAN_SOURCES}
                  current={CHOICES.oatMilk.id}
                  units={LOG_UNITS}
                  onChoose={() => go("one-match")}
                  onClose={() => go("one-match")}
                />
              ) : null}
            </>
          ) : null
        }
      />
      <MockControls screen="scan" scene={scene} path={SCAN_PATH} />
    </AppShell>
  );
}
