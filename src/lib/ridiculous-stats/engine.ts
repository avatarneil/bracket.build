import { detail, splits, type Split } from "./splits";
import { nickname, teamName } from "./teams";
import {
  displayDate,
  METRICS,
  type GameContext,
  type Metric,
  type RidiculousFact,
  type TeamGame,
} from "./types";

export const MIN_COMPARISONS = 10;
const MIN_INTERVENING_GAMES = 5;
const metrics = Object.keys(METRICS) as Metric[];

type Candidate = {
  id: string;
  target: TeamGame;
  split: Split;
  firstSeason: number;
  metric: Metric;
  kind: RidiculousFact["kind"];
  score: number;
  text: () => string;
};

// Tie-breaking must survive URL reloads, new fetch timestamps and reordered database rows.
function variation(key: string) {
  let hash = 2166136261;
  for (const char of key) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) / 2 ** 32;
}

function scope(target: TeamGame, split: Split, plural = false) {
  const phase = target.phase === "REG" ? "regular-season" : "postseason";
  const conditions = split.conditions.length ? `with ${split.conditions.join(" and ")}` : "";
  return [phase, split.where, plural ? "games" : "game", split.when, conditions]
    .filter(Boolean)
    .join(" ");
}

const number = new Intl.NumberFormat("en-US").format;
function performance(metric: Metric, value: number, live: boolean, bound = "") {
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
  return `${action} ${bound}${number(value)} ${Math.abs(value) === 1 ? singular : noun}${live ? " so far" : ""}`;
}

function results(target: TeamGame, split: Split, firstSeason: number) {
  // The score itself cannot be the reason a team qualified for a win/loss stat.
  if (split.metrics.includes("points") || split.nicknameComparison || !split.conditions.length)
    return;
  const { points, pointsAllowed } = target.metrics;
  if (
    points == null ||
    pointsAllowed == null ||
    !Number.isFinite(points - pointsAllowed) ||
    points === pointsAllowed
  )
    return;
  const { games } = split;
  if (
    games.some(
      (g) => !Number.isFinite(g.metrics.points) || !Number.isFinite(g.metrics.pointsAllowed),
    )
  )
    return;
  const outcome = (g: TeamGame) => Math.sign(g.metrics.points! - g.metrics.pointsAllowed!);
  const won = points > pointsAllowed;
  const previous = outcome(games[0]);
  const end = games.findIndex((g) => outcome(g) !== previous);
  const run = end < 0 ? games.length : end;
  const us = nickname(target.team, target.season);
  const score = `${Math.max(points, pointsAllowed)}–${Math.min(points, pointsAllowed)}`;
  const description = scope(target, split, true);
  if (previous && run >= MIN_INTERVENING_GAMES && outcome(target) !== previous) {
    return {
      kind: "streak" as const,
      bonus: 2 + Math.min(run, 15),
      text: () =>
        `The ${us} had ${won ? "lost" : "won"} their previous ${run} ${description}. They ${won ? "won" : "lost"} ${score}.`,
    };
  }
  if (previous && run >= MIN_INTERVENING_GAMES && end !== -1) {
    return {
      kind: "streak" as const,
      bonus: Math.min(run, 12) - 4,
      text: () =>
        `The ${us} have now ${won ? "won" : "lost"} ${run + 1} straight ${description}. The streak dates back to ${displayDate(games[run - 1].date)}.`,
    };
  }
  const wins = games.filter((g) => outcome(g) > 0).length + Number(won);
  const losses = games.filter((g) => outcome(g) < 0).length + Number(!won);
  const ties = games.length + 1 - wins - losses;
  if (Math.max(wins, losses) / (games.length + 1) < 0.85) return;
  return {
    kind: "split" as const,
    bonus: wins === 0 || losses === 0 ? 10 : 3,
    text: () =>
      `Since the ${firstSeason} season, the ${us} are now ${wins}–${losses}${ties ? `–${ties}` : ""} in ${description}.`,
  };
}

