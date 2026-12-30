/**
 * The mock harness's words for T3.33's screens: alerts on a locked phone
 * (plan §8.1). The screen's name on the index and its states under Mock
 * controls. Spread into `mock.ts`.
 */
export const alertsMockScreens = {
  lockedAlerts: {
    name: "Alerts on a locked phone",
    detail:
      "The switch in Training settings in each state iOS and the install allow, the one-time offer on a timer's set-up and the rest band, and the line when an alert could not be set. New in T3.33, for review.",
  },
};

export const alertsMockScenes = {
  lockedAlerts: {
    off: ["Off", "A new member's: off, and what turning it on does."],
    asking: ["Asking", "Turned on: waiting for the member to choose Allow on iOS's question."],
    on: ["On", "On for this iPhone, with what it covers."],
    refused: ["Refused by iOS", "The member chose Don't Allow: where to turn it on in Settings."],
    "not-installed": [
      "Open in Safari",
      "Not on the Home Screen: iOS gives alerts only to the app added there.",
    ],
    unsupported: ["Cannot", "A phone or browser with no Web Push."],
    "not-set-up": ["Not set up", "The install has no keys yet: the switch is off and says why."],
    failed: ["Not saved", "Allowed, but this phone could not be saved: try again."],
    offline: ["Offline", "Changing it needs a connection."],
    "offer-timer": ["Offer on a timer", "Intervals' set-up with the offer, once, above it."],
    "timer-on": [
      "A timer, alerts on",
      "Intervals' set-up once alerts are on: the line under it says so.",
    ],
    "offer-rest": ["Offer on the rest band", "The first rest of a workout, with the offer."],
    "no-alert-timer": [
      "A timer with no alert",
      "Started with no connection: no alert while locked, said under it.",
    ],
    "no-alert-rest": ["A rest with no alert", "The same on the rest band."],
  },
};
