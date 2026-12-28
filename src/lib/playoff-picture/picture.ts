import "server-only";
import { mapTeamAbbreviation } from "@/lib/espn-team-id";
import { fetchCurrentRegularSeason, type RegularSeasonGame } from "@/lib/football-schedule";
import { MAX_GAMES_FOR_PATHS, type PathStep, simulateSeason, SIMULATIONS } from "./simulate";
import { DIVISIONS, TEAM_IDS } from "./tiebreakers";
import type { PictureStep, PictureTeam, PlayoffPicture, PlayoffStatus } from "./types";

const OVERTIME_SHARE = 0.05;

/** Share of the game still to play, so a live lead counts for more as time runs out. */
export function remainingShare(
  game: Pick<RegularSeasonGame, "isComplete" | "isInProgress" | "quarter" | "timeRemaining">,
) {
  if (game.isComplete) return 0;
  if (!game.isInProgress || !game.quarter) return 1;
  if (game.quarter > 4) return OVERTIME_SHARE;
  const [minutes, seconds] = (game.timeRemaining ?? "").split(":").map(Number);
  const clock = Number.isFinite(minutes) ? minutes * 60 + (seconds || 0) : 0;
  return Math.min(1, ((4 - game.quarter) * 900 + clock) / 3600);
}

interface ESPNStandings {
  children?: {
    standings?: {
      entries?: {
        team: { abbreviation: string };
        stats: { name: string; displayValue?: string }[];
      }[];
    };
  }[];
}

const CLINCH_CODES: Record<string, PlayoffStatus> = {
  "*": "bye",
  z: "division",
  y: "clinched",
  x: "clinched",
  e: "eliminated",
};

export function parseClinches(standings: ESPNStandings) {
  const statuses = new Map<string, PlayoffStatus>();
  for (const conference of standings.children ?? []) {
    for (const { team, stats } of conference.standings?.entries ?? []) {
      const code = stats.find((stat) => stat.name === "clincher")?.displayValue;
      const status = code && CLINCH_CODES[code];
      if (status) statuses.set(mapTeamAbbreviation(team.abbreviation), status);
    }
  }
  return statuses;
}

async function fetchClinches(seasonYear: number) {
  try {
    const response = await fetch(
      `https://site.api.espn.com/apis/v2/sports/football/nfl/standings?season=${seasonYear}`,
      { cache: "no-store" },
    );
    if (!response.ok) throw new Error(`ESPN standings error: ${response.status}`);
    return parseClinches(await response.json());
  } catch (error) {
    // Odds are still useful without the official labels.
    console.error("Failed to fetch clinching statuses:", error);
    return new Map<string, PlayoffStatus>();
  }
}

const formatRecord = (record: { wins: number; losses: number; ties: number }) =>
  [record.wins, record.losses, ...(record.ties ? [record.ties] : [])].join("–");

export async function buildPlayoffPicture(
  seasonYear: number,
  games: RegularSeasonGame[],
  statuses: Map<string, PlayoffStatus>,
): Promise<PlayoffPicture> {
  const teamIndex = (id: string) => {
    const index = TEAM_IDS.indexOf(id);
    if (index < 0) throw new Error(`Unknown NFL team: ${id}`);
    return index;
  };
  const details = new Map(
    games.flatMap((game) => [
      [game.homeTeam.id, game.homeTeam] as const,
      [game.awayTeam.id, game.awayTeam] as const,
    ]),
  );
  const outlooks = await simulateSeason(
    games.map((game) => ({
      id: game.id,
      week: game.week,
      date: game.date,
      home: teamIndex(game.homeTeam.id),
      away: teamIndex(game.awayTeam.id),
      homeScore: game.homeScore ?? 0,
      awayScore: game.awayScore ?? 0,
      neutralSite: game.neutralSite,
      isComplete: game.isComplete,
      remaining: remainingShare(game),
    })),
  );
  const toStep = (step: PathStep): PictureStep => ({
    gameId: games[step.game].id,
    winnerId: TEAM_IDS[step.winner],
    loserId: TEAM_IDS[step.loser],
  });

  const teams = outlooks.map((outlook): PictureTeam => {
    const id = TEAM_IDS[outlook.team];
    const team = details.get(id);
    if (!team) throw new Error(`No games found for ${id}`);
    const status = statuses.get(id) ?? "alive";
    const settled = status === "alive" ? null : status === "eliminated" ? 0 : 1;
    const wonDivision = status === "division" || status === "bye";
    return {
      id,
      name: team.name,
      displayName: team.displayName,
      logoUrl: team.logoUrl,
      conference: outlook.team < 16 ? "AFC" : "NFC",
      division: DIVISIONS[(outlook.team >> 2) % 4],
      rank: outlook.rank,
      record: formatRecord(outlook),
      status,
      playoffOdds: settled ?? outlook.playoffs,
      divisionOdds: wonDivision ? 1 : outlook.division,
      byeOdds: status === "bye" ? 1 : outlook.topSeed,
      next: outlook.next && {
        gameId: games[outlook.next.game].id,
        winChance: outlook.next.winChance,
        ifWin: settled ?? outlook.next.ifWin,
        ifLose: settled ?? outlook.next.ifLose,
        clinchesWithWin: settled === null && outlook.next.clinchesWithWin,
      },
      records:
        settled === null
          ? outlook.records.map(({ chance, playoffs, ...record }) => ({
              record: formatRecord(record),
              chance,
              playoffOdds: playoffs,
            }))
          : [],
      paths:
        settled === null
          ? outlook.paths.map(({ steps, chance }) => ({ steps: steps.map(toStep), chance }))
          : [],
      help: settled === null ? outlook.help.map(toStep) : [],
    };
  });

  const open = games.filter((game) => !game.isComplete);
  return {
    seasonYear,
    simulations: SIMULATIONS,
    gamesLeft: open.length,
    hasPaths: open.length > 0 && open.length <= MAX_GAMES_FOR_PATHS,
    teams,
    games: Object.fromEntries(
      open.map((game) => [
        game.id,
        {
          week: game.week,
          date: game.date,
          homeId: game.homeTeam.id,
          awayId: game.awayTeam.id,
          isInProgress: game.isInProgress,
        },
      ]),
    ),
    updatedAt: Date.now(),
  };
}

let cached: { key: string; picture: Promise<PlayoffPicture> } | null = null;

/** Simulating takes a second or two, so it only reruns when a result or status changes. */
export async function fetchPlayoffPicture(): Promise<PlayoffPicture> {
  const { seasonYear, games } = await fetchCurrentRegularSeason();
  const statuses = await fetchClinches(seasonYear);
  const key = JSON.stringify([
    seasonYear,
    games.map((game) => [
      game.id,
      game.date,
      game.homeScore,
      game.awayScore,
      game.isComplete,
      game.isInProgress,
      game.quarter,
      game.timeRemaining,
    ]),
    [...statuses],
  ]);
  if (cached?.key !== key) {
    const entry = { key, picture: buildPlayoffPicture(seasonYear, games, statuses) };
    cached = entry;
    entry.picture.catch(() => {
      if (cached === entry) cached = null;
    });
  }
  return { ...(await cached.picture), updatedAt: Date.now() };
}
