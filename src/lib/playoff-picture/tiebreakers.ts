// NFL seeding, including the league's division and wild-card tiebreaking procedures:
// https://www.nfl.com/standings/tie-breaking-procedures

/** Four teams per division, divisions grouped by conference, AFC first. */
export const TEAM_IDS = [
  "BUF MIA NE NYJ",
  "BAL CIN CLE PIT",
  "HOU IND JAX TEN",
  "DEN KC LAC LV",
  "DAL NYG PHI WAS",
  "CHI DET GB MIN",
  "ATL CAR NO TB",
  "ARI LAR SEA SF",
].flatMap((division) => division.split(" "));
export const DIVISIONS = ["East", "North", "South", "West"];
export const TEAM_COUNT = 32;
export const PLAYOFF_SEEDS = 7;
const CONFERENCE_SIZE = 16;

export const HOME_WIN = 1;
export const AWAY_WIN = -1;
export const TIE = 0;
export const UNPLAYED = 2;

export interface EngineGame {
  home: number;
  away: number;
  /** Final scores. Only used by the points-based steps once the season is over. */
  homeScore?: number;
  awayScore?: number;
}

const conferenceOf = (team: number) => team >> 4;
const divisionOf = (team: number) => team >> 2;

/**
 * Ranks teams for a given set of results. Buffers are reused between calls because
 * the simulator evaluates tens of thousands of finishes per request.
 */
