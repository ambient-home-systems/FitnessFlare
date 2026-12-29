import { ChevronRight } from "lucide-react";
import { PlainFrame } from "../shell/PlainFrame";
import { mockStrings } from "../strings/mock";
import { AppLink, type Target } from "../ui/AppLink";
import { Card, Rows, SectionTitle } from "../ui/Card";
import { ThemeSwitch } from "./ThemeSwitch";

const t = mockStrings;

const SCREENS: { key: keyof typeof t.screens; target: Target }[] = [
  { key: "shell", target: { to: "/mock/shell/today" } },
  { key: "more", target: { to: "/mock/shell/more" } },
  { key: "signIn", target: { to: "/mock/sign-in" } },
  { key: "invitation", target: { to: "/mock/invitation" } },
  { key: "passkeyPrompt", target: { to: "/mock/passkey-prompt" } },
  { key: "passkeys", target: { to: "/mock/passkeys" } },
  { key: "authenticator", target: { to: "/mock/authenticator" } },
  { key: "passwordResets", target: { to: "/mock/password-resets" } },
  { key: "resetPassword", target: { to: "/mock/reset-password" } },
  { key: "household", target: { to: "/mock/household" } },
  { key: "invite", target: { to: "/mock/invite" } },
  { key: "member", target: { to: "/mock/member" } },
];

const PHASE_1: { key: keyof typeof t.screens; target: Target }[] = [
  { key: "today", target: { to: "/mock/today" } },
  { key: "allNutrients", target: { to: "/mock/today/nutrients" } },
  { key: "providers", target: { to: "/mock/providers" } },
  { key: "log", target: { to: "/mock/log" } },
  { key: "scan", target: { to: "/mock/scan" } },
  { key: "foods", target: { to: "/mock/foods" } },
  { key: "food", target: { to: "/mock/food" } },
  { key: "foodEditor", target: { to: "/mock/food-editor" } },
  { key: "meal", target: { to: "/mock/meal" } },
  { key: "mealEditor", target: { to: "/mock/meal-editor" } },
  { key: "goals", target: { to: "/mock/goals" } },
  { key: "goalEditor", target: { to: "/mock/goal-editor" } },
  { key: "weeklyPlan", target: { to: "/mock/weekly-plan" } },
  { key: "calculation", target: { to: "/mock/calculation" } },
  { key: "firstRun", target: { to: "/mock/first-run" } },
  { key: "profileSettings", target: { to: "/mock/settings/profile" } },
  { key: "unitsSettings", target: { to: "/mock/settings/units" } },
  { key: "mealTypesSettings", target: { to: "/mock/settings/meal-types" } },
  { key: "nutrientSettings", target: { to: "/mock/settings/nutrients" } },
  { key: "containersSettings", target: { to: "/mock/settings/containers" } },
];

const PHASE_3: { key: keyof typeof t.screens; target: Target }[] = [
  { key: "trainingPlacement", target: { to: "/mock/training/placement" } },
  { key: "foodAndTraining", target: { to: "/mock/settings/food-and-training" } },
  { key: "training", target: { to: "/mock/training" } },
  { key: "exercises", target: { to: "/mock/training/exercises" } },
  { key: "exercise", target: { to: "/mock/training/exercise" } },
  { key: "exerciseEditor", target: { to: "/mock/training/exercise-editor" } },
  { key: "routines", target: { to: "/mock/training/routines" } },
  { key: "routine", target: { to: "/mock/training/routine" } },
  { key: "routineEditor", target: { to: "/mock/training/routine-editor" } },
  { key: "plan", target: { to: "/mock/training/plan" } },
  { key: "planEditor", target: { to: "/mock/training/plan-editor" } },
  { key: "exerciseLibrary", target: { to: "/mock/more/exercise-library" } },
  { key: "credits", target: { to: "/mock/more/credits" } },
  { key: "trainingToday", target: { to: "/mock/training/today" } },
  { key: "startWorkout", target: { to: "/mock/training/start" } },
  { key: "workout", target: { to: "/mock/training/workout" } },
  { key: "workoutRest", target: { to: "/mock/training/workout/rest" } },
  { key: "workoutSuggestions", target: { to: "/mock/training/workout/suggestions" } },
  { key: "workoutPlates", target: { to: "/mock/training/workout/plates" } },
  { key: "workoutFinish", target: { to: "/mock/training/workout/finish" } },
  { key: "workoutSync", target: { to: "/mock/training/workout/sync" } },
  { key: "guide", target: { to: "/mock/training/guide" } },
  { key: "workoutHistory", target: { to: "/mock/training/history" } },
  { key: "exerciseRecords", target: { to: "/mock/training/exercise-records" } },
  { key: "waiting", target: { to: "/mock/training/waiting" } },
  { key: "timers", target: { to: "/mock/training/timers" } },
  { key: "trainingSettings", target: { to: "/mock/training/settings" } },
  { key: "programs", target: { to: "/mock/training/programs" } },
  { key: "program", target: { to: "/mock/training/program" } },
  { key: "programSession", target: { to: "/mock/training/program-session" } },
  { key: "fitnessTests", target: { to: "/mock/training/tests" } },
  { key: "fitnessTest", target: { to: "/mock/training/test" } },
  { key: "exerciseEnergy", target: { to: "/mock/calculation/exercise" } },
  { key: "weatherSettings", target: { to: "/mock/more/weather" } },
  { key: "lockedAlerts", target: { to: "/mock/training/alerts" } },
  { key: "trainingTrends", target: { to: "/mock/trends/training" } },
  { key: "trainingTrendsTable", target: { to: "/mock/trends/training-table" } },
  // T3.21: activities.
  { key: "activityToday", target: { to: "/mock/training/activities/today" } },
  { key: "activityHistory", target: { to: "/mock/training/activities/history" } },
  { key: "activityAdd", target: { to: "/mock/training/activities/add" } },
  { key: "activityReview", target: { to: "/mock/training/activities/review" } },
  { key: "activity", target: { to: "/mock/training/activities/activity" } },
  { key: "activityTrack", target: { to: "/mock/training/activities/track" } },
  { key: "activityEditor", target: { to: "/mock/training/activities/editor" } },
  { key: "zones", target: { to: "/mock/training/zones" } },
  { key: "shoes", target: { to: "/mock/training/shoes" } },
  { key: "shoe", target: { to: "/mock/training/shoes/pair" } },
  { key: "mapSettings", target: { to: "/mock/more/map" } },
  // T3.26: training's files in the importer (tracks in the export are scenes of Export).
  { key: "importTraining", target: { to: "/mock/import/training" } },
];

