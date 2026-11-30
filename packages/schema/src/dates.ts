import { z } from "zod";

/**
 * A day as the member sees it: `YYYY-MM-DD`, chosen by the client in the
 * member's own time zone. The server never works out a diary's "today" from a
 * UTC clock (implementation plan §3).
 *
 * T0.8 added this schema for water entries and grants' end dates; T0.4 owns
 * the rest of the module.
 */
export const LocalDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Not a date")
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number) as [number, number, number];
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, "Not a date");
export type LocalDate = z.infer<typeof LocalDate>;
