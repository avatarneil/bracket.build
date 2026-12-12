import { nickname, OPPONENT_GROUPS } from "./teams";
import { METRICS, type Metric, type TeamGame } from "./types";

export interface Split {
  id: string;
  // A single location/calendar filter and up to two independent box score conditions.
  where: string;
  when: string;
  conditions: string[];
  metrics: Metric[];
  games: TeamGame[];
  nicknameComparison?: true;
}

type Condition = {
  id: string;
  label: string;
  metrics: Metric[];
  matches: (g: TeamGame) => boolean;
};

const dayName = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });
const dayOfMonth = (g: TeamGame) => Number(g.date.slice(8));
const date = (g: TeamGame) => new Date(`${g.date}T12:00:00Z`);

function calendar(target: TeamGame, prior: TeamGame[]): Split[] {
  const d = date(target);
  const weekday = dayName.format(d);
  const month = monthName.format(d);
  const day = dayOfMonth(target);
  const week = Math.floor((day - 1) / 7);
  const ordinal = ["first", "second", "third", "fourth", "fifth"][week];
  const location = { home: "home", away: "road", neutral: "neutral-site" }[target.location];
  const all: Split = { id: "all", where: "", when: "", conditions: [], metrics: [], games: prior };
  const venue = {
    ...all,
    id: target.location,
    where: location,
    games: prior.filter((g) => g.location === target.location),
  };
  const dates: Split[] = [];
  function on(id: string, when: string, matches: (g: TeamGame) => boolean) {
    const games = prior.filter(matches);
    if (games.length < prior.length) dates.push({ ...all, id, when, games });
  }
  on("month", `in ${month}`, (g) => g.date.slice(5, 7) === target.date.slice(5, 7));
  on("weekday", `on a ${weekday}`, (g) => date(g).getUTCDay() === d.getUTCDay());
  on(
    "nth-weekday",
    `on the ${ordinal} ${weekday} of a month`,
    (g) => Math.floor((dayOfMonth(g) - 1) / 7) === week && date(g).getUTCDay() === d.getUTCDay(),
  );
  on(
    "parity",
    `on an ${day % 2 ? "odd" : "even"}-numbered date`,
    (g) => dayOfMonth(g) % 2 === day % 2,
  );
  if (day <= 7) on("opening-week", "in the first seven days of a month", (g) => dayOfMonth(g) <= 7);
  if (day > 21) on("month-end", "after the 21st of the month", (g) => dayOfMonth(g) > 21);
  on(
    "opponent",
    `against the ${nickname(target.opponent, target.season)}`,
    (g) => g.opponent === target.opponent,
  );
  const result = [all, ...dates];
  if (venue.games.length < prior.length) result.push(venue);
  for (const split of dates) {
    const games = split.games.filter((g) => g.location === target.location);
    if (games.length < split.games.length && games.length < venue.games.length)
      result.push({ ...split, games, where: location, id: `${venue.id}:${split.id}` });
  }
  for (const group of OPPONENT_GROUPS) {
    if (group.matches(target.opponent, target.season))
      result.push({
        ...all,
        id: group.id,
        when: group.label,
        nicknameComparison: true,
        games: prior.filter((g) => group.matches(g.opponent, g.season)),
      });
  }
  return result;
}

const counts: Partial<Record<Metric, [string, string]>> = {
  fieldGoals: ["field goal", "field goals"],
  punts: ["punt", "punts"],
  penalties: ["penalty", "penalties"],
  sacksMade: ["sack", "sacks"],
  takeaways: ["takeaway", "takeaways"],
  passingTouchdowns: ["touchdown pass", "touchdown passes"],
  rushingTouchdowns: ["rushing touchdown", "rushing touchdowns"],
  completions: ["completion", "completions"],
  passingAttempts: ["pass attempt", "pass attempts"],
  rushingAttempts: ["carry", "carries"],
  points: ["point scored", "points scored"],
};

