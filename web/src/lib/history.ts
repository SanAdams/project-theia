import type { InventoryItem } from "../types.ts";

// Scan results live in the browser history entry, so back/forward switch
// screens and a refresh on the results screen keeps the results.
// Bump STATE_VERSION when InventoryItem changes shape: entries saved by an
// older deploy are then ignored instead of crashing the results screen.
const STATE_VERSION = 1;

export type ResultsState = {
  v: typeof STATE_VERSION;
  screen: "results";
  items: InventoryItem[];
  total: number;
};

export function resultsState(items: InventoryItem[], total: number): ResultsState {
  return { v: STATE_VERSION, screen: "results", items, total };
}

// Results from a history entry, or null for anything else (the camera screen,
// an empty entry, an older version, or an entry in an unexpected shape).
export function readResults(
  state: unknown,
): { items: InventoryItem[]; total: number } | null {
  if (typeof state !== "object" || state === null) return null;
  const s = state as Partial<ResultsState>;
  if (
    s.v !== STATE_VERSION ||
    s.screen !== "results" ||
    !Array.isArray(s.items) ||
    typeof s.total !== "number"
  ) {
    return null;
  }
  return { items: s.items, total: s.total };
}
