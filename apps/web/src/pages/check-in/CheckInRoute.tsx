import { useParams, useSearch } from "@tanstack/react-router";
import { CategoriesPage, MoodTagsPage, WhatToShowPage } from "./CheckInSettingsPages";
import { FastingPage, MindfulHistoryPage, MoodHistoryPage, SleepPage, TimerPage } from "./DayPages";
import { MeasurementHistoryPage, VitalHistoryPage, WeightHistoryPage } from "./HistoryPage";

import { ComparePage, PhotosPage } from "./PhotoPages";

// The routes' components (T2.18, T2.19): each reads what the route has already checked.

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

export function MoodTagsRoute() {
  return <MoodTagsPage />;
}

export function FastingRoute() {
  const { fast } = useSearch({ from: "/check-in/fasting" });
  return <FastingPage fastId={fast} />;
}

export function MoodRoute() {
  return <MoodHistoryPage />;
}

export function MindfulnessRoute() {
  return <MindfulHistoryPage />;
}

export function TimerRoute() {
  return <TimerPage />;
}

export function SleepRoute() {
  const { night } = useSearch({ from: "/check-in/sleep" });
  return <SleepPage nightId={night} />;
}

export function PhotosRoute() {
  const { day } = useSearch({ from: "/check-in/photos" });
  return <PhotosPage key={day ?? "all"} day={day} />;
}

export function CompareRoute() {
  return <ComparePage />;
}
