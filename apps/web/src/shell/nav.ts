import {
  Apple,
  CalendarDays,
  ChartLine,
  Ellipsis,
  type LucideIcon,
  Plus,
  Target,
} from "lucide-react";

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

/**
 * Phase 2's tab bar as decision 6 has it (feature spec §19): Trends in
 * Goals' place, Goals under More. Drawn on the mock screens (T2.9) beside
 * the bar as it is, so the owner chooses at the design gate with both in
 * hand; nothing in the app uses it before then.
 */
export const TRENDS_PLACES = ["today", "foods", "log", "trends", "more"] as const;
export type TabPlace = Place | "trends";

export const TRENDS_ICON: LucideIcon = ChartLine;
