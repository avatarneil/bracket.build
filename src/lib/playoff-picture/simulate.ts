import {
  AWAY_WIN,
  createSeeder,
  HOME_WIN,
  PLAYOFF_SEEDS,
  TEAM_COUNT,
  TIE,
  UNPLAYED,
} from "./tiebreakers";

export interface SeasonGame {
  id: string;
  week: number;
  date: string;
  /** Indexes into TEAM_IDS. */
  home: number;
  away: number;
  homeScore: number;
  awayScore: number;
  neutralSite: boolean;
  isComplete: boolean;
  /** Share of regulation left: 1 before kickoff, 0 at the end of the fourth quarter. */
  remaining: number;
}

/** One required result: `winner` beats `loser` in the game at this index. */
export interface PathStep {
  game: number;
  winner: number;
  loser: number;
}

export interface PlayoffPath {
  steps: PathStep[];
  /** How often every step happened in the weighted simulations. */
  chance: number;
}

export interface TeamOutlook {
  team: number;
  /** Conference rank if the season ended today. */
  rank: number;
  wins: number;
  losses: number;
  ties: number;
  playoffs: number;
  division: number;
  topSeed: number;
  next: {
    game: number;
    winChance: number;
    /** Null when the simulations never produced that result. */
    ifWin: number | null;
    ifLose: number | null;
    /** Winning is enough on its own, whatever else happens. */
    clinchesWithWin: boolean;
  } | null;
  /** Odds by number of wins in the remaining games, best record first. */
  records: { wins: number; losses: number; ties: number; chance: number; playoffs: number }[];
  paths: PlayoffPath[];
  /** Other games that move this team's odds the most, best result first. */
  help: (PathStep & { swing: number })[];
}

// Tuned on 2020–2025 weeks 13–18: ridge-regressed scoring margins, 0.62 log loss.
const HOME_EDGE = 1.5;
const MARGIN_CAP = 24;
const RATING_PRIOR_GAMES = 4;
const MARGIN_SD = 13;

export const SIMULATIONS = 20_000;
/** Beyond roughly three weeks of games, exact clinching combinations are not useful. */
export const MAX_GAMES_FOR_PATHS = 50;
export const MAX_STEPS = 6;
const MAX_PATHS = 4;
const BEAM_WIDTH = 40;
const BREAK_ATTEMPTS = 12;

