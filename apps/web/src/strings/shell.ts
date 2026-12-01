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
  /** The Log button, when the profile on screen cannot be written to. */
  logReadOnly: "Log food. Not available: this profile is read only",
  /** The profile initial in the header: its accessible name. */
  switchProfile: (name: string) => `Viewing ${name}. Switch profile`,
  profileLoading: "Loading your profile",
  switcher: {
    title: "Profiles",
    intro: "Whose day to show. You stay signed in as yourself.",
    yours: "Your profile",
    canLog: "You can log here",
    readOnly: "Read only",
    showing: "Showing now",
  },
  /** The band under the header when someone else's profile is open. */
  viewing: {
    canLog: (name: string) =>
      `You are viewing ${name}'s profile. What you log goes in their diary.`,
    readOnly: (name: string) => `You are viewing ${name}'s profile. It is read only.`,
    backToMine: "Back to mine",
  },
  signedOut: "You have been signed out. What is on screen may be out of date.",
  signInAgain: "Sign in again",
  offline: "You are offline. This is what this phone has saved.",
  loadFailed: {
    title: "FitnessFlare could not load",
    body: "Your profile did not arrive. Check the connection and try again.",
  },
  back: (to: string) => `Back to ${to}`,
} as const;
