import { cairoDateBoundaryToIso, toCairoDateInput } from "./format";

export type DateRangeKey = "today" | "7d" | "30d" | "all";

/** Start of a reporting range. "today" begins at midnight in Cairo; "all" has no start. */
export function computeFromDate(range: DateRangeKey, now = new Date()): Date | undefined {
  if (range === "today") {
    const cairoToday = toCairoDateInput(now);
    const startIso = cairoToday ? cairoDateBoundaryToIso(cairoToday, "start") : null;
    return startIso ? new Date(startIso) : new Date(now.getTime() - 24 * 60 * 60 * 1000);
  }
  if (range === "7d") {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  }
  if (range === "30d") {
    return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }
  return undefined;
}