export function createSeeder(games: EngineGame[]) {
  const T = TEAM_COUNT;
  const home = Uint8Array.from(games, (game) => game.home);
  const away = Uint8Array.from(games, (game) => game.away);
  // Wins count two points and ties one, so percentages stay exact integer ratios.
  const points = new Int32Array(T);
  const played = new Int32Array(T);
  const conferencePoints = new Int32Array(T);
  const conferencePlayed = new Int32Array(T);
  const divisionPoints = new Int32Array(T);
  const divisionPlayed = new Int32Array(T);
  const versusPoints = new Int32Array(T * T);
  const versusPlayed = new Int32Array(T * T);
  const versusWins = new Int32Array(T * T);
  const opponents = new Uint32Array(T);
  const seeds = new Uint8Array(T);
  let current: Int8Array = new Int8Array(0);
  let salt = 0;

  const pct = (won: number, count: number) => (count ? won / (2 * count) : 0);
  const overall = (team: number) => pct(points[team], played[team]);
  const conference = (team: number) => pct(conferencePoints[team], conferencePlayed[team]);
  const division = (team: number) => pct(divisionPoints[team], divisionPlayed[team]);

  function commonOpponents(teams: number[]) {
    let mask = 0xffffffff;
    for (const team of teams) mask &= opponents[team];
    return mask;
  }

  function commonRecord(team: number, mask: number) {
    let won = 0;
    let count = 0;
    for (let other = 0; other < T; other++) {
      if (!(mask & (1 << other))) continue;
      won += versusPoints[team * T + other];
      count += versusPlayed[team * T + other];
    }
    return { count, pct: pct(won, count) };
  }

  /** Combined record of opponents, counted once per game (or once per win). */
  function strength(team: number, counts: Int32Array) {
    let won = 0;
    let count = 0;
    for (let other = 0; other < T; other++) {
      const weight = counts[team * T + other];
      won += weight * points[other];
      count += weight * played[other];
    }
    return pct(won, count);
  }

  /** Points-based steps need every real score, so they only apply to a finished season. */
  function pointsMetrics(teams: number[], isDivision: boolean) {
    const scored = new Int32Array(T);
    const allowed = new Int32Array(T);
    const groupNet = new Int32Array(T);
    const mask = commonOpponents(teams);
    for (let index = 0; index < games.length; index++) {
      if (current[index] === UNPLAYED) return null;
      const game = games[index];
      if (game.homeScore === undefined || game.awayScore === undefined) return null;
      const { home: h, away: a, homeScore: hs, awayScore: as } = game;
      scored[h] += hs;
      allowed[h] += as;
      scored[a] += as;
      allowed[a] += hs;
      if (isDivision ? mask & (1 << a) : conferenceOf(h) === conferenceOf(a)) {
        groupNet[h] += hs - as;
      }
      if (isDivision ? mask & (1 << h) : conferenceOf(h) === conferenceOf(a)) {
        groupNet[a] += as - hs;
      }
    }
    const combinedRank = (team: number, conferenceOnly: boolean) => {
      let rank = 0;
      for (let other = 0; other < T; other++) {
        if (conferenceOnly && conferenceOf(other) !== conferenceOf(team)) continue;
        if (scored[other] > scored[team]) rank++;
        if (allowed[other] < allowed[team]) rank++;
      }
      return -rank;
    };
    return [
      (team: number) => combinedRank(team, true),
      (team: number) => combinedRank(team, false),
      (team: number) => groupNet[team],
      (team: number) => scored[team] - allowed[team],
    ];
  }

  function keepBest(teams: number[], metric: (team: number) => number) {
    let best = -Infinity;
    let kept: number[] = [];
    for (const team of teams) {
      const value = metric(team);
      if (value > best) {
        best = value;
        kept = [team];
      } else if (value === best) {
        kept.push(team);
      }
    }
    return kept;
  }

  function headToHead(teams: number[], isDivision: boolean) {
    const record = (team: number) => {
      let won = 0;
      let count = 0;
      for (const other of teams) {
        won += versusPoints[team * T + other];
        count += versusPlayed[team * T + other];
      }
      return { won, count };
    };
    if (isDivision || teams.length === 2) {
      return keepBest(teams, (team) => {
        const { won, count } = record(team);
        return pct(won, count);
      });
    }
    // Three or more wild-card clubs: only a complete sweep, either way, separates them.
    const beat = (a: number, b: number) =>
      versusPlayed[a * T + b] > 0 && versusPoints[a * T + b] === 2 * versusPlayed[a * T + b];
    const sweeper = teams.find((team) =>
      teams.every((other) => other === team || beat(team, other)),
    );
    if (sweeper !== undefined) return [sweeper];
    return teams.filter((team) => !teams.every((other) => other === team || beat(other, team)));
  }

  function commonGames(teams: number[], isDivision: boolean) {
    const mask = commonOpponents(teams);
    if (!isDivision && teams.some((team) => commonRecord(team, mask).count < 4)) return teams;
    return keepBest(teams, (team) => commonRecord(team, mask).pct);
  }

  /** The league's steps in order. Later ones are costly, so each runs only if reached. */
  const STEPS: ((teams: number[], isDivision: boolean) => number[])[] = [
    headToHead,
    (teams, isDivision) => keepBest(teams, isDivision ? division : conference),
    commonGames,
    (teams, isDivision) => (isDivision ? keepBest(teams, conference) : teams),
    (teams) => keepBest(teams, (team) => strength(team, versusWins)),
    (teams) => keepBest(teams, (team) => strength(team, versusPlayed)),
    (teams, isDivision) => {
      for (const metric of pointsMetrics(teams, isDivision) ?? []) {
        const kept = keepBest(teams, metric);
        if (kept.length < teams.length) return kept;
      }
      return teams;
    },
    // Coin toss. Varying the salt lets simulations see it land both ways.
    (teams) => [teams[salt % teams.length]],
  ];

  /** Every elimination restarts the procedure from step one for the clubs that remain. */
  function breakTie(tied: number[], isDivision: boolean): number {
    let teams = tied;
    while (teams.length > 1) {
      for (const step of STEPS) {
        const kept = step(teams, isDivision);
        if (kept.length === teams.length) continue;
        teams = kept;
        break;
      }
    }
    return teams[0];
  }

  function pickBest(candidates: number[], isDivision: boolean) {
    const tied = keepBest(candidates, overall);
    if (tied.length === 1) return tied[0];
    if (isDivision) return breakTie(tied, true);
    // Only the highest-ranked club from each division enters a wild-card tiebreaker.
    const leaders: number[] = [];
    for (let start = 0; start < tied.length; ) {
      let end = start + 1;
      while (end < tied.length && divisionOf(tied[end]) === divisionOf(tied[start])) end++;
      leaders.push(end - start === 1 ? tied[start] : breakTie(tied.slice(start, end), true));
      start = end;
    }
    return breakTie(leaders, false);
  }

  /**
   * Returns a reused array of conference seeds by team; 1–4 are division winners.
   * Teams ranked below `depth` are left at 0.
   */
  return function seed(results: Int8Array, coinSalt = 0, depth = PLAYOFF_SEEDS): Uint8Array {
    current = results;
    salt = coinSalt;
    for (const buffer of [
      points,
      played,
      conferencePoints,
      conferencePlayed,
      divisionPoints,
      divisionPlayed,
      versusPoints,
      versusPlayed,
      versusWins,
      opponents,
      seeds,
    ]) {
      buffer.fill(0);
    }
    for (let index = 0; index < home.length; index++) {
      const result = results[index];
      if (result === UNPLAYED) continue;
      const h = home[index];
      const a = away[index];
      const homePoints = 1 + result;
      const awayPoints = 1 - result;
      points[h] += homePoints;
      points[a] += awayPoints;
      played[h]++;
      played[a]++;
      versusPoints[h * T + a] += homePoints;
      versusPoints[a * T + h] += awayPoints;
      versusPlayed[h * T + a]++;
      versusPlayed[a * T + h]++;
      if (result === HOME_WIN) versusWins[h * T + a]++;
      else if (result === AWAY_WIN) versusWins[a * T + h]++;
      opponents[h] |= 1 << a;
      opponents[a] |= 1 << h;
      if (conferenceOf(h) !== conferenceOf(a)) continue;
      conferencePoints[h] += homePoints;
      conferencePoints[a] += awayPoints;
      conferencePlayed[h]++;
      conferencePlayed[a]++;
      if (divisionOf(h) !== divisionOf(a)) continue;
      divisionPoints[h] += homePoints;
      divisionPoints[a] += awayPoints;
      divisionPlayed[h]++;
      divisionPlayed[a]++;
    }

    for (let start = 0; start < T; start += CONFERENCE_SIZE) {
      let winners: number[] = [];
      let rest: number[] = [];
      for (let team = start; team < start + CONFERENCE_SIZE; team += 4) {
        const club = [team, team + 1, team + 2, team + 3];
        const winner = pickBest(club, true);
        winners.push(winner);
        rest.push(...club.filter((other) => other !== winner));
      }
      for (let rank = 1; rank <= depth; rank++) {
        const pool = rank <= 4 ? winners : rest;
        const next = pickBest(pool, false);
        seeds[next] = rank;
        if (rank <= 4) winners = winners.filter((team) => team !== next);
        else rest = rest.filter((team) => team !== next);
      }
    }
    return seeds;
  };
}
