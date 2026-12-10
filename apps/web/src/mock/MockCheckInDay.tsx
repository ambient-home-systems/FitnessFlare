import { addDays, type LocalDate } from "@fitnessflare/schema";
import { sam } from "@fitnessflare/schema/fixtures";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import {
  FastHistoryScreen,
  FastScreen,
  FastTimesSheet,
  StartFastSheet,
} from "../pages/check-in/FastingScreens";
import {
  MindfulHistoryScreen,
  MindfulSheet,
  TimerScreen,
  type TimerState,
} from "../pages/check-in/MindfulnessScreens";
import {
  MoodHistoryScreen,
  MoodSheet,
  MoodTagsScreen,
  STARTING_TAGS,
} from "../pages/check-in/MoodScreens";
import {
  AllPhotosScreen,
  CompareScreen,
  DayPhotosScreen,
  PhotoSheet,
} from "../pages/check-in/PhotoScreens";
import { NightScreen, SleepHistoryScreen, SleepSheet } from "../pages/check-in/SleepScreens";
import type { CheckInDay, Fast, PhotoPlace, Pose } from "../pages/check-in/types";
import { AppShell } from "../shell/AppShell";
import { strings } from "../strings";
import type { Target } from "../ui/AppLink";
import {
  BACK_PHOTO,
  CHECK_IN_DAYS,
  FRONT_PHOTO,
  LAST_NIGHT,
  MINDFUL_HISTORY,
  MOCK_NOW,
  MOCK_NOW_TIME,
  MOCK_ZONE,
  MOOD_HISTORY,
  NAP,
  NIGHT_WITH_STAGES,
  NO_TARGET_FAST,
  OPEN_FAST,
  PAST_FASTS,
  PAST_TARGET_FAST,
  PHOTO_DAYS,
  photosOf,
  SIDE_PHOTO,
  SLEEP_HISTORY,
  TAG_LIST,
  TAGS_AT_CAP,
  TODAY_MINDFUL,
  TODAY_MOODS,
} from "./checkIn";
import { me, shellLinks } from "./data";
import { MORE_BACK, NOTHING, TODAY_BACK, TodayWithCheckIn, TRENDS, useScene } from "./MockCheckIn";
import { MockControls } from "./MockControls";
import type { MockScreen, SceneOf } from "./scenes";
import { MOCK_TODAY } from "./today";

/*
 * T2.10's mock screens: fasting, mood, mindfulness, sleep and photos
 * (feature spec §24 to §28), and Mood tags under More (§29.3). A sheet is
 * drawn over Today, as its Check-in row opens it; a screen of its own is
 * drawn in the shell with a back link to Today.
 */

const c = strings.checkIn;
const saturday = addDays(MOCK_TODAY, -2);

/** A Check-in screen of its own, in the shell, with a back link. */
function Screen({
  scene,
  title,
  back = TODAY_BACK,
  offline = false,
  under18 = false,
  children,
}: {
  scene: string;
  title: string;
  back?: { label: string; target: Target };
  offline?: boolean;
  under18?: boolean;
  children: ReactNode;
}) {
  return (
    <AppShell
      key={scene}
      place="today"
      title={title}
      back={back}
      me={{ name: under18 ? sam.displayName : me.member.displayName }}
      links={{ ...shellLinks({}), today: { to: "/mock/check-in" } }}
      trends={TRENDS}
      offline={offline}
    >
      {children}
    </AppShell>
  );
}

/** A sheet over Today, as Check-in's row opens it. */
function OverToday<S extends MockScreen>({
  screen,
  scene,
  path,
  checkIn = CHECK_IN_DAYS.full,
  offline = false,
  under18 = false,
  sheet,
}: {
  screen: S;
  scene: SceneOf<S>;
  path: string;
  checkIn?: CheckInDay;
  offline?: boolean;
  under18?: boolean;
  sheet: ReactNode;
}) {
  return (
    <TodayWithCheckIn
      scene={scene}
      checkIn={checkIn}
      offline={offline}
      under18={under18}
      onOpen={NOTHING}
      onRetry={NOTHING}
      extra={
        <>
          {sheet}
          <MockControls screen={screen} scene={scene} path={path} />
        </>
      }
    />
  );
}

// Fasting (feature spec §24).

const FASTING = "/mock/check-in/fasting";

