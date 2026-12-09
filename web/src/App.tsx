import { useEffect, useState } from "react";
import type { InventoryItem } from "./types.ts";
import { readResults, resultsState } from "./lib/history.ts";
import CameraScreen from "./screens/CameraScreen.tsx";
import ResultsScreen from "./screens/ResultsScreen.tsx";

type Results = { items: InventoryItem[]; total: number };

export default function App() {
  // Results live in the history entry, so a refresh on Results keeps them.
  const [results, setResults] = useState<Results | null>(() =>
    readResults(history.state),
  );

  useEffect(() => {
    const onPop = (event: PopStateEvent) => setResults(readResults(event.state));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const showResults = (items: InventoryItem[], total: number) => {
    history.pushState(resultsState(items, total), "");
    setResults({ items, total });
  };

  return (
    <div className="app">
      <header className="app-header">
        {results && (
          <button className="header-back" onClick={() => history.back()}>
            ‹ Back
          </button>
        )}
        <h1>{results ? "Inventory Results" : "Snap and Scan"}</h1>
      </header>
      <main className="app-main">
        {results ? (
          <ResultsScreen items={results.items} total={results.total} />
        ) : (
          <CameraScreen onResults={showResults} />
        )}
      </main>
    </div>
  );
}
