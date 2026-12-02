/**
 * The words of Add food, the log sheet and scanning (T1.3, feature spec §4
 * to §6). Numbers arrive formatted, each with its unit's symbol.
 */
export const logStrings = {
  title: "Add food",
  /** Where the food will be logged: the meal and the day, changeable here. */
  target: {
    label: "Logging to",
    meal: "Meal",
    day: "Day",
  },
  search: {
    label: "Search foods",
    hint: "Your foods first, then the household's.",
    scan: "Scan",
    scanLabel: "Scan a barcode",
    clear: "Clear the search",
  },
  lists: {
    label: "Show",
    recent: "Recent",
    favourites: "Favourites",
    meals: "Meals",
    empty: {
      recent: "Foods you log will show here.",
      favourites: "Star a food when you log it, and it will show here.",
      meals: "Meals you or the household make will show here.",
    },
  },
  newFood: "New food",
  newFoodNamed: (name: string) => `New food called “${name}”`,
  rows: {
    /** Under a row: the brand, the energy for its basis. */
    perBasis: (energy: string, basis: string) => `${energy} per ${basis}`,
    lastLogged: (amount: string, energy: string) => `${amount}, ${energy}`,
    withBrand: (brand: string, rest: string) => `${brand} · ${rest}`,
    mealItems: (count: number, energy: string) =>
      count === 1 ? `Meal, 1 item, ${energy}` : `Meal, ${count} items, ${energy}`,
    favourite: "Favourite",
  },
  marks: {
    yours: "Yours",
    household: "Household",
    private: "Private",
    openFoodFacts: "Open Food Facts",
    usda: "USDA",
  },
  results: {
    library: "Your foods and the household's",
    searching: "Searching your foods…",
    noLibrary: (query: string) => `None of your foods or the household's match “${query}”.`,
    online: (query: string) => `Search online for “${query}”`,
    onlineNeedsConnection:
      "Searching online needs a connection. Your foods on this phone are searched.",
    providerLoading: (provider: string) => `Asking ${provider}…`,
    providerDown: (provider: string) =>
      `${provider} did not answer. The other results are still here; try again in a while.`,
    providerNone: (provider: string, query: string) => `${provider} has nothing for “${query}”.`,
    nothing: (query: string) => `Nothing found for “${query}”.`,
    tryAgain: "Try again",
    source: (provider: string) => `From ${provider}`,
  },
  /** The log sheet (feature spec §5). */
  sheet: {
    star: (name: string) => `Add ${name} to favourites`,
    unstar: (name: string) => `Remove ${name} from favourites`,
    amount: "Amount",
    unit: "Unit",
    comesTo: "What it comes to",
    allNutrients: "All nutrients",
    meal: "Meal",
    day: "Day",
    foodNote: "About this food",
    note: "Note on this entry",
    noteHint: "Only on this entry, not on the food.",
    log: "Log",
    logging: "Logging…",
    save: "Save to my foods",
    saving: "Saving…",
    savedHint: "Saved foods are the household's, unless you make them private.",
    tooSmall: "Type an amount more than 0.",
    tooLarge: "That is more than 100,000. Check the amount.",
    failed: "This could not be logged. What you typed is still here; try again.",
    needsConnection: "Logging needs a connection. What you typed stays here.",
    otherSources: "Other sources",
    unknownNutrients:
      "This source does not state every nutrient. A dash means not known, not zero.",
  },
  /** Comparing one barcode across sources (feature spec §6). */
  sources: {
    title: "Other sources",
    intro: (code: string) => `What each source says about ${code}. Looking saves nothing.`,
    per100g: "per 100 g",
    per100ml: "per 100 ml",
    perBasis: (basis: string) => `per ${basis}`,
    energy: "Energy",
    use: "Use this",
    chooseFrom: (source: string) => `Use this: ${source}`,
    using: "In use",
    down: (provider: string) => `${provider} did not answer.`,
    none: (provider: string) => `${provider} has nothing for this barcode.`,
  },
  scan: {
    title: "Scan",
    back: "Add food",
    camera: "Camera",
    asking: "Waiting for the camera. Your iPhone asks first; the picture never leaves it.",
    point: "Point the camera at the barcode.",
    light: "Turn the light on",
    lightOff: "Turn the light off",
    looking: (code: string) => `Looking up ${code}…`,
    typeNumber: "Type the number",
    typeHint: "The digits under the barcode.",
    lookUp: "Look up",
    badNumber: "A barcode on food has 8, 12 or 13 digits.",
    several: (code: string) => `More than one food has ${code}`,
    severalHint: "Choose the one you have.",
    notFound: (code: string) => `No food found for ${code}.`,
    scanAgain: "Scan again",
    searchByName: "Search by name",
    refused: "The camera is turned off for FitnessFlare.",
    refusedHow:
      "To scan, open the iPhone's Settings, find Safari, then Camera, and choose Allow. Until then, type the number.",
    offline:
      "You are offline. Your foods on this phone are looked up; Open Food Facts waits for a connection.",
  },
} as const;
