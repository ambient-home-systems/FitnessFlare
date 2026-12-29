import { newId } from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useSyncExternalStore } from "react";
import {
  alertsOnHere,
  answerOffer,
  offerAnswered,
  pushSupport,
  turnAlertsOff,
  turnAlertsOn,
  usePushSettings,
} from "../../api/alerts";
import { keys } from "../../api/queries";
import type { AlertsState } from "../../strings/alerts";
import type { AlertOffer } from "./AlertParts";
import { alertsChanged, runAlertRound, subscribeAlerts } from "./alertKeeper";

/*
 * Alerts on a locked phone for the screens (plan §8.1, T3.34): where the
 * switch in Training settings stands on this phone, turning it on from the
 * member's press, and the one-time offer beside a timer and on the rest band.
 */

let version = 0;
subscribeAlerts(() => {
  version++;
});
const readVersion = () => version;

function permission(): NotificationPermission | null {
  return typeof Notification === "undefined" ? null : Notification.permission;
}

export type AlertsSwitch = {
  state: AlertsState;
  onChange: (on: boolean) => void;
};

/** The switch for this phone, and the offer's state, for the member `/me` names. */
export function useAlerts(memberId: string | undefined): AlertsSwitch & { offerable: boolean } {
  useSyncExternalStore(subscribeAlerts, readVersion, readVersion);
  const queryClient = useQueryClient();
  const settings = usePushSettings(memberId);
  const [busy, setBusy] = useState<"asking" | "failed" | null>(null);
  const support = typeof window === "undefined" ? "unsupported" : pushSupport();
  const publicKey = settings.data?.publicKey ?? null;
  const on = memberId ? alertsOnHere(localStorage, memberId) : false;

  let state: AlertsState;
  if (support !== "ok") state = support;
  else if (busy === "asking") state = "asking";
  else if (settings.data && publicKey === null) state = "notSetUp";
  else if (permission() === "denied") state = "refused";
  else if (busy === "failed") state = "failed";
  else state = on ? "on" : "off";

  const settled = () => {
    alertsChanged();
    if (memberId) {
      void queryClient.invalidateQueries({ queryKey: keys.pushSubscriptions(memberId) });
      void runAlertRound(memberId);
    }
  };

  const onChange = (want: boolean) => {
    if (!memberId) return;
    if (want) {
      if (!publicKey) return;
      setBusy("asking");
      // Asked straight from the press: iOS asks its question only for one.
      void turnAlertsOn(memberId, publicKey, () => newId()).then((result) => {
        setBusy(result === "failed" ? "failed" : null);
        settled();
      });
      return;
    }
    turnAlertsOff(memberId).then(
      () => {
        setBusy(null);
        settled();
      },
      () => {
        setBusy("failed");
        settled();
      },
    );
  };

  const offerable =
    state === "off" &&
    publicKey !== null &&
    memberId !== undefined &&
    !offerAnswered(localStorage, memberId);
  return { state, onChange, offerable };
}

/** The one-time offer, while this phone has not answered it and alerts could be turned on. */
export function offerOf(
  alerts: ReturnType<typeof useAlerts>,
  memberId: string | undefined,
): AlertOffer | undefined {
  if (!alerts.offerable || !memberId) return undefined;
  return {
    onTurnOn: () => {
      answerOffer(localStorage, memberId);
      alerts.onChange(true);
    },
    onNotNow: () => {
      answerOffer(localStorage, memberId);
      alertsChanged();
    },
  };
}
