"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { AlertCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGameDialog } from "@/contexts/GameDialogContext";
import { scheduleGameToLiveInfo } from "@/lib/schedule-game";
import { cn } from "@/lib/utils";
import type { SeasonSchedule } from "@/types";
import { ScheduleGameRow } from "./ScheduleGameRow";

interface SeasonScheduleViewProps {
  schedule: SeasonSchedule | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectWeek: (week: number) => void;
  isSidebar?: boolean;
}

const gameDay = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "short",
  day: "numeric",
});

function formatWeekDate(date: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(date));
}

function ScheduleSkeleton() {
  return (
    <div className="w-full" role="status">
      <span className="sr-only">Loading schedule…</span>
      <div className="mb-3 h-11 max-w-md rounded-md bg-zinc-900" />
      <div className="mb-3 h-11 w-44 rounded-md bg-zinc-900" />
      <div className="h-9 bg-zinc-900" />
      <div className="grid gap-x-8 lg:grid-cols-2">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="space-y-2 border-b border-white/10 p-3">
            <div className="h-9 w-2/3 rounded bg-zinc-900" />
            <div className="h-9 w-1/2 rounded bg-zinc-900" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SeasonScheduleView({
  schedule,
  isLoading,
  error,
  onRetry,
  onSelectWeek,
  isSidebar = false,
}: SeasonScheduleViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { selectedGame, openGameDialog } = useGameDialog();
  const listRef = useRef<HTMLUListElement>(null);
  const previousSelectedRowRef = useRef<Element | null>(null);
  const selectedGameId = selectedGame?.matchup.id;
  const absoluteSelectedIndex =
    schedule?.games.findIndex((game) => `schedule-${game.id}` === selectedGameId) ?? -1;

  // Keep the rendered schedule bounded on busy college weekends.
  const pageSize = 25;
  const pageCount = Math.max(1, Math.ceil((schedule?.games.length ?? 0) / pageSize));
  const requestedPage = Number(searchParams.get("gamesPage") ?? 1);
  const page =
    absoluteSelectedIndex >= 0
      ? Math.floor(absoluteSelectedIndex / pageSize) + 1
      : Math.max(1, Math.min(pageCount, Number.isInteger(requestedPage) ? requestedPage : 1));
  const visibleGames = schedule?.games.slice((page - 1) * pageSize, page * pageSize) ?? [];
  const changePage = (next: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("gamesPage", String(next));
    params.delete("game");
    params.delete("tab");
    router.push(`${pathname}?${params}`, { scroll: false });
    listRef.current?.scrollTo({ top: 0, behavior: "instant" });
  };

  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector('[aria-current="true"]') ?? null;
    const previousRow = previousSelectedRowRef.current;
    previousSelectedRowRef.current = row;
    const activeElement = document.activeElement;
    const needsFocus =
      activeElement === document.body || activeElement?.getClientRects().length === 0;

    if (isSidebar && list && row) {
      const listBox = list.getBoundingClientRect();
      const rowBox = row.getBoundingClientRect();
      // Scroll only the schedule, without moving the page or the game details.
      list.scrollTo({
        top: list.scrollTop + rowBox.top - listBox.top - (list.clientHeight - rowBox.height) / 2,
        behavior: "instant",
      });
    }

    // Keep keyboard focus usable when the active card hides or the details panel closes.
    if (needsFocus && (isSidebar || previousRow)) {
      (row ?? previousRow)?.querySelector("button")?.focus({ preventScroll: isSidebar });
    }
  }, [isSidebar, selectedGameId, absoluteSelectedIndex]);

  if (isLoading && !schedule) return <ScheduleSkeleton />;

  if (error && !schedule) {
    return (
      <div className="flex min-h-72 w-full max-w-2xl flex-col items-center justify-center rounded-xl border border-gray-800 px-6 text-center">
        <AlertCircle className="mb-4 h-8 w-8 text-red-400" aria-hidden="true" />
        <h2 className="text-lg font-semibold text-white">Schedule unavailable</h2>
        <p className="mt-2 max-w-sm text-sm text-gray-400">{error}</p>
        <Button
          type="button"
          onClick={onRetry}
          className="mt-5 min-h-11 bg-white text-black hover:bg-gray-200"
        >
          Try again
        </Button>
      </div>
    );
  }

  if (!schedule) return null;

  const liveGames = schedule.games.filter((game) => game.isInProgress);
  const weekIndex = schedule.weeks.findIndex((week) => week.number === schedule.week);
  const selectedWeek = schedule.weeks[weekIndex];
  const previousWeek = weekIndex > 0 ? schedule.weeks[weekIndex - 1] : null;
  const nextWeek = weekIndex < schedule.weeks.length - 1 ? schedule.weeks[weekIndex + 1] : null;
  const days = new Map<string, typeof visibleGames>();
  for (const game of visibleGames) {
    const day = gameDay.format(new Date(game.date));
    const games = days.get(day);
    if (games) games.push(game);
    else days.set(day, [game]);
  }

  return (
    <section
      data-testid="season-schedule"
      className="flex min-h-0 w-full flex-col"
      aria-labelledby="schedule-title"
    >
      <div className="flex items-center gap-1">
        <div className="mr-auto min-w-0">
          <h2 id="schedule-title" className="sr-only">
            {schedule.weekLabel} schedule
          </h2>
          <label htmlFor="schedule-week" className="sr-only">
            Schedule week
          </label>
          <select
            id="schedule-week"
            name="week"
            value={schedule.week}
            onChange={(event) => onSelectWeek(Number.parseInt(event.target.value, 10))}
            disabled={isLoading}
            className="min-h-11 max-w-full touch-manipulation rounded-md bg-black pr-1 text-xl font-semibold tracking-tight text-white hover:text-amber-300 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60 sm:text-2xl"
          >
            {schedule.weeks.map((week) => (
              <option key={week.number} value={week.number}>
                {schedule.phase === "preseason"
                  ? week.label.replace(/^Preseason /, "")
                  : week.label}
              </option>
            ))}
          </select>
        </div>

        {!isSidebar && liveGames.length > 0 && (
          <button
            type="button"
            onClick={() => openGameDialog(scheduleGameToLiveInfo(liveGames[0]))}
            className="flex min-h-11 shrink-0 touch-manipulation items-center gap-1 px-1 text-sm font-semibold text-amber-300 hover:text-amber-100 focus-visible:outline-2 focus-visible:outline-white"
          >
            {liveGames.length} live <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => previousWeek && onSelectWeek(previousWeek.number)}
          disabled={!previousWeek || isLoading}
          aria-label={previousWeek ? `Show ${previousWeek.label}` : "No previous week"}
          className="flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 hover:text-white focus-visible:outline-2 focus-visible:outline-white disabled:opacity-30"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => nextWeek && onSelectWeek(nextWeek.number)}
          disabled={!nextWeek || isLoading}
          aria-label={nextWeek ? `Show ${nextWeek.label}` : "No next week"}
          className="flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 hover:text-white focus-visible:outline-2 focus-visible:outline-white disabled:opacity-30"
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-x-2 text-xs tabular-nums text-zinc-400">
        {selectedWeek && (
          <p>
            <time dateTime={selectedWeek.startDate}>{formatWeekDate(selectedWeek.startDate)}</time>
            <span aria-hidden="true"> – </span>
            <span className="sr-only"> through </span>
            <time dateTime={selectedWeek.endDate}>{formatWeekDate(selectedWeek.endDate)}</time>
          </p>
        )}
        <p>
          {selectedWeek && <span aria-hidden="true">· </span>}
          {schedule.games.length.toLocaleString()} {schedule.games.length === 1 ? "game" : "games"}
        </p>
        {!isSidebar && !liveGames.length && schedule.games.length > 0 && (
          <p className="ml-auto hidden dashboard:block">No games are live</p>
        )}
      </div>

      {error && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 text-sm text-amber-200"
        >
          Schedule update failed.
          <button
            type="button"
            onClick={onRetry}
            className="min-h-11 touch-manipulation underline hover:text-white"
          >
            Retry
          </button>
        </div>
      )}
      {pageCount > 1 && (
        <nav
          aria-label="Schedule games pages"
          className="mb-2 flex items-center justify-between gap-2 text-sm text-gray-300"
        >
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => changePage(page - 1)}
            className="min-h-11 touch-manipulation rounded px-3 hover:bg-gray-800 focus-visible:ring-2 focus-visible:ring-white disabled:opacity-40"
          >
            Previous games
          </button>
          <span className="tabular-nums">
            {page} / {pageCount}
          </span>
          <button
            type="button"
            disabled={page >= pageCount}
            onClick={() => changePage(page + 1)}
            className="min-h-11 touch-manipulation rounded px-3 hover:bg-gray-800 focus-visible:ring-2 focus-visible:ring-white disabled:opacity-40"
          >
            Next games
          </button>
        </nav>
      )}
      {schedule.games.length === 0 ? (
        <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-gray-800 px-6 text-center">
          <h3 className="font-semibold text-white">Schedule not announced yet</h3>
          <p className="mt-2 max-w-sm text-sm text-gray-400">
            This week is on the calendar, but its matchups are not available yet. Try another week.
          </p>
        </div>
      ) : (
        <ul
          ref={listRef}
          className={cn(
            "space-y-4",
            isSidebar && "min-h-0 flex-1 overflow-y-auto overscroll-contain",
          )}
          aria-live="polite"
        >
          {Array.from(days, ([day, games]) => (
            <li key={day}>
              <h3 className="bg-zinc-900 px-2 py-2 text-sm font-semibold text-zinc-200 sm:px-4">
                {day}
              </h3>
              <div
                className={cn(
                  "grid gap-x-8",
                  !isSidebar && schedule.phase !== "postseason" && "lg:grid-cols-2",
                )}
              >
                {games.map((game) => (
                  <ScheduleGameRow key={game.id} game={game} />
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
