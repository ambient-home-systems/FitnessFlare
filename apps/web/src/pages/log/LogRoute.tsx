import { useSearch } from "@tanstack/react-router";
import { AddFoodPage } from "./AddFoodPage";
import { ScanPage } from "./ScanPage";

// The routes' components: each reads `?date=` and `?meal=`, already checked by the route.

export function LogRoute() {
  const { date, meal } = useSearch({ from: "/log" });
  return <AddFoodPage date={date} meal={meal} />;
}

export function ScanRoute() {
  const { date, meal } = useSearch({ from: "/log/scan" });
  return <ScanPage date={date} meal={meal} />;
}
