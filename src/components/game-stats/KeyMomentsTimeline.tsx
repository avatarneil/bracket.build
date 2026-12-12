import { gamePeriod } from "@/lib/game-period";
import type { KeyMoment } from "@/types";

interface KeyMomentsTimelineProps {
  moments: KeyMoment[];
  homeTeamName: string;
  awayTeamName: string;
}

export function KeyMomentsTimeline({
  moments,
  homeTeamName,
  awayTeamName,
}: KeyMomentsTimelineProps) {
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold">Key Momentum Shifts</h3>
      {!moments.length && (
        <p className="text-sm text-zinc-400">
          No plays have moved win probability by 10 points yet.
        </p>
      )}
      <ol className="divide-y divide-white/10">
        {moments.map((moment) => {
          const home = moment.benefitingTeamId === "home";
          const before = Math.round(home ? moment.winProbBefore : 100 - moment.winProbBefore);
          const after = Math.round(home ? moment.winProbAfter : 100 - moment.winProbAfter);
          return (
            <li key={moment.playId} className="space-y-1.5 py-3 text-sm">
              <div className="flex flex-wrap items-baseline gap-x-2 text-xs tabular-nums">
                <strong className="text-sm">{home ? homeTeamName : awayTeamName}</strong>
                <span className="text-zinc-300">
                  {before}% → {after}%
                </span>
                <strong className="text-emerald-300">+{after - before} pts</strong>
                <span className="ml-auto text-zinc-400">
                  {moment.quarter ? gamePeriod(moment.quarter) : "Clock unavailable"} {moment.clock}
                </span>
              </div>
              {moment.playText && <p className="leading-5 text-zinc-300">{moment.playText}</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
