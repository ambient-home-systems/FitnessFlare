import { useParams } from "@tanstack/react-router";
import { ImportPage } from "./ImportPages";

export { ImportFilePage, ImportsPage } from "./ImportPages";

/** One import, by the ID in its address (T2.21). */
export function ImportRoute() {
  const { importId } = useParams({ from: "/more/import/$importId" });
  return <ImportPage key={importId} id={importId} />;
}
