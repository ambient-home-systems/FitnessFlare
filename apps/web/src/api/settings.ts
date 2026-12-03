import {
  type CreateCustomNutrientRequest,
  type CreateMealTypeRequest,
  type CreateWaterContainerRequest,
  CustomNutrientResponse,
  MealTypeEntriesResponse,
  MealTypeResponse,
  MemberResponse,
  type PutSettingsRequest,
  SettingsResponse,
  type UpdateMealTypeRequest,
  type UpdateMeRequest,
  type UpdateWaterContainerRequest,
  WaterContainerResponse,
  WaterContainersResponse,
} from "@fitnessflare/schema";
import { useQuery } from "@tanstack/react-query";
import { api } from "./client";
import { keys } from "./queries";

/*
 * What the Food and units settings under More send (T1.20): the member's
 * settings, their meal types, custom nutrients and water containers, and their
 * own time zone. Every path names the signed-in member's own profile, or
 * `/me`, and every key begins with their ID.
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}`;

/** The whole settings, naming the version read (0 before any are saved). */
export function putSettings(profileId: string, body: PutSettingsRequest) {
  return api(`${base(profileId)}/settings`, { method: "PUT", body, schema: SettingsResponse });
}

/** The member's own time zone, naming the version of their row they read. */
export function putTimeZone(body: UpdateMeRequest) {
  return api("/me", { method: "PATCH", body, schema: MemberResponse });
}

/** How many entries a meal type has, asked before its delete question is drawn. */
export function mealTypeEntries(profileId: string, id: string) {
  return api(`${base(profileId)}/meal-types/${id}/entries`, { schema: MealTypeEntriesResponse });
}

export function createMealType(profileId: string, body: CreateMealTypeRequest) {
  return api(`${base(profileId)}/meal-types`, { method: "POST", body, schema: MealTypeResponse });
}

export function updateMealType(profileId: string, id: string, body: UpdateMealTypeRequest) {
  return api(`${base(profileId)}/meal-types/${id}`, {
    method: "PATCH",
    body,
    schema: MealTypeResponse,
  });
}

/** Deletes a meal type; one with entries moves them to another or deletes them too. */
export function deleteMealType(
  profileId: string,
  id: string,
  then: { kind: "move"; to: string } | { kind: "delete" },
) {
  const query =
    then.kind === "move" ? `entries=move&to=${encodeURIComponent(then.to)}` : "entries=delete";
  return api(`${base(profileId)}/meal-types/${id}?${query}`, { method: "DELETE" });
}

export function createCustomNutrient(profileId: string, body: CreateCustomNutrientRequest) {
  return api(`${base(profileId)}/custom-nutrients`, {
    method: "POST",
    body,
    schema: CustomNutrientResponse,
  });
}

/** Deletes one of the member's own nutrients; the amounts given in it go with it. */
export function deleteCustomNutrient(profileId: string, id: string) {
  return api(`${base(profileId)}/custom-nutrients/${id}`, { method: "DELETE" });
}

/** The member's water containers, in their order. */
export function useContainers(profileId: string) {
  return useQuery({
    queryKey: keys.containers(profileId),
    queryFn: ({ signal }) =>
      api(`${base(profileId)}/water-containers`, { schema: WaterContainersResponse, signal }),
  });
}

export function createContainer(profileId: string, body: CreateWaterContainerRequest) {
  return api(`${base(profileId)}/water-containers`, {
    method: "POST",
    body,
    schema: WaterContainerResponse,
  });
}

export function updateContainer(profileId: string, id: string, body: UpdateWaterContainerRequest) {
  return api(`${base(profileId)}/water-containers/${id}`, {
    method: "PATCH",
    body,
    schema: WaterContainerResponse,
  });
}

/** Deletes a container; water already logged with it stays as it was. */
export function deleteContainer(profileId: string, id: string) {
  return api(`${base(profileId)}/water-containers/${id}`, { method: "DELETE" });
}