/** Seeded so odds only change when results do, never between refreshes. */
function mulberry32(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function normalSource(random: () => number) {
  return () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}

function ratings(games: SeasonGame[]) {
  let values = new Float64Array(TEAM_COUNT);
  const counts = new Int32Array(TEAM_COUNT);
  for (const game of games) {
    if (!game.isComplete) continue;
    counts[game.home]++;
    counts[game.away]++;
  }
  for (let pass = 0; pass < 60; pass++) {
    const sums = new Float64Array(TEAM_COUNT);
    for (const game of games) {
      if (!game.isComplete) continue;
      const raw = game.homeScore - game.awayScore;
      const margin =
        Math.max(-MARGIN_CAP, Math.min(MARGIN_CAP, raw)) - (game.neutralSite ? 0 : HOME_EDGE);
      sums[game.home] += margin + values[game.away];
      sums[game.away] += values[game.home] - margin;
    }
    values = sums.map((sum, team) => sum / (counts[team] + RATING_PRIOR_GAMES));
  }
  return {
    values,
    // Ratings are estimates; early in a season they are poor ones.
    sd: Array.from(counts, (count) => MARGIN_SD / Math.sqrt(count + RATING_PRIOR_GAMES)),
  };
}

type Bits = Uint32Array;
const WORDS = Math.ceil(SIMULATIONS / 32);
const newBits = (): Bits => new Uint32Array(WORDS);
const setBit = (bits: Bits, index: number) => {
  bits[index >> 5] |= 1 << (index & 31);
};
function popcount(value: number) {
  let v = value - ((value >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}
function count(bits: Bits) {
  let total = 0;
  for (let i = 0; i < WORDS; i++) total += popcount(bits[i]);
  return total;
}
function countAnd(a: Bits, b: Bits) {
  let total = 0;
  for (let i = 0; i < WORDS; i++) total += popcount(a[i] & b[i]);
  return total;
}
const and = (a: Bits, b: Bits): Bits => a.map((word, index) => word & b[index]);
const invert = (bits: Bits): Bits => {
  const result = bits.map((word) => ~word);
  const extra = SIMULATIONS % 32;
  if (extra) result[WORDS - 1] &= (1 << extra) - 1;
  return result;
};

/** A path plus the weighted simulations in which it happened. */
interface FoundPath {
  steps: PathStep[];
  likely: Bits;
}

interface Sample {
  /** By remaining-game position: simulations the home team won, and the complement. */
  homeWins: Bits[];
  awayWins: Bits[];
  playoffs: Bits[];
  division: Bits[];
  topSeed: Bits[];
}

/** Lets other requests on the same instance run between long stretches of work. */
const yieldToRequests = () => new Promise<void>((resolve) => setImmediate(resolve));

export async function simulateSeason(games: SeasonGame[]): Promise<TeamOutlook[]> {
  const seed = createSeeder(
    games.map((game) => ({
      home: game.home,
      away: game.away,
      ...(game.isComplete ? { homeScore: game.homeScore, awayScore: game.awayScore } : {}),
    })),
  );
  const base = Int8Array.from(games, (game) =>
    game.isComplete ? Math.sign(game.homeScore - game.awayScore) : UNPLAYED,
  );
  const open = games.flatMap((game, index) => (game.isComplete ? [] : [index]));
  const ranks = seed(base, 0, 16).slice();
  const random = mulberry32(20_260_910);

  function sample(play: (results: Int8Array) => void): Sample {
    const bitsPer = (length: number) => Array.from({ length }, newBits);
    const homeWins = bitsPer(open.length);
    const playoffs = bitsPer(TEAM_COUNT);
    const division = bitsPer(TEAM_COUNT);
    const topSeed = bitsPer(TEAM_COUNT);
    const results = base.slice();
    for (let run = 0; run < SIMULATIONS; run++) {
      play(results);
      const seeds = seed(results, run);
      for (let position = 0; position < open.length; position++) {
        if (results[open[position]] === HOME_WIN) setBit(homeWins[position], run);
      }
      for (let team = 0; team < TEAM_COUNT; team++) {
        const rank = seeds[team];
        if (!rank) continue;
        setBit(playoffs[team], run);
        if (rank <= 4) setBit(division[team], run);
        if (rank === 1) setBit(topSeed[team], run);
      }
    }
    return { homeWins, awayWins: homeWins.map(invert), playoffs, division, topSeed };
  }

  const strength = ratings(games);
  const normal = normalSource(random);
  const likely = sample((results) => {
    const drawn = strength.values.map((value, team) => value + strength.sd[team] * normal());
    for (const index of open) {
      const game = games[index];
      const expected = drawn[game.home] - drawn[game.away] + (game.neutralSite ? 0 : HOME_EDGE);
      const margin =
        game.homeScore -
        game.awayScore +
        expected * game.remaining +
        MARGIN_SD * Math.sqrt(game.remaining) * normal();
      // Ties are too rare to simulate; a level finish goes to overtime.
      results[index] = (margin || random() - 0.5) > 0 ? HOME_WIN : AWAY_WIN;
    }
  });

  await yieldToRequests();
  const findPaths =
    open.length > 0 && open.length <= MAX_GAMES_FOR_PATHS
      ? createPathFinder(games, base, open, seed, random, likely, () =>
          sample((results) => {
            for (const index of open) results[index] = random() < 0.5 ? HOME_WIN : AWAY_WIN;
          }),
        )
      : null;

  const outlooks: TeamOutlook[] = [];
  for (const [team, rank] of ranks.entries()) {
    await yieldToRequests();
    const made = likely.playoffs[team];
    const record = { wins: 0, losses: 0, ties: 0 };
    for (const [index, game] of games.entries()) {
      if (base[index] === UNPLAYED || (game.home !== team && game.away !== team)) continue;
      if (base[index] === TIE) record.ties++;
      else if ((base[index] === HOME_WIN) === (game.home === team)) record.wins++;
      else record.losses++;
    }

    const own = open.flatMap((index, position) => {
      const game = games[index];
      if (game.home !== team && game.away !== team) return [];
      return [
        {
          index,
          wins: game.home === team ? likely.homeWins[position] : likely.awayWins[position],
        },
      ];
    });
    const nextGame = own.reduce<(typeof own)[number] | null>(
      (first, game) => (!first || games[game.index].date < games[first.index].date ? game : first),
      null,
    );

    // Odds by final record.
    const byWins = Array.from({ length: own.length + 1 }, () => ({ runs: 0, made: 0 }));
    for (let run = 0; run < SIMULATIONS; run++) {
      const has = (bits: Bits) => (bits[run >> 5] >>> (run & 31)) & 1;
      let wins = 0;
      for (const game of own) wins += has(game.wins);
      byWins[wins].runs++;
      byWins[wins].made += has(made);
    }

    const total = count(made);
    const conditional = (bits: Bits) => {
      const runs = count(bits);
      return runs ? countAnd(bits, made) / runs : null;
    };

    const help = open
      .flatMap((index, position) => {
        const game = games[index];
        if (game.home === team || game.away === team || !total) return [];
        const ifHome = conditional(likely.homeWins[position]);
        const ifAway = conditional(likely.awayWins[position]);
        if (ifHome === null || ifAway === null) return [];
        const homeBetter = ifHome > ifAway;
        return [
          {
            game: index,
            winner: homeBetter ? game.home : game.away,
            loser: homeBetter ? game.away : game.home,
            swing: Math.abs(ifHome - ifAway),
          },
        ];
      })
      // Smaller swings are indistinguishable from sampling noise.
      .filter((game) => game.swing >= 0.03)
      .sort((a, b) => b.swing - a.swing)
      .slice(0, 3);

    const found = findPaths && total < SIMULATIONS ? findPaths(team) : [];
    outlooks.push({
      team,
      rank,
      ...record,
      playoffs: total / SIMULATIONS,
      division: count(likely.division[team]) / SIMULATIONS,
      topSeed: count(likely.topSeed[team]) / SIMULATIONS,
      next: nextGame && {
        game: nextGame.index,
        winChance: count(nextGame.wins) / SIMULATIONS,
        ifWin: conditional(nextGame.wins),
        ifLose: conditional(invert(nextGame.wins)),
        clinchesWithWin: found.some(
          ({ steps }) =>
            steps.length === 1 && steps[0].game === nextGame.index && steps[0].winner === team,
        ),
      },
      records: byWins
        .map((entry, wins) => ({
          wins: record.wins + wins,
          losses: record.losses + own.length - wins,
          ties: record.ties,
          chance: entry.runs / SIMULATIONS,
          playoffs: entry.runs ? entry.made / entry.runs : 0,
        }))
        .reverse()
        // Always keep winning out; drop other records that all but never happen.
        .filter((entry, index) => index === 0 || entry.chance >= 0.01),
      paths: selectPaths(found),
      help,
    });
  }
  return outlooks;
}

/**
 * Finds small sets of results that put a team in the playoffs in every finish tested.
 * Candidates come from a beam search over equally likely results, so long shots are
 * covered as well as favorites. Each one must then survive an active search for a
 * finish that breaks it.
 */
function createPathFinder(
  games: SeasonGame[],
  base: Int8Array,
  open: number[],
  seed: ReturnType<typeof createSeeder>,
  random: () => number,
  likely: Sample,
  explore: () => Sample,
) {
  const even = explore();
  // A literal is a remaining game (position) with a winner: even = home, odd = away.
  const literals = open.flatMap((index, position) => [
    {
      step: { game: index, winner: games[index].home, loser: games[index].away },
      even: even.homeWins[position],
      likely: likely.homeWins[position],
    },
    {
      step: { game: index, winner: games[index].away, loser: games[index].home },
      even: even.awayWins[position],
      likely: likely.awayWins[position],
    },
  ]);

  /** Tries to knock the team out by flipping other games, keeping any flip that hurts it. */
  function canBreak(team: number, path: number[]) {
    const fixed = new Set(path.map((literal) => literal >> 1));
    const free = open.flatMap((index, position) => (fixed.has(position) ? [] : [index]));
    const results = base.slice();
    for (const literal of path) {
      results[open[literal >> 1]] = literal & 1 ? AWAY_WIN : HOME_WIN;
    }
    for (let attempt = 0; attempt < BREAK_ATTEMPTS; attempt++) {
      for (const index of free) {
        const { home, away } = games[index];
        results[index] =
          home === team ? AWAY_WIN : away === team || random() < 0.5 ? HOME_WIN : AWAY_WIN;
      }
      let rank = seed(results, attempt, 16)[team];
      if (rank > PLAYOFF_SEEDS) return true;
      for (let flip = 0; flip < free.length * 3; flip++) {
        const index = free[Math.floor(random() * free.length)];
        results[index] = -results[index];
        const next = seed(results, attempt + flip, 16)[team];
        if (next > PLAYOFF_SEEDS) return true;
        if (next >= rank) rank = next;
        else results[index] = -results[index];
      }
    }
    return false;
  }

  return function findPaths(team: number): FoundPath[] {
    const made = even.playoffs[team];
    const successes = count(made);
    // Losing never helps a team, so only its wins are worth asking for.
    const usable = literals.flatMap(({ step }, literal) => (step.loser === team ? [] : [literal]));
    // Start long shots from the results every successful finish shares.
    const needed =
      successes >= 40
        ? usable.filter((literal) => countAnd(literals[literal].even, made) === successes)
        : [];
    if (successes < 40 || needed.length > MAX_STEPS) return [];

    interface Candidate {
      path: number[];
      even: Bits;
      likely: Bits;
    }
    const everything = invert(newBits());
    const start = needed.reduce<Candidate>(
      (candidate, literal) => ({
        path: [...candidate.path, literal],
        even: and(candidate.even, literals[literal].even),
        likely: and(candidate.likely, literals[literal].likely),
      }),
      { path: [], even: everything, likely: everything },
    );

    const found: Candidate[] = [];
    const contains = (path: number[], other: number[]) =>
      other.every((literal) => path.includes(literal));
    const accept = (candidate: Candidate) => {
      if (found.some((other) => contains(candidate.path, other.path))) return true;
      const runs = count(candidate.even);
      if (runs < 20 || countAnd(candidate.even, made) < runs) return false;
      if (canBreak(team, candidate.path)) return false;
      found.push(candidate);
      return true;
    };

    let beam = accept(start) ? [] : [start];
    for (let depth = needed.length + 1; depth <= MAX_STEPS && beam.length; depth++) {
      const seen = new Set<string>();
      const scored: {
        parent: Candidate;
        literal: number;
        path: number[];
        rate: number;
        score: number;
      }[] = [];
      for (const parent of beam) {
        const parentRuns = count(parent.even);
        const parentMade = countAnd(parent.even, made);
        const parentRate = parentMade / parentRuns;
        const reachable = and(parent.even, made);
        for (const literal of usable) {
          if (parent.path.some((other) => other >> 1 === literal >> 1)) continue;
          const path = [...parent.path, literal].sort((a, b) => a - b);
          const key = path.join();
          if (seen.has(key)) continue;
          seen.add(key);
          const runs = countAnd(parent.even, literals[literal].even);
          if (runs < 20) continue;
          const rate = countAnd(reachable, literals[literal].even) / runs;
          if (rate <= parentRate) continue;
          // Prefer paths that nearly guarantee a place and are likely to happen.
          const chance = countAnd(parent.likely, literals[literal].likely) / SIMULATIONS;
          scored.push({ parent, literal, path, rate, score: rate * Math.sqrt(chance + 1e-5) });
        }
      }
      scored.sort((a, b) => b.score - a.score);
      const next: Candidate[] = [];
      // Certain paths are never crowded out by likelier ones that still fall short.
      const certain = scored.filter((candidate) => candidate.rate === 1).slice(0, BEAM_WIDTH);
      const partial = scored.filter((candidate) => candidate.rate < 1).slice(0, BEAM_WIDTH);
      for (const { parent, literal, path } of [...certain, ...partial]) {
        const candidate = {
          path,
          even: and(parent.even, literals[literal].even),
          likely: and(parent.likely, literals[literal].likely),
        };
        if (!accept(candidate)) next.push(candidate);
      }
      beam = next;
    }

    return found.map(({ path, likely: bits }) => ({
      steps: path
        .map((literal) => literals[literal].step)
        // The team's own games first, then by kickoff.
        .sort(
          (a, b) =>
            Number(b.winner === team) - Number(a.winner === team) ||
            games[a.game].date.localeCompare(games[b.game].date),
        ),
      likely: bits,
    }));
  };
}

/** Picks routes that differ: each adds the most simulated finishes not yet covered. */
function selectPaths(found: FoundPath[]): PlayoffPath[] {
  const chosen: FoundPath[] = [];
  let uncovered = invert(newBits());
  while (chosen.length < MAX_PATHS) {
    const best = found
      .filter((path) => !chosen.includes(path))
      .map((path) => ({ path, gain: countAnd(path.likely, uncovered) }))
      .sort((a, b) => b.gain - a.gain || a.path.steps.length - b.path.steps.length)[0];
    if (!best || (chosen.length > 0 && best.gain === 0)) break;
    chosen.push(best.path);
    uncovered = and(uncovered, invert(best.path.likely));
  }
  return chosen
    .map(({ steps, likely }) => ({ steps, chance: count(likely) / SIMULATIONS }))
    .sort((a, b) => b.chance - a.chance);
}
