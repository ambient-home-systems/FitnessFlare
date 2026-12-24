import {
  type Activity,
  EnrolmentResponse,
  EnrolmentsResponse,
  type LocalDate,
  type MarkSessionRequest,
  type MoveWeekRequest,
  type ProgramDone,
  type StartProgramRequest,
  type StopProgramRequest,
  type UpdateEnrolmentRequest,
  wearsShoes,
} from "@fitnessflare/schema";
import { useQuery } from "@tanstack/react-query";
import { api } from "./client";
import { recentActivities } from "./fitness";
import { keys } from "./queries";

/*
 * Run programs (T3.25, feature spec §70) on T3.18's routes: the program in
 * progress and earlier ones, read once and kept on the phone, so Today's
 * session and the timer need no connection; every change (a start, a mark,
 * the weekdays, a week repeated or moved, a stop) needs one, and answers the
 * program as it then is.
 */

const base = (profileId: string) => `/profiles/${encodeURIComponent(profileId)}/program-enrolments`;

/** The program in progress, or none, and earlier programs. */
export function usePrograms(profileId: string) {
  return useQuery({
    queryKey: keys.programs(profileId),
    queryFn: ({ signal }) => api(base(profileId), { schema: EnrolmentsResponse, signal }),
  });
}

export function startProgram(profileId: string, body: StartProgramRequest) {
  return api(base(profileId), { method: "POST", body, schema: EnrolmentResponse });
}

const one = (profileId: string, id: string) => `${base(profileId)}/${encodeURIComponent(id)}`;

export function changeWeekdays(profileId: string, id: string, body: UpdateEnrolmentRequest) {
  return api(one(profileId, id), { method: "PUT", body, schema: EnrolmentResponse });
}

export function stopProgram(profileId: string, id: string, body: StopProgramRequest) {
  return api(`${one(profileId, id)}/stop`, { method: "POST", body, schema: EnrolmentResponse });
}

export function repeatWeek(profileId: string, id: string, version: number) {
  return api(`${one(profileId, id)}/repeat-week`, {
    method: "POST",
    body: { version },
    schema: EnrolmentResponse,
  });
}

export function moveWeek(profileId: string, id: string, body: MoveWeekRequest) {
  return api(`${one(profileId, id)}/move-week`, {
    method: "POST",
    body,
    schema: EnrolmentResponse,
  });
}

export function markSession(
  profileId: string,
  id: string,
  session: string,
  body: MarkSessionRequest,
) {
  return api(`${one(profileId, id)}/sessions/${encodeURIComponent(session)}`, {
    method: "PUT",
    body,
    schema: EnrolmentResponse,
  });
}

export function unmarkSession(profileId: string, id: string, session: string, version: number) {
  return api(`${one(profileId, id)}/sessions/${encodeURIComponent(session)}?version=${version}`, {
    method: "DELETE",
    schema: EnrolmentResponse,
  });
}

/** At most this many activities are offered to do a session, the latest first. */
export const SESSION_ACTIVITIES_SHOWN = 12;

/**
 * "Use an activity" on a session (§70.2): the member's runs, walks and hikes
 * of the last weeks that do no session of the program yet, the latest first.
 */
export function useSessionActivities(
  profileId: string,
  today: LocalDate,
  done: ProgramDone,
  enabled: boolean,
) {
  const used = new Set(
    Object.values(done).flatMap((mark) => (mark.kind === "activity" ? [mark.activityId] : [])),
  );
  const query = useQuery({
    queryKey: keys.sessionActivities(profileId, today),
    enabled,
    queryFn: async ({ signal }): Promise<Activity[]> =>
      (await recentActivities(profileId, today, signal))
        .filter((activity) => wearsShoes(activity.sport))
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
  });
  return {
    ...query,
    data: query.data
      ?.filter((activity) => !used.has(activity.id))
      .slice(0, SESSION_ACTIVITIES_SHOWN),
  };
}