/** A fast begun at 20:50 last night: 15 h 50 min of 16 h. */
const NEAR_FAST: Fast = { ...OPEN_FAST, startedAt: "2026-11-30T01:50:00Z" };

export function MockFasting() {
  const { scene, go } = useScene("fasting", FASTING);
  const controls = <MockControls screen="fasting" scene={scene} path={FASTING} />;
  const offline = scene === "offline";

  if (scene.startsWith("start") || scene === "already" || scene === "under-18") {
    const under18 = scene === "under-18";
    return (
      <OverToday
        screen="fasting"
        scene={scene}
        path={FASTING}
        checkIn={
          under18
            ? CHECK_IN_DAYS.under18
            : scene === "already"
              ? CHECK_IN_DAYS.fastEarly
              : CHECK_IN_DAYS.allEmpty
        }
        under18={under18}
        sheet={
          <StartFastSheet
            now={MOCK_NOW}
            timeZone={MOCK_ZONE}
            usualTarget={16}
            open={scene === "already" ? OPEN_FAST : null}
            under18={under18}
            draft={
              scene === "start-earlier"
                ? { earlier: "2026-11-29T20:30" }
                : scene === "start-later"
                  ? { earlier: "2026-11-30T14:00" }
                  : scene === "start-other"
                    ? { otherTyped: "36" }
                    : scene === "start-none"
                      ? { target: null }
                      : undefined
            }
            tried={scene === "start-later"}
            status="ready"
            offline={false}
            onStart={() => go("in-progress")}
            onOpenFast={() => go("in-progress")}
            onClose={() => go("history")}
          />
        }
      />
    );
  }

  if (scene.startsWith("history") || scene === "add-past") {
    return (
      <Screen scene={scene} title={c.fast.history}>
        <FastHistoryScreen
          fasts={
            scene === "history-empty"
              ? []
              : scene === "history-error"
                ? "failed"
                : [OPEN_FAST, ...PAST_FASTS]
          }
          now={MOCK_NOW}
          timeZone={MOCK_ZONE}
          offline={false}
          onOpen={() => go("in-progress")}
          onAddPast={() => go("add-past")}
          onRetry={() => go("history")}
        />
        {scene === "add-past" ? (
          <FastTimesSheet
            title={c.fast.pastTitle}
            now={MOCK_NOW}
            timeZone={MOCK_ZONE}
            status="ready"
            offline={false}
            draft={{ start: "2026-11-25T20:00", end: "2026-11-26T12:30" }}
            onSave={() => go("history")}
            onClose={() => go("history")}
          />
        ) : null}
        {controls}
      </Screen>
    );
  }

  const fast =
    scene === "near"
      ? NEAR_FAST
      : scene === "past-target"
        ? PAST_TARGET_FAST
        : scene === "no-target"
          ? NO_TARGET_FAST
          : OPEN_FAST;
  return (
    <Screen scene={scene} title={c.fast.title} offline={offline}>
      <FastScreen
        fast={fast}
        now={MOCK_NOW}
        timeZone={MOCK_ZONE}
        sheet={
          scene === "change"
            ? "change"
            : scene === "end" || scene === "end-earlier" || scene === "end-before-start"
              ? "end"
              : null
        }
        draft={
          scene === "end-earlier"
            ? { end: "2026-11-30T11:30" }
            : scene === "end-before-start"
              ? { end: "2026-11-29T21:00" }
              : undefined
        }
        tried={scene === "end-before-start"}
        status="ready"
        offline={offline}
        onOpenSheet={(sheet) => go(sheet === "end" ? "end" : "change")}
        onEnd={() => go("history")}
        onChange={() => go("in-progress")}
        onDelete={() => go("history")}
        onCloseSheet={() => go("in-progress")}
      />
      {controls}
    </Screen>
  );
}

// Mood (feature spec §25).

const MOOD = "/mock/check-in/mood";
const MOOD_TAGS = "/mock/settings/mood-tags";

