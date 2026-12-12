"use client";

import { RefreshCw, X } from "lucide-react";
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
  const fieldStatus = isLoading && !stats ? "loading" : error ? "unavailable" : "ready";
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
    if (liveResult?.isHalftime) return "HALFTIME";
    if (liveResult?.isEndOfQuarter && liveResult.quarter) {
      return `END ${formatQuarter(liveResult.quarter)}`;
    }
    const quarter = stats?.quarter ?? liveResult?.quarter;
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
    <div className={cn("flex min-h-0 w-full min-w-0 flex-col", variant === "dialog" && "h-full")}>
      {/* Custom header with team info */}
      <div className="border-b border-gray-700 px-4 py-4 md:px-6">
        {/* Reserve a row so the close target never covers either team. */}
        <div className="mb-2 flex justify-end">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Team matchup header */}
        <div className="flex items-center justify-between gap-1 sm:gap-2">
          {/* Away team */}
          <div className="flex min-w-0 flex-1 items-center gap-2 md:gap-3">
            {awayTeam && (
              <img
                src={awayTeam.logoUrl}
                alt={awayTeam.name}
                width={48}
                height={48}
                className="h-10 w-10 md:h-12 md:w-12"
              />
            )}
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-gray-400 md:text-sm">
                {awayTeam?.city}
              </div>
              <div className="truncate text-sm font-bold text-white md:text-base">
                {awayTeam?.name}
              </div>
            </div>
          </div>

          {/* Scores and status */}
          <div className="flex shrink-0 flex-col items-center sm:px-2">
            <div className="flex items-center gap-1 sm:gap-3">
              <span
                className={cn(
                  "text-2xl font-bold tabular-nums md:text-3xl",
                  isLive
                    ? "text-yellow-400"
                    : winnerId === matchup.awayTeam?.id
                      ? "text-green-400"
                      : "text-white",
                )}
              >
                {latestAwayScore ?? "-"}
              </span>
              <span className="text-gray-500">-</span>
              <span
                className={cn(
                  "text-2xl font-bold tabular-nums md:text-3xl",
                  isLive
                    ? "text-yellow-400"
                    : winnerId === matchup.homeTeam?.id
                      ? "text-green-400"
                      : "text-white",
                )}
              >
                {latestHomeScore ?? "-"}
              </span>
            </div>
            <div
              className={cn(
                "mt-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                isLive
                  ? "bg-yellow-500/20 text-yellow-400"
                  : isComplete
                    ? "bg-gray-700 text-gray-300"
                    : "bg-gray-800 text-gray-400",
              )}
            >
              {getStatusText()}
            </div>
          </div>

          {/* Home team */}
          <div className="flex min-w-0 flex-1 flex-row-reverse items-center gap-2 md:gap-3">
            {homeTeam && (
              <img
                src={homeTeam.logoUrl}
                alt={homeTeam.name}
                width={48}
                height={48}
                className="h-10 w-10 md:h-12 md:w-12"
              />
            )}
            <div className="min-w-0 text-right">
              <div className="truncate text-xs font-medium text-gray-400 md:text-sm">
                {homeTeam?.city}
              </div>
              <div className="truncate text-sm font-bold text-white md:text-base">
                {homeTeam?.name}
              </div>
            </div>
          </div>
        </div>
      </div>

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
        className="flex items-center justify-between border-b border-gray-700 px-1 sm:px-3 md:px-4"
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
              "relative min-h-11 min-w-11 touch-manipulation px-1 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white min-[375px]:text-sm sm:px-2 md:text-base",
              activeTab === tab.id ? "text-white" : "text-gray-400 hover:text-gray-200",
            )}
          >
            {tab.label}
            {activeTab === tab.id && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-300" />
            )}
          </button>
        ))}

        {/* Refresh button */}
        {isLive && (
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isLoading}
            aria-label="Refresh"
            className="flex min-h-11 min-w-11 touch-manipulation items-center justify-center gap-1.5 text-xs text-gray-400 hover:text-white focus-visible:outline-2 focus-visible:outline-white disabled:opacity-50 sm:ml-auto"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        )}
      </div>

      {/* Content area */}
      <div
        role="tabpanel"
        id={`tabpanel-${activeTab}`}
        aria-labelledby={`tab-${activeTab}`}
        className={cn(
          "px-4 py-4 md:px-6 md:py-5",
          variant === "dialog" && "min-h-0 flex-1 overflow-y-auto overscroll-contain",
        )}
      >
        {isLoading && !stats ? (
          <GameStatsLoading />
        ) : error ? (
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
                <ExpandableDrives
                  drives={stats.drives}
                  homeTeamId={stats.homeTeamId}
                  awayTeamId={stats.awayTeamId}
                  homeColor={espnHomeTeam!.primaryColor}
                  awayColor={espnAwayTeam!.primaryColor}
                />
              ) : (
                <ScoringPlays
                  plays={stats.scoringPlays}
                  homeTeamId={stats.homeTeamId}
                  awayTeamId={stats.awayTeamId}
                  homeColor={espnHomeTeam!.primaryColor}
                  awayColor={espnAwayTeam!.primaryColor}
                />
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

      {/* Footer */}
      <div className="border-t border-gray-700 px-4 py-3 md:px-6">
        <div className="flex items-center justify-between text-[10px] text-gray-500">
          <span>Data from ESPN</span>
          {lastUpdated && (
            <span>
              Updated{" "}
              {lastUpdated.toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              })}
            </span>
          )}
        </div>
      </div>
    </div>
  );

  if (variant === "panel") {
    return (
      <section
        data-testid="game-stats-panel"
        aria-label={gameDetailsLabel}
        className="relative overflow-hidden rounded-lg border border-white/10 bg-gray-900 text-white"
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
        className="flex h-[90dvh] max-h-[90dvh] overflow-hidden border-gray-700 bg-gray-900 p-0 text-white sm:max-w-md md:max-w-lg lg:max-w-xl"
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">{gameDetailsLabel}</DialogTitle>
        {content}
      </DialogContent>
    </Dialog>
  );
}
