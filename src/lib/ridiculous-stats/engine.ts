import { boxScoreFacts } from "./box-score";
import { nickname, OPPONENT_GROUPS, teamName } from "./teams";
import {
  displayDate,
  METRICS,
  type GameContext,
  type HistoricalFact,
  type Metric,
  type RidiculousFact,
  type TeamGame,
} from "./types";

export const MIN_COMPARISONS = 10;
const MIN_INTERVENING_GAMES = 5;
type Filter = {
  id: string;
  label: string;
  nicknameComparison?: true;
  matches: (game: TeamGame) => boolean;
};

function comparisonFilters(target: TeamGame): Filter[] {
  const month = target.date.slice(5, 7);
  const weekday = new Date(`${target.date}T12:00:00Z`).getUTCDay();
  return [
    { id: "all", label: "", matches: () => true },
    {
      id: target.location,
      label:
        target.location === "neutral"
          ? "at neutral sites"
          : target.location === "home"
            ? "at home"
            : "on the road",
      matches: (g) => g.location === target.location,
    },
    {
      id: `month-${month}`,
      label: `in ${new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(new Date(`${target.date}T12:00:00Z`))}`,
      matches: (g) => g.date.slice(5, 7) === month,
    },
    {
      id: `weekday-${weekday}`,
      label: `on a ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][weekday]}`,
      matches: (g) => new Date(`${g.date}T12:00:00Z`).getUTCDay() === weekday,
    },
    {
      id: `opponent-${target.opponent}`,
      label: `against the ${nickname(target.opponent, target.season)}`,
      matches: (g) => g.opponent === target.opponent,
    },
    ...OPPONENT_GROUPS.filter((group) => group.matches(target.opponent, target.season)).map(
      (group): Filter => ({
        ...group,
        nicknameComparison: true,
        matches: (g) => group.matches(g.opponent, g.season),
      }),
    ),
  ];
}

const number = new Intl.NumberFormat("en-US").format;
function performance(metric: Metric, value: number, live: boolean) {
  const verbs: Partial<Record<Metric, string>> = {
    points: "scored",
    pointsAllowed: "allowed",
    interceptionsMade: "made",
    interceptionsThrown: live ? "thrown" : "threw",
    sacksMade: "recorded",
    fumblesLost: "lost",
    fieldGoals: "made",
  };
  const verb = verbs[metric];
  const noun = METRICS[metric].replace(/ (scored|allowed|made|thrown|lost)$/, "");
  const singular =
    noun === "penalties"
      ? "penalty"
      : noun === "completed passes"
        ? "completed pass"
        : noun.replace(/s$/, "");
  const action = verb ? `${live ? "have " : ""}${verb}` : live ? "have" : "had";
  return `${action} ${number(value)} ${Math.abs(value) === 1 ? singular : noun}${live ? " so far" : ""}`;
}

/** Only evidence present in the supplied archive can support a claim. Missing
 * seasons, games, or metric values suppress the affected comparison entirely. */
