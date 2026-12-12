import assert from "node:assert/strict";
import { test } from "node:test";
import { generateFacts, MIN_COMPARISONS } from "./engine";
import { splits } from "./splits";
import { emptyMeasurements, type GameContext, type TeamGame } from "./types";

const target: TeamGame = {
  gameId: "target",
  eventId: "111",
  season: 2025,
  date: "2025-11-16",
  phase: "REG",
  team: "NYJ",
  opponent: "PIT",
  location: "home",
  metrics: {
    ...emptyMeasurements(),
    points: 32,
    pointsAllowed: 34,
    punts: 2,
    rushingAttempts: 32,
    passingAttempts: 26,
    penaltyYards: 91,
  },
};
const game: GameContext = {
  eventId: "111",
  fetchedAt: 1,
  status: "final",
  teams: [
    target,
    { ...target, team: "PIT", opponent: "NYJ", location: "away", metrics: emptyMeasurements() },
  ],
};
function history(): TeamGame[] {
  return Array.from({ length: 18 }, (_, i) => ({
    ...target,
    gameId: `past-${i}`,
    eventId: String(9000 + i),
    season: 2024,
    date: new Date(Date.UTC(2024, 8, 1 + 7 * i)).toISOString().slice(0, 10),
    metrics: {
      ...target.metrics,
      points: 24,
      pointsAllowed: 14,
      penaltyYards: 50,
      punts: i < 2 ? 3 : 2,
      rushingAttempts: i === 2 ? 17 : 33,
      passingAttempts: 25,
    },
  }));
}
const findSplit = (rows: TeamGame[], live = false) =>
  [...splits(target, rows, live, MIN_COMPARISONS)].find(
    (s) => s.id === "all:punts:rushingAttempts-over-passingAttempts",
  );

test("two football qualifiers describe the exact games and keep the receipts in order", () => {
  const rows = history();
  const split = findSplit(rows)!;
  assert.deepEqual(split.conditions, ["exactly 2 punts", "more carries than pass attempts"]);
  assert.deepEqual(split.games, rows.slice(3));
  const [fact] = generateFacts(game, rows, [2024, 2025]);
  assert.equal(fact.kind, "streak");
  assert.equal(
    fact.text,
    "The Jets had won their previous 15 regular-season games with exactly 2 punts and more carries than pass attempts. They lost 34–32.",
  );
  assert.equal(fact.sampleSize, 15);
  assert.deepEqual(
    fact.receipts.map((r) => r.gameId),
    rows
      .slice(3)
      .reverse()
      .map((g) => g.gameId),
  );
  assert.equal(fact.receipts[0].pointsAllowed, 14);
  assert.match(fact.detail!, /score 32–34.*punts 2.*rushing attempts 32.*passing attempts 26/);
  assert.match(fact.receipts[0].detail!, /punts 2.*rushing attempts 33.*passing attempts 25/);
});

test("an unknown qualifier cannot silently drop a game, and ten games must survive both filters", () => {
  const rows = history();
  rows[4].metrics.punts = null;
  assert.equal(findSplit(rows), undefined);
  rows[4].metrics.punts = 2;
  rows[4].metrics.rushingAttempts = null;
  assert.equal(findSplit(rows), undefined);
  assert.equal(findSplit(history().slice(0, 12)), undefined);
  assert.equal(findSplit(history().slice(0, 13))?.games.length, 10);
});

test("ties break streaks and remain in the win–loss–tie record", () => {
  const rows = history();
  for (const [i, row] of rows.entries()) {
    row.metrics.points = i % 2 ? 30 : 40;
    row.metrics.pointsAllowed = i % 2 ? 21 : 37;
    row.metrics.penaltyYards = target.metrics.penaltyYards;
  }
  rows[15].metrics.pointsAllowed = 30;
  const facts = generateFacts(game, rows, [2024, 2025]);
  const split = facts.find((f) => f.kind === "split")!;
  assert.match(split.text, /14–1–1/);
  assert.equal(split.receipts.filter((r) => r.value === r.pointsAllowed).length, 1);
  assert.ok(!facts.some((f) => f.kind === "streak"));
});

test("no winner, streak, exact total or margin can be called from a live snapshot", () => {
  const rows = history();
  const live = { ...game, status: "live" as const };
  const facts = generateFacts(live, rows, [2024, 2025]);
  assert.ok(facts.length);
  for (const fact of facts) {
    assert.ok(fact.kind === "record" || fact.kind === "since");
    assert.match(fact.text, /so far/);
    assert.doesNotMatch(fact.text, /exactly|final margin|more carries|lost their|fewest/);
  }
  assert.equal(findSplit(rows, true), undefined);
  assert.deepEqual(generateFacts(game, [], []), []);
  assert.deepEqual(generateFacts({ ...game, status: "pre" }, rows, [2024, 2025]), []);
});

test("third Sundays use schedule dates, including months with a fifth Sunday", () => {
  const rows = Array.from({ length: 3 }, (_, i) =>
    history().map((g) => ({ ...g, gameId: g.gameId + i })),
  ).flat();
  const third = [...splits(target, rows, false, 10)].find((s) => s.id === "nth-weekday")!;
  assert.equal(third.when, "on the third Sunday of a month");
  assert.deepEqual(
    [...new Set(third.games.map((g) => g.date))],
    ["2024-09-15", "2024-10-20", "2024-11-17", "2024-12-15"],
  );
});

test("ties, missing scores and incomplete imports never create a final-result claim", () => {
  const rows = history();
  const tied = { ...target, metrics: { ...target.metrics, pointsAllowed: target.metrics.points } };
  const facts = generateFacts({ ...game, teams: [tied, game.teams[1]] }, rows, [2024, 2025]);
  assert.ok(facts.every((f) => f.kind !== "split" && f.kind !== "streak"));
  rows[10].metrics.pointsAllowed = null;
  assert.ok(
    generateFacts(game, rows, [2024, 2025]).every((f) => f.kind !== "split" && f.kind !== "streak"),
  );
  assert.deepEqual(generateFacts(game, rows, [2025]), []);
});
