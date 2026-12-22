/**
 * The mock harness's words for T3.21's activity screens: each screen's name
 * on the index, its states under Mock controls, and the few notes only the
 * mock needs. Spread into `mock.ts`.
 */
export const activityMockScreens = {
  activityToday: {
    name: "Activities on Today",
    detail:
      "The Training card with runs, walks and workouts together, files to review, and the program's session. New in T3.21, for review.",
  },
  activityHistory: {
    name: "History with activities",
    detail:
      "Workouts and activities by day, All, Workouts or Activities, and To review. New in T3.21.",
  },
  activityAdd: {
    name: "Add an activity",
    detail:
      "The sheet: from a file or typed; each file sent, read, ready, refused, or not readable, and why. New in T3.21, for review.",
  },
  activityReview: {
    name: "Review a file",
    detail:
      "What a file will save: its line, what it says, and what can change, with and without a track, heart rate and shoes. New in T3.21.",
  },
  activity: {
    name: "An activity",
    detail:
      "A run with everything, a ride, a swim, a walk, a typed one; zones, splits, laps, energy of each kind, deleting, offline. New in T3.21, for review.",
  },
  activityTrack: {
    name: "The track",
    detail:
      "The line with its marks, a pause, the profile, a moment marked, and the map's switch and its failures. New in T3.21.",
  },
  activityEditor: {
    name: "Type an activity",
    detail: "A typed activity new and changed, and Edit on one from a file. New in T3.21.",
  },
  zones: {
    name: "Heart-rate zones",
    detail:
      "The three methods, where the maximum and resting rate come from, own zones, under 18, saving. New in T3.21, for review.",
  },
  shoes: {
    name: "Shoes",
    detail: "No pairs, one, several with one past its target and two retired, at 50. New in T3.21.",
  },
  shoe: {
    name: "A pair of shoes",
    detail:
      "A pair with its activities, retiring, using again, deleting, and the editor. New in T3.21.",
  },
  mapSettings: {
    name: "Map, under More",
    detail:
      "For the owner and admins: no map file, a file with its area and credit, the switch. New in T3.21.",
  },
} as const;

