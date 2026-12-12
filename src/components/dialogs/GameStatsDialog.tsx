"use client";

import { ChevronRight, RefreshCw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { ExpandableDrives } from "@/components/game-stats/ExpandableDrives";
import { GameStatsLoading } from "@/components/game-stats/GameStatsLoading";
import { LiveFieldPosition } from "@/components/game-stats/LiveFieldPosition";
import { MomentumTab } from "@/components/game-stats/MomentumTab";
import { PlayerLeadersCard } from "@/components/game-stats/PlayerLeadersCard";
import { ScoringPlays } from "@/components/game-stats/ScoringPlays";
import { TeamStatsComparison } from "@/components/game-stats/TeamStatsComparison";
import { RidiculousStats } from "@/components/game-stats/RidiculousStats";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useGameStats } from "@/hooks/useGameStats";
import { useAccountSettings } from "@/contexts/AccountSettingsContext";
import { extractEventId } from "@/lib/espn-boxscore";
import { cn } from "@/lib/utils";
import type { TabId } from "@/hooks/useDeepLink";
import type { LiveMatchupResult, Matchup } from "@/types";

export type { TabId };

interface GameStatsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  matchup: Matchup;
  liveResult: LiveMatchupResult | null;
  onNextGame?: () => void;
  variant?: "dialog" | "panel";
  /** Controlled active tab (optional - if not provided, uses internal state) */
  activeTab?: TabId;
  /** Callback when tab changes (optional - only needed in controlled mode) */
  onTabChange?: (tab: TabId) => void;
}

function formatQuarter(quarter: number): string {
  if (quarter === 1) return "1st";
  if (quarter === 2) return "2nd";
  if (quarter === 3) return "3rd";
  if (quarter === 4) return "4th";
  if (quarter >= 5) return `OT${quarter > 5 ? quarter - 4 : ""}`;
  return `Q${quarter}`;
}

