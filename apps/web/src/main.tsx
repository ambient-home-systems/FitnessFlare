import { onlineManager } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { whenOutOfDate } from "./api/client";
import { databaseOpener, phoneDatabase } from "./api/idb";
import { createPersister, dropOldCopy, indexedDbCacheStore, oldStorage } from "./api/persist";
import { createQueryClient } from "./api/queries";
import { askToKeepStorage, configureWorkoutStore } from "./api/workoutStore";
import { createAppRouter } from "./router";
import { registerServiceWorker, updateApp } from "./sw/register";
import { startTheme } from "./theme/theme";
import "./styles/app.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing #root element");
}

// Before the first render, so the page never shows the wrong theme.
startTheme();

// The query cache assumes a connection until the phone says otherwise, and
// says nothing at start: opened offline, it would ask and fail rather than
// wait and draw what the phone has saved (T1.21).
onlineManager.setOnline(navigator.onLine);

// The copy a release before T3.8 kept in localStorage is dropped unread (the plan's §7.2).
dropOldCopy(oldStorage());
const database = phoneDatabase();
const openDb = database ? databaseOpener(database) : null;
const persister = openDb ? createPersister(indexedDbCacheStore(openDb)) : null;
if (openDb) {
  // The workouts waiting to be sent are kept beside the copy, in the same database.
  configureWorkoutStore(openDb);
  // A phone that keeps what a website stores only when asked is asked (T3.3: an iPhone grants it).
  void askToKeepStorage();
}
if (persister) {
  // A phone closes an app it has hidden without warning: what is waiting is written first.
  window.addEventListener("pagehide", persister.flush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") persister.flush();
  });
}

createRoot(root).render(
  <StrictMode>
    <App router={createAppRouter()} queryClient={createQueryClient()} persister={persister} />
  </StrictMode>,
);

registerServiceWorker();
// An answer that does not fit means the server is on a newer release: change to it.
whenOutOfDate(updateApp);
