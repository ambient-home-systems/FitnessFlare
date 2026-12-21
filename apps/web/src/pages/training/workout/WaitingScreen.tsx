import { LIMITS } from "@fitnessflare/schema";
import { strings } from "../../../strings";
import { AppLink } from "../../../ui/AppLink";
import { Button } from "../../../ui/Button";
import { Card, Rows } from "../../../ui/Card";
import { Notice } from "../../../ui/Notice";
import type { WorkoutSummary } from "./types";
import { Question } from "./WorkoutScreen";
import { SyncLine } from "./WorkoutParts";

const t = strings.workout.waiting;

/**
 * Workouts waiting to be sent (§53.3): a row each with its line, "Send now"
 * for a member who wants to see it happen, and "Discard", which asks first
 * and says exactly what goes. The app never discards one by itself.
 */
export function WaitingScreen({
  workouts,
  sending,
  offline,
  storageLine,
  discarding,
  onSend,
  onDiscard,
  onConfirmDiscard,
  onCancelDiscard,
}: {
  workouts: WorkoutSummary[];
  sending: boolean;
  offline: boolean;
  /** The phone will not promise to keep what a website stores (T3.3): said once. */
  storageLine: boolean;
  /** The workout whose discard is being asked about. */
  discarding: WorkoutSummary | null;
  onSend: () => void;
  onDiscard: (id: string) => void;
  onConfirmDiscard: () => void;
  onCancelDiscard: () => void;
}) {
  const full = workouts.length >= LIMITS.waitingWorkouts;
  return (
    <>
      {full ? <Notice problem>{t.full(LIMITS.waitingWorkouts)}</Notice> : null}
      {workouts.length === 0 ? (
        <Card>
          <p className="text-subhead text-ink-secondary">{t.none}</p>
        </Card>
      ) : (
        <Card flush>
          <Rows>
            {workouts.map((workout) => (
              <li key={workout.id} className="flex items-center gap-2 py-2">
                <AppLink
                  link={workout.link}
                  className="transition-ff flex min-h-touch min-w-0 flex-1 flex-col justify-center text-ink no-underline"
                >
                  <span className="text-body font-semibold">{workout.name}</span>
                  <span className="text-footnote text-ink-secondary">
                    {t.line(strings.today.shortDay(workout.date), workout.setsDone)}
                  </span>
                  <SyncLine sync={workout.sync} compact />
                </AppLink>
                <Button
                  variant="plain"
                  className="text-danger"
                  aria-label={t.discardOne(workout.name)}
                  onClick={() => onDiscard(workout.id)}
                >
                  {t.discard}
                </Button>
              </li>
            ))}
          </Rows>
        </Card>
      )}
      {workouts.length > 0 ? (
        <Button full disabled={offline} busy={sending ? t.sending : false} onClick={onSend}>
          {t.send}
        </Button>
      ) : null}
      {offline && workouts.length > 0 ? (
        <p className="px-1 text-footnote text-ink-secondary">{t.offline}</p>
      ) : null}
      {storageLine ? <p className="px-1 text-footnote text-ink-secondary">{t.storage}</p> : null}
      {discarding ? (
        <Question
          title={t.discardTitle}
          body={t.discardBody(discarding.setsDone)}
          yes={t.discardYes}
          no={t.keep}
          danger
          onYes={onConfirmDiscard}
          onNo={onCancelDiscard}
        />
      ) : null}
    </>
  );
}

/** Signing out with workouts only on this phone (§53.5): they stay, and are sent after signing in again. */
export function SignOutWaitingSheet({
  count,
  onSignOut,
  onStay,
}: {
  count: number;
  onSignOut: () => void;
  onStay: () => void;
}) {
  return (
    <Question
      title={t.signOut.title}
      body={t.signOut.body(count)}
      yes={t.signOut.yes}
      no={t.signOut.no}
      onYes={onSignOut}
      onNo={onStay}
    />
  );
}
