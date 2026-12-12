"use client";

import { useBracket } from "@/contexts/BracketContext";
import { useView } from "@/contexts/ViewContext";
import { hasInProgressGames } from "@/lib/espn-api";
import { cn } from "@/lib/utils";

export function ViewToggle() {
  const { viewMode, setViewMode } = useView();
  const { bracket } = useBracket();
  const live = hasInProgressGames(bracket.liveResults);

  return (
    <div data-testid="view-toggle" className="mr-auto flex" role="group" aria-label="Playoff view">
      {(["bracket", "live-games"] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={viewMode === mode}
          onClick={() => setViewMode(mode)}
          className={cn(
            "flex min-h-11 touch-manipulation items-center gap-2 border-b-2 px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-white",
            viewMode === mode
              ? "border-amber-300 text-white"
              : "border-transparent text-zinc-400 hover:text-white",
          )}
        >
          {mode === "bracket" ? "Bracket" : "Live Games"}
          {mode === "live-games" && live && (
            <span className="size-2 rounded-full bg-amber-300">
              <span className="sr-only">In progress</span>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
