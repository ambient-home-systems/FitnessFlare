/**
 * The words of the Foods place, the food editor and meals (T1.4, feature spec
 * §7 to §9). Numbers arrive formatted, each with its unit's symbol.
 */
export const foodsStrings = {
  library: {
    title: "Foods",
    kinds: { label: "Show", foods: "Foods", meals: "Meals" },
    search: { foods: "Search foods", meals: "Search meals" },
    filters: {
      label: "Whose",
      all: "All",
      yours: "Yours",
      household: "Household",
      favourites: "Favourites",
    },
    newFood: "New food",
    newMeal: "New meal",
    empty: {
      foods: "You have no foods yet, and nobody in the household has shared one.",
      meals: "You have no meals yet, and nobody in the household has shared one.",
      filtered: "Nothing here with this filter.",
      search: (query: string) => `Nothing matches “${query}”.`,
    },
    loadFailed: {
      title: "The library did not load",
      body: "Your foods and the household's did not arrive. Check the connection and try again.",
    },
  },

  /** A food or a meal, opened from the library. */
  item: {
    back: "Foods",
    log: "Log",
    edit: "Edit",
    delete: "Delete",
    copy: "Make my own copy",
    copyHint: "Only its maker can change a household food. A copy is yours to change.",
    privateHint: "Private: only you see this.",
    householdHint: "The household sees this. Only you can change it.",
    sharedHint: "From the household. Its maker can change it; nothing says who.",
    nutrients: "Nutrients",
    per: (basis: string) => `Per ${basis}`,
    portions: "Portions",
    noPortions: "No portions. It is logged by its basis.",
    defaultPortion: "Default",
    portionSize: (name: string, size: string) => `${name}, ${size}`,
    note: "Note",
    barcode: "Barcode",
    deleting: "Deleting…",
    loadFailed: {
      title: "This did not load",
      body: "Check the connection and try again.",
    },
    gone: {
      title: "This is no longer here",
      body: "It was deleted, or made private by the member who made it.",
    },
    needsConnection: "Changing this needs a connection.",
  },

  /** Deleting a food or a meal (feature spec §7). */
  remove: {
    foodTitle: (name: string) => `Delete ${name}?`,
    mealTitle: (name: string) => `Delete ${name}?`,
    keepsDiary: "Your diary keeps what you logged.",
    leavesMeals: (count: number) =>
      count === 1
        ? "This food leaves 1 of your meals."
        : `This food leaves ${count} of your meals.`,
    othersMeals: "In other members' meals it shows as no longer available.",
    confirm: "Delete",
    cancel: "Keep it",
    failed: "It could not be deleted. Nothing changed; try again.",
  },

  editor: {
    newTitle: "New food",
    editTitle: "Edit food",
    copyTitle: "Your copy",
    sections: {
      what: "What it is",
      basis: "Basis",
      nutrients: "Nutrients",
      more: "More nutrients",
      portions: "Portions",
      note: "Note",
      sharing: "Sharing",
    },
    name: "Name",
    brand: "Brand",
    optional: "Optional",
    barcode: "Barcode",
    barcodeHint: "The digits under the bars.",
    basisIntro: "Nutrients are for",
    basisHint: "What the label uses: 100 g, 250 ml, or 1 bar.",
    basisAmount: "Amount",
    basisUnit: "Unit",
    basisUnits: { g: "g", ml: "ml", count: "of something counted" },
    basisLabel: "What is counted",
    basisLabelHint: "One word, such as bar or slice.",
    energy: (symbol: string) => `Energy (${symbol})`,
    nutrient: (name: string, symbol: string) => `${name} (${symbol})`,
    blankIsUnknown:
      "Leave a box blank when the label does not say. Blank means not known, not zero.",
    portionsHint: (basis: string) => `How much of the basis each is, in ${basis}.`,
    portionName: "Name",
    plural: "Plural",
    pluralHint: "For more than one, as in “2 bars”.",
    portionSize: (unit: string) => `Size (${unit})`,
    portionDefault: "Default",
    portionRemove: (name: string) => `Remove the portion ${name}`,
    portionUnnamed: "unnamed",
    addPortion: "Add a portion",
    noteHint: "Shown on the log sheet. The household sees it unless the food is private.",
    private: "Private",
    privateOn: "Only you see this food.",
    privateOff: "Everyone in the household sees this food. Only you can change it.",
    save: "Save",
    saving: "Saving…",
    delete: "Delete food",
    problems: {
      required: "This is needed.",
      notANumber: "Type a number.",
      negative: "This cannot be less than 0.",
      digits: "A barcode is digits only.",
      tooMany: "A food has at most 20 portions.",
      notMore: "Type an amount more than 0.",
      summary: "Some boxes need a look. Each one says what is wrong.",
    },
    energyCheck: (energy: string) => `These macros come to about ${energy}. Check the label.`,
    failed: "The food could not be saved. What you typed is still here; try again.",
    conflict:
      "This food was changed on another device. It now shows as it stands there, and nothing was overwritten.",
    needsConnection: "Saving needs a connection. What you typed stays here.",
    discard: {
      title: "Discard changes?",
      body: "What you typed since opening this is not saved.",
      keep: "Keep editing",
      discard: "Discard",
    },
  },

  meal: {
    items: "Items",
    totals: "Totals",
    totalsHint: "Worked out from its items as they are now.",
    unavailable: "No longer available",
    unavailableHint:
      "Deleted, or made private by the member who made it. It adds nothing and is not logged.",
    /** An inner meal's line: how many items it has, and how many of it. */
    innerMeal: (count: number, servings: string) =>
      count === 1 ? `Meal, 1 item, × ${servings}` : `Meal, ${count} items, × ${servings}`,
  },

  mealEditor: {
    newTitle: "New meal",
    editTitle: "Edit meal",
    name: "Name",
    note: "Note",
    items: "Items",
    noItems: "Add the foods you eat together.",
    addFood: "Add food",
    addMeal: "Add meal",
    amount: "Amount",
    servings: "Servings",
    unit: "Unit",
    moveUp: (name: string) => `Move ${name} up`,
    moveDown: (name: string) => `Move ${name} down`,
    remove: (name: string) => `Remove ${name}`,
    removeUnavailable: "Remove",
    private: "Private",
    privateOn: "Only you see this meal.",
    privateOff: "Everyone in the household sees this meal. Only you can change it.",
    save: "Save",
    saving: "Saving…",
    delete: "Delete meal",
    nameRequired: "A meal needs a name.",
    failed: "The meal could not be saved. What you typed is still here; try again.",
    needsConnection: "Saving needs a connection. What you typed stays here.",
    pickFood: {
      title: "Add food",
      search: "Search your foods",
      hint: "Foods in the library. A food from online is saved from Add food first.",
      none: (query: string) => `Nothing matches “${query}”.`,
    },
    pickMeal: {
      title: "Add meal",
      hint: "A meal can hold meals three deep, and never itself.",
      itself: "Holds this meal",
      depth: "Would make it more than three deep",
      none: "No other meal to add.",
    },
    privateFood: {
      title: "This meal holds a private food",
      body: "The household will see that the meal holds a food they cannot open.",
      makePrivate: "Make the meal private",
      share: "Share anyway",
    },
  },

  /** Logging a meal (feature spec §9.3). */
  mealLog: {
    howMuch: "How much of it",
    howMuchHint: "1 is the meal as made. A half logs every item at half its amount.",
    half: "½",
    halfLabel: "Half",
    one: "1",
    meal: "Meal",
    day: "Day",
    comesTo: "What it comes to",
    log: "Log",
    logging: "Logging…",
    entries: (count: number) =>
      count === 1
        ? "Adds 1 entry to the diary."
        : `Adds ${count} entries to the diary, one row on Today.`,
    skipped: (count: number) =>
      count === 1
        ? "1 item is no longer available and is skipped."
        : `${count} items are no longer available and are skipped.`,
    tooSmall: "Type an amount more than 0.",
    failed: "The meal could not be logged. Nothing was added; try again.",
    needsConnection: "Logging needs a connection.",
  },
} as const;
