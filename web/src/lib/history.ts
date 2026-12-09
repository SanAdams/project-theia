import type { InventoryItem } from "../types.ts";

// Scan results live in the browser history entry, so back/forward switch
// screens and a refresh on the results screen keeps the results.
export type ResultsState = {
  screen: "results";
  items: InventoryItem[];
  total: number;
};

export function resultsState(items: InventoryItem[], total: number): ResultsState {
  return { screen: "results", items, total };
}

// Results from a history entry, or null for anything else (the camera screen,
// an empty entry, or an entry in an unexpected shape).
export function readResults(
  state: unknown,
): { items: InventoryItem[]; total: number } | null {
  if (typeof state !== "object" || state === null) return null;
  const s = state as Partial<ResultsState>;
  if (s.screen !== "results" || !Array.isArray(s.items) || typeof s.total !== "number") {
    return null;
  }
  return { items: s.items, total: s.total };
}
