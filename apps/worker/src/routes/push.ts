import {
  Id,
  type PushSubscriptionResponse,
  type PushSubscriptionsResponse,
  PutPushSubscriptionRequest,
  PutTimerAlertRequest,
  TIMER_ALERT_AHEAD_MS,
  TIMER_ALERT_LATE_MS,
  type TimerAlertResponse,
} from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import type { AppEnv } from "../auth/types";
import {
  deletePushSubscription,
  deleteTimerAlert,
  listPushSubscriptions,
  putPushSubscription,
  putTimerAlert,
} from "../data";
import { errorBody, jsonBody, notFound } from "../http";
import { queueAlert } from "../jobs/queue";
import { pushKeysOf } from "../push";
import { profileRoute } from "./profiles";

// Alerts on a locked phone (Phase 3 plan §8.1, T3.32), at
// `/api/v1/profiles/:profileId/push-subscriptions` and `/timer-alerts`. A
// phone saves its subscription once the member allows alerts; then each
// rest or timer puts its alert, moves it and cancels it, by the phone's own
// ID, and the queue sends it at its moment.

const idTaken = (c: Context<AppEnv>) =>
  c.json(errorBody("id_taken", "That ID is already in use"), 409);

/** `/api/v1/profiles/:profileId/push-subscriptions` */
export const pushSubscriptionRoutes = new Hono<AppEnv>()
  .get("/", profileRoute("push_subscriptions", "read"), async (c) => {
    const keys = pushKeysOf(c.env);
    const body: PushSubscriptionsResponse = {
      publicKey: keys?.publicKey ?? null,
      subscriptions: await listPushSubscriptions(c.get("scope")),
    };
    return c.json(body);
  })
  .put(
    "/:id",
    profileRoute("push_subscriptions", "write"),
    jsonBody(PutPushSubscriptionRequest),
    async (c) => {
      const id = c.req.param("id");
      if (!Id.safeParse(id).success) return notFound(c);
      if (pushKeysOf(c.env) === null) {
        return c.json(errorBody("not_set_up", "Alerts are not set up on this install"), 503);
      }
      const result = await putPushSubscription(c.get("scope"), id, c.req.valid("json"));
      if ("tooMany" in result) {
        return c.json(errorBody("too_many", "Alerts are on for the most phones there can be"), 422);
      }
      if ("idTaken" in result) return idTaken(c);
      const body: PushSubscriptionResponse = { subscription: result.saved };
      return c.json(body, result.created ? 201 : 200);
    },
  )
  .delete("/:id", profileRoute("push_subscriptions", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deletePushSubscription(c.get("scope"), id);
    return c.body(null, 204);
  });

/** `/api/v1/profiles/:profileId/timer-alerts` */
export const timerAlertRoutes = new Hono<AppEnv>()
  .put("/:id", profileRoute("timer_alerts", "write"), jsonBody(PutTimerAlertRequest), async (c) => {
    const id = c.req.param("id");
    if (!Id.safeParse(id).success) return notFound(c);
    const input = c.req.valid("json");
    const now = new Date();
    const due = Date.parse(input.dueAt);
    if (due < now.getTime() - TIMER_ALERT_LATE_MS || due > now.getTime() + TIMER_ALERT_AHEAD_MS) {
      return c.json(
        errorBody("out_of_range", "An alert is for a moment from now to a few hours ahead", [
          { path: ["dueAt"], message: "Not between now and a few hours ahead" },
        ]),
        422,
      );
    }
    const scope = c.get("scope");
    const result = await putTimerAlert(scope, id, input, now);
    if ("tooMany" in result) {
      return c.json(errorBody("too_many", "There are the most alerts waiting there can be"), 422);
    }
    if ("idTaken" in result) return idTaken(c);

    // Queued only when the install has its keys and a phone of the
    // member's would receive it: otherwise the phone says that a locked
    // phone gives no alert.
    let queued = false;
    if (pushKeysOf(c.env) !== null && (await listPushSubscriptions(scope)).length > 0) {
      try {
        await queueAlert(c.env, scope, result.saved, now);
        queued = true;
      } catch (error) {
        console.error("alerts: could not queue an alert", error);
      }
    }
    const body: TimerAlertResponse = { alert: result.saved, queued };
    return c.json(body);
  })
  .delete("/:id", profileRoute("timer_alerts", "write"), async (c) => {
    const id = c.req.param("id");
    if (Id.safeParse(id).success) await deleteTimerAlert(c.get("scope"), id);
    return c.body(null, 204);
  });
