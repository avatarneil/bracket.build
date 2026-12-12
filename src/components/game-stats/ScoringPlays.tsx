import { gamePeriod } from "@/lib/game-period";
import type { ScoringPlay } from "@/types";

export function ScoringPlays({ plays }: { plays: ScoringPlay[] }) {
  if (!plays.length)
    return <div className="py-8 text-center text-zinc-400">No scoring plays yet</div>;
  return (
    <ol className="divide-y divide-white/10">
      {plays
        .slice()
        .reverse()
        .map((play) => (
          <li key={play.id} className="space-y-1 py-3 text-sm">
            <div className="flex items-baseline gap-2 font-semibold tabular-nums">
              {play.teamAbbr} {play.type}
              <span className="text-xs font-normal text-zinc-400">
                {gamePeriod(play.quarter)} {play.clock}
              </span>
              <span className="ml-auto shrink-0">
                {play.awayScore} – {play.homeScore}
              </span>
            </div>
            <p className="text-zinc-300">{play.text}</p>
          </li>
        ))}
    </ol>
  );
}