function candidatesFor(
  target: TeamGame,
  context: GameContext,
  prior: TeamGame[],
  firstSeason: number,
) {
  const live = context.status === "live";
  const us = nickname(target.team, target.season);
  const them = nickname(target.opponent, target.season);
  const candidates: Candidate[] = [];
  for (const split of splits(target, prior, live, MIN_COMPARISONS)) {
    const { games } = split;
    const specificity = Number(!!split.where) + Number(!!split.when) + split.conditions.length;
    const base = {
      target,
      split,
      firstSeason,
      id: `${target.team}:${split.id}`,
    };
    const score =
      10 * Math.min(2, specificity) +
      (specificity === 3 ? 4 : 0) +
      (split.conditions.length ? 4 : 0) +
      (split.conditions.some((s) => s.includes("exactly")) ? 3 : 0) +
      10 * variation(`${context.eventId}:${base.id}`);
    const result = !live && results(target, split, firstSeason);
    if (result)
      candidates.push({
        ...base,
        metric: "points",
        kind: result.kind,
        text: result.text,
        id: `${base.id}:${result.kind}`,
        score: score + result.bonus,
      });

    for (const metric of metrics) {
      const value = target.metrics[metric];
      if (value == null || !Number.isFinite(value) || split.metrics.includes(metric)) continue;
      const values = games.map((g) => g.metrics[metric]);
      if (!values.every((n): n is number => n != null && Number.isFinite(n))) continue;
      const match = split.when.startsWith("against") ? "" : ` against the ${them}`;
      const achievement = () => `The ${us} ${performance(metric, value, live)}${match}.`;
      const id = `${base.id}:${metric}`;
      const rank = score + variation(`${context.eventId}:${id}`) * 5 - (value === 0 ? 4 : 0);
      // Only compare highs while the game is in progress. A low or exact
      // qualifier based on an unfinished box score would be misleading.
      const high = values.findIndex((n) => n >= value);
      const low = live ? 0 : values.findIndex((n) => n <= value);
      const last = Math.max(high, low);
      if (last >= MIN_INTERVENING_GAMES) {
        const previous = games[last];
        const threshold = high === last ? `at least ${number(value)}` : `at most ${number(value)}`;
        const days = (Date.parse(target.date) - Date.parse(previous.date)) / 86_400_000;
        candidates.push({
          ...base,
          metric,
          id: `${id}:since`,
          kind: "since",
          score: rank + (specificity ? 1 : 4) + Math.min(8, Math.log2(last)),
          text: () => {
            const opponent = nickname(previous.opponent, previous.season);
            if (split.conditions.length || (split.where && split.when)) {
              if (!live && value > 0 && days >= 365 && variation(id) < 0.55) {
                const condition = performance(
                  metric,
                  value,
                  false,
                  high === last ? "at least " : "at most ",
                );
                return `For the first time in ${number(days)} days, the ${us} ${condition} in a ${scope(target, split)}.`;
              }
              return `${achievement()} That’s their ${high === last ? "most" : "fewest"} in a ${scope(target, split)} since ${displayDate(previous.date)}${match ? ` against the ${opponent}` : ""}.`;
            }
            const zero = value === 0 && !metric.endsWith("Yards");
            return `${achievement()} That’s their first ${scope(target, split)} with ${zero ? "a zero in that column" : threshold} since ${displayDate(previous.date)}${match ? ` against the ${opponent}` : ""}.`;
          },
        });
        continue;
      }
      const extreme =
        value >= Math.max(...values) && value > 0
          ? "most"
          : !live && value <= Math.min(...values)
            ? "fewest"
            : null;
      if (!extreme) continue;
      const ties = values.filter((n) => n === value).length;
      if (ties / games.length > 0.2) continue;
      candidates.push({
        ...base,
        metric,
        id: `${id}:record`,
        kind: "record",
        score: rank + (ties ? 0 : 5),
        text: () => {
          if (split.conditions.length || (split.when && split.where)) {
            if (!ties && !live && variation(id) < 0.5) {
              const best = extreme === "most" ? Math.max(...values) : Math.min(...values);
              return `In ${games.length} previous ${scope(target, split, true)} since ${firstSeason}, the ${us}’ ${extreme === "most" ? "high" : "low"} for ${METRICS[metric]} was ${number(best)}. They ${performance(metric, value, false)}${match}.`;
            }
            return `${achievement()} That’s ${ties ? "tied for the" : "the"} ${extreme} in their ${games.length + 1} ${scope(target, split, true)} since ${firstSeason}.`;
          }
          return `${achievement()} That’s ${ties ? "tied for the" : "the"} ${extreme} they’ve had in a ${scope(target, split)} in our archive from the ${firstSeason} season through this game.`;
        },
      });
    }
  }
  return candidates;
}

