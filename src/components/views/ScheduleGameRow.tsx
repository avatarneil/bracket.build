"use client";

import Image from "next/image";
import { ChevronRight } from "lucide-react";
import { useGameDialog } from "@/contexts/GameDialogContext";
import { scheduleGameToLiveInfo } from "@/lib/schedule-game";
import { cn } from "@/lib/utils";
import type { ScheduleGame } from "@/types";

const kickoff = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

export function TeamLine({
  team,
  game,
  score,
  large = false,
}: {
  team: Pick<
    ScheduleGame["homeTeam"],
    "id" | "logoUrl" | "record" | "name" | "displayName" | "abbreviation"
  >;
  game: Pick<ScheduleGame, "league" | "isComplete" | "isInProgress" | "possession" | "winnerId">;
  score: number | null;
  large?: boolean;
}) {
  const lost = game.isComplete && game.winnerId && game.winnerId !== team.id;
  const possession = game.isInProgress && game.possession === team.id;
  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", lost ? "text-zinc-400" : "text-white")}>
      <Image
        src={team.logoUrl}
        alt=""
        width={40}
        height={40}
        className={cn(
          "shrink-0 rounded-md bg-zinc-100 object-contain p-0.5",
          large ? "size-10" : "size-8",
        )}
      />
      <div className="min-w-0 flex-1">
        <div className={cn("flex items-center gap-1.5 font-semibold", !large && "text-sm")}>
          <span className="truncate" title={team.displayName}>
            {large ? (
              team.displayName
            ) : (
              <>
                <span className="@min-[23rem]:hidden">
                  {game.league === "college-football" ? team.abbreviation : team.name}
                </span>
                <span className="hidden @min-[23rem]:inline">{team.displayName}</span>
              </>
            )}
          </span>
          {possession && (
            <span
              role="img"
              aria-label={`${team.displayName} has possession`}
              className="h-2 w-3 shrink-0 -rotate-45 rounded-[50%] bg-amber-300"
            />
          )}
        </div>
        {team.record && <div className="text-xs tabular-nums text-zinc-400">{team.record}</div>}
      </div>
      {(game.isInProgress || game.isComplete) && (
        <span
          className={cn(
            "tabular-nums",
            large ? "text-3xl" : "text-xl",
            lost ? "font-medium" : "font-bold",
          )}
        >
          {score ?? "–"}
        </span>
      )}
    </div>
  );
}

export function ScheduleGameRow({ game }: { game: ScheduleGame }) {
  const { openGameDialog, activeTab, selectedGame } = useGameDialog();
  const isSelected = selectedGame?.matchup.id === `schedule-${game.id}`;
  const broadcast = game.broadcasts.join(", ");
  const content = (
    <div className="@container grid grid-cols-[minmax(0,1fr)_32%] items-center gap-3">
      <div className="min-w-0 space-y-2">
        <TeamLine team={game.awayTeam} score={game.awayScore} game={game} />
        <TeamLine team={game.homeTeam} score={game.homeScore} game={game} />
      </div>
      <div className="min-w-0 border-l border-white/10 pl-2 text-right text-xs tabular-nums text-zinc-400 @min-[23rem]:pl-4">
        {game.isInProgress ? (
          <div className={cn("font-semibold", game.isRedZone ? "text-red-400" : "text-amber-300")}>
            <div>{game.isRedZone ? "Red zone" : "Live"}</div>
            <div className="mt-1">{game.statusText}</div>
          </div>
        ) : game.isComplete ? (
          <div className="text-sm font-semibold text-zinc-200">Final</div>
        ) : (
          <time dateTime={game.date} className="text-sm font-semibold text-white">
            {kickoff.format(new Date(game.date))}
          </time>
        )}
        {isSelected ? (
          <p className="mt-1 font-medium text-amber-300">Viewing details</p>
        ) : game.isComplete ? (
          <div className="mt-1 inline-flex items-center gap-0.5 group-hover:text-white">
            Full stats <ChevronRight className="size-3" aria-hidden="true" />
          </div>
        ) : null}
        {broadcast && !isSelected && <div className="mt-1 break-words">{broadcast}</div>}
        {game.venue && (
          <div className="mt-1 hidden truncate @min-[23rem]:block" title={game.venue}>
            {game.venue}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      data-testid={`schedule-game-${game.id}`}
      aria-current={isSelected ? "true" : undefined}
      className={cn(
        "min-w-0 border-b border-white/10",
        isSelected && "bg-amber-300/10 shadow-[inset_3px_0_0_var(--color-amber-300)]",
      )}
    >
      {game.isInProgress || game.isComplete ? (
        <button
          type="button"
          onClick={() =>
            openGameDialog(scheduleGameToLiveInfo(game), selectedGame ? activeTab : "stats")
          }
          aria-label={`View ${game.isComplete ? "final stats" : "live updates"} for ${game.awayTeam.displayName} at ${game.homeTeam.displayName}`}
          aria-describedby={`score-${game.id}`}
          className="group block w-full cursor-pointer touch-manipulation px-2 py-3 text-left hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white sm:px-4"
        >
          <div id={`score-${game.id}`}>{content}</div>
        </button>
      ) : (
        <article className="px-2 py-3 sm:px-4">{content}</article>
      )}
    </div>
  );
}