export function generateFacts(
  context: GameContext,
  history: TeamGame[],
  importedSeasons: number[],
): HistoricalFact[] {
  // Every claim must be triggered by a measured performance in this game.
  if (context.status === "pre") return [];
  const ranked: Array<HistoricalFact & { score: number }> = [];
  const seasons = new Set(importedSeasons);
  for (const target of context.teams) {
    // Require a continuous archive through the selected game's season. A partial
    // import must never quietly turn into an "all-time" or "since" record.
    let firstSeason = target.season;
    if (!seasons.has(firstSeason)) continue;
    while (seasons.has(firstSeason - 1)) firstSeason--;
    const prior = history
      .filter(
        (g) =>
          g.team === target.team &&
          g.phase === target.phase &&
          g.season >= firstSeason &&
          g.season <= target.season &&
          g.date < target.date,
      )
      .sort((a, b) => b.date.localeCompare(a.date) || a.gameId.localeCompare(b.gameId));
    const phase = target.phase === "REG" ? "regular-season" : "postseason";
    const name = teamName(target.team, target.season);
    const us = nickname(target.team, target.season);
    const them = nickname(target.opponent, target.season);
    for (const filter of comparisonFilters(target)) {
      const cohort = prior.filter(filter.matches);
      if (cohort.length < MIN_COMPARISONS) continue;
      const scope = filter.label ? ` ${filter.label}` : "";
      for (const metric of Object.keys(METRICS) as Metric[]) {
        const value = target.metrics[metric];
        if (value == null || !Number.isFinite(value)) continue;
        if (cohort.some((g) => !Number.isFinite(g.metrics[metric]))) continue;
        const values = cohort.map((g) => g.metrics[metric]!);
        const max = Math.max(...values);
        const min = Math.min(...values);
        const label = METRICS[metric];
        const base = {
          nicknameComparison: filter.nicknameComparison,
          metric,
          metricLabel: label,
          team: name,
          filters: [`${phase} games`, filter.label].filter(Boolean),
          sampleSize: cohort.length,
          coverageStart: `${firstSeason} season`,
          cutoff: target.date,
          receipts: cohort.map((g) => ({
            gameId: g.gameId,
            eventId: g.eventId,
            date: g.date,
            opponent: teamName(g.opponent, g.season),
            location: g.location,
            value: g.metrics[metric]!,
          })),
        };
        const id = `${target.team}:${metric}:${filter.id}`;
        const score = Math.log2(cohort.length);
        // Even live yardage can go down. Only compare the current snapshot's
        // highs with completed games; low-total claims must wait for the final.
        const achievement = `The ${us} ${performance(metric, value, context.status === "live")} against the ${them}.`;
        let hasSince = false;
        for (const direction of context.status === "final" ? ["high", "low"] : ["high"]) {
          const last = cohort.findIndex((g) =>
            direction === "high" ? g.metrics[metric]! >= value : g.metrics[metric]! <= value,
          );
          if (last < MIN_INTERVENING_GAMES) continue;
          const previous = cohort[last];
          const threshold =
            direction === "high" ? `at least ${number(value)}` : `at most ${number(value)}`;
          const zero = value === 0 && !metric.endsWith("Yards");
          ranked.push({
            ...base,
            id: `${id}:since:${direction}`,
            kind: "since",
            value,
            text: `${achievement} That’s their first ${phase} game${scope} with ${zero ? "a zero in that column" : threshold} since ${displayDate(previous.date)} against the ${nickname(previous.opponent, previous.season)}.`,
            score: score + 50 + Math.log2(last),
          });
          hasSince = true;
        }
        const extreme =
          value >= max && value > 0
            ? "most"
            : context.status === "final" && value <= min
              ? "fewest"
              : null;
        const ties = values.filter((n) => n === value).length;
        // Prefer the more concrete last occurrence over a tied-record restatement.
        if (!hasSince && extreme && ties / cohort.length <= 0.2) {
          ranked.push({
            ...base,
            id: `${id}:record`,
            kind: "record",
            value,
            text: `${achievement} That’s ${ties ? "tied for the" : "the"} ${extreme} they’ve had in a ${phase} game${scope} in our archive from the ${firstSeason} season through this game.`,
            score: score + 30 + (ties ? 0 : 5),
          });
        }
      }
    }
  }
  // Prefer broad football context. A new filter doesn't make the same performance new.
  ranked.sort(
    (a, b) =>
      Number(!!a.nicknameComparison) - Number(!!b.nicknameComparison) ||
      Number(b.kind === "since") - Number(a.kind === "since") ||
      b.score - a.score ||
      a.id.localeCompare(b.id),
  );
  const seen = new Set<string>();
  let includedNickname = false;
  const facts = ranked.filter((fact) => {
    const key = `${fact.team}:${fact.metric}`;
    if (seen.has(key)) return false;
    seen.add(key);
    // All nickname comparisons (including birds, cats and animals) share one last slot.
    if (fact.nicknameComparison) {
      if (includedNickname) return false;
      includedNickname = true;
    }
    return true;
  });
  const result: HistoricalFact[] = [];
  while (facts.length) {
    const last = result.at(-1);
    // Team/metric variety must respect the category and claim priorities.
    const different = facts.findIndex(
      (f) =>
        f.nicknameComparison === facts[0].nicknameComparison &&
        f.kind === facts[0].kind &&
        f.metric !== last?.metric &&
        f.team !== last?.team,
    );
    const [fact] = facts.splice(Math.max(0, different), 1);
    const { score: _score, ...publicFact } = fact;
    result.push(publicFact);
  }
  return result;
}

// The other side of the same play isn't a new lead, either.
function subject(metric: Metric): Metric {
  if (metric === "pointsAllowed") return "points";
  if (metric === "interceptionsMade") return "interceptionsThrown";
  return metric;
}

export function buildDeck(
  context: GameContext,
  history: TeamGame[],
  seasons: number[],
): RidiculousFact[] {
  const box = boxScoreFacts(context);
  const used = new Set(box.flatMap((fact) => fact.inputs.map(({ metric }) => subject(metric))));
  const archive = generateFacts(context, history, seasons).filter(({ metric }) => {
    const key = subject(metric);
    if (used.has(key)) return false;
    used.add(key);
    return true;
  });
  // Keep the first click playful. Break up the jokes with real history, and
  // stop before the rotation becomes a long list of near-identical records.
  const deck: RidiculousFact[] = [...box];
  const nicknameFact = archive.at(-1)?.nicknameComparison ? archive.pop() : undefined;
  const first = archive[0];
  if (first) {
    deck.splice(1, 0, first);
    const second =
      archive.find((f) => f.kind !== first.kind) ??
      archive.find((f) => f.team !== first.team) ??
      archive[1];
    if (second) deck.splice(3, 0, second);
  }
  if (nicknameFact && deck.length < 4) deck.push(nicknameFact);
  return deck;
}
