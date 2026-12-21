/**
 * The storage check (T3.3): a page for staging only, never merged, that finds
 * out what an iPhone keeps for the installed app. Its words are plain and
 * meant for the owner reading it once.
 */
export const storageCheck = {
  row: "Storage check",
  title: "Storage check",
  intro:
    "This page tries how the phone keeps this app's storage. It writes a small test record in this app's IndexedDB each time it opens, and reads back what earlier visits left.",
  installed: "Opened from the home screen",
  persisted: "Storage kept (persisted)",
  persistAnswer: "Answer when asked to keep it",
  notAsked: "Not asked yet",
  ask: "Ask to keep storage",
  usage: "Used of quota",
  visits: "Visits recorded",
  firstVisit: "First visit",
  sample: "Test record of 1 MB",
  sampleIntact: "Intact",
  sampleWritten: "Written now",
  sampleBroken: "Damaged",
  localStorage: "localStorage marker",
  present: "Present",
  absent: "Absent, written now",
  yes: "Yes",
  no: "No",
  unknown: "Not available",
  history: "Recent visits",
  homeScreen: "Home screen",
  browser: "Browser",
  copy: "Copy the results",
  copied: "Copied",
  failed: (reason: string) => `IndexedDB failed: ${reason}`,
} as const;
