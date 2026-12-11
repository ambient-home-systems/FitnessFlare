import { useParams, useSearch } from "@tanstack/react-router";
import { TablePage } from "./TablePage";
import { TrendsPage } from "./TrendsPage";

// The routes' components (T2.20): each reads what the route has already checked.

export function TrendsRoute() {
  const search = useSearch({ from: "/trends" });
  return <TrendsPage search={search} />;
}

export function TrendsTableRoute() {
  const { section } = useParams({ from: "/trends/$section" });
  const search = useSearch({ from: "/trends/$section" });
  return <TablePage key={section} section={section} search={search} />;
}
