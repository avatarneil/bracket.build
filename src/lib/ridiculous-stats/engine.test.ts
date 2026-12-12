import assert from "node:assert/strict";
import { test } from "node:test";
import { generateFacts } from "./engine";
import { emptyMeasurements, type GameContext, type Metric, type TeamGame } from "./types";
import { franchise, OPPONENT_GROUPS, teamName } from "./teams";

const game = (overrides: Partial<TeamGame> = {}): TeamGame => ({
  gameId: "target",
  eventId: "123",
  season: 2025,
  date: "2025-11-30",
  phase: "REG",
  team: "NE",
  opponent: "PHI",
  location: "home",
  metrics: { ...emptyMeasurements(), rushingYards: 200 },
  ...overrides,
});
const context = (status: GameContext["status"] = "final"): GameContext => ({
  eventId: "123",
  status,
  fetchedAt: 1,
  teams: [game(), game({ team: "PHI", opponent: "NE" })],
});
const history = () =>
  Array.from({ length: 15 }, (_, i) =>
    game({
      gameId: `old-${i}`,
      eventId: String(1000 + i),
      season: 2024,
      date: `2024-11-${String(i + 1).padStart(2, "0")}`,
      metrics: { ...emptyMeasurements(), rushingYards: 100 + i },
    }),
  );

test("generates supported records, ordered receipts, and honest ties", () => {
  const rows = history();
  let facts = generateFacts(context(), rows, [2024, 2025]);
  assert.ok(facts.some((f) => f.kind === "record" && f.metric === "rushingYards"));
  const fact = facts.find((f) => f.kind === "record")!;
  assert.equal(fact.sampleSize, 15);
  assert.equal(fact.receipts[0].date, "2024-11-15");
  assert.match(fact.text, /from the 2024 season/);
  assert.match(fact.text, /The Patriots had 200 rushing yards against the Eagles/);
  rows.at(-1)!.metrics.rushingYards = 200;
  facts = generateFacts(context(), rows, [2024, 2025]);
  assert.match(facts.find((f) => f.kind === "record")!.text, /tied for the most/);
});

test("missing measurements are not zeros and suppress affected comparisons", () => {
  const rows = history();
  rows[0].metrics.rushingYards = null;
  assert.equal(generateFacts(context(), rows, [2024, 2025]).length, 0);
  assert.equal(generateFacts(context(), history().slice(0, 9), [2024, 2025]).length, 0);
});

test("does not mix phases, include the current game, or look into the future", () => {
  const rows = history();
  const unrelated = [
    game({ metrics: { ...emptyMeasurements(), rushingYards: 900 } }),
    game({ date: "2025-12-01", metrics: { ...emptyMeasurements(), rushingYards: 900 } }),
    game({
      phase: "POST",
      date: "2024-11-29",
      metrics: { ...emptyMeasurements(), rushingYards: 900 },
    }),
  ];
  const facts = generateFacts(context(), [...rows, ...unrelated], [2024, 2025]);
  assert.equal(facts.find((f) => f.kind === "record")!.sampleSize, 15);
  assert.ok(facts.every((f) => f.receipts.every((r) => r.gameId.startsWith("old-"))));
});

test("requires contiguous imported seasons and labels the actual coverage", () => {
  assert.equal(generateFacts(context(), history(), [2023, 2025]).length, 0);
  assert.equal(generateFacts(context(), history(), [2024]).length, 0);
  const facts = generateFacts(context(), history(), [1999, 2024, 2025]);
  assert.ok(facts.every((f) => f.coverageStart === "2024 season"));
});

test("live comparisons are provisional and never claim a fewest record", () => {
  const live = context("live");
  let facts = generateFacts(live, history(), [2024, 2025]);
  assert.ok(facts.filter((f) => f.kind === "record").every((f) => f.text.includes("so far")));
  live.teams[0].metrics.rushingYards = 0;
  facts = generateFacts(live, history(), [2024, 2025]);
  assert.deepEqual(facts, []);
  assert.deepEqual(generateFacts(context("pre"), history(), [2024, 2025]), []);
});