export const activityMockScenes = {
  activityToday: {
    run: ["A run", "This morning's run on the card: its name, distance and time."],
    "run-and-workout": ["A run and a workout", "Both on one card, in the order they started."],
    "typed-walk": ["A typed walk, no distance", "A walk typed with its time alone."],
    reading: ["A file being read", "One row for files on their way, on today only."],
    "to-review": ["Two to review", "Two files read and waiting for the member's Save."],
    "session-due": [
      "A session due",
      "The program's next session falls today: its week, its session and about how long.",
    ],
    "session-waiting": [
      "A session waiting",
      "A session from three days ago still waits, with no word about the days.",
    ],
    "session-done": [
      "A session done",
      "Today's run did the session: the row is marked done, beside the run.",
    ],
    "past-day": [
      "A past day",
      "Last Wednesday: a ride, and Add a workout and Add activity for a day gone by.",
    ],
    offline: [
      "Offline",
      "The rows are what the phone holds; Add activity says it needs a connection.",
    ],
  },
  activityHistory: {
    all: ["All", "Workouts and activities together, by day, the newest first."],
    workouts: ["Workouts", "Workouts alone."],
    activities: ["Activities", "Activities alone, each with its distance, time and pace or speed."],
    "to-review": ["To review", "Files waiting, listed first, until each is saved or removed."],
    expired: ["A review ran out", "A file left seven days was removed, and History says so once."],
    "no-activities": ["No activities yet", "Activities chosen, with none added."],
  },
  activityAdd: {
    sheet: ["The sheet", "From a file, with where such a file comes from, or Type one."],
    refused: [
      "Refused on the phone",
      "Not FIT or GPX, empty, over 4 MB, and more than there is room for, each before sending.",
    ],
    sending: ["Sending", "One file on its way, with its progress."],
    "reading-three": [
      "Reading three",
      "Three files sent at once: one sending, two being read. The screen can be left.",
    ],
    ready: ["Ready", "Two read and ready to review."],
    duplicate: ["The same file again", "A file already saved answers the activity there."],
    failed: ["Could not be read", "Each reason a file can fail with, in plain words, with Remove."],
    full: ["Ten waiting", "Ten files are waiting for review, so no more can be chosen."],
    offline: ["Offline", "An activity is added with a connection."],
  },
  activityReview: {
    "track-hr": [
      "A run with a track",
      "The line, what the file says, and what can change, with the usual pair filled in.",
    ],
    "no-hr": ["No heart rate", "A walk with no heart rate: nothing says none."],
    "no-track": ["No track", 'A pool swim with no places: "No track in this file."'],
    "left-out": ["Points left out", "38 points could not be right, and review says so."],
    thinned: ["Thinned", "A long recording, one point in three kept."],
    several: [
      "Several in one",
      "A file of several activities, read as one by the sport of its longest part.",
    ],
    "sport-unknown": ["Sport not known", "The file does not say: Other is chosen, and why."],
    "no-shoes": ["No shoes set up", "A run, and no pairs yet: where to add one."],
    "session-ticked": [
      "A session ticked",
      "On a program: this run is ticked as Week 3, session 2.",
    ],
    "session-not-ticked": [
      "A session not ticked",
      "The run is from before the session's day, so it is not ticked.",
    ],
    "several-files": [
      "Several files",
      "The second of three: Save leads to the next, and Save all.",
    ],
    saving: ["Saving", "Save pressed."],
    failed: ["Did not save", "Save failed; nothing changed."],
    remove: ["Remove", "Remove asks first; nothing was saved."],
    offline: ["Offline", "Saving needs a connection."],
    km: ["In kilometres", "The same run for a member on kilometres and metres."],
  },
  activity: {
    run: [
      "A run with everything",
      "From a watch's file: the numbers, the details, the track and profile, heart rate, zones, splits, laps, shoes and a note.",
    ],
    marked: [
      "A moment marked",
      "A finger on the profile: the moment is marked on both charts and the line, and said above.",
    ],
    ride: ["A ride", "Speed in place of pace, cadence in turns, power, no shoes."],
    swim: ["A swim", "A pool swim: pace a hundred yards, and no track."],
    "walk-no-hr": ["A walk, no heart rate", "Out and back, with no heart rate or zones."],
    "no-places": [
      "No places",
      "A treadmill run: heart rate, zones and splits from the device's distance, and no line.",
    ],
    typed: ["Typed", "A walk typed by hand: its numbers, and nothing a file would give."],
    "typed-no-distance": ["Typed, no distance", "A time alone."],
    "one-lap": ["One lap", "A device that marked one lap: no laps are listed."],
    "zones-not-set": [
      "Zones not set up",
      "Heart rate is drawn, and one line offers to set zones up.",
    ],
    "zones-offer": [
      "Zones set up since",
      "Added before zones existed: offered once zones are there.",
    ],
    "zones-changed": [
      "Zones changed since",
      "The member's zones changed: Work out again with today's zones.",
    ],
    "zones-working": ["Working them out", "Work out again pressed: the job is running."],
    "energy-estimate": ["Energy estimated", "No energy in the file: the estimate, called one."],
    "energy-typed": ["Energy typed", "The member's own figure."],
    weather: ["Weather", "One line, when the install has weather on (T3.27)."],
    "session-test": [
      "A session and a test",
      "This run did a program session and is a timed 5 km result.",
    ],
    offers: [
      "Use as a test, for a session",
      "A run that could be a 5 km result or a program session, and is neither yet.",
    ],
    delete: [
      "Delete",
      "Delete asks, and says the track, the file, the session, the test and the shoes' distance go with it.",
    ],
    "delete-typed": ["Delete a typed one", "A typed activity has no file to lose."],
    "track-failed": ["The track failed", "The numbers are here; the track alone did not load."],
    offline: [
      "Offline",
      "What the phone holds for seven days: numbers, zones, splits; the track needs a connection.",
    ],
    loading: ["Loading", "The activity on its way."],
    failed: ["Did not load", "The activity did not arrive."],
    km: [
      "In kilometres",
      "The run for a member on kilometres: splits a kilometre, climb in metres.",
    ],
  },
  activityTrack: {
    loop: ["A loop", "Start and end together, a mark each mile, the scale bar, and the profile."],
    marked: ["A moment marked", "A finger on the profile marks the line too."],
    "out-and-back": ["Out and back", "One line over itself; nothing is done about it."],
    pause: ["A pause", "Two minutes stopped: a break joined by a dashed line."],
    "short-walk": ["A short walk", "Under a mile: no mile mark fits."],
    flat: ["A flat profile", "The axis fits the track's own range."],
    map: [
      "With a map",
      "The install has a map file: Line only and Map. A plain fill stands in for the map here.",
    ],
    "line-only": ["Line only chosen", "The map is there, and the member chose the line."],
    outside: ["Outside the map", "A track outside the file's area is drawn as the line alone."],
    "map-failed": ["The map failed", "The line stays, and one quiet line says so."],
  },
  activityEditor: {
    empty: [
      "New, empty",
      "Type one: no sport chosen, today, and the start worked out from the time.",
    ],
    filled: ["Filled", "A walk with its time and distance, and the pace shown as it is typed."],
    "no-distance": ["No distance", "A timed walk, not measured."],
    "out-of-range": [
      "Out of range",
      "Numbers outside their ranges, each saying Check this number.",
    ],
    "day-ahead": ["A day ahead", "A day that has not come yet is refused."],
    editing: ["Editing a typed one", "Everything on it can be changed."],
    "edit-file": [
      "Editing one from a file",
      "Only its name, sport, day and start, shoes, note and energy.",
    ],
    "energy-own": ["Own energy", "The member's own figure, with Back to your device's figure."],
    saving: ["Saving", "Save pressed."],
    conflict: ["Changed elsewhere", "Changed on another device since it was opened."],
    leave: ["Leaving with changes", "Back asks first."],
    offline: ["Offline", "Saving needs a connection."],
  },
  zones: {
    estimate: [
      "The estimate from age",
      "A new member: a share of the maximum, estimated from age, and called an estimate.",
    ],
    "no-birth-date": [
      "No birth date",
      "No estimate without one: zones are not set up until a maximum is typed.",
    ],
    typed: ["A typed maximum", "The member typed 186."],
    tested: ["A tested maximum", "From a fitness test, named with its day."],
    "reserve-check-in": [
      "Reserve, from Check-in",
      "Karvonen's method with the latest resting heart rate from Check-in.",
    ],
    "reserve-typed": ["Reserve, typed", "A resting rate typed here."],
    "reserve-missing": [
      "Reserve, nothing to use",
      "No resting heart rate in Check-in: it must be typed, and the zones wait for it.",
    ],
    own: ["My own zones", "Five lowest beats, typed."],
    "own-order": ["Out of order", "A zone that does not start above the one before."],
    "under-18": [
      "Under 18",
      "The estimate is still given, with a line that a typed or tested maximum is better.",
    ],
    saving: ["Saving", "Save pressed."],
    saved: ["Saved", "The line about past activities, which keep their zones."],
    offline: ["Offline", "Saving needs a connection."],
  },
  shoes: {
    none: ["No pairs", "One line on what this is for, and New pair."],
    one: ["One pair", "A pair with its distance and target."],
    several: [
      "Several",
      "Three in use, one past its target, and two retired under their own heading.",
    ],
    "at-cap": ["At 50", "Fifty pairs: New pair is off, and says why."],
    loading: ["Loading", "The pairs on their way."],
    failed: ["Did not load", "The pairs did not arrive."],
    offline: ["Offline", "What the phone holds; New pair needs a connection."],
  },
  shoe: {
    pair: ["A pair", "Its distance, target, usual sport and its activities, newest first."],
    past: ["Past its target", "Said once, as a distance; nothing else happens."],
    retired: ["Retired", "Offered on no new activity; Use again brings it back."],
    retiring: ["Retiring", "Retire asks for the day, today unless changed."],
    deleting: ["Deleting", "Delete asks, and says its activities stay with no shoes named."],
    "no-activities": ["No activities", "A new pair, with nothing on it yet."],
    "editor-new": ["New pair", "A name, first used, the distance on it, a target, usual for."],
    "editor-filled": ["Editing", "A pair with a starting distance and a target."],
    "usual-moved": [
      "Usual pair moved",
      "Choosing Run, which the Blue trail pair holds: saving moves it, and says so.",
    ],
    conflict: ["Changed elsewhere", "Changed on another device since it was opened."],
    offline: ["Offline", "Retire, Edit and Delete need a connection."],
  },
  mapSettings: {
    "no-file": ["No map file", "What a map file is, and where its steps are."],
    file: ["A map file", "Its size, its area in words and as an outline, the credit, the switch."],
    off: ["Switched off", "A file, with the map turned off for activities."],
    member: ["For a member", "More for a member who is not an admin: there is no Map row."],
    offline: ["Offline", "Changing this needs a connection."],
  },
} as const;

/** Words only the activity mocks need. */
export const activityMockNotes = {
  weather: "Partly cloudy, 38°F, wind 9 mph from the northwest",
  mapStandIn:
    "A plain fill stands in for the map here. On the phone the map is drawn from the install's own file (T3.24).",
  session: "Week 3, session 2",
  sessionName: "First 5K · Week 3, session 2",
  testName: "Timed 5 km, 30 Nov",
  program: "First 5K",
} as const;