export function MockMood() {
  const { scene, go, at } = useScene("mood", MOOD);
  const controls = <MockControls screen="mood" scene={scene} path={MOOD} />;
  const navigate = useNavigate();

  if (scene === "history" || scene === "history-empty") {
    return (
      <Screen scene={scene} title={c.mood.history}>
        <MoodHistoryScreen
          entries={scene === "history-empty" ? [] : MOOD_HISTORY}
          onOpen={() => go("opened")}
          onRetry={() => go("history")}
        />
        {controls}
      </Screen>
    );
  }

  const withEntries = scene === "three" || scene === "opened";
  const date = scene === "other-day" ? saturday : MOCK_TODAY;
  return (
    <OverToday
      screen="mood"
      scene={scene}
      path={MOOD}
      offline={scene === "offline"}
      sheet={
        <MoodSheet
          date={date}
          today={MOCK_TODAY}
          now={MOCK_NOW_TIME}
          entries={withEntries ? TODAY_MOODS : []}
          tagList={scene === "tags-cap" ? TAGS_AT_CAP : TAG_LIST}
          entry={scene === "opened" ? TODAY_MOODS[2] : undefined}
          draft={
            scene === "mood-only"
              ? { mood: 4 }
              : scene === "everything"
                ? { mood: 4, energy: 3, tags: ["Work", "Coffee"], note: "Busy but fine." }
                : scene === "tags-cap"
                  ? { mood: 3, tags: TAGS_AT_CAP.slice(0, 10) }
                  : undefined
          }
          tried={scene === "nothing"}
          status="ready"
          offline={scene === "offline"}
          links={{ editTags: { to: MOOD_TAGS }, history: at("history") }}
          onSave={() => go("three")}
          onOpen={() => go("opened")}
          onDelete={() => go("three")}
          onClose={() => navigate({ to: "/mock/check-in" })}
        />
      }
    />
  );
}

export function MockMoodTags() {
  const { scene, go } = useScene("moodTags", MOOD_TAGS);
  return (
    <AppShell
      key={scene}
      place="more"
      title={c.settings.moodTags}
      back={MORE_BACK}
      me={{ name: me.member.displayName }}
      links={shellLinks({})}
      trends={TRENDS}
      offline={scene === "offline"}
    >
      <MoodTagsScreen
        tags={
          scene === "starting"
            ? [...STARTING_TAGS]
            : scene === "empty"
              ? []
              : scene === "at-cap"
                ? TAGS_AT_CAP
                : TAG_LIST
        }
        status={scene === "saving" ? "saving" : scene === "failed" ? "failed" : "ready"}
        offline={scene === "offline"}
        onSave={() => go("saving")}
      />
      <MockControls screen="moodTags" scene={scene} path={MOOD_TAGS} />
    </AppShell>
  );
}

// Mindfulness (feature spec §26).

const MINDFULNESS = "/mock/check-in/mindfulness";

function timerFor(scene: SceneOf<"mindfulness">): TimerState {
  switch (scene) {
    case "running":
      return { step: "running", length: 10, kind: "meditation", goneSeconds: 252, paused: false };
    case "running-open":
      return { step: "running", length: null, kind: "breathing", goneSeconds: 460, paused: false };
    case "paused":
      return { step: "running", length: 10, kind: "meditation", goneSeconds: 252, paused: true };
    case "found-again":
      return {
        step: "running",
        length: 20,
        kind: "meditation",
        goneSeconds: 683,
        paused: false,
        foundAgain: true,
      };
    case "done":
    case "save-failed":
    case "waiting":
      return {
        step: "done",
        date: MOCK_TODAY,
        session: { minutes: 10, kind: "meditation", time: "12:28", note: null },
      };
    case "short":
      return { step: "short" };
    default:
      return { step: "before" };
  }
}

