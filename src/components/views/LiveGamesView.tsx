"use client";

import { useBracket } from "@/contexts/BracketContext";
import { useGameDialog } from "@/contexts/GameDialogContext";
import type { LiveGameInfo } from "@/types";
import { LiveGameCard } from "./LiveGameCard";

export function LiveGamesView() {
  const { getAllLiveGames, isLoadingLiveResults } = useBracket();
  const { openGameDialog } = useGameDialog();

  const games = getAllLiveGames();

  // Group games by status
  const liveGames = games.filter((g) => g.liveResult.isInProgress);
  const completedGames = games.filter((g) => g.liveResult.isComplete);
  const upcomingGames = games.filter((g) => !g.liveResult.isInProgress && !g.liveResult.isComplete);

  const handleGameTap = (game: LiveGameInfo) => {
    openGameDialog(game);
  };

  if (isLoadingLiveResults && !games.length) {
    return (
      <div className="flex min-h-[200px] items-center justify-center">
        <div className="text-gray-400">Loading games…</div>
      </div>
    );
  }

  if (games.length === 0) {
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center px-4 text-center">
        <h3 className="mb-2 text-xl font-semibold text-white">No playoff games yet</h3>
        <p className="max-w-sm text-gray-400">Switch to Bracket to make your picks.</p>
      </div>
    );
  }

  return (
    <div data-testid="live-games-view" className="w-full max-w-lg space-y-6 px-4">
      {(
        [
          ["Live Now", liveGames],
          ["Upcoming", upcomingGames],
          ["Final", completedGames],
        ] as const
      ).map(
        ([label, group]) =>
          group.length > 0 && (
            <section key={label}>
              <h2 className="mb-3 text-lg font-semibold tracking-tight text-white">{label}</h2>
              <div className="space-y-3">
                {group.map((game) => (
                  <LiveGameCard
                    key={game.matchup.id}
                    game={game}
                    onTap={() => handleGameTap(game)}
                  />
                ))}
              </div>
            </section>
          ),
      )}
    </div>
  );
}
