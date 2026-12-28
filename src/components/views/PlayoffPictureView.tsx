"use client";

import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePlayoffPicture } from "@/hooks/usePlayoffPicture";
import type {
  PictureStep,
  PictureTeam,
  PlayoffPicture,
  PlayoffStatus,
} from "@/lib/playoff-picture/types";
import { cn } from "@/lib/utils";
import type { Conference } from "@/types";

const CONFERENCES: Conference[] = ["AFC", "NFC"];
const PLAYOFF_SPOTS = 7;
const COLUMNS =
  "grid grid-cols-[1.25rem_2rem_minmax(0,1fr)_3.25rem_3rem_3rem_1rem] items-center gap-x-2 sm:grid-cols-[1.5rem_2rem_minmax(0,1fr)_4rem_4rem_4rem_1rem] sm:gap-x-3";

const STATUS_LABELS: Record<Exclude<PlayoffStatus, "alive">, string> = {
  clinched: "Clinched spot",
  division: "Clinched division",
  bye: "Clinched bye",
  eliminated: "Eliminated",
};

const gameTime = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const percent = new Intl.NumberFormat(undefined, { style: "percent" });

/** Simulated odds are never exactly 0% or 100%; `certain` is for results we can stand behind. */
function formatOdds(odds: number | null, certain = false) {
  if (odds === null) return "–";
  if (!certain && odds >= 0.995) return `>${percent.format(0.99)}`;
  if (!certain && odds < 0.005) return `<${percent.format(0.01)}`;
  return percent.format(odds);
}

