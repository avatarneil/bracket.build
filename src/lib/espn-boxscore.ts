import { footballTeamId, type FootballLeague } from "@/lib/football-league";
import { mapTeamAbbreviation } from "@/lib/espn-team-id";
import { espnHistoryContext } from "@/lib/ridiculous-stats/espn";
import type {
  Drive,
  GameBoxscore,
  KeyMoment,
  MomentumData,
  Play,
  PlayerLeaders,
  PlayerStatLine,
  ScoringPlay,
  TeamGameStats,
  WinProbabilityPoint,
} from "@/types";

// ESPN API response types for summary endpoint
interface ESPNSummaryResponse {
  boxscore?: {
    teams?: ESPNBoxscoreTeam[];
    players?: ESPNBoxscorePlayers[];
  };
  header?: {
    season?: { year: number; type: number };
    competitions?: ESPNCompetitionHeader[];
  };
  drives?: {
    current?: ESPNDrive;
    previous?: ESPNDrive[];
  };
  leaders?: ESPNTeamLeaders[];
  scoringPlays?: ESPNScoringPlay[];
  winprobability?: ESPNWinProbability[];
}

// ESPN win probability data point
interface ESPNWinProbability {
  playId: string;
  homeWinPercentage: number;
  tiePercentage?: number;
}

// Play info lookup for cross-referencing win probability with play details
interface PlayInfo {
  quarter: number;
  clock: string;
  text: string;
}

// ESPN drive and play types
interface ESPNDrive {
  id: string;
  description: string;
  team: {
    id: string;
    abbreviation: string;
    displayName: string;
    logo: string;
  };
  start: {
    period: {
      number: number;
    };
    clock: {
      displayValue: string;
    };
    yardLine: number;
    text: string;
  };
  end?: {
    period?: {
      number: number;
    };
    clock?: {
      displayValue: string;
    };
    yardLine?: number;
    text?: string;
  };
  timeElapsed: {
    displayValue: string;
  };
  yards: number;
  isScore: boolean;
  offensivePlays: number;
  result: string;
  shortDisplayResult: string;
  displayResult: string;
  plays: ESPNPlay[];
}

interface ESPNPlay {
  id: string;
  type: {
    id: string;
    text: string;
    abbreviation?: string;
  };
  text: string;
  awayScore: number;
  homeScore: number;
  period: {
    number: number;
  };
  clock: {
    displayValue: string;
  };
  scoringPlay: boolean;
  start: {
    down: number;
    distance: number;
    yardLine: number;
    yardsToEndzone: number;
    team?: {
      id: string;
    };
  };
  end?: {
    down: number;
    distance: number;
    yardLine: number;
    yardsToEndzone: number;
  };
  statYardage?: number;
}

interface ESPNScoringPlay {
  id: string;
  type: {
    text: string;
    abbreviation: string;
  };
  text: string;
  awayScore: number;
  homeScore: number;
  period: {
    number: number;
  };
  clock: {
    displayValue: string;
  };
  team: {
    id: string;
    abbreviation: string;
    displayName: string;
    logo: string;
  };
}

interface ESPNBoxscoreTeam {
  team: {
    id: string;
    abbreviation: string;
    displayName: string;
  };
  statistics: ESPNStatistic[];
  homeAway: "home" | "away";
}

interface ESPNStatistic {
  name: string;
  displayValue: string;
  label?: string;
}

interface ESPNBoxscorePlayers {
  team: {
    id: string;
    abbreviation: string;
  };
  statistics: ESPNPlayerStatCategory[];
}

interface ESPNPlayerStatCategory {
  name: string;
  keys: string[];
  totals?: string[];
  labels: string[];
  descriptions: string[];
  athletes: ESPNAthlete[];
}

interface ESPNAthlete {
  athlete: {
    id: string;
    displayName: string;
    shortName: string;
    headshot?: {
      href: string;
    };
    position?: {
      abbreviation: string;
    };
  };
  stats: string[];
}

interface ESPNCompetitionHeader {
  date?: string;
  neutralSite?: boolean;
  competitors: ESPNCompetitorHeader[];
  status: {
    type: {
      state: "pre" | "in" | "post";
      completed: boolean;
      description?: string;
    };
    period: number;
    displayClock: string;
  };
}