test("first-since uses the latest equal-or-higher game and enough intervening games", () => {
  const rows = history();
  rows.push(
    game({
      gameId: "previous",
      season: 2020,
      date: "2020-11-01",
      metrics: { ...emptyMeasurements(), rushingYards: 250 },
    }),
  );
  const facts = generateFacts(context(), rows, [2020, 2021, 2022, 2023, 2024, 2025]);
  const since = facts.find((f) => f.kind === "since")!;
  assert.ok(since);
  assert.match(since.text, /since Nov 1, 2020/);
  assert.match(since.text, /200 rushing yards.*at least 200/);
  assert.match(since.text, /since Nov 1, 2020 against the Eagles/);
  assert.equal(since.value, 200);
});

test("first-since can find a same-season occurrence after five qualifying games", () => {
  const rows = history().map((g) => ({
    ...g,
    season: 2025,
    date: g.date.replace("2024", "2025"),
  }));
  rows[9].metrics.rushingYards = 250;
  const facts = generateFacts(context("live"), rows, [2025]);
  assert.ok(facts.length);
  assert.match(facts[0].text, /so far.*since Nov 10, 2025/);
  // Four intervening games are still too few, regardless of the calendar gap.
  rows[10].metrics.rushingYards = 200;
  assert.deepEqual(generateFacts(context("live"), rows, [2025]), []);
});

test("ordinary or missing current totals never fall back to unrelated historical records", () => {
  const target = context();
  target.teams[0].metrics.rushingYards = 110;
  assert.deepEqual(generateFacts(target, history(), [2024, 2025]), []);
  target.teams[0].metrics.rushingYards = null;
  assert.deepEqual(generateFacts(target, history(), [2024, 2025]), []);
});

test("a more recent equal performance prevents an incorrect first-since claim", () => {
  const rows = history();
  rows.push(
    game({
      gameId: "previous",
      season: 2020,
      date: "2020-11-01",
      metrics: { ...emptyMeasurements(), rushingYards: 250 },
    }),
  );
  rows.at(-2)!.metrics.rushingYards = 200;
  assert.deepEqual(generateFacts(context(), rows, [2020, 2021, 2022, 2023, 2024, 2025]), []);
});

test("first-since compares rare low totals only after the selected game finishes", () => {
  const rows: TeamGame[] = history().map((g, i) => ({
    ...g,
    metrics: { ...emptyMeasurements(), points: 20 + i },
  }));
  rows.push(
    game({
      gameId: "previous-low",
      season: 2020,
      date: "2020-11-01",
      metrics: { ...emptyMeasurements(), points: 0 },
    }),
  );
  const target = context();
  target.teams[0].metrics = { ...emptyMeasurements(), points: 3 };
  const seasons = [2020, 2021, 2022, 2023, 2024, 2025];
  const facts = generateFacts(target, rows, seasons);
  assert.ok(facts.length);
  assert.ok(facts.every((f) => f.kind === "since" && f.value === 3));
  assert.match(facts[0].text, /The Patriots scored 3 points against the Eagles/);
  assert.match(facts[0].text, /at most 3.*since Nov 1, 2020/);
  target.status = "live";
  assert.deepEqual(generateFacts(target, rows, seasons), []);
  target.status = "final";
  target.teams[0].metrics.points = 0;
  assert.match(
    generateFacts(target, rows, seasons)[0].text,
    /scored 0 points.*a zero in that column/,
  );
});

test("first-since claims lead records, including when a rare performance ties the record", () => {
  const rows = history();
  rows.forEach((g) => {
    g.metrics.passingTouchdowns = 1;
  });
  rows.push(
    game({
      gameId: "previous-tie",
      season: 2020,
      date: "2020-11-01",
      metrics: { ...emptyMeasurements(), rushingYards: 200, passingTouchdowns: 1 },
    }),
  );
  const target = context();
  target.teams[0].metrics.passingTouchdowns = 5;
  const facts = generateFacts(target, rows, [2020, 2021, 2022, 2023, 2024, 2025]);
  assert.equal(facts[0].kind, "since");
  assert.ok(facts.some((f) => f.kind === "record"));
  const firstRecord = facts.findIndex((f) => f.kind === "record");
  assert.ok(facts.slice(firstRecord).every((f) => f.kind === "record"));
  assert.ok(facts.filter((f) => f.metric === "rushingYards").every((f) => f.kind === "since"));
});

