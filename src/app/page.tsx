"use client";

import { CollegePlayoffBracket } from "@/components/bracket/CollegePlayoffBracket";
import Link from "next/link";
import { Suspense, useEffect, useEffectEvent, useRef, useState } from "react";
import { AccountControls } from "@/components/AccountControls";
import { BracketControls } from "@/components/BracketControls";
import { Bracket } from "@/components/bracket/Bracket";
import { GameStatsDialog } from "@/components/dialogs/GameStatsDialog";
import { WelcomeDialog } from "@/components/dialogs/WelcomeDialog";
import { MobileActionBar } from "@/components/MobileActionBar";
import { RoundLockControl } from "@/components/RoundLockControl";
import { SeasonNavigation } from "@/components/SeasonNavigation";
import { SeasonSelector } from "@/components/SeasonSelector";
import { LiveGamesView } from "@/components/views/LiveGamesView";
import { LiveGamesDashboard } from "@/components/views/LiveGamesDashboard";
import { SeasonScheduleView } from "@/components/views/SeasonScheduleView";
import { PlayoffPictureView } from "@/components/views/PlayoffPictureView";
import { ViewToggle } from "@/components/views/ViewToggle";
import { BracketProvider, useBracket } from "@/contexts/BracketContext";
import { GameDialogProvider, useGameDialog } from "@/contexts/GameDialogContext";
import { useView, ViewProvider } from "@/contexts/ViewContext";
import { PLAYOFF_SEASON_YEAR } from "@/data/teams";
import { useSeasonSchedule } from "@/hooks/useSeasonSchedule";
import { hasInProgressGames } from "@/lib/espn-api";
import { getStoredUser } from "@/lib/storage";
import { scheduleGameToLiveInfo } from "@/lib/schedule-game";
import { cn } from "@/lib/utils";