interface ESPNCompetitorHeader {
  id: string;
  homeAway: "home" | "away";
  team: {
    id: string;
    abbreviation: string;
  };
  score: string;
}

// ESPN leaders structure: array of team leader objects
interface ESPNTeamLeaders {
  team: {
    id: string;
    abbreviation: string;
    displayName: string;
  };
  leaders: ESPNLeaderCategory[];
}

interface ESPNLeaderCategory {
  name: string;
  displayName: string;
  leaders: ESPNLeaderEntry[];
}

interface ESPNLeaderEntry {
  displayValue: string;
  athlete: {
    displayName: string;
    shortName: string;
    headshot?: {
      href: string;
    };
    position?: {
      abbreviation: string;
    };
  };
}

function parseTeamStats(team: ESPNBoxscoreTeam, league: FootballLeague): TeamGameStats {
  const stats = team.statistics ?? [];
  const getStat = (name: string): string => {
    const stat = stats.find((s) => s.name === name);
    return stat?.displayValue || "";
  };

  // Parse yards (format: "XXX-YYY" for attempts-yards, or just "YYY")
  const parseYards = (value: string): number => {
    return Number.parseInt(value.replace(/^\d+-/, ""), 10) || 0;
  };

  // Parse time of possession (format: "MM:SS")
  const timeOfPossession = getStat("possessionTime") || "0:00";

  // Parse third down efficiency
  const thirdDowns = getStat("thirdDownEff") || "0-0";

  return {
    teamId: footballTeamId(team.team, league),
    totalYards: Number.parseInt(getStat("totalYards"), 10) || 0,
    passingYards: parseYards(getStat("netPassingYards") || getStat("passingYards")),
    rushingYards: parseYards(getStat("rushingYards")),
    turnovers: Number.parseInt(getStat("turnovers"), 10) || 0,
    timeOfPossession,
    firstDowns: Number.parseInt(getStat("firstDowns"), 10) || 0,
    thirdDownEfficiency: thirdDowns,
    penalties: Number.parseInt(getStat("totalPenaltiesYards")?.split("-")[0] || "0", 10),
    penaltyYards: Number.parseInt(getStat("totalPenaltiesYards")?.split("-")[1] || "0", 10),
    sacks: Number.parseInt(getStat("sacks")?.split("-")[0] || "0", 10),
    interceptions: Number.parseInt(getStat("interceptions"), 10) || 0,
    fumbles: Number.parseInt(getStat("fumblesLost"), 10) || 0,
  };
}

function parsePlayerLeaders(
  leaders: ESPNTeamLeaders[] | undefined,
  teamAbbr: string,
  league: FootballLeague,
): PlayerLeaders {
  const result: PlayerLeaders = {
    passer: null,
    rusher: null,
    receiver: null,
  };

  if (!leaders || !Array.isArray(leaders)) return result;

  const normalize = league === "nfl" ? mapTeamAbbreviation : (value: string) => value;
  const mappedTeamId = normalize(teamAbbr);

  // Find the team's leaders object
  const teamLeaders = leaders.find(
    (tl) => tl.team?.abbreviation && normalize(tl.team.abbreviation) === mappedTeamId,
  );

  if (!teamLeaders || !teamLeaders.leaders) return result;

  // Iterate through leader categories for this team
  for (const category of teamLeaders.leaders) {
    if (!category.leaders || category.leaders.length === 0) continue;

    const topLeader = category.leaders[0];
    if (!topLeader || !topLeader.athlete) continue;

    const statLine: PlayerStatLine = {
      name: topLeader.athlete.shortName || topLeader.athlete.displayName || "Unknown",
      position: topLeader.athlete.position?.abbreviation || "",
      headshot: topLeader.athlete.headshot?.href,
      stats: topLeader.displayValue || "",
    };

    if (category.name === "passingYards" || category.name === "passingLeader") {
      result.passer = statLine;
    } else if (category.name === "rushingYards" || category.name === "rushingLeader") {
      result.rusher = statLine;
    } else if (category.name === "receivingYards" || category.name === "receivingLeader") {
      result.receiver = statLine;
    }
  }

  return result;
}