test("team history supports current-game claims even without ten matching opponent categories", () => {
  const rows = history().map((g, i) => ({ ...g, opponent: ["PIT", "DAL", "GB"][i % 3] }));
  const facts = generateFacts(context(), rows, [2024, 2025]);
  assert.ok(facts.length);
  assert.ok(facts.every((f) => f.value === 200 && f.metric === "rushingYards"));
  assert.ok(facts.every((f) => !f.filters.some((f) => f.includes("against"))));
});

test("records span kicking, punting, penalties, scoring and passing", () => {
  const target = context();
  const rows = history();
  for (const metric of [
    "fieldGoals",
    "punts",
    "penalties",
    "points",
    "passingTouchdowns",
  ] as const) {
    target.teams[0].metrics[metric] = 6;
    rows.forEach((row) => {
      row.metrics[metric] = 3;
    });
  }
  const metrics = new Set(
    generateFacts(target, rows, [2024, 2025])
      .filter((f) => f.kind === "record")
      .map((f) => f.metric),
  );
  for (const metric of [
    "fieldGoals",
    "punts",
    "penalties",
    "points",
    "passingTouchdowns",
  ] as Metric[])
    assert.ok(metrics.has(metric));
});

test("equivalent cohorts prefer football context over letter-count labels", () => {
  const facts = generateFacts(context(), history(), [2024, 2025]);
  assert.ok(facts.length);
  assert.ok(facts.every((f) => !f.id.includes("-names")));
});

test("one performance stays one story across locations, dates, opponents and nickname filters", () => {
  const rows = Array.from({ length: 80 }, (_, i) =>
    game({
      gameId: `old-${i}`,
      date: new Date(Date.UTC(2024, 9, i + 1)).toISOString().slice(0, 10),
      season: 2024,
      location: i % 3 === 0 ? "away" : "home",
      opponent: ["PHI", "BAL", "CHI", "DAL"][i % 4],
      metrics: { ...emptyMeasurements(), rushingYards: 100 },
    }),
  );
  const facts = generateFacts(context(), rows, [2024, 2025]);
  assert.equal(facts.length, 1);
  assert.ok(facts[0].sampleSize >= 10 && facts[0].sampleSize < rows.length);
  assert.equal(facts[0].metric, "rushingYards");
  assert.ok(!facts[0].nicknameComparison);
});

test("cats, birds, animals and letter counts compete for a single trailing spot", () => {
  const target = context();
  target.teams[0].metrics.sacksMade = 5;
  target.teams[0].metrics.passingTouchdowns = 4;
  target.teams[1].metrics = { ...emptyMeasurements(), penalties: 8, penaltyYards: 90 };
  target.teams[0].metrics.penaltyYards = 56;
  const rows = history().map((g, i) => ({
    ...g,
    opponent: i < 12 ? (i % 2 ? "BAL" : "SEA") : "DAL",
    metrics: {
      ...emptyMeasurements(),
      rushingYards: i < 12 ? 100 : 250,
      sacksMade: i < 12 ? 1 : 6,
      passingTouchdowns: 1,
    },
  }));
  const deck = generateFacts(target, rows, [2024, 2025]);
  assert.equal(deck[0].kind, "record");
  assert.equal(deck.filter((f) => f.nicknameComparison).length, 1);
  assert.ok(deck.at(-1)!.nicknameComparison);
  assert.deepEqual(generateFacts(target, [...rows].reverse(), [2025, 2024]), deck);
});

test("deck skips repeated evidence and mirrored stats even when both sides set records", () => {
  const target = context();
  target.teams[0].metrics = { ...emptyMeasurements(), points: 30, punts: 0, interceptionsMade: 3 };
  target.teams[1].metrics = { ...emptyMeasurements(), pointsAllowed: 30, interceptionsThrown: 3 };
  const rows = history().flatMap((g) => [
    { ...g, metrics: { ...emptyMeasurements(), points: 20, punts: 4, interceptionsMade: 0 } },
    {
      ...g,
      team: "PHI",
      opponent: "NE",
      metrics: { ...emptyMeasurements(), pointsAllowed: 20, interceptionsThrown: 0 },
    },
  ]);
  const deck = generateFacts(target, rows, [2024, 2025]);
  assert.equal(deck.length, 3);
  assert.equal(deck.filter((f) => /:interceptions(Made|Thrown):/.test(f.id)).length, 1);
  assert.equal(deck.filter((f) => /:points(Allowed)?:/.test(f.id)).length, 1);
  assert.equal(deck.filter((f) => f.metric === "punts").length, 1);
});

