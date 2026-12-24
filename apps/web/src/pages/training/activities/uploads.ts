import { LIMITS, newId, SameFileBody } from "@fitnessflare/schema";
import { useSyncExternalStore } from "react";
import { sendActivityFile } from "../../../api/activities";
import { ApiError } from "../../../api/client";
import type { Target } from "../../../ui/AppLink";
import type { FileRefusal, PendingFile } from "./types";

/*
 * Files the member chose that the server does not hold yet (feature spec
 * §63.1, §63.2): refused on the phone, being sent, or answered as one already
 * there or not taken. Kept in memory for this member while the app stays
 * open, so leaving the sheet does not stop a file on its way; once the
 * server has it, the server's list of files says where it stands. Nothing
 * here is saved on the phone.
 */

type Local = PendingFile & { memberId: string };

let files: Local[] = [];
const listeners = new Set<() => void>();

function set(next: Local[]) {
  files = next;
  for (const listener of listeners) listener();
}

function change(id: string, update: Partial<PendingFile> | null) {
  set(
    update === null
      ? files.filter((file) => file.id !== id)
      : files.map((file) => (file.id === id ? ({ ...file, ...update } as Local) : file)),
  );
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** This member's files not yet held by the server, in the order chosen. */
export function useLocalFiles(memberId: string): PendingFile[] {
  const all = useSyncExternalStore(subscribe, () => files);
  return all.filter((file) => file.memberId === memberId);
}

/** Why the phone refuses a file before sending it (§63.1), or null. */
export function refusalOf(file: File): FileRefusal | null {
  if (!/\.(fit|gpx)$/i.test(file.name)) return "type";
  if (file.size === 0) return "empty";
  if (file.size > LIMITS.activityFileBytes) return "big";
  return null;
}

/** Takes a file away from the list: a refusal or a failure the member has read. */
export function dropLocal(id: string): void {
  change(id, null);
}

/**
 * Sends the files chosen, one after another. `waiting` is how many the
 * server already holds for review: past `LIMITS.activitiesToReview` a file is
 * refused with the room left. Each file sent is handed to `onSent`, so the
 * server's list is read again; it then leaves this list.
 */
export async function sendFiles(
  memberId: string,
  chosen: readonly File[],
  waiting: number,
  links: { activity: (id: string) => Target; review: (id: string) => Target },
  onSent: () => void,
): Promise<void> {
  let room = Math.max(LIMITS.activitiesToReview - waiting, 0);
  const queue: { id: string; file: File }[] = [];
  const added: Local[] = [];
  for (const file of chosen) {
    const id = newId();
    const base = { id, name: file.name, memberId };
    const refusal = refusalOf(file);
    if (refusal) {
      added.push({ ...base, state: "refused", reason: refusal });
    } else if (room === 0) {
      added.push({ ...base, state: "refused", reason: "room", roomLeft: 0 });
    } else {
      room--;
      added.push({ ...base, state: "sending", percent: 0 });
      queue.push({ id, file });
    }
  }
  set([...files, ...added]);
  for (const { id, file } of queue) {
    try {
      await sendActivityFile(memberId, {
        assetId: newId(),
        fileId: id,
        file,
        fileName: file.name,
        onProgress: (share) => change(id, { percent: Math.round(share * 100) }),
      });
      change(id, null);
      onSent();
    } catch (error) {
      if (error instanceof ApiError && error.code === "same_file") {
        const same = SameFileBody.safeParse(error.body);
        const link = same.success
          ? same.data.activityId
            ? links.activity(same.data.activityId)
            : same.data.fileId
              ? links.review(same.data.fileId)
              : null
          : null;
        change(id, link ? { state: "duplicate", link } : { state: "failed", reason: "server" });
      } else if (error instanceof ApiError && error.code === "too_many_files") {
        change(id, { state: "refused", reason: "room", roomLeft: 0 });
      } else {
        change(id, { state: "failed", reason: "server" });
      }
    }
  }
}

/** For tests: forget every file. */
export function resetLocalFiles(): void {
  set([]);
}