function parseScoringPlays(
  plays: ESPNScoringPlay[] | undefined,
  league: FootballLeague,
): ScoringPlay[] {
  if (!plays || !Array.isArray(plays)) return [];

  return plays.map((play) => ({
    id: play.id || "",
    text: play.text || "",
    awayScore: play.awayScore || 0,
    homeScore: play.homeScore || 0,
    quarter: play.period?.number || 0,
    clock: play.clock?.displayValue || "",
    teamId: play.team?.id || "",
    teamAbbr: play.team?.abbreviation
      ? league === "nfl"
        ? mapTeamAbbreviation(play.team.abbreviation)
        : play.team.abbreviation
      : "",
    teamLogo: play.team?.logo || "",
    type: play.type?.abbreviation || play.type?.text || "",
  }));
}

function driveInProgress(drive: ESPNDrive) {
  return (
    !drive.isScore &&
    [drive.result, drive.displayResult].every((value) => !value || /^in progress$/i.test(value))
  );
}

function parseDrives(drives: ESPNDrive[], league: FootballLeague, current?: ESPNDrive): Drive[] {
  return drives.map((drive, index) => ({
    id: drive.id || drive.plays?.[0]?.id || `drive-${index}`,
    isCurrent: drive === current && driveInProgress(drive),
    teamId: drive.team?.id || "",
    teamAbbr: drive.team?.abbreviation
      ? league === "nfl"
        ? mapTeamAbbreviation(drive.team.abbreviation)
        : drive.team.abbreviation
      : "",
    teamLogo: drive.team?.logo || "",
    result: drive.displayResult || drive.result || "",
    description: drive.description || "",
    startQuarter: drive.start?.period?.number || drive.plays?.[0]?.period?.number || 0,
    startClock: drive.start?.clock?.displayValue || drive.plays?.[0]?.clock?.displayValue || "",
    startYardLine: drive.start?.text || "",
    endYardLine: drive.end?.text || "",
    plays: parsePlays(drive.plays),
    isScoring: drive.isScore || false,
    yards: drive.yards || 0,
    timeElapsed: drive.timeElapsed?.displayValue || "",
  }));
}

function parseFieldPosition(
  currentDrive: ESPNDrive | undefined,
  league: FootballLeague,
): GameBoxscore["fieldPosition"] {
  if (!currentDrive?.plays?.length || !currentDrive.team?.abbreviation) return null;

  for (let index = currentDrive.plays.length - 1; index >= 0; index -= 1) {
    const play = currentDrive.plays[index];
    if (play.scoringPlay) return null;
    const situation = play.end ?? play.start;
    const down = situation?.down;
    const distance = situation?.distance;
    const yardsToEndzone = situation?.yardsToEndzone;

    // Administrative plays such as timeouts use down = -1. Walk backward
    // until ESPN provides the most recent real line-of-scrimmage state.
    if (
      !Number.isFinite(down) ||
      !Number.isFinite(distance) ||
      !Number.isFinite(yardsToEndzone) ||
      down < 1 ||
      down > 4 ||
      distance < 0 ||
      yardsToEndzone < 0 ||
      yardsToEndzone > 100
    ) {
      continue;
    }

    return {
      possessionTeamId: footballTeamId(currentDrive.team, league),
      down,
      distance,
      yardsToEndzone,
    };
  }

  return null;
}

function parsePlays(plays: ESPNPlay[] | undefined): Play[] {
  if (!plays || !Array.isArray(plays)) return [];

  return plays.map((play) => ({
    id: play.id || "",
    text: play.text || "",
    quarter: play.period?.number || 0,
    clock: play.clock?.displayValue || "",
    down: play.start?.down >= 1 && play.start.down <= 4 ? play.start.down : null,
    distance: play.start?.distance || null,
    yardLine: play.start?.yardLine?.toString() || "",
    yardsGained: play.statYardage || 0,
    isScoring: play.scoringPlay || false,
    scoreAfter: play.scoringPlay ? { away: play.awayScore || 0, home: play.homeScore || 0 } : null,
  }));
}

/**
 * Convert game clock to seconds elapsed from start of game
 * NFL quarters are 15 minutes each
 */
function clockToSecondsElapsed(quarter: number, clock: string): number {
  const quarterSeconds = 15 * 60; // 15 minutes per quarter
  const completedQuarters = Math.max(0, quarter - 1);

  // Parse clock (format: "MM:SS" or "M:SS")
  const parts = clock.split(":");
  const minutes = Number.parseInt(parts[0], 10) || 0;
  const seconds = Number.parseInt(parts[1], 10) || 0;
  const timeRemainingInQuarter = minutes * 60 + seconds;

  // Seconds elapsed = completed quarters + time used in current quarter
  return completedQuarters * quarterSeconds + (quarterSeconds - timeRemainingInQuarter);
}

