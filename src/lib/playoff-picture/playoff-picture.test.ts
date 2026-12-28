import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "csv-parse/sync";
import { parseClinches, remainingShare } from "./picture";
import { type SeasonGame, simulateSeason } from "./simulate";
import { createSeeder, TEAM_IDS } from "./tiebreakers";

// Final scores from ESPN. The canceled 2022 Bills–Bengals game is absent.
const rows: Record<string, string>[] = parse(
  readFileSync(new URL("./fixtures/seasons.csv", import.meta.url)),
  { columns: true },
);
const index = (id: string) => TEAM_IDS.indexOf(id);

/** Loads a season as it stood after the given week. */
function season(year: number, throughWeek = 18): SeasonGame[] {
  return rows
    .filter((row) => row.season === String(year))
    .map((row, position) => {
      const week = Number(row.week);
      const isComplete = week <= throughWeek;
      return {
        id: String(position),
        week,
        date: `${year}-week-${String(week).padStart(2, "0")}`,
        home: index(row.home),
        away: index(row.away),
        homeScore: isComplete ? Number(row.home_score) : 0,
        awayScore: isComplete ? Number(row.away_score) : 0,
        neutralSite: false,
        isComplete,
        remaining: isComplete ? 0 : 1,
      };
    });
}

const OFFICIAL_ORDER: [number, string, string][] = [
  [
    2022,
    "KC BUF CIN JAX LAC BAL MIA PIT NE NYJ TEN CLE LV DEN IND HOU",
    "PHI SF MIN TB DAL NYG SEA DET WAS GB CAR NO ATL LAR ARI CHI",
  ],
  [
    2023,
    "BAL BUF KC HOU CLE MIA PIT CIN JAX IND LV DEN NYJ TEN LAC NE",
    "SF DAL DET TB PHI LAR GB SEA NO MIN CHI ATL NYG WAS ARI CAR",
  ],
  [
    2024,
    "KC BUF BAL HOU LAC PIT DEN CIN IND MIA NYJ JAX NE LV CLE TEN",
    "DET PHI TB LAR MIN WAS GB SEA ATL ARI DAL SF CHI CAR NO NYG",
  ],
  [
    2025,
    "DEN NE JAX PIT HOU BUF LAC IND BAL MIA CIN KC CLE LV NYJ TEN",
    "SEA CHI PHI CAR LAR SF GB MIN DET TB ATL DAL NO WAS NYG ARI",
  ],
];

for (const [year, afc, nfc] of OFFICIAL_ORDER) {
  test(`tiebreakers reproduce the full ${year} conference order`, () => {
    const games = season(year);
    const seeds = createSeeder(games)(
      Int8Array.from(games, (game) => Math.sign(game.homeScore - game.awayScore)),
      0,
      16,
    );
    const order = (start: number) =>
      TEAM_IDS.slice(start, start + 16).sort((a, b) => seeds[index(a)] - seeds[index(b)]);
    assert.deepEqual(order(0), afc.split(" "));
    assert.deepEqual(order(16), nfc.split(" "));
  });
}

test("finds the real scenarios before Week 18 of 2025", async () => {
  const games = season(2025, 17);
  const outlooks = await simulateSeason(games);
  const team = (id: string) => outlooks[index(id)];
  const paths = (id: string) =>
    team(id)
      .paths.map((path) =>
        path.steps.map((step) => `${TEAM_IDS[step.winner]}>${TEAM_IDS[step.loser]}`).join("+"),
      )
      .sort();

  // The Panthers were in with a win or a Falcons win; the Buccaneers needed both to miss.
  assert.deepEqual(paths("CAR"), ["ATL>NO", "CAR>TB"]);
  assert.deepEqual(paths("TB"), ["TB>CAR+NO>ATL"]);
  assert.equal(team("CAR").next?.ifWin, 1);
  assert.equal(team("CAR").next?.clinchesWithWin, true);
  assert.equal(team("TB").next?.ifLose, 0);
  assert.equal(team("TB").next?.clinchesWithWin, false);

  // Steelers–Ravens decided the AFC North, and the loser was out.
  assert.deepEqual(paths("PIT"), ["PIT>BAL"]);
  assert.deepEqual(paths("BAL"), ["BAL>PIT"]);
  assert.equal(team("PIT").playoffs + team("BAL").playoffs, 1);

  assert.equal(team("NYG").playoffs, 0);
  assert.equal(team("DEN").playoffs, 1);
});