export function GameStatsDialog({
  open,
  onOpenChange,
  matchup,
  liveResult,
  onNextGame,
  variant = "dialog",
  activeTab: controlledActiveTab,
  onTabChange,
}: GameStatsDialogProps) {
  // Support both controlled and uncontrolled modes
  const [internalActiveTab, setInternalActiveTab] = useState<TabId>("stats");
  const activeTab = controlledActiveTab ?? internalActiveTab;
  const setActiveTab = onTabChange ?? setInternalActiveTab;

  // Extract ESPN event ID from the matchup ID
  const eventId = liveResult?.matchupId ? extractEventId(liveResult.matchupId) : null;

  const { stats, isLoading, error, refetch, lastUpdated } = useGameStats(
    eventId,
    open,
    !liveResult?.isComplete,
    matchup.league,
  );
  const { settings } = useAccountSettings();

  // Lock body scroll when dialog is open to prevent background scrolling
  useEffect(() => {
    if (open && variant === "dialog") {
      // Lock both html and body to prevent all background scrolling
      const html = document.documentElement;
      const body = document.body;

      const originalHtmlOverflow = html.style.overflow;
      const originalBodyOverflow = body.style.overflow;

      html.style.overflow = "hidden";
      body.style.overflow = "hidden";

      // Block touch events on everything except the dialog content
      const handleTouchMove = (e: TouchEvent) => {
        // Find the dialog content element
        const dialogContent = document.querySelector('[data-slot="dialog-content"]');
        if (dialogContent && dialogContent.contains(e.target as Node)) {
          // Allow scrolling within the dialog
          return;
        }
        // Block scrolling outside the dialog
        e.preventDefault();
      };

      document.addEventListener("touchmove", handleTouchMove, {
        passive: false,
      });

      return () => {
        html.style.overflow = originalHtmlOverflow;
        body.style.overflow = originalBodyOverflow;
        document.removeEventListener("touchmove", handleTouchMove);
      };
    }
  }, [open, variant]);

  // Get team data
  const homeTeam = matchup.homeTeam;
  const awayTeam = matchup.awayTeam;

  // Only use a score when its team ID matches; an unknown ID is not the opponent.
  const scoreForTeam = (
    source: {
      homeTeamId: string;
      awayTeamId: string;
      homeScore: number | null;
      awayScore: number | null;
    } | null,
    teamId: string | undefined,
  ) => {
    if (!source || !teamId) return undefined;
    if (source.homeTeamId === teamId) return source.homeScore;
    if (source.awayTeamId === teamId) return source.awayScore;
    return undefined;
  };
  const latestHomeScore =
    scoreForTeam(stats, homeTeam?.id) ?? scoreForTeam(liveResult, homeTeam?.id);
  const latestAwayScore =
    scoreForTeam(stats, awayTeam?.id) ?? scoreForTeam(liveResult, awayTeam?.id);
  const statsAreReversed = stats?.homeTeamId === awayTeam?.id && stats?.awayTeamId === homeTeam?.id;
  const espnHomeTeam = statsAreReversed ? awayTeam : homeTeam;
  const espnAwayTeam = statsAreReversed ? homeTeam : awayTeam;
  const isLive = stats?.isInProgress ?? liveResult?.isInProgress ?? false;
  const isComplete = stats?.isComplete ?? liveResult?.isComplete ?? false;
  const gameDetailsLabel = `${awayTeam?.name ?? "Away team"} at ${homeTeam?.name ?? "home team"} ${isComplete ? "final" : "live"} game details`;
  const showFieldPosition = Boolean(
    homeTeam &&
    awayTeam &&
    !isComplete &&
    (variant === "panel" || liveResult?.isInProgress || stats?.isInProgress),
  );
  const fieldStatus = isLoading && !stats ? "loading" : error && !stats ? "unavailable" : "ready";
  const winnerId =
    isComplete && latestHomeScore != null && latestAwayScore != null
      ? latestHomeScore > latestAwayScore
        ? matchup.homeTeam?.id
        : latestAwayScore > latestHomeScore
          ? matchup.awayTeam?.id
          : null
      : liveResult?.winnerId;

  // Get game status text
  const getStatusText = () => {
    if (isComplete) return "FINAL";
    if (stats?.isHalftime ?? liveResult?.isHalftime) return "HALFTIME";
    const quarter = stats?.quarter ?? liveResult?.quarter;
    if ((stats?.isEndOfQuarter ?? liveResult?.isEndOfQuarter) && quarter)
      return `END ${formatQuarter(quarter)}`;
    const timeRemaining = stats?.timeRemaining ?? liveResult?.timeRemaining;
    if (quarter && timeRemaining) {
      return `${formatQuarter(quarter)} ${timeRemaining}`;
    }
    if (isLive) return "LIVE";
    return "";
  };

  const tabs: { id: TabId; label: string }[] = [
    { id: "stats", label: "Stats" },
    { id: "leaders", label: "Leaders" },
    { id: "plays", label: "Plays" },
    { id: "momentum", label: "Momentum" },
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent, currentIndex: number) => {
    let newIndex: number | null = null;

    switch (e.key) {
      case "ArrowLeft":
        newIndex = currentIndex > 0 ? currentIndex - 1 : tabs.length - 1;
        break;
      case "ArrowRight":
        newIndex = currentIndex < tabs.length - 1 ? currentIndex + 1 : 0;
        break;
      case "Home":
        newIndex = 0;
        break;
      case "End":
        newIndex = tabs.length - 1;
        break;
    }

    if (newIndex !== null) {
      e.preventDefault();
      setActiveTab(tabs[newIndex].id);
      // Focus the newly selected tab
      document.getElementById(`tab-${tabs[newIndex].id}`)?.focus();
    }
  };

  const content = (
    <div
      className={cn(
        "flex min-h-0 w-full min-w-0 flex-col",
        variant === "dialog" &&
          "h-full [@media(max-height:34rem)]:overflow-y-auto [@media(max-height:34rem)]:overscroll-contain",
      )}
    >
      <header className="shrink-0 px-3 pb-4 sm:px-5">
        <div className="-mr-2 mb-1 flex items-center text-xs font-medium text-zinc-400">
          <div className="mr-auto truncate tabular-nums">
            ESPN
            {lastUpdated && (
              <>
                {" "}
                ·{" "}
                {lastUpdated.toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </>
            )}
          </div>
          {onNextGame && (
            <button
              type="button"
              onClick={onNextGame}
              className="flex min-h-11 shrink-0 touch-manipulation items-center px-1 text-zinc-200 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
            >
              Next game <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          )}
          {isLive && (
            <button
              type="button"
              onClick={refetch}
              disabled={isLoading}
              aria-label="Refresh"
              className="grid size-11 shrink-0 touch-manipulation place-items-center hover:text-white focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60"
            >
              <RefreshCw
                aria-hidden="true"
                className={cn("size-4", isLoading && "motion-safe:animate-spin")}
              />
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            className="grid size-11 shrink-0 touch-manipulation place-items-center hover:text-white focus-visible:outline-2 focus-visible:outline-white"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          {[awayTeam, homeTeam].map(
            (team, i) =>
              team && (
                <div
                  key={team.id}
                  className={cn(
                    "row-start-1 flex min-w-0 flex-col items-center gap-1 sm:gap-3",
                    i ? "col-start-3 sm:flex-row-reverse sm:text-right" : "col-start-1 sm:flex-row",
                  )}
                >
                  <img
                    src={team.logoUrl}
                    alt={team.name}
                    width={48}
                    height={48}
                    className="size-9 shrink-0 sm:size-12 rounded-md bg-zinc-100 object-contain p-0.5"
                  />
                  <div
                    className={cn(
                      "w-full min-w-0 text-center sm:w-auto",
                      i ? "sm:text-right" : "sm:text-left",
                    )}
                  >
                    <div className="hidden truncate text-xs text-zinc-400 sm:block">
                      {team.city}
                    </div>
                    <div className="truncate text-sm font-semibold sm:text-base">{team.name}</div>
                  </div>
                </div>
              ),
          )}
          <div
            role="status"
            aria-label={gameDetailsLabel}
            aria-atomic="true"
            className="col-start-2 row-start-1 text-center tabular-nums"
          >
            <div className="flex items-center justify-center gap-2 text-3xl font-bold tracking-tight sm:text-4xl">
              <span className={cn(winnerId && winnerId !== awayTeam?.id && "text-zinc-400")}>
                {latestAwayScore ?? "–"}
              </span>
              <div aria-hidden="true" className="text-xl font-normal text-zinc-500">
                –
              </div>
              <span className={cn(winnerId && winnerId !== homeTeam?.id && "text-zinc-400")}>
                {latestHomeScore ?? "–"}
              </span>
            </div>
            <div
              className={cn(
                "mt-1 text-xs font-semibold",
                isLive ? "text-amber-300" : "text-zinc-300",
              )}
            >
              {getStatusText()}
            </div>
          </div>
        </div>
        {error && stats && (
          <p role="status" className="mt-2 text-center text-xs text-amber-200">
            Update failed. Showing the last available stats.
          </p>
        )}
      </header>

      {showFieldPosition && homeTeam && awayTeam && (
        <LiveFieldPosition
          fieldPosition={stats?.fieldPosition ?? null}
          homeTeam={homeTeam}
          awayTeam={awayTeam}
          lastPlay={stats?.lastPlay ?? null}
          layout={variant === "dialog" ? "mobile" : "panel"}
          status={fieldStatus}
        />
      )}

      {/* Tab navigation */}
      <div
        role="tablist"
        aria-label="Game details"
        className="flex shrink-0 items-center justify-between border-b border-white/15 px-1 sm:px-3 md:px-4"
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`tabpanel-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={(e) => handleTabKeyDown(e, index)}
            className={cn(
              "relative grow min-h-11 min-w-11 touch-manipulation px-1 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white min-[375px]:text-sm sm:px-2 md:text-base",
              activeTab === tab.id ? "text-white" : "text-gray-400 hover:text-gray-200",
            )}
          >
            {tab.label}
            {activeTab === tab.id && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-300" />
            )}
          </button>
        ))}
      </div>

      {/* Content area */}
      <div
        key={`${eventId}-${activeTab}`}
        tabIndex={0}
        role="tabpanel"
        id={`tabpanel-${activeTab}`}
        aria-labelledby={`tab-${activeTab}`}
        className={cn(
          "px-4 py-4 md:px-6 md:py-5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white",
          variant === "dialog" &&
            "min-h-0 flex-1 overflow-y-auto overscroll-contain [@media(max-height:34rem)]:flex-none [@media(max-height:34rem)]:overflow-visible",
        )}
      >
        {isLoading && !stats ? (
          <GameStatsLoading />
        ) : error && !stats ? (
          <div className="py-8 text-center">
            <p className="text-gray-400">Failed to load game stats</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="mt-3 border-gray-600 text-gray-300"
            >
              Try Again
            </Button>
          </div>
        ) : stats && homeTeam && awayTeam ? (
          <>
            {activeTab === "stats" && (
              <>
                <TeamStatsComparison
                  awayStats={statsAreReversed ? stats.teamStats.home : stats.teamStats.away}
                  homeStats={statsAreReversed ? stats.teamStats.away : stats.teamStats.home}
                  awayColor={awayTeam.primaryColor}
                  homeColor={homeTeam.primaryColor}
                />
                {eventId &&
                  matchup.league !== "college-football" &&
                  settings?.ridiculousStatsEnabled && (
                    <RidiculousStats key={eventId} eventId={eventId} />
                  )}
              </>
            )}
            {activeTab === "leaders" && (
              <PlayerLeadersCard
                awayLeaders={statsAreReversed ? stats.playerLeaders.home : stats.playerLeaders.away}
                homeLeaders={statsAreReversed ? stats.playerLeaders.away : stats.playerLeaders.home}
                awayTeamName={awayTeam.name}
                homeTeamName={homeTeam.name}
                awayColor={awayTeam.primaryColor}
                homeColor={homeTeam.primaryColor}
              />
            )}
            {activeTab === "plays" &&
              (stats.drives && stats.drives.length > 0 ? (
                <ExpandableDrives drives={stats.drives} />
              ) : (
                <ScoringPlays plays={stats.scoringPlays} />
              ))}
            {activeTab === "momentum" && (
              <MomentumTab
                momentum={stats.momentum}
                homeColor={espnHomeTeam!.primaryColor}
                awayColor={espnAwayTeam!.primaryColor}
                homeTeamName={espnHomeTeam!.name}
                awayTeamName={espnAwayTeam!.name}
              />
            )}
          </>
        ) : (
          <div className="py-8 text-center text-gray-400">No stats available</div>
        )}
      </div>
    </div>
  );

  if (variant === "panel") {
    return (
      <section
        data-testid="game-stats-panel"
        aria-label={gameDetailsLabel}
        className="relative overflow-hidden rounded-lg border border-white/10 bg-zinc-900 text-white"
      >
        {content}
      </section>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="game-stats-dialog"
        aria-describedby={undefined}
        className="flex h-[90dvh] w-[calc(100%-1rem)] max-w-none max-h-[90dvh] overflow-hidden border-white/15 bg-zinc-900 p-0 text-white sm:max-w-lg md:max-w-xl lg:max-w-xl"
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">{gameDetailsLabel}</DialogTitle>
        {content}
      </DialogContent>
    </Dialog>
  );
}
