import { useSearch } from "@tanstack/react-router";
import { AllNutrientsPage, TodayPage } from "./TodayPage";

// The routes' components: each reads `?date=`, already checked by the route.

export function TodayRoute() {
  const { date } = useSearch({ from: "/today" });
  return <TodayPage date={date} />;
}

export function AllNutrientsRoute() {
  const { date } = useSearch({ from: "/today/nutrients" });
  return <AllNutrientsPage date={date} />;
}