/**
 * Build a map of playId -> play info from drives data
 * This allows us to look up quarter/clock/text for each win probability point
 */
function buildPlayLookupMap(drives: ESPNDrive[] | undefined): Map<string, PlayInfo> {
  const playMap = new Map<string, PlayInfo>();

  if (!drives || !Array.isArray(drives)) return playMap;

  for (const drive of drives) {
    if (!drive.plays || !Array.isArray(drive.plays)) continue;

    for (const play of drive.plays) {
      if (play.id) {
        playMap.set(play.id, {
          quarter: play.period?.number || 1,
          clock: play.clock?.displayValue || "15:00",
          text: play.text || "",
        });
      }
    }
  }

  return playMap;
}

function parseWinProbability(
  winProbData: ESPNWinProbability[] | undefined,
  playLookup: Map<string, PlayInfo>,
  elapsed: number,
): WinProbabilityPoint[] {
  if (!Array.isArray(winProbData)) return [];
  const points: WinProbabilityPoint[] = [];
  let lastKnown = -1;
  // Keep feed order. Interpolate only chart positions between known clocks.
  // A missing play should never produce an invented quarter or game clock.
  function fillGap(endIndex: number, end: number) {
    const start = points[lastKnown]?.secondsElapsed ?? 0;
    for (let i = lastKnown + 1; i < endIndex; i++) {
      points[i].secondsElapsed = start + ((end - start) * (i - lastKnown)) / (endIndex - lastKnown);
    }
  }

  for (const wp of winProbData) {
    if (!wp.playId || !Number.isFinite(wp.homeWinPercentage)) continue;
    const play = playLookup.get(wp.playId);
    const time = play ? clockToSecondsElapsed(play.quarter, play.clock) : 0;
    if (play) {
      fillGap(points.length, time);
      lastKnown = points.length;
    }
    points.push({
      playId: wp.playId,
      homeWinPercentage: wp.homeWinPercentage * 100,
      quarter: play?.quarter ?? 0,
      clock: play?.clock ?? "",
      playText: play?.text ?? "",
      secondsElapsed: time,
    });
  }
  if (lastKnown < points.length - 1) {
    const end = Math.max(elapsed, points[lastKnown]?.secondsElapsed ?? 0);
    fillGap(points.length - 1, end);
    points[points.length - 1].secondsElapsed = end;
  }
  return points;
}

function identifyKeyMoments(
  winProbPoints: WinProbabilityPoint[],
  swingThreshold = 10,
): KeyMoment[] {
  if (winProbPoints.length < 2) return [];

  const keyMoments: KeyMoment[] = [];

  for (let i = 1; i < winProbPoints.length; i++) {
    const prev = winProbPoints[i - 1];
    const curr = winProbPoints[i];
    const swing = curr.homeWinPercentage - prev.homeWinPercentage;
    const absSwing = Math.abs(swing);

    if (absSwing >= swingThreshold) {
      keyMoments.push({
        playId: curr.playId,
        playText: curr.playText,
        winProbBefore: prev.homeWinPercentage,
        winProbAfter: curr.homeWinPercentage,
        swing: absSwing,
        benefitingTeamId: swing > 0 ? "home" : "away",
        quarter: curr.quarter,
        clock: curr.clock,
      });
    }
  }

  return keyMoments.reverse();
}

function parseMomentumData(
  winProbData: ESPNWinProbability[] | undefined,
  drives: ESPNDrive[] | undefined,
  status: ESPNCompetitionHeader["status"],
): MomentumData | null {
  // Build play lookup map from drives to get quarter/clock info
  const playLookup = buildPlayLookupMap(drives);
  const elapsed = status.period
    ? clockToSecondsElapsed(status.period, status.displayClock || "0:00")
    : 0;
  const winProbability = parseWinProbability(winProbData, playLookup, elapsed);

  if (winProbability.length === 0) return null;

  const currentHomeWinPct = winProbability[winProbability.length - 1].homeWinPercentage;
  const keyMoments = identifyKeyMoments(winProbability);

  return {
    winProbability,
    currentHomeWinPct,
    keyMoments,
  };
}

