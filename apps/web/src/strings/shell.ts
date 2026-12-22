/** The words of the frame every signed-in screen sits in (T0.11). */
export const shellStrings = {
  mainNavigation: "Main",
  skipToPage: "Skip to the page",
  places: {
    today: "Today",
    foods: "Foods",
    log: "Log food",
    goals: "Goals",
    /** Phase 2's place (decision 6), drawn in Goals' slot on the mock screens until it is approved. */
    trends: "Trends",
    /** Training, in Foods' place for a member whose tab is Training (T3.12, feature spec §39). */
    training: "Training",
    more: "More",
  },
  /** The Log button's name for a member who does not track food (T3.12, feature spec §39). */
  logNoFood: "Log",
  /** The member's initial in the header: its accessible name. */
  account: (name: string) => `Signed in as ${name}. Account`,
  profileLoading: "Loading your account",
  signedOut: "You have been signed out. What is on screen may be out of date.",
  signInAgain: "Sign in again",
  offline: "You are offline. This is what this phone has saved.",
  loadFailed: {
    title: "FitnessFlare could not load",
    body: "Your account did not arrive. Check the connection and try again.",
  },
  back: (to: string) => `Back to ${to}`,
} as const;
