"use client";

import { RefreshCw } from "lucide-react";
import { useBracket } from "@/contexts/BracketContext";
import { hasCompletedGames, hasInProgressGames } from "@/lib/espn-api";
import { cn } from "@/lib/utils";
import type { RoundName } from "@/types";
import { Button } from "./ui/button";
import { Switch } from "./ui/switch";

const rounds: { id: RoundName; label: string }[] = [
  { id: "wildCard", label: "Wild Card" },
  { id: "divisional", label: "Divisional" },
  { id: "conference", label: "Championship" },
  { id: "superBowl", label: "Super Bowl" },
];

export function RoundLockControl() {
  const { bracket, toggleRoundLock, refreshLiveResults, isLoadingLiveResults } = useBracket();
  const { liveResults } = bracket;
  const available = rounds.filter(({ id }) => hasCompletedGames(liveResults, id));

  return (
    <section
      aria-label="Live results"
      className="flex flex-wrap items-center justify-between gap-x-3 border-y border-white/15 py-1"
    >
      <div className="flex flex-wrap items-center gap-x-3">
        <h2 className="text-sm font-medium text-white">Use actual results</h2>
        {available.map(({ id, label }) => (
          <label
            key={id}
            className="flex min-h-11 cursor-pointer touch-manipulation items-center gap-2 text-sm text-zinc-300 hover:text-white"
          >
            <Switch
              checked={bracket.lockedRounds[id]}
              onCheckedChange={() => toggleRoundLock(id)}
              className="data-[state=checked]:bg-amber-300 [&>span]:bg-zinc-950 data-[state=unchecked]:bg-zinc-400"
            />
            {label}
          </label>
        ))}
        {!available.length && (
          <p className="text-xs text-zinc-400">
            {liveResults
              ? "No games have finished yet."
              : isLoadingLiveResults
                ? "Loading results…"
                : "Refresh to load results."}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2 text-xs text-zinc-400">
        {hasInProgressGames(liveResults) && <span className="text-amber-300">Live</span>}
        {liveResults && (
          <span className="hidden tabular-nums sm:inline">
            Updated{" "}
            {new Date(liveResults.fetchedAt).toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
            })}
          </span>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => refreshLiveResults()}
          disabled={isLoadingLiveResults}
          className="min-h-11 touch-manipulation px-2 text-xs text-zinc-300 hover:text-white"
        >
          <RefreshCw
            aria-hidden="true"
            className={cn("size-3.5", isLoadingLiveResults && "animate-spin")}
          />
          Refresh
        </Button>
      </div>
    </section>
  );
}
