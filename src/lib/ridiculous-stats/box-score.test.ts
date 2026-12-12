import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { boxScoreFacts } from "./box-score";
import { buildDeck } from "./engine";
import { espnHistoryContext } from "./espn";
import { buildSeason, parseSchedule } from "./import";
import { teamName } from "./teams";
import { emptyMeasurements, type GameContext, type Measurements, type TeamGame } from "./types";

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const [home, away] = buildSeason(
  parseSchedule(fixture("schedule.csv")),
  fixture("stats.csv"),
  2025,
  "2026-01-01",
);
const game = (teams: [TeamGame, TeamGame]): GameContext => ({
  eventId: home.eventId!,
  status: "final",
  fetchedAt: 1,
  teams,
});
type Totals = Partial<Measurements>;
function matchup(a: Totals, b: Totals = {}) {
  return game([
    { ...home, metrics: { ...emptyMeasurements(), ...a } },
    { ...away, metrics: { ...emptyMeasurements(), ...b } },
  ]);
}

test("the Saints–Cardinals fixture works without an archive, cycles once per idea and shows its work", () => {
  const context = game([home, away]);
  const facts = buildDeck(context, [], []);
  assert.ok(facts.length >= 3);
  assert.match(facts[0].text, /13 penalties, 13 points/);
  assert.ok(facts.some((f) => f.text.includes("46 attempts")));
  assert.deepEqual(facts, buildDeck({ ...context, fetchedAt: 999 }, [], []));
  const seen = new Set<string>();
  for (const fact of facts) {
    assert.equal(fact.kind, "box");
    assert.ok(fact.calculation && fact.inputs.length);
    for (const { team, metric, value } of fact.inputs) {
      const key = `${team}:${metric}`;
      assert.ok(!seen.has(key), key);
      seen.add(key);
      const source = context.teams.find((t) => teamName(t.team, t.season) === team)!;
      assert.equal(value, source.metrics[metric]);
    }
  }
});

test("the partial live ESPN fixture uses explicit totals and never promises an outcome", () => {
  const context = espnHistoryContext(JSON.parse(fixture("espn-live.json")), "401872943", 1)!;
  const facts = buildDeck(context, [], []);
  assert.ok(facts.length > 0);
  assert.ok(facts.every((f) => f.text.includes("so far")));
  assert.match(facts[0].text, /206 punt yards.*6 yards/);
  context.status = "pre";
  assert.deepEqual(buildDeck(context, [], []), []);
});