test("singular counts and live verbs read naturally", () => {
  const target = context("live");
  target.teams[0].metrics = {
    ...emptyMeasurements(),
    interceptionsThrown: 1,
    completions: 1,
    penalties: 1,
  };
  const rows = history().map((g) => ({
    ...g,
    metrics: { ...emptyMeasurements(), interceptionsThrown: 0, completions: 0, penalties: 0 },
  }));
  const text = generateFacts(target, rows, [2024, 2025])
    .map((f) => f.text)
    .join(" ");
  assert.match(text, /have thrown 1 interception so far/);
  assert.match(text, /have 1 completed pass so far/);
  assert.match(text, /have 1 penalty so far/);
});

test("letter counts share one trailing slot, even when team variety or first-since would favor them", () => {
  const target = context("live");
  for (const team of target.teams) team.date = "2025-11-16";
  const rows = target.teams.flatMap((team) =>
    Array.from({ length: 32 }, (_, i) =>
      game({
        gameId: `${team.team}-${i}`,
        team: team.team,
        season: 2024,
        date: new Date(Date.UTC(2024, 9, i + 2)).toISOString().slice(0, 10),
        opponent: ["LAC", "TEN", "DAL", "BUF"][i % 4],
        metrics: {
          ...emptyMeasurements(),
          rushingYards: i === 0 || i >= 30 ? 250 : 100,
          passingTouchdowns: 1,
        },
      }),
    ),
  );
  // The even-name cohort supports first-since; recent odd-name games
  // prevent that claim across all opponents. Only NE has a natural TD record.
  target.teams[0].metrics.passingTouchdowns = 5;
  const facts = generateFacts(target, rows, [2024, 2025]);
  const wordplay = facts.filter((f) => f.id.includes("-names"));
  assert.equal(wordplay.length, 1);
  assert.equal(wordplay[0].kind, "since");
  assert.ok(facts.length > 1);
  assert.equal(facts[0].kind, "record");
  assert.equal(facts.at(-1), wordplay[0]);
  assert.ok(facts.every((f) => !("wordplay" in f) && !("score" in f)));
  assert.deepEqual(generateFacts(target, rows, [2024, 2025]), facts);
});

test("a letter-count comparison remains available when it is the only supported insight", () => {
  for (const opponents of [
    ["PHI", "NYJ", "TEN", "DAL"],
    ["DAL", "CIN", "BUF", "PHI"],
  ]) {
    const target = context("live");
    target.teams[0].opponent = opponents[0];
    const rows = Array.from({ length: 20 }, (_, i) =>
      game({
        gameId: `parity-${i}`,
        season: 2024,
        date: `2024-11-${String(i + 1).padStart(2, "0")}`,
        opponent: opponents[i < 15 ? i % 3 : 3],
        metrics: { ...emptyMeasurements(), rushingYards: i < 15 ? 100 : 250 },
      }),
    );
    const facts = generateFacts(target, rows, [2024, 2025]);
    assert.equal(facts.length, 1);
    assert.match(facts[0].id, /(?:odd|even)-names/);
    assert.equal(facts[0].value, 200);
  }
});

test("franchises survive relocations while names and categories follow their era", () => {
  assert.equal(franchise("OAK"), "LV");
  assert.equal(franchise("SD"), "LAC");
  assert.equal(franchise("STL"), "LAR");
  assert.equal(teamName("LAR", 2003), "St. Louis Rams");
  assert.equal(teamName("WAS", 2021), "Washington Football Team");
  assert.equal(teamName("WAS", 2025), "Washington Commanders");
  assert.equal(OPPONENT_GROUPS.find((g) => g.id === "animals")!.matches("BUF"), false);
});
