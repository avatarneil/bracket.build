"use client";

import { ChevronRight } from "lucide-react";
import { TeamLine } from "./ScheduleGameRow";
import { gamePeriod } from "@/lib/game-period";
import { cn } from "@/lib/utils";
import type { LiveGameInfo } from "@/types";

interface LiveGameCardProps {
  game: LiveGameInfo;
  onTap: () => void;
}

const kickoff = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function formatRound(round: string): string {
  switch (round) {
    case "wildCard":
      return "Wild Card";
    case "divisional":
      return "Divisional";
    case "conference":
      return "Conference Championship";
    case "superBowl":
      return "Super Bowl";
    default:
      return round;
  }
}

export function LiveGameCard({ game, onTap }: LiveGameCardProps) {
  const { matchup, liveResult, conference, round } = game;
  const { homeTeam, awayTeam } = matchup;
  if (!homeTeam || !awayTeam) return null;

  const {
    isInProgress,
    isComplete,
    quarter,
    timeRemaining,
    isHalftime,
    isEndOfQuarter,
    isRedZone,
    gameDate,
  } = liveResult;
  const upcoming = !isInProgress && !isComplete;
  const status = () => {
    if (isComplete) return "Final";
    if (upcoming) return gameDate ? kickoff.format(new Date(gameDate)) : "Time TBD";
    if (isHalftime) return "Halftime";
    if (isEndOfQuarter && quarter) return `End ${gamePeriod(quarter)}`;
    return quarter ? `${gamePeriod(quarter)} ${timeRemaining ?? ""}` : "Live";
  };
  const details = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium tabular-nums text-zinc-400">
        <span>
          {conference !== "superBowl" && `${conference} `}
          {formatRound(round)}
        </span>
        <span
          className={cn(
            "flex items-center gap-1",
            isInProgress && (isRedZone ? "text-red-300" : "text-amber-300"),
          )}
        >
          {isInProgress && isRedZone && "Red zone · "}
          {status()}
          {!upcoming && <ChevronRight className="size-4" aria-hidden="true" />}
        </span>
      </div>
      {[awayTeam, homeTeam].map((team) => (
        <TeamLine
          large
          key={team.id}
          game={liveResult}
          score={
            team.id === liveResult.homeTeamId
              ? liveResult.homeScore
              : team.id === liveResult.awayTeamId
                ? liveResult.awayScore
                : null
          }
          team={{
            ...team,
            displayName: `${team.city} ${team.name}`,
            abbreviation: team.id,
            record: null,
          }}
        />
      ))}
    </>
  );
  const style =
    "block w-full space-y-2 rounded-lg border border-white/10 bg-zinc-900 p-4 text-left";
  if (upcoming) return <article className={style}>{details}</article>;
  return (
    <button
      type="button"
      onClick={onTap}
      data-testid={`live-game-card-${matchup.id}`}
      className={cn(
        style,
        "touch-manipulation hover:border-zinc-500 focus-visible:outline-2 focus-visible:outline-white",
      )}
    >
      {details}
    </button>
  );
}
