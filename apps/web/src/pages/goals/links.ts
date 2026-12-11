/** The addresses of the Goals place (T1.19). */
export const goalsLinks = {
  goals: { to: "/goals" },
  /** Goals from Today's energy card, so that back leads to Today (T2.20). */
  fromToday: { to: "/goals", search: { from: "today" } },
  /** The usual goal; with a day, the goal for that one day, opened from Today. */
  edit: { to: "/goals/edit" },
  editDay: (date: string) => ({ to: "/goals/edit", search: { date } }),
  preset: (id: string) => ({ to: `/goals/presets/${id}` }),
  newPreset: { to: "/goals/presets/new" },
  plan: { to: "/goals/plan" },
  calc: { to: "/goals/calculation" },
  /**
   * Where Today's "Set up your profile" and Goals' "Add them" lead: the
   * first-run profile, the one screen that asks for everything the target
   * needs, weight included. More, Profile has no weight field, so a member
   * who skipped weight at first run could not finish there (T1.24).
   */
  profile: { to: "/welcome/profile" },
};