// Only materialize the receipts for selected facts, not every permutation.
function publish(c: Candidate): RidiculousFact {
  const { id, target, split, firstSeason, metric, kind } = c;
  const outcome = kind === "split" || kind === "streak";
  return {
    id,
    kind,
    text: c.text(),
    team: teamName(target.team, target.season),
    metric,
    metricLabel: outcome ? "Final score" : METRICS[metric],
    value: target.metrics[metric]!,
    filters: [scope(target, split, true)],
    nicknameComparison: split.nicknameComparison,
    detail: [
      outcome
        ? `score ${target.metrics.points}–${target.metrics.pointsAllowed}`
        : `${METRICS[metric]} ${target.metrics[metric]}`,
      detail(target, split),
    ]
      .filter(Boolean)
      .join(" · "),
    cutoff: target.date,
    coverageStart: `${firstSeason} season`,
    sampleSize: split.games.length,
    receipts: split.games.map((g) => ({
      gameId: g.gameId,
      eventId: g.eventId,
      date: g.date,
      opponent: teamName(g.opponent, g.season),
      location: g.location,
      value: g.metrics[metric]!,
      detail: detail(g, split),
      pointsAllowed: outcome ? g.metrics.pointsAllowed! : undefined,
    })),
  };
}

function subject(metric: Metric): Metric {
  if (metric === "pointsAllowed") return "points";
  if (metric === "interceptionsMade") return "interceptionsThrown";
  return metric;
}

export function generateFacts(
  context: GameContext,
  history: TeamGame[],
  importedSeasons: number[],
): RidiculousFact[] {
  if (context.status === "pre") return [];
  const seasons = new Set(importedSeasons);
  const candidates = context.teams.flatMap((target) => {
    if (!seasons.has(target.season)) return [];
    let firstSeason = target.season;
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
    return candidatesFor(target, context, prior, firstSeason);
  });
  candidates.sort(
    (a, b) =>
      Number(!!a.split.nicknameComparison) - Number(!!b.split.nicknameComparison) ||
      b.score - a.score ||
      a.id.localeCompare(b.id),
  );
  const selected: Candidate[] = [];
  const used = new Set<Metric>();
  const scopes = new Set<string>();
  while (selected.length < 6) {
    const last = selected.at(-1);
    const available = candidates.filter(({ split, metric }) => {
      if (split.nicknameComparison && (selected.length >= 3 || last?.split.nicknameComparison))
        return false;
      if (split.when && scopes.has(split.when)) return false;
      if (used.has(subject(metric)) || split.metrics.some((m) => used.has(subject(m))))
        return false;
      return !scopes.has(split.id) || split.id === "all";
    });
    const first = available[0];
    if (!first) break;
    const peers = available.filter(
      (c) =>
        c.split.nicknameComparison === first.split.nicknameComparison && c.score >= first.score - 9,
    );
    const candidate =
      peers.find((c) => c.target !== last?.target && c.kind !== last?.kind) ??
      peers.find((c) => c.kind !== last?.kind) ??
      peers.find((c) => c.target !== last?.target) ??
      first;
    const { split, metric } = candidate;
    selected.push(candidate);
    scopes.add(split.id);
    if (split.when) scopes.add(split.when);
    used.add(subject(metric));
    for (const m of split.metrics) used.add(subject(m));
  }
  return selected.map(publish);
}