test("odds are coherent and every path holds up against unrelated results", async () => {
  const games = season(2025, 16);
  const outlooks = await simulateSeason(games);
  assert.ok(outlooks.some((outlook) => outlook.paths.length > 1));
  for (const start of [0, 16]) {
    const spots = outlooks
      .slice(start, start + 16)
      .reduce((sum, { playoffs }) => sum + playoffs, 0);
    assert.ok(Math.abs(spots - 7) < 1e-9);
  }

  const seed = createSeeder(games);
  let state = 7;
  const flip = () => (state = Math.imul(state, 48271) % 2147483647) % 2 !== 0;
  for (const { team, next, playoffs, paths } of outlooks) {
    if (next?.ifWin != null && next.ifLose != null) {
      const total = next.winChance * next.ifWin + (1 - next.winChance) * next.ifLose;
      assert.ok(Math.abs(total - playoffs) < 1e-9);
    }
    for (const path of paths) {
      const required = new Map(path.steps.map((step) => [step.game, step.winner]));
      for (let run = 0; run < 200; run++) {
        const results = Int8Array.from(games, (game, position) => {
          if (game.isComplete) return Math.sign(game.homeScore - game.awayScore);
          const winner = required.get(position) ?? (flip() ? game.home : game.away);
          return winner === game.home ? 1 : -1;
        });
        assert.ok(seed(results, run)[team] > 0, `${TEAM_IDS[team]} missed on a listed path`);
      }
    }
  }
});

test("a late lead in a live game moves the odds", async () => {
  const games = season(2025, 17);
  const live = games.map((game) =>
    game.week === 18 && game.home === index("PIT")
      ? { ...game, homeScore: 0, awayScore: 17, remaining: 0.05 }
      : game,
  );
  assert.notDeepEqual(live, games);
  const [before, during] = await Promise.all([simulateSeason(games), simulateSeason(live)]);
  assert.ok(before[index("BAL")].playoffs > 0.3);
  assert.ok(during[index("BAL")].playoffs > 0.98);
});

test("early in the season there are odds and records but no exact paths", async () => {
  const outlooks = await simulateSeason(season(2025, 6));
  assert.ok(outlooks.every((outlook) => outlook.paths.length === 0));
  assert.ok(outlooks.every((outlook) => outlook.records.length > 1 && outlook.next));
});

test("reads official statuses and the live clock", () => {
  const entry = (abbreviation: string, code?: string) => ({
    team: { abbreviation },
    stats: code ? [{ name: "clincher", displayValue: code }] : [],
  });
  const statuses = parseClinches({
    children: [
      { standings: { entries: [entry("BUF", "z"), entry("DEN", "x"), entry("PIT")] } },
      { standings: { entries: [entry("WSH", "e"), entry("SF", "*")] } },
    ],
  });
  assert.deepEqual(Object.fromEntries(statuses), {
    BUF: "division",
    DEN: "clinched",
    WAS: "eliminated",
    SF: "bye",
  });

  const live = { isComplete: false, isInProgress: true };
  assert.equal(remainingShare({ ...live, quarter: 2, timeRemaining: "0:00" }), 0.5);
  assert.equal(remainingShare({ ...live, quarter: 4, timeRemaining: "3:00" }), 0.05);
  assert.equal(
    remainingShare({ isComplete: false, isInProgress: false, quarter: null, timeRemaining: null }),
    1,
  );
});