export function MockMindfulness() {
  const { scene, go, at } = useScene("mindfulness", MINDFULNESS);
  const controls = <MockControls screen="mindfulness" scene={scene} path={MINDFULNESS} />;
  const navigate = useNavigate();
  const [tone, setTone] = useState(scene !== "tone-off");

  if (scene === "history" || scene === "history-empty") {
    return (
      <Screen scene={scene} title={c.mindful.history}>
        <MindfulHistoryScreen
          sessions={scene === "history-empty" ? [] : MINDFUL_HISTORY}
          onOpen={() => go("opened")}
          onRetry={() => go("history")}
        />
        {controls}
      </Screen>
    );
  }

  const timer = timerFor(scene);
  const timerScene = scene.startsWith("timer") || scene === "tone-off" || timer.step !== "before";
  if (timerScene) {
    const offline = scene === "waiting";
    return (
      <Screen scene={scene} title={c.timer.title} offline={offline}>
        <TimerScreen
          state={timer}
          today={MOCK_TODAY}
          now={MOCK_NOW_TIME}
          tone={tone}
          cannot={scene === "timer-cannot" ? ["tone", "awake"] : []}
          status={scene === "save-failed" ? "failed" : "ready"}
          offline={offline}
          onTone={setTone}
          onStart={() => go("running")}
          onPause={() => go("paused")}
          onResume={() => go("running")}
          onEnd={() => go("done")}
          onSave={() => go("history")}
          onSaveOne={() => go("history")}
          onDiscard={() => go("timer")}
        />
        {controls}
      </Screen>
    );
  }

  return (
    <OverToday
      screen="mindfulness"
      scene={scene}
      path={MINDFULNESS}
      offline={scene === "offline"}
      sheet={
        <MindfulSheet
          date={scene === "other-day" ? saturday : MOCK_TODAY}
          today={MOCK_TODAY}
          now={MOCK_NOW_TIME}
          sessions={scene === "other-day" ? [] : TODAY_MINDFUL}
          session={scene === "opened" ? TODAY_MINDFUL[1] : undefined}
          draft={scene === "range" ? { minutes: 0 } : undefined}
          tried={scene === "range"}
          status="ready"
          offline={scene === "offline"}
          links={{ timer: at("timer"), history: at("history") }}
          onSave={() => go("typing")}
          onOpen={() => go("opened")}
          onDelete={() => go("typing")}
          onClose={() => navigate({ to: "/mock/check-in" })}
        />
      }
    />
  );
}

// Sleep (feature spec §27).

const SLEEP = "/mock/check-in/sleep";

export function MockSleep() {
  const { scene, go, at } = useScene("sleep", SLEEP);
  const controls = <MockControls screen="sleep" scene={scene} path={SLEEP} />;
  const navigate = useNavigate();

  if (scene === "history" || scene === "history-empty") {
    return (
      <Screen scene={scene} title={c.sleep.history}>
        <SleepHistoryScreen
          sessions={scene === "history-empty" ? [] : SLEEP_HISTORY}
          timeZone={MOCK_ZONE}
          onOpen={(session) => go(session.stages ? "night-stages" : "night-plain")}
          onRetry={() => go("history")}
        />
        {controls}
      </Screen>
    );
  }

  if (scene === "night-stages" || scene === "night-plain") {
    const session = scene === "night-stages" ? NIGHT_WITH_STAGES : LAST_NIGHT;
    return (
      <Screen scene={scene} title={strings.today.shortDay(session.date)}>
        <NightScreen
          session={session}
          timeZone={MOCK_ZONE}
          offline={false}
          onChange={() => go(scene === "night-stages" ? "change-stages" : "first")}
        />
        {controls}
      </Screen>
    );
  }

  const opened =
    scene === "change-stages" ? NIGHT_WITH_STAGES : scene === "two-sessions" ? NAP : undefined;
  const date = opened?.date ?? MOCK_TODAY;
  return (
    <OverToday
      screen="sleep"
      scene={scene}
      path={SLEEP}
      checkIn={date === MOCK_TODAY ? CHECK_IN_DAYS.full : CHECK_IN_DAYS.past}
      offline={scene === "offline"}
      sheet={
        <SleepSheet
          date={date}
          today={MOCK_TODAY}
          now={MOCK_NOW}
          timeZone={MOCK_ZONE}
          usual={
            scene === "first" || scene === "offline"
              ? { bed: "23:00", wake: "07:00" }
              : { bed: "23:10", wake: "06:50" }
          }
          sessions={scene === "overlap" ? [LAST_NIGHT] : opened ? SLEEP_HISTORY : []}
          session={opened}
          draft={
            scene === "nap"
              ? { bed: "2026-11-30T11:30", wake: "2026-11-30T12:10" }
              : scene === "wake-before"
                ? { bed: "2026-11-29T23:00", wake: "2026-11-29T22:15" }
                : scene === "too-long"
                  ? { bed: "2026-11-28T23:00", wake: "2026-11-30T07:00" }
                  : scene === "overlap"
                    ? { bed: "2026-11-30T05:30", wake: "2026-11-30T08:00" }
                    : scene === "change-stages"
                      ? { bed: "2026-11-28T22:10", wake: "2026-11-29T06:35" }
                      : undefined
          }
          tried={scene === "wake-before" || scene === "too-long"}
          status="ready"
          offline={scene === "offline"}
          links={{ history: at("history") }}
          onSave={() => go("history")}
          onOpen={(session) => go(session.stages ? "night-stages" : "two-sessions")}
          onDelete={() => go("history")}
          onClose={() => navigate({ to: "/mock/check-in" })}
        />
      }
    />
  );
}

