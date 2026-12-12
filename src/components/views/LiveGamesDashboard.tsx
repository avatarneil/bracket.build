"use client";

import { useEffect, useRef } from "react";
import { ChevronRight } from "lucide-react";
import { GameStatsDialog } from "@/components/dialogs/GameStatsDialog";
import { useGameDialog } from "@/contexts/GameDialogContext";
import { scheduleGameToLiveInfo } from "@/lib/schedule-game";
import { cn } from "@/lib/utils";
import type { ScheduleGame } from "@/types";
import { TeamLine } from "./ScheduleGameRow";

export function LiveGamesDashboard({
  liveGames,
  fetchedAt,
}: {
  liveGames: ScheduleGame[];
  fetchedAt?: number;
}) {
  const { selectedGame, activeTab, closeGameDialog, setActiveTab, openGameDialog } =
    useGameDialog();
  const detailsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    detailsRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [selectedGame?.matchup.id]);

  return (
    <section data-testid="live-games-dashboard">
      <div hidden={!!selectedGame} data-testid="live-games-overview">
        <header className="mb-2 flex min-h-12 items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-white">
            <span className="size-2 rounded-full bg-amber-300" aria-hidden="true" />
            <span>
              <span data-testid="live-game-count" className="tabular-nums">
                {liveGames.length}
              </span>{" "}
              {liveGames.length === 1 ? "live game" : "live games"}
            </span>
          </h2>
          {fetchedAt && (
            <p className="text-xs tabular-nums text-zinc-400">
              Updated{" "}
              {new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(
                fetchedAt,
              )}
            </p>
          )}
        </header>
        <div
          className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-4"
          aria-live="polite"
        >
          {liveGames.map((game) => (
            <button
              key={game.id}
              type="button"
              data-testid={`live-dashboard-game-${game.id}`}
              aria-label={`Show full stats for ${game.awayTeam.displayName} at ${game.homeTeam.displayName}`}
              aria-describedby={`live-${game.id}`}
              onClick={() => openGameDialog(scheduleGameToLiveInfo(game))}
              className="group cursor-pointer touch-manipulation rounded-lg border border-white/10 bg-zinc-900 p-4 text-left hover:border-zinc-500 focus-visible:outline-2 focus-visible:outline-white"
            >
              <div id={`live-${game.id}`} className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-zinc-400">
                  <span
                    className={cn(
                      "shrink-0 tabular-nums",
                      game.isRedZone ? "text-red-400" : "text-amber-300",
                    )}
                  >
                    {game.isRedZone && "Red zone · "}
                    {game.statusText}
                  </span>
                  <span className="truncate">{game.broadcasts.join(", ")}</span>
                </div>
                <TeamLine large team={game.awayTeam} score={game.awayScore} game={game} />
                <TeamLine large team={game.homeTeam} score={game.homeScore} game={game} />
                <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-zinc-400">
                  <span className="truncate">{game.venue}</span>
                  <span className="flex shrink-0 items-center font-medium text-zinc-300 group-hover:text-white">
                    Full stats <ChevronRight className="size-3.5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
      {selectedGame && (
        <div ref={detailsRef} className="scroll-mt-6" data-testid="selected-game-details">
          <GameStatsDialog
            open
            variant="panel"
            onOpenChange={(open) => {
              if (!open) closeGameDialog();
            }}
            matchup={selectedGame.matchup}
            liveResult={selectedGame.liveResult}
            activeTab={activeTab}
            onTabChange={setActiveTab}
          />
        </div>
      )}
    </section>
  );
}