export async function fetchGameBoxscore(
  eventId: string,
  league: FootballLeague = "nfl",
): Promise<GameBoxscore> {
  const response = await fetch(
    `https://site.api.espn.com/apis/site/v2/sports/football/${league}/summary?event=${eventId}`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    throw new Error(`ESPN API error: ${response.status}`);
  }

  const data: ESPNSummaryResponse = await response.json();

  // Get competition header for scores and status
  const competition = data.header?.competitions?.[0];
  if (!competition) {
    throw new Error("No competition data found");
  }

  const homeCompetitor = competition.competitors.find((c) => c.homeAway === "home");
  const awayCompetitor = competition.competitors.find((c) => c.homeAway === "away");

  if (!homeCompetitor || !awayCompetitor) {
    throw new Error("Missing competitor data");
  }

  // Get boxscore team stats
  const boxscoreTeams = data.boxscore?.teams || [];
  const homeBoxscore = boxscoreTeams.find((t) => t.homeAway === "home");
  const awayBoxscore = boxscoreTeams.find((t) => t.homeAway === "away");

  const homeTeamId = footballTeamId(homeCompetitor.team, league);
  const awayTeamId = footballTeamId(awayCompetitor.team, league);

  // Default empty stats if boxscore not available (pre-game)
  const emptyStats: TeamGameStats = {
    teamId: "",
    totalYards: 0,
    passingYards: 0,
    rushingYards: 0,
    turnovers: 0,
    timeOfPossession: "0:00",
    firstDowns: 0,
    thirdDownEfficiency: "0-0",
    penalties: 0,
    penaltyYards: 0,
    sacks: 0,
    interceptions: 0,
    fumbles: 0,
  };

  // The summary can repeat the latest drive in both feeds. Keep its newest
  // plays for the play list and the probability chart's clock lookup.
  const current = competition.status.type.state === "in" ? data.drives?.current : undefined;
  const drives = [...(data.drives?.previous ?? [])];
  if (current?.plays?.length) {
    const firstPlay = current.plays[0].id;
    const index = drives.findIndex(
      (drive) =>
        (current.id && drive.id === current.id) ||
        (firstPlay && drive.plays?.[0]?.id === firstPlay),
    );
    if (index < 0) drives.push(current);
    else drives[index] = current;
  }

  return {
    eventId,
    historicalContext: league === "nfl" ? espnHistoryContext(data, eventId, Date.now()) : null,
    homeTeamId,
    awayTeamId,
    homeScore: Number.parseInt(homeCompetitor.score, 10) || 0,
    awayScore: Number.parseInt(awayCompetitor.score, 10) || 0,
    isComplete: competition.status.type.completed,
    isInProgress: competition.status.type.state === "in",
    quarter: competition.status.period || null,
    timeRemaining: competition.status.displayClock || null,
    isHalftime: /halftime/i.test(competition.status.type.description ?? ""),
    isEndOfQuarter: /end of/i.test(competition.status.type.description ?? ""),
    teamStats: {
      home: homeBoxscore
        ? parseTeamStats(homeBoxscore, league)
        : { ...emptyStats, teamId: homeTeamId },
      away: awayBoxscore
        ? parseTeamStats(awayBoxscore, league)
        : { ...emptyStats, teamId: awayTeamId },
    },
    playerLeaders: {
      home: parsePlayerLeaders(data.leaders, homeCompetitor.team.abbreviation, league),
      away: parsePlayerLeaders(data.leaders, awayCompetitor.team.abbreviation, league),
    },
    scoringPlays: parseScoringPlays(data.scoringPlays, league),
    drives: parseDrives(drives, league, current),
    lastPlay: current?.plays?.at(-1)?.text || current?.description || null,
    fieldPosition: current && driveInProgress(current) ? parseFieldPosition(current, league) : null,
    fetchedAt: Date.now(),
    momentum: parseMomentumData(data.winprobability, drives, competition.status),
  };
}

/**
 * Extract ESPN event ID from our matchup ID format
 * Our format: "afc-wildcard-401547630" -> "401547630"
 */
export function extractEventId(matchupId: string): string | null {
  const parts = matchupId.split("-");
  // Event ID is the last part and should be numeric
  const eventId = parts[parts.length - 1];
  if (/^\d+$/.test(eventId)) {
    return eventId;
  }
  return null;
}
