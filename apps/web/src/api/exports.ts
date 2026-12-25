import { ExportResponse, ExportView } from "@fitnessflare/schema";
import { useQuery } from "@tanstack/react-query";
import { api } from "./client";
import { POLL_MS } from "./imports";
import { keys } from "./queries";

/*
 * What the export asks of the API (T2.17's routes, feature spec §32): the
 * member's export and how many progress photos they have, making one,
 * deleting it, and where its file is downloaded from. Every path names the
 * signed-in member's own profile, and the key begins with their ID. Nothing
 * here is kept on the phone: the export needs a connection.
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}/exports`;

/** The member's export, asked again every two seconds while it is being made. */
export function useExport(profileId: string) {
  return useQuery({
    queryKey: keys.export(profileId),
    queryFn: ({ signal }) => api(base(profileId), { schema: ExportResponse, signal }),
    refetchInterval: (query) => (query.state.data?.export?.status === "making" ? POLL_MS : false),
  });
}

/**
 * Makes an export, replacing the one there. The ID is made once per press,
 * so trying again after a dropped answer makes one export. A 409
 * `export_running` means one is already being made.
 */
export function makeExport(profileId: string, id: string, photos: boolean, tracks = false) {
  return api(base(profileId), {
    method: "POST",
    body: { id, photos, tracks },
    schema: ExportView,
  });
}

/** "Delete now": the export's file is removed, and the export with it. */
export function deleteExport(profileId: string, id: string) {
  return api(`${base(profileId)}/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** The address "Download" leads to: the zip itself, never shown inline. */
export function exportFileHref(profileId: string, id: string): string {
  return `/api/v1${base(profileId)}/${encodeURIComponent(id)}/file`;
}
