"use client";

import { cn } from "@/lib/utils";
import type { SeasonPhase } from "@/types";

interface SeasonNavigationProps {
  selectedPhase: SeasonPhase;
  currentPhase: SeasonPhase | null;
  phaseAvailability: Record<SeasonPhase, boolean>;
  league?: "nfl" | "college-football";
  onSelect: (phase: SeasonPhase) => void;
}

const PHASES: Array<{
  id: SeasonPhase;
  label: string;
  shortLabel: string;
}> = [
  { id: "preseason", label: "Preseason", shortLabel: "Pre" },
  { id: "regular", label: "Regular season", shortLabel: "Regular" },
  { id: "postseason", label: "Postseason", shortLabel: "Playoffs" },
];

export function SeasonNavigation({
  league = "nfl",
  selectedPhase,
  currentPhase,
  phaseAvailability,
  onSelect,
}: SeasonNavigationProps) {
  return (
    <nav
      aria-label={league === "nfl" ? "NFL season" : "College football season"}
      className="@container min-w-0 max-w-md flex-1"
    >
      <div
        className={cn(
          "grid rounded-lg bg-zinc-900 p-0.5",
          league === "nfl" ? "grid-cols-3" : "grid-cols-2",
        )}
        data-testid="season-navigation"
      >
        {PHASES.filter((phase) => league === "nfl" || phase.id !== "preseason").map(
          ({ id, label, shortLabel }) => {
            const isSelected = selectedPhase === id;
            const isCurrent = currentPhase === id;
            const isAvailable = phaseAvailability[id];

            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelect(id)}
                disabled={!isAvailable}
                aria-describedby={
                  id === "postseason" && !isAvailable ? "postseason-status" : undefined
                }
                aria-label={`${label}${id === "postseason" ? (league === "nfl" ? ", Playoffs" : ", Bowls / CFP") : ""}${isCurrent ? ", current season phase" : ""}${!isAvailable ? ", unavailable" : ""}`}
                aria-current={isSelected ? "page" : undefined}
                className={cn(
                  "min-h-11 touch-manipulation rounded-md text-xs font-medium focus-visible:outline-2 focus-visible:outline-white @min-[14rem]:text-sm",
                  isSelected
                    ? "bg-zinc-700 font-semibold text-white"
                    : "text-zinc-400 enabled:hover:text-white disabled:cursor-not-allowed disabled:text-zinc-500",
                )}
              >
                <span className="@min-[22rem]:hidden">
                  {league === "college-football" && id === "postseason"
                    ? "Bowls / CFP"
                    : shortLabel}
                </span>
                <span className="hidden @min-[22rem]:inline">
                  {league === "college-football" && id === "postseason" ? "Bowls / CFP" : label}
                </span>
              </button>
            );
          },
        )}
      </div>
    </nav>
  );
}
