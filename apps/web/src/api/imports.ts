import {
  AssetResponse,
  type CreateImportRequest,
  type ExerciseNamesRequest,
  type ImportAnswers,
  ImportDetail,
  ImportsResponse,
  type SavedMapping,
  SavedMappingResponse,
  SavedMappingsResponse,
  type StartImportRequest,
} from "@fitnessflare/schema";
import { useQuery } from "@tanstack/react-query";
import { sha256Of } from "./checkIn";
import { api, upload } from "./client";
import { keys } from "./queries";

/*
 * What importing asks of the API and sends to it (T2.21, feature spec §31):
 * the member's imports, one import at the step it is on, the household's
 * saved mappings, and each step's answer. Every path names the signed-in
 * member's own profile, and every key begins with their ID. Nothing here is
 * kept on the phone: importing needs a connection (§31.8).
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}`;

/** How often an import at work is asked about again, in milliseconds. */
export const POLL_MS = 2000;

/** The member's imports, the newest first. Asked again while one is at work. */
export function useImports(profileId: string) {
  return useQuery({
    queryKey: keys.imports(profileId),
    queryFn: ({ signal }) => api(`${base(profileId)}/imports`, { schema: ImportsResponse, signal }),
    refetchInterval: (query) =>
      query.state.data?.imports.some((i) => AT_WORK.includes(i.status)) ? POLL_MS : false,
  });
}

/** The statuses in which a job is doing something the member waits for. */
const AT_WORK: readonly string[] = ["reading", "importing", "undoing"];

/** One import at the step it is on. Asked again while its job is at work. */
export function useImport(profileId: string, id: string) {
  return useQuery({
    enabled: profileId !== "",
    queryKey: keys.import(profileId, id),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/imports/${encodeURIComponent(id)}`, { schema: ImportDetail, signal }),
    refetchInterval: (query) =>
      query.state.data && AT_WORK.includes(query.state.data.import.status) ? POLL_MS : false,
  });
}

/** The household's saved mappings, for any member (§31.3). They hold no member's data. */
export function useSavedMappings(profileId: string) {
  return useQuery({
    queryKey: keys.savedMappings(profileId),
    queryFn: ({ signal }) => api("/import-mappings", { schema: SavedMappingsResponse, signal }),
  });
}

/**
 * Sends a file in the two steps of T0.9 (declare it, then send its bytes,
 * with how far it has got), then starts its import. The IDs are made by the
 * caller once per file, so trying again after a dropped answer makes one
 * import. A 409 `import_open` names the import that is still open.
 */
export async function sendImportFile(
  profileId: string,
  input: {
    assetId: string;
    importId: string;
    file: Blob;
    fileName: string;
    kind: CreateImportRequest["kind"];
    signal?: AbortSignal;
    onProgress?: (share: number) => void;
  },
) {
  const sha256 = await sha256Of(input.file);
  const { asset } = await api(`${base(profileId)}/assets`, {
    method: "POST",
    body: { id: input.assetId, kind: "import", bytes: input.file.size, sha256 },
    schema: AssetResponse,
    signal: input.signal,
  });
  if (asset.status !== "stored") {
    await upload(`${base(profileId)}/assets/${input.assetId}/content`, input.file, {
      schema: AssetResponse,
      signal: input.signal,
      onProgress: input.onProgress,
    });
  }
  input.onProgress?.(1);
  return startFromFile(profileId, {
    id: input.importId,
    assetId: input.assetId,
    kind: input.kind,
    fileName: input.fileName,
  });
}

/** Starts an import of a file already sent: a new one, or the same file again (§31.6). */
export function startFromFile(profileId: string, body: CreateImportRequest) {
  return api(`${base(profileId)}/imports`, { method: "POST", body, schema: ImportDetail });
}

const step = (profileId: string, id: string, what: string) =>
  `${base(profileId)}/imports/${encodeURIComponent(id)}/${what}`;

export function sendMapping(profileId: string, id: string, body: ImportAnswers) {
  return api(step(profileId, id, "mapping"), { method: "POST", body, schema: ImportDetail });
}

/** A workout file's exercise names, each answered (T3.26, feature spec §74.2). */
export function sendExerciseNames(profileId: string, id: string, body: ExerciseNamesRequest) {
  return api(step(profileId, id, "exercises"), { method: "POST", body, schema: ImportDetail });
}

export function startImport(profileId: string, id: string, body: StartImportRequest) {
  return api(step(profileId, id, "start"), { method: "POST", body, schema: ImportDetail });
}

/** "Cancel import" before writing, "Stop" while writing. */
export function cancelImport(profileId: string, id: string) {
  return api(step(profileId, id, "cancel"), { method: "POST", schema: ImportDetail });
}

export function retryImport(profileId: string, id: string) {
  return api(step(profileId, id, "retry"), { method: "POST", schema: ImportDetail });
}

/** "Undo this import", as a job whose ID the phone makes once. */
export function undoImport(profileId: string, id: string, undoId: string) {
  return api(step(profileId, id, "undo"), {
    method: "POST",
    body: { id: undoId },
    schema: ImportDetail,
  });
}

/** The address of the rows not imported, downloaded as a file (§31.4). */
export function badRowsHref(profileId: string, id: string): string {
  return `/api/v1${step(profileId, id, "bad-rows")}`;
}

/** A saved mapping made or replaced, by the owner or an admin. */
export function saveMapping(mapping: SavedMapping) {
  return api(`/admin/import-mappings/${encodeURIComponent(mapping.id)}`, {
    method: "PUT",
    body: mapping,
    schema: SavedMappingResponse,
  });
}

export function renameMapping(id: string, name: string) {
  return api(`/admin/import-mappings/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: { name },
    schema: SavedMappingResponse,
  });
}

export function deleteMapping(id: string) {
  return api(`/admin/import-mappings/${encodeURIComponent(id)}`, { method: "DELETE" });
}