function BracketApp() {
  const { refreshLiveResults, getAllLiveGames, isLoadingLiveResults, bracket } = useBracket();
  const { viewMode } = useView();
  const {
    selectedGame,
    activeTab,
    openGameDialog,
    closeGameDialog,
    setActiveTab,
    registerScheduleGames,
  } = useGameDialog();
  const {
    league,
    selectLeague,
    schedule,
    selectedPhase,
    isLoading: isLoadingSchedule,
    error: scheduleError,
    retry: retrySchedule,
    selectPhase,
    selectSeason,
    selectWeek,
  } = useSeasonSchedule();
  const [showWelcome, setShowWelcome] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isWideScheduleLayout, setIsWideScheduleLayout] = useState(false);
  const [isGuestMode, setIsGuestMode] = useState(false);
  const welcomeCheckedRef = useRef(false);
  const isCollege = league === "college-football";
  const isPostseason = selectedPhase === "postseason";
  const visibleSchedule = schedule?.phase === selectedPhase ? schedule : null;
  const liveGames = visibleSchedule?.games.filter((game) => game.isInProgress) ?? [];
  const switchableGames =
    selectedGame && (isPostseason || !isWideScheduleLayout)
      ? !selectedGame.matchup.id.startsWith("schedule-")
        ? getAllLiveGames().filter((game) => game.liveResult.isInProgress)
        : liveGames.map(scheduleGameToLiveInfo)
      : [];
  const liveIndex = switchableGames.findIndex(
    (game) => selectedGame?.matchup.id === game.matchup.id,
  );
  const nextLiveGame =
    liveIndex >= 0 && switchableGames.length > 1
      ? switchableGames[(liveIndex + 1) % switchableGames.length]
      : null;
  const splitView =
    !isPostseason && isWideScheduleLayout && (!!selectedGame || liveGames.length > 0);
  const seasonLabel = visibleSchedule
    ? `${visibleSchedule.seasonYear}–${String(visibleSchedule.seasonYear + 1).slice(-2)}`
    : "Selected season";
  const postseasonAvailable = visibleSchedule?.phaseAvailability.postseason ?? false;
  const showBracket =
    !isCollege &&
    isPostseason &&
    postseasonAvailable &&
    visibleSchedule?.seasonYear === PLAYOFF_SEASON_YEAR;

  const awaitingPlayoffs = !!visibleSchedule && isPostseason && !isCollege && !postseasonAvailable;
  // Until the matchups are posted, the current season's race takes their place.
  const pictureAvailable =
    !!visibleSchedule &&
    !isCollege &&
    !postseasonAvailable &&
    visibleSchedule.seasonYear === visibleSchedule.currentSeasonYear &&
    visibleSchedule.currentPhase !== "preseason";
  const showPicture = awaitingPlayoffs && pictureAvailable;

  useEffect(() => {
    registerScheduleGames(
      visibleSchedule ? visibleSchedule.games.map(scheduleGameToLiveInfo) : null,
    );
  }, [visibleSchedule, registerScheduleGames]);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    // Match --breakpoint-dashboard in globals.css, including landscape 11-inch iPads.
    const mediaQuery = window.matchMedia("(min-width: 72rem)");
    const updateLayout = () => setIsWideScheduleLayout(mediaQuery.matches);
    updateLayout();
    mediaQuery.addEventListener("change", updateLayout);
    return () => mediaQuery.removeEventListener("change", updateLayout);
  }, []);

  useEffect(() => {
    if (!isHydrated || !showBracket || welcomeCheckedRef.current) return;
    welcomeCheckedRef.current = true;
    const user = getStoredUser();
    if (!user?.name) setShowWelcome(true);
  }, [isHydrated, showBracket]);

  useEffect(() => {
    if (!visibleSchedule) return;
    const phaseLabel =
      visibleSchedule.phase === "preseason"
        ? "NFL Preseason"
        : visibleSchedule.phase === "regular"
          ? "NFL Regular Season"
          : showPicture
            ? "NFL Playoff Picture"
            : "NFL Playoffs";
    document.title = `${isCollege ? (visibleSchedule.phase === "postseason" ? "College Football Bowls & CFP" : "College Football") : phaseLabel} ${visibleSchedule.seasonYear} | bracket.build`;
  }, [visibleSchedule, isCollege, showPicture]);

  // Check for playoff kickoff on schedule refresh. Once a game starts,
  // BracketProvider receives score updates through the standings stream.
  const checkStandings = useEffectEvent(() => {
    if (
      !isLoadingLiveResults &&
      !hasInProgressGames(bracket.liveResults) &&
      !bracket.liveResults?.superBowl?.isComplete
    ) {
      void refreshLiveResults();
    }
  });
  useEffect(() => {
    if (isHydrated && showBracket) checkStandings();
  }, [isHydrated, showBracket, visibleSchedule]);

  if (!isHydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black">
        <div className="text-white">Loading…</div>
      </div>
    );
  }

  return (
    <>
      <a
        href="#main-content"
        className="sr-only z-[70] rounded-md bg-white px-4 py-2 font-semibold text-black focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <header className="border-b border-white/10 bg-black px-3 sm:px-6">
        <div
          className={cn(
            "mx-auto flex flex-wrap items-center gap-x-5 pt-1 sm:pt-0 md:gap-x-8",
            splitView ? "max-w-[96rem]" : "max-w-6xl",
          )}
        >
          <h1 className="flex items-center gap-2 font-mono text-lg font-bold tracking-tight text-white sm:text-xl">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-6 text-amber-300"
              stroke="currentColor"
              strokeWidth="2.5"
              fill="none"
            >
              <path d="M1 3h7v6H1m0 6h7v6H1M8 6h8v12H8m8-6h7" />
            </svg>
            <span>
              bracket<span className="text-zinc-400">.build</span>
            </span>
          </h1>
          <nav
            aria-label="Football league"
            className="order-last flex w-full gap-6 sm:order-none sm:w-auto"
          >
            {(["nfl", "college-football"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={league === value}
                onClick={() => selectLeague(value)}
                className={cn(
                  "min-h-11 min-w-11 touch-manipulation border-b-2 text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white sm:h-16",
                  league === value
                    ? "border-amber-300 text-white"
                    : "border-transparent text-zinc-400 hover:text-white",
                )}
              >
                {value === "nfl" ? "NFL" : "College football"}
              </button>
            ))}
          </nav>
          <AccountControls compact />
        </div>
      </header>
      <main
        id="main-content"
        className={cn(
          "min-h-[calc(100dvh-65px)] overflow-x-clip bg-black px-3 pt-3 sm:px-6 sm:pt-6 lg:pb-8",
          showBracket && viewMode === "bracket" ? "pb-28 md:pb-32" : "pb-10 md:pb-12",
          splitView && "dashboard:py-6",
        )}
      >
        <div
          className={cn(
            "mx-auto flex w-full justify-center",
            splitView &&
              "max-w-[96rem] dashboard:grid dashboard:grid-cols-[minmax(25rem,34%)_minmax(0,1fr)] dashboard:items-start dashboard:gap-8",
          )}
        >
          <div
            data-testid={!isPostseason ? "schedule-sidebar" : undefined}
            className={cn(
              "flex w-full min-w-0 flex-col items-center",
              !isPostseason && "max-w-6xl",
              splitView &&
                "dashboard:sticky dashboard:top-(--pinned-top) dashboard:h-[calc(100dvh-113px-env(safe-area-inset-top,0px))] dashboard:min-h-96",
            )}
          >
            {visibleSchedule && (
              <div
                className={cn(
                  "w-full",
                  isPostseason &&
                    (showPicture ? "max-w-6xl" : showBracket ? "max-w-[49rem]" : "max-w-2xl"),
                )}
              >
                <div className="flex items-center gap-1 sm:gap-3">
                  <SeasonSelector
                    seasonYear={visibleSchedule.seasonYear}
                    availableSeasons={visibleSchedule.availableSeasons}
                    onSelect={selectSeason}
                  />
                  {selectedPhase && (
                    <SeasonNavigation
                      league={league}
                      selectedPhase={selectedPhase}
                      currentPhase={visibleSchedule.currentPhase}
                      phaseAvailability={{
                        ...visibleSchedule.phaseAvailability,
                        postseason: postseasonAvailable || pictureAvailable,
                      }}
                      onSelect={selectPhase}
                    />
                  )}
                </div>
              </div>
            )}

            {showBracket && (
              <div className="my-2 flex w-full max-w-[49rem] flex-wrap items-center gap-2">
                <ViewToggle />
                {viewMode === "bracket" && !isGuestMode && (
                  <BracketControls onResetName={() => setShowWelcome(true)} />
                )}
                {viewMode === "bracket" && isGuestMode && (
                  <button
                    type="button"
                    onClick={() => setShowWelcome(true)}
                    className="min-h-11 touch-manipulation rounded-md px-2 text-sm text-zinc-300 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
                  >
                    Add name…
                  </button>
                )}
              </div>
            )}

            {/* Live Results Control - only in bracket view */}
            {showBracket && viewMode === "bracket" && (
              <div className="w-full max-w-[49rem]">
                <RoundLockControl />
              </div>
            )}

            {isCollege && visibleSchedule?.phase === "postseason" && (
              <CollegePlayoffBracket
                key={visibleSchedule.seasonYear}
                seasonYear={visibleSchedule.seasonYear}
                teams={visibleSchedule.collegePlayoffTeams ?? null}
              />
            )}
            {/* Main Content */}
            {!showBracket && !awaitingPlayoffs ? (
              <div
                className={cn(
                  "mt-2 flex w-full min-h-0 flex-1 justify-center",
                  isPostseason && "max-w-2xl",
                )}
              >
                <SeasonScheduleView
                  isSidebar={splitView}
                  schedule={visibleSchedule}
                  isLoading={isLoadingSchedule}
                  error={scheduleError}
                  onRetry={retrySchedule}
                  onSelectWeek={selectWeek}
                />
              </div>
            ) : showPicture ? (
              <div className="mt-4 flex w-full justify-center">
                <PlayoffPictureView />
              </div>
            ) : awaitingPlayoffs ? (
              <div className="mt-6 flex min-h-64 w-full max-w-2xl flex-col items-center justify-center rounded-xl border border-gray-800 px-6 text-center">
                <h2 className="text-lg font-semibold text-white">Postseason schedule not posted</h2>
                <p id="postseason-status" className="mt-2 max-w-md text-sm text-gray-400">
                  {seasonLabel} playoff picks will become available after the NFL announces the
                  postseason matchups.
                </p>
              </div>
            ) : viewMode === "bracket" ? (
              <>
                {/* Bracket */}
                <div className="w-full pb-4 sm:pb-8 md:pb-10">
                  <Bracket />
                </div>

                <p className="mb-4 text-center text-sm text-zinc-400">
                  {seasonLabel} playoff seedings appear beside each team. Picks save automatically.
                </p>
              </>
            ) : (
              <LiveGamesView />
            )}
            {pictureAvailable && !isPostseason && (
              <Link
                href={`/?phase=postseason&season=${visibleSchedule.seasonYear}`}
                className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-amber-300 hover:text-amber-100 focus-visible:outline-2 focus-visible:outline-white"
              >
                See the playoff picture
              </Link>
            )}
            {visibleSchedule && !postseasonAvailable && !awaitingPlayoffs && !pictureAvailable && (
              <p id="postseason-status" className="mt-3 text-center text-xs text-zinc-400">
                {seasonLabel} postseason unlocks when the {isCollege ? "bowl" : "playoff"} schedule
                is posted.
              </p>
            )}
          </div>

          {splitView && (
            <aside
              data-testid="live-details-column"
              aria-label="Live games dashboard"
              className="hidden dashboard:block"
            >
              <LiveGamesDashboard liveGames={liveGames} fetchedAt={visibleSchedule?.fetchedAt} />
            </aside>
          )}
        </div>

        {/* Welcome Dialog */}
        <WelcomeDialog
          open={showWelcome}
          onComplete={() => {
            setIsGuestMode(false);
            setShowWelcome(false);
          }}
          onSkip={() => {
            setIsGuestMode(true);
            setShowWelcome(false);
          }}
        />

        {/* Game Stats Dialog - centralized at page level */}
        {selectedGame && (isPostseason || !isWideScheduleLayout) && (
          <GameStatsDialog
            open={!!selectedGame}
            onOpenChange={(open) => {
              if (!open) closeGameDialog();
            }}
            matchup={selectedGame.matchup}
            liveResult={selectedGame.liveResult}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            onNextGame={nextLiveGame ? () => openGameDialog(nextLiveGame, activeTab) : undefined}
          />
        )}
      </main>

      {/* Mobile/Tablet Action Bar - fixed to bottom on mobile and tablet */}
      {showBracket && <MobileActionBar />}
    </>
  );
}

function BracketAppWithProviders() {
  return (
    <BracketProvider>
      <ViewProvider>
        <GameDialogProvider>
          <BracketApp />
        </GameDialogProvider>
      </ViewProvider>
    </BracketProvider>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-black">
          <div className="text-white">Loading…</div>
        </div>
      }
    >
      <BracketAppWithProviders />
    </Suspense>
  );
}
