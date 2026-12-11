import { useParams, useSearch } from "@tanstack/react-router";
import { CategoriesPage, WhatToShowPage } from "./CheckInSettingsPages";
import { MeasurementHistoryPage, VitalHistoryPage, WeightHistoryPage } from "./HistoryPage";

// The routes' components (T2.18): each reads what the route has already checked.

export function WeightHistoryRoute() {
  return <WeightHistoryPage />;
}

export function MeasurementHistoryRoute() {
  const { kind } = useParams({ from: "/check-in/measurements/$kind" });
  return <MeasurementHistoryPage key={kind} kind={kind} />;
}

export function VitalHistoryRoute() {
  const { kind } = useParams({ from: "/check-in/vitals/$kind" });
  return <VitalHistoryPage key={kind} kind={kind} />;
}

export function WhatToShowRoute() {
  const { view } = useSearch({ from: "/more/check-in" });
  return <WhatToShowPage key={view ?? "main"} view={view ?? "main"} />;
}

export function CategoriesRoute() {
  return <CategoriesPage />;
}
