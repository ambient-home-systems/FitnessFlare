/** The words of the frame every signed-in screen sits in (T0.11). */
export const shellStrings = {
  mainNavigation: "Main",
  skipToPage: "Skip to the page",
  places: {
    today: "Today",
    foods: "Foods",
    log: "Log food",
    goals: "Goals",
    more: "More",
  },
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
  /**
   * What each place shows until Phase 1 builds it (T0.12). Signing in works
   * from end to end; the diary, foods and goals come next.
   */
  upcoming: {
    today: "Your diary, with what is left to eat today and your water, arrives in the next phase.",
    foods: "Your foods and the household's arrive in the next phase.",
    log: "Logging food, with search, recent foods and scanning, arrives in the next phase.",
    goals: "Your goals and the weekly plan arrive in the next phase.",
    /** Add food's Scan, until scanning is built (T1.17). */
    scan: "Scanning a barcode comes next. Until then, search for the food by name.",
  },
} as const;
