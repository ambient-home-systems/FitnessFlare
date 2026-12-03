import { useBlocker } from "@tanstack/react-router";
import { useCallback, useRef, useState } from "react";

/**
 * Asks before leaving an editor with something unsaved (feature spec §1.1):
 * going anywhere in the app while the draft differs from what it began as
 * opens "Discard changes?"; closing the tab or reloading asks the browser's
 * own question. After a save, `allow()` lets the page move on unasked.
 */
export function useLeaveGuard<T>(initial?: T) {
  // With no starting draft given, the editor's first report is where it began.
  const start = useRef(initial === undefined ? null : JSON.stringify(initial));
  const [dirty, setDirty] = useState(false);
  const leaving = useRef(false);
  const blocker = useBlocker({
    shouldBlockFn: () => dirty && !leaving.current,
    enableBeforeUnload: () => dirty && !leaving.current,
    withResolver: true,
  });
  /** The editor's draft, on each change. */
  const onChange = useCallback((draft: T) => {
    const now = JSON.stringify(draft);
    if (start.current === null) start.current = now;
    setDirty(now !== start.current);
  }, []);
  /** The draft the editor starts again from, after a conflict reset it. */
  const restart = useCallback((draft: T) => {
    start.current = JSON.stringify(draft);
    setDirty(false);
  }, []);
  /** Starts again from the editor's next report, for an editor drawn afresh. */
  const forget = useCallback(() => {
    start.current = null;
    setDirty(false);
  }, []);
  return {
    confirmDiscard: blocker.status === "blocked",
    onChange,
    restart,
    forget,
    onKeepEditing: () => blocker.reset?.(),
    onDiscard: () => blocker.proceed?.(),
    allow: () => {
      leaving.current = true;
    },
  };
}