function conditions(target: TeamGame, live: boolean) {
  const exact: Condition[] = [];
  const other: Condition[] = [];
  for (const metric of Object.keys(counts) as Metric[]) {
    const value = target.metrics[metric];
    if (value == null || !Number.isSafeInteger(value) || value < 0) continue;
    const [one, many] = counts[metric]!;
    if (!live)
      exact.push({
        id: metric,
        label: value === 0 ? `no ${many}` : `exactly ${value} ${value === 1 ? one : many}`,
        metrics: [metric],
        matches: (g) => g.metrics[metric] === value,
      });
    if (
      value >= 2 &&
      !["points", "completions", "passingAttempts", "rushingAttempts"].includes(metric)
    )
      other.push({
        id: `min-${metric}`,
        label: `at least ${value} ${many}`,
        metrics: [metric],
        matches: (g) => g.metrics[metric]! >= value,
      });
  }
  if (!live) {
    function more(a: Metric, b: Metric, label: string) {
      if (
        target.metrics[a] == null ||
        target.metrics[b] == null ||
        target.metrics[a] <= target.metrics[b]
      )
        return;
      other.push({
        id: `${a}-over-${b}`,
        label,
        metrics: [a, b],
        matches: (g) => g.metrics[a]! > g.metrics[b]!,
      });
    }
    more("rushingAttempts", "passingAttempts", "more carries than pass attempts");
    more("passingAttempts", "rushingAttempts", "more pass attempts than carries");
    more("puntYards", "netPassingYards", "more punting yards than net passing yards");
    more("penaltyYards", "rushingYards", "more penalty yards than rushing yards");
    more("rushingYards", "netPassingYards", "more rushing yards than net passing yards");
    more("sacksMade", "punts", "more sacks than punts");
    more("punts", "completions", "more punts than completions");
    more("fieldGoals", "punts", "more field goals than punts");
    more(
      "interceptionsThrown",
      "passingTouchdowns",
      "more interceptions thrown than touchdown passes",
    );
    more("rushingTouchdowns", "passingTouchdowns", "more rushing touchdowns than touchdown passes");
    more("penalties", "punts", "more penalties than punts");
    const { points, pointsAllowed } = target.metrics;
    if (points != null && pointsAllowed != null) {
      const margin = Math.abs(points - pointsAllowed);
      if (margin > 0)
        exact.push({
          id: "margin",
          label: `a final margin of exactly ${margin} ${margin === 1 ? "point" : "points"}`,
          metrics: ["points", "pointsAllowed"],
          matches: (g) => Math.abs(g.metrics.points! - g.metrics.pointsAllowed!) === margin,
        });
      if (margin > 0 && margin <= 8)
        other.push({
          id: "one-score",
          label: "a final margin of 8 points or fewer",
          metrics: ["points", "pointsAllowed"],
          matches: (g) => Math.abs(g.metrics.points! - g.metrics.pointsAllowed!) <= 8,
        });
    }
  }
  return { exact, other };
}

/** Reject unknown membership. Dropping a game with missing punts could manufacture
 * a record for games with exactly three punts. */
function narrow(base: Split, condition: Condition, minimum: number): Split | null {
  if (condition.metrics.some((m) => base.metrics.includes(m))) return null;
  const games: TeamGame[] = [];
  for (const game of base.games) {
    if (condition.metrics.some((m) => !Number.isFinite(game.metrics[m]))) return null;
    if (condition.matches(game)) games.push(game);
  }
  if (games.length < minimum || games.length === base.games.length) return null;
  return {
    ...base,
    games,
    id: `${base.id}:${condition.id}`,
    conditions: [...base.conditions, condition.label],
    metrics: [...base.metrics, ...condition.metrics],
  };
}

export function* splits(target: TeamGame, prior: TeamGame[], live: boolean, minimum: number) {
  const { exact, other } = conditions(target, live);
  for (const base of calendar(target, prior)) {
    if (base.games.length < minimum) continue;
    yield base;
    if (base.nicknameComparison) continue;
    for (const condition of [...exact, ...other]) {
      const split = narrow(base, condition, minimum);
      if (!split) continue;
      yield split;
      if (base.when || !exact.includes(condition)) continue;
      for (const second of other) {
        const pair = narrow(split, second, minimum);
        if (pair) yield pair;
      }
    }
  }
}

export function detail(game: TeamGame, split: Split) {
  if (!split.metrics.length) return undefined;
  return split.metrics.map((m) => `${METRICS[m]} ${game.metrics[m]}`).join(" · ");
}