// Progress photos (feature spec §28).

const PHOTOS = "/mock/check-in/photos";

function placesFor(scene: SceneOf<"photos">): Record<Pose, PhotoPlace> {
  const empty: PhotoPlace = { state: "empty" };
  const shown = (photo: typeof FRONT_PHOTO): PhotoPlace => ({ state: "shown", photo });
  const front = shown(FRONT_PHOTO);
  switch (scene) {
    case "none":
      return { front: empty, side: empty, back: empty };
    case "one":
      return { front, side: empty, back: empty };
    case "sending":
      return { front, side: { state: "sending", percent: 45 }, back: empty };
    case "send-failed":
      return { front, side: { state: "failed", why: "send" }, back: empty };
    case "wrong-type":
      return { front, side: { state: "failed", why: "type" }, back: empty };
    case "too-large":
      return { front, side: { state: "failed", why: "size" }, back: empty };
    default:
      return { front, side: shown(SIDE_PHOTO), back: shown(BACK_PHOTO) };
  }
}

export function MockPhotos() {
  const { scene, go, at } = useScene("photos", PHOTOS);
  const controls = <MockControls screen="photos" scene={scene} path={PHOTOS} />;
  const [pose, setPose] = useState<Pose>("front");
  const posed = scene === "compare-one" ? photosOf(pose).slice(0, 1) : photosOf(pose);
  const firstDay = posed.at(-1)?.date ?? null;
  const lastDay = posed.at(0)?.date ?? null;
  const [left, setLeft] = useState<LocalDate | null>(firstDay);
  const [right, setRight] = useState<LocalDate | null>(lastDay);

  if (scene === "all-photos" || scene === "all-empty") {
    return (
      <Screen
        scene={scene}
        title={c.photos.all}
        back={{ label: c.photos.title, target: at("all") }}
      >
        <AllPhotosScreen
          days={scene === "all-empty" ? [] : PHOTO_DAYS}
          offline={false}
          links={{ compare: at("compare") }}
          onOpenDay={() => go("all")}
          onRetry={() => go("all-photos")}
        />
        {controls}
      </Screen>
    );
  }

  if (scene === "compare" || scene === "compare-one") {
    return (
      <Screen
        scene={scene}
        title={c.photos.compare}
        back={{ label: c.photos.all, target: at("all-photos") }}
      >
        <CompareScreen
          pose={pose}
          photos={posed}
          left={left}
          right={right}
          offline={false}
          onPose={(next) => {
            setPose(next);
            const list = photosOf(next);
            setLeft(list.at(-1)?.date ?? null);
            setRight(list.at(0)?.date ?? null);
          }}
          onLeft={setLeft}
          onRight={setRight}
        />
        {controls}
      </Screen>
    );
  }

  const asking = scene === "replace-ask" ? "replace" : scene === "delete-ask" ? "delete" : null;
  const opened = scene === "opened" || asking !== null;
  return (
    <Screen scene={scene} title={c.photos.title} offline={scene === "offline"}>
      <DayPhotosScreen
        date={MOCK_TODAY}
        places={placesFor(scene)}
        offline={scene === "offline"}
        links={{ all: at("all-photos"), compare: at("compare") }}
        onChoose={(choice) => go(choice === "side" ? "sending" : "all")}
        onOpen={() => go("opened")}
        onCancel={() => go("one")}
        onRetry={() => go("sending")}
      />
      {opened ? (
        <PhotoSheet
          photo={FRONT_PHOTO}
          asking={asking}
          busy={false}
          onAsk={(next) =>
            go(next === "replace" ? "replace-ask" : next === "delete" ? "delete-ask" : "opened")
          }
          onReplace={() => go("all")}
          onDelete={() => go("none")}
          onClose={() => go("all")}
        />
      ) : null}
      {controls}
    </Screen>
  );
}
