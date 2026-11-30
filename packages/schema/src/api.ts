import { z } from "zod";

/** `GET /api/v1/health`: answers without sign-in, and says only that the Worker is up. */
export const HealthResponse = z.object({ status: z.literal("ok") });
export type HealthResponse = z.infer<typeof HealthResponse>;