function Skeleton() {
  return (
    <div role="status" className="w-full">
      <span className="sr-only">Simulating the rest of the season…</span>
      <div className="grid gap-x-10 lg:grid-cols-2">
        {CONFERENCES.map((conference, index) => (
          <div key={conference} className={cn(index > 0 && "hidden lg:block")}>
            <div className="mb-3 h-7 w-20 rounded bg-zinc-900" />
            {Array.from({ length: 10 }, (_, row) => (
              <div key={row} className="flex h-15 items-center gap-3 border-b border-white/10 px-2">
                <div className="size-8 rounded-md bg-zinc-900" />
                <div className="h-5 w-2/5 rounded bg-zinc-900" />
                <div className="ml-auto h-5 w-1/4 rounded bg-zinc-900" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PlayoffPictureView() {
  const { picture, hasError, retry } = usePlayoffPicture();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  if (!picture && hasError) {
    return (
      <div className="flex min-h-72 w-full max-w-2xl flex-col items-center justify-center rounded-xl border border-gray-800 px-6 text-center">
        <AlertCircle className="mb-4 size-8 text-red-400" aria-hidden="true" />
        <h2 className="text-lg font-semibold text-white">Playoff picture unavailable</h2>
        <p className="mt-2 max-w-sm text-sm text-gray-400">
          We couldn’t load the odds. Check your connection and try again.
        </p>
        <Button
          type="button"
          onClick={retry}
          className="mt-5 min-h-11 bg-white text-black hover:bg-gray-200"
        >
          Try again
        </Button>
      </div>
    );
  }
  if (!picture) return <Skeleton />;

  const openTeam = picture.teams.find((team) => team.id === searchParams.get("team"));
  const requestedConference = CONFERENCES.find((name) => name === searchParams.get("conf"));
  const shownConference = requestedConference ?? openTeam?.conference ?? "AFC";
  const update = (changes: Record<"team" | "conf", string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [name, value] of Object.entries(changes)) {
      if (value) params.set(name, value);
      else params.delete(name);
    }
    router.replace(`${pathname}?${params}`, { scroll: false });
  };

  return (
    <section
      data-testid="playoff-picture"
      aria-labelledby="picture-title"
      className="w-full max-w-6xl"
    >
      <h2
        id="picture-title"
        className="scroll-mt-4 text-xl font-semibold tracking-tight text-white sm:text-2xl"
      >
        Playoff picture
      </h2>
      <p className="mt-1 max-w-prose text-sm text-pretty text-zinc-400">
        Seven teams per conference get in. See each team’s odds now, after a win and after a loss in
        its next game. Choose a team for its paths.
      </p>
      {hasError && (
        <div
          role="status"
          className="mt-2 flex items-center justify-between gap-2 text-sm text-amber-200"
        >
          Update failed. These odds may be out of date.
          <button
            type="button"
            onClick={retry}
            className="min-h-11 touch-manipulation underline hover:text-white focus-visible:outline-2 focus-visible:outline-white"
          >
            Retry
          </button>
        </div>
      )}

      <div
        role="group"
        aria-label="Conference"
        className="mt-4 grid grid-cols-2 rounded-lg bg-zinc-900 p-0.5 lg:hidden"
      >
        {CONFERENCES.map((conference) => (
          <button
            key={conference}
            type="button"
            aria-pressed={conference === shownConference}
            onClick={() => update({ conf: conference, team: null })}
            className={cn(
              "min-h-11 touch-manipulation rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-white",
              conference === shownConference
                ? "bg-zinc-700 font-semibold text-white"
                : "text-zinc-400 hover:text-white",
            )}
          >
            {conference}
          </button>
        ))}
      </div>

      <div className="mt-4 grid items-start gap-x-10 lg:grid-cols-2">
        {CONFERENCES.map((conference) => (
          <ConferenceTable
            key={conference}
            conference={conference}
            picture={picture}
            openTeamId={openTeam?.id ?? null}
            onToggle={(id) => update({ team: id === openTeam?.id ? null : id, conf: conference })}
            className={cn(conference !== shownConference && "hidden lg:block")}
          />
        ))}
      </div>

      <p className="mt-6 max-w-prose text-xs text-pretty text-zinc-400">
        Odds come from {picture.simulations.toLocaleString()} simulations of the remaining{" "}
        {picture.gamesLeft.toLocaleString()} games, using scoring margins, home field and NFL
        tiebreakers. They don’t account for injuries or resting starters. Clinched and eliminated
        labels come from the official standings. Future ties aren’t simulated.
      </p>
    </section>
  );
}

function ConferenceTable({
  conference,
  picture,
  openTeamId,
  onToggle,
  className,
}: {
  conference: Conference;
  picture: PlayoffPicture;
  openTeamId: string | null;
  onToggle: (id: string) => void;
  className?: string;
}) {
  const teams = picture.teams
    .filter((team) => team.conference === conference)
    .sort((a, b) => a.rank - b.rank);
  const groups = [
    { title: "In if the season ended today", teams: teams.filter((t) => t.rank <= PLAYOFF_SPOTS) },
    {
      title: "In the hunt",
      teams: teams
        .filter((team) => team.rank > PLAYOFF_SPOTS && team.status !== "eliminated")
        .sort((a, b) => b.playoffOdds - a.playoffOdds || a.rank - b.rank),
    },
    {
      title: "Eliminated",
      teams: teams.filter((team) => team.rank > PLAYOFF_SPOTS && team.status === "eliminated"),
    },
  ].filter((group) => group.teams.length > 0);

  return (
    <section
      aria-labelledby={`${conference}-title`}
      data-testid={`picture-${conference}`}
      className={cn("min-w-0", className)}
    >
      <h3
        id={`${conference}-title`}
        className="scroll-mt-4 px-2 text-lg font-semibold text-white max-lg:sr-only"
      >
        {conference}
      </h3>
      <div
        aria-hidden="true"
        className={cn(COLUMNS, "px-2 py-2 text-right text-xs font-medium text-zinc-400")}
      >
        <span className="col-span-3 text-left">Team</span>
        <span>Playoffs</span>
        <span>If win</span>
        <span>If lose</span>
      </div>
      {groups.map((group) => (
        <div key={group.title} className="mb-4">
          <h4 className="bg-zinc-900 px-2 py-2 text-sm font-semibold text-zinc-200">
            {group.title}
          </h4>
          <ul>
            {group.teams.map((team) => (
              <TeamRow
                key={team.id}
                team={team}
                picture={picture}
                isOpen={team.id === openTeamId}
                onToggle={() => onToggle(team.id)}
              />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function opponentOf(team: PictureTeam, picture: PlayoffPicture) {
  const game = team.next && picture.games[team.next.gameId];
  if (!game) return null;
  const isHome = game.homeId === team.id;
  const opponent = picture.teams.find((t) => t.id === (isHome ? game.awayId : game.homeId));
  return opponent ? { game, isHome, opponent } : null;
}

function TeamRow({
  team,
  picture,
  isOpen,
  onToggle,
}: {
  team: PictureTeam;
  picture: PlayoffPicture;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const next = opponentOf(team, picture);
  const isAlive = team.status === "alive";
  const isEliminated = team.status === "eliminated";
  const panelId = `picture-${team.id}-details`;
  const content = (
    <>
      <span className="text-right text-sm tabular-nums text-zinc-400">
        <span className="sr-only">Conference rank </span>
        {team.rank}
      </span>
      <Image
        src={team.logoUrl}
        alt=""
        width={40}
        height={40}
        className="size-8 rounded-md bg-zinc-100 object-contain p-0.5"
      />
      <span className="min-w-0">
        <span
          title={team.displayName}
          className={cn(
            "block truncate text-sm font-semibold",
            isEliminated ? "text-zinc-400" : "text-white",
          )}
        >
          {team.name}
        </span>
        <span className="block truncate text-xs tabular-nums text-zinc-400">
          {team.record}
          {next && !isEliminated && (
            <>
              {" · "}
              {next.game.isInProgress ? "Live " : ""}
              {next.isHome ? "vs" : "at"} <span className="sm:hidden">{next.opponent.id}</span>
              <span className="hidden sm:inline">{next.opponent.name}</span>
            </>
          )}
        </span>
      </span>
      {isAlive ? (
        <>
          <span className="text-right font-bold tabular-nums text-white">
            <span className="sr-only">Playoff odds </span>
            {formatOdds(team.playoffOdds)}
          </span>
          <span className="text-right text-sm tabular-nums text-zinc-200">
            <span className="sr-only">With a win </span>
            {formatOdds(team.next?.ifWin ?? null, team.next?.clinchesWithWin)}
          </span>
          <span className="text-right text-sm tabular-nums text-zinc-200">
            <span className="sr-only">With a loss </span>
            {formatOdds(team.next?.ifLose ?? null)}
          </span>
        </>
      ) : (
        <span
          className={cn(
            "col-span-3 text-right text-sm",
            isEliminated ? "text-zinc-400" : "font-semibold text-emerald-300",
          )}
        >
          {STATUS_LABELS[team.status as Exclude<PlayoffStatus, "alive">]}
        </span>
      )}
    </>
  );

  if (isEliminated) {
    return (
      <li
        data-testid={`picture-team-${team.id}`}
        className={cn(COLUMNS, "min-h-15 border-b border-white/10 px-2 py-2")}
      >
        {content}
      </li>
    );
  }
  return (
    <li data-testid={`picture-team-${team.id}`} className="border-b border-white/10">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={onToggle}
        className={cn(
          COLUMNS,
          "min-h-15 w-full cursor-pointer touch-manipulation px-2 py-2 text-left hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white",
          isOpen && "bg-white/[0.07]",
        )}
      >
        {content}
        <ChevronDown
          aria-hidden="true"
          className={cn("size-4 text-zinc-400", isOpen && "rotate-180")}
        />
      </button>
      {isOpen && (
        <div id={panelId} className="px-2 pb-5 pt-3 sm:pl-[3.25rem]">
          <TeamDetails team={team} picture={picture} />
        </div>
      )}
    </li>
  );
}

function TeamDetails({ team, picture }: { team: PictureTeam; picture: PlayoffPicture }) {
  const next = opponentOf(team, picture);
  const isAlive = team.status === "alive";
  const hasDivision = team.status === "division" || team.status === "bye";

  return (
    <div className="space-y-5 text-sm text-zinc-300">
      {next && team.next && (
        <p className="text-pretty">
          <span className="font-semibold text-white">
            Week {next.game.week} {next.isHome ? "vs" : "at"} {next.opponent.displayName}
          </span>
          {", "}
          {next.game.isInProgress ? (
            "live now"
          ) : (
            <time dateTime={next.game.date}>{gameTime.format(new Date(next.game.date))}</time>
          )}
          . {formatOdds(team.next.winChance)} to win.
        </p>
      )}
      <dl className="flex flex-wrap gap-x-8 gap-y-2">
        <div>
          <dt className="text-xs text-zinc-400">Win {`${team.conference} ${team.division}`}</dt>
          <dd className="font-semibold tabular-nums text-white">
            {hasDivision ? "Clinched" : formatOdds(team.divisionOdds)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-400">First-round bye</dt>
          <dd className="font-semibold tabular-nums text-white">
            {team.status === "bye" ? "Clinched" : formatOdds(team.byeOdds)}
          </dd>
        </div>
      </dl>
      {isAlive && <Paths team={team} picture={picture} />}
      {isAlive && team.records.length > 1 && (
        <table className="w-full max-w-sm tabular-nums">
          <caption className="pb-1 text-left text-sm font-semibold text-white">
            By final record
          </caption>
          <thead className="text-xs text-zinc-400">
            <tr className="border-b border-white/10 text-right">
              <th scope="col" className="py-1.5 text-left font-medium">
                Record
              </th>
              <th scope="col" className="font-medium">
                Chance of it
              </th>
              <th scope="col" className="font-medium">
                Makes playoffs
              </th>
            </tr>
          </thead>
          <tbody>
            {team.records.map((entry) => (
              <tr key={entry.record} className="border-b border-white/10 text-right">
                <th scope="row" className="py-1.5 text-left font-medium text-zinc-200">
                  {entry.record}
                </th>
                <td>{formatOdds(entry.chance)}</td>
                <td className="font-semibold text-white">
                  {entry.chance > 0 ? formatOdds(entry.playoffOdds) : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Paths({ team, picture }: { team: PictureTeam; picture: PlayoffPicture }) {
  const nameOf = (id: string) => picture.teams.find((other) => other.id === id)?.name ?? id;
  const steps = (list: PictureStep[]) => (
    <ul className="min-w-0 space-y-1">
      {list.map((step) => (
        <li key={step.gameId} className="flex items-baseline gap-2">
          <span className="w-14 shrink-0 text-xs tabular-nums text-zinc-400">
            Week {picture.games[step.gameId]?.week}
          </span>
          <span className={cn("min-w-0", step.winnerId === team.id && "font-semibold text-white")}>
            {nameOf(step.winnerId)} beat {nameOf(step.loserId)}
          </span>
        </li>
      ))}
    </ul>
  );

  if (team.paths.length > 0) {
    return (
      <div>
        <h5 className="font-semibold text-white">Paths to the playoffs</h5>
        <p className="mt-0.5 text-xs text-zinc-400">
          {team.paths.length === 1
            ? "If all of these happen, they’re in."
            : "Any one of these is enough. Every result in it has to happen."}
        </p>
        <ol className="mt-2 divide-y divide-white/10 border-y border-white/10">
          {team.paths.map((path) => (
            <li
              key={path.steps.map((step) => step.gameId + step.winnerId).join()}
              className="flex items-start justify-between gap-4 py-2.5"
            >
              {steps(path.steps)}
              <span className="shrink-0 text-right text-xs tabular-nums text-zinc-400">
                {formatOdds(path.chance)} chance
              </span>
            </li>
          ))}
        </ol>
      </div>
    );
  }
  return (
    <div>
      <h5 className="font-semibold text-white">Paths to the playoffs</h5>
      <p className="mt-0.5 text-pretty">
        {picture.gamesLeft === 0
          ? "The regular season is over. The standings settle any remaining tiebreakers."
          : picture.hasPaths
            ? "No short list of results guarantees a spot. They need several other games to break their way."
            : "Exact combinations appear in the last three weeks, when few enough games are left."}
      </p>
      {team.help.length > 0 && (
        <>
          <p className="mb-1 mt-3 text-xs text-zinc-400">Results elsewhere that would help most</p>
          {steps(team.help)}
        </>
      )}
    </div>
  );
}
