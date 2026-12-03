/** The addresses of the Goals place (T1.19). */
export const goalsLinks = {
  goals: { to: "/goals" },
  /** The usual goal; with a day, the goal for that one day, opened from Today. */
  edit: { to: "/goals/edit" },
  editDay: (date: string) => ({ to: "/goals/edit", search: { date } }),
  preset: (id: string) => ({ to: `/goals/presets/${id}` }),
  newPreset: { to: "/goals/presets/new" },
  plan: { to: "/goals/plan" },
  calc: { to: "/goals/calculation" },
  /** The member's details, under More (T1.20). */
  profile: { to: "/more/profile" },
};
