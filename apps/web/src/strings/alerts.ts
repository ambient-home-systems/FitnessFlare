// Alerts on a locked phone (Phase 3 plan §8.1, T3.33): the switch in
// Training settings, the one-time offer beside a timer and the rest band,
// what a timer says when its alert could not be set, and the alert itself,
// worded here and shown by the service worker.

/** Where an alert stands on this phone, as the switch draws it. */
export type AlertsState =
  | "off"
  | "asking"
  | "on"
  | "refused"
  | "notInstalled"
  | "unsupported"
  | "notSetUp"
  | "failed";

export const alerts = {
  switch: "Alerts on a locked phone",
  hint: {
    off: "When a rest or a timer ends, this iPhone shows an alert, even when it is locked.",
    asking: "Choose Allow when your iPhone asks.",
    on: "On for this iPhone. One alert when a rest or a timer ends.",
    refused:
      "Notifications are off for FitnessFlare. Turn them on in the iPhone's Settings, under Notifications, then turn this on again.",
    notInstalled:
      "Alerts work only in the app on your Home Screen. In Safari, tap Share, then Add to Home Screen, and open it from there.",
    unsupported: "This phone or browser cannot show alerts from the app. Timers are still right.",
    notSetUp: "Alerts are not set up on this install yet. The owner adds two keys first.",
    failed: "That was not turned on. Try again.",
  } satisfies Record<AlertsState, string>,
  /** What the alert covers, under the switch once it is on. */
  covers:
    "A rest between sets, a timer from Timers and a routine's timer. Not each change inside a timer.",

  /** Under a timer's set-up, once alerts are on. */
  lockedOn: "An alert shows when it ends, even with the phone locked.",

  /** The one-time offer, beside a timer's set-up and on the rest band. */
  offer: {
    title: "Get an alert on a locked phone?",
    body: "Your iPhone can show an alert when this ends, even with the screen off.",
    turnOn: "Turn on",
    notNow: "Not now",
  },

  /** On a running timer or rest, when its alert could not be set. */
  noAlert: {
    offline: "No alert while locked: there was no connection when this started.",
    failed: "No alert while locked: it could not be set.",
  },

  /** What a phone is called on the server, for the member's own list of phones. */
  device: { iPhone: "iPhone", iPad: "iPad" },

  /** The alert itself, shown by the service worker. */
  push: {
    rest: { title: "Rest over", body: "Time for your next set." },
    timer: { title: "Timer done", body: "Your timer has finished." },
  },
} as const;