const PHASE_2: { key: keyof typeof t.screens; target: Target }[] = [
  { key: "checkIn", target: { to: "/mock/check-in" } },
  { key: "checkInSheets", target: { to: "/mock/check-in/sheets" } },
  { key: "checkInHistory", target: { to: "/mock/check-in/history" } },
  { key: "fasting", target: { to: "/mock/check-in/fasting" } },
  { key: "mood", target: { to: "/mock/check-in/mood" } },
  { key: "mindfulness", target: { to: "/mock/check-in/mindfulness" } },
  { key: "sleep", target: { to: "/mock/check-in/sleep" } },
  { key: "photos", target: { to: "/mock/check-in/photos" } },
  { key: "placement", target: { to: "/mock/placement" } },
  { key: "trends", target: { to: "/mock/trends" } },
  { key: "trendsTable", target: { to: "/mock/trends/table" } },
  { key: "imports", target: { to: "/mock/import" } },
  { key: "importFile", target: { to: "/mock/import/file" } },
  { key: "importMapping", target: { to: "/mock/import/mapping" } },
  { key: "importReview", target: { to: "/mock/import/review" } },
  { key: "importJob", target: { to: "/mock/import/job" } },
  { key: "export", target: { to: "/mock/export" } },
  { key: "adaptive", target: { to: "/mock/calculation/adaptive" } },
  { key: "whatToShow", target: { to: "/mock/settings/check-in" } },
  { key: "categories", target: { to: "/mock/settings/categories" } },
  { key: "moodTags", target: { to: "/mock/settings/mood-tags" } },
];

/** A card of links to mock screens. */
function ScreenList({ screens }: { screens: { key: keyof typeof t.screens; target: Target }[] }) {
  return (
    <Card flush>
      <Rows>
        {screens.map(({ key, target }) => (
          <li key={key}>
            <AppLink
              link={target}
              className="transition-ff flex min-h-touch items-center gap-3 py-3 text-ink no-underline"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold">{t.screens[key].name}</span>
                <span className="block text-footnote text-ink-secondary">
                  {t.screens[key].detail}
                </span>
              </span>
              <ChevronRight aria-hidden="true" size={20} className="flex-none text-ink-secondary" />
            </AppLink>
          </li>
        ))}
      </Rows>
    </Card>
  );
}

/**
 * The mock harness: the real screens fed fixtures, for the owner to review on
 * a phone on staging before they are connected (implementation plan §10).
 * Nothing in the app links here.
 */
export function MockIndex() {
  return (
    <PlainFrame title={t.index.title} intro={<p>{t.index.intro}</p>}>
      <ThemeSwitch />
      <SectionTitle>{t.index.phase3}</SectionTitle>
      <ScreenList screens={PHASE_3} />
      <SectionTitle>{t.index.phase2}</SectionTitle>
      <ScreenList screens={PHASE_2} />
      <SectionTitle>{t.index.phase1}</SectionTitle>
      <ScreenList screens={PHASE_1} />
      <SectionTitle>{t.index.phase0}</SectionTitle>
      <ScreenList screens={SCREENS} />
    </PlainFrame>
  );
}