test("rules need every input, including explicit zeroes, and label provisional math", () => {
  const cases: [string, Totals, Totals, RegExp][] = [
    [
      "wrong-scoreboard",
      { points: 24, totalYards: 301 },
      { points: 20, totalYards: 399 },
      /399–301.*24–20/,
    ],
    ["gift-receipt", { points: 27, takeaways: 0 }, { points: 20, takeaways: 3 }, /3–0.*27–20/],
    ["kick-only", { points: 19, fieldGoals: 3 }, { points: 7 }, /9–7/],
    ["free-parking", { points: 10 }, { points: 0, totalYards: 120 }, /120 yards.*zero points/],
    ["copy-paste", { points: 28 }, { points: 14 }, /14.*another one/],
    ["double-or-nothing", { points: 34 }, { points: 13 }, /34–26/],
    ["perfect-attendance", { penalties: 0 }, { penalties: 5 }, /zero penalties.*5/],
    [
      "airport-prices",
      { points: 10, totalYards: 300 },
      { points: 10, totalYards: 150 },
      /\$15\.00.*\$30\.00/,
    ],
    ["three-pointers", { points: 15, fieldGoals: 3 }, {}, /9 of their 15/],
    ["point-per-penalty", { points: 3, penalties: 6 }, {}, /6 penalties, 3 points/],
    ["yellow-offense", { rushingYards: 1, penaltyYards: 55 }, {}, /1 yard rushing.*55/],
    ["jury-duty", { penalties: 8 }, { penalties: 5 }, /12 plus 1 alternate\./],
    [
      "flag-march",
      { penaltyYards: 99 },
      { penaltyYards: 2 },
      /101 penalty yards.*1 yard to explain/,
    ],
    ["foot-over-offense", { totalYards: 200, puntYards: 250 }, {}, /200 yards.*250/],
    ["day-off", { punts: 0, points: 28 }, {}, /28 points.*zero times/],
    ["round-trip", { punts: 4, puntYards: 200 }, {}, /200 punt yards/],
    ["tennis", { punts: 5 }, { punts: 6 }, /11 punts/],
    [
      "faster-than-mail",
      { sacksMade: 4 },
      { completions: 18, passingAttempts: 20 },
      /sacks \(4\).*\(2\)/,
    ],
    ["self-checkout", { takeaways: 3 }, { punts: 1 }, /3 takeaways.*1 punt\./],
    [
      "equal-opportunity",
      { passingTouchdowns: 2, interceptionsThrown: 2 },
      {},
      /2 touchdown passes.*2 interceptions/,
    ],
    ["head-start", { completions: 19 }, { passingAttempts: 16 }, /16.*19 completions/],
    ["delete-pass", { rushingYards: 140 }, { totalYards: 120 }, /140 rushing yards.*120/],
    ["perfect-balance", { rushingAttempts: 21, passingAttempts: 21 }, {}, /21 runs and 21 pass/],
    ["run-again", { rushingAttempts: 33, passingAttempts: 15 }, {}, /33 runs to 15/],
    ["one-yard", { passingAttempts: 33, rushingYards: 30 }, {}, /33 pass attempts and 30/],
    ["couch-qb", { passingAttempts: 40, passingTouchdowns: 0 }, {}, /40 attempts.*zero/],
    ["parked", { netPassingYards: -4 }, {}, /0 to -4/],
    [
      "same-order",
      { completions: 20, netPassingYards: 280 },
      { completions: 20, netPassingYards: 100 },
      /20 completions.*280.*100/,
    ],
    ["yard-tax", { rushingYards: 127, rushingAttempts: 20 }, {}, /5\.4 yards a carry/],
    ["skip-third", { rushingYards: 105, rushingAttempts: 20 }, {}, /10.5 yards/],
    ["fourth-down", { rushingYards: 45, rushingAttempts: 20 }, {}, /fourth and 3.3/],
    ["full-deck", { completions: 25 }, { completions: 28 }, /53 catches.*1 card into/],
    ["half-mile", { totalYards: 470 }, { totalYards: 411 }, /half a mile.*1 yard/],
  ];
  for (const [slug, own, other, expected] of cases) {
    const context = matchup(own, other);
    const find = (ctx: GameContext) => boxScoreFacts(ctx).find((f) => f.id === `box:${slug}:NO`);
    const fact = find(context);
    assert.ok(fact, slug);
    assert.match(fact.text, expected, slug);
    for (const input of fact.inputs) {
      const partial = matchup(own, other);
      const row = partial.teams.find((t) => teamName(t.team, t.season) === input.team)!;
      row.metrics[input.metric] = null;
      assert.equal(find(partial), undefined, `${slug} requires ${input.metric}`);
    }
    const live = find({ ...context, status: "live" });
    if (live) assert.match(live.text, /so far/, slug);
  }
});

test("no misleading winners, invalid counts, false zeros, or premature final-only jokes", () => {
  for (const ctx of [
    matchup({}),
    matchup({ points: 10, totalYards: 200 }, { points: 10, totalYards: 320 }),
    matchup({ points: 9, fieldGoals: 2 }, { points: 6 }),
    matchup({ rushingYards: 120, rushingAttempts: 0 }),
    matchup({ rushingYards: NaN, rushingAttempts: 22, punts: -1, puntYards: Infinity }),
    matchup({ penalties: 5.5, points: 0, completions: 1, passingAttempts: 0 }),
    matchup({ sacksMade: 3 }, { completions: 21, passingAttempts: 20 }),
    {
      ...matchup(
        { points: 28, punts: 0, passingAttempts: 40, passingTouchdowns: 0 },
        { points: 14 },
      ),
      status: "live" as const,
    },
  ])
    assert.deepEqual(buildDeck(ctx, [], []), []);
});

test("game IDs vary the opener without changing the same game on refresh", () => {
  const context = matchup({
    passingAttempts: 42,
    passingTouchdowns: 0,
    rushingYards: 120,
    rushingAttempts: 20,
  });
  const openers = new Set(
    Array.from(
      { length: 40 },
      (_, i) => boxScoreFacts({ ...context, eventId: String(123456 + i) })[0].id,
    ),
  );
  assert.ok(openers.size > 1);
});
