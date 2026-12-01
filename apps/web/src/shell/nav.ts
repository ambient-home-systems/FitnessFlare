import { Apple, CalendarDays, Ellipsis, type LucideIcon, Plus, Target } from "lucide-react";

/** The five places along the bottom (apps/web/DESIGN.md, Navigation). */
export const PLACES = ["today", "foods", "log", "goals", "more"] as const;
export type Place = (typeof PLACES)[number];

/**
 * Each place's icon: 24 px line icons from Lucide, with a 2 px stroke and
 * round ends, as in the approved sketch. Log is the round accent button in
 * the middle, with no visible label.
 */
export const PLACE_ICONS: Record<Place, LucideIcon> = {
  today: CalendarDays,
  foods: Apple,
  log: Plus,
  goals: Target,
  more: Ellipsis,
};
