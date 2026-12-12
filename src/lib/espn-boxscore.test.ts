import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchGameBoxscore } from "./espn-boxscore";

test("the active drive supplies the play feed, field and win probability exactly once", async () => {
  const home = { id: "23", abbreviation: "PIT" };
  const away = { id: "24", abbreviation: "LAC" };
  const start = { down: 1, distance: 10, yardsToEndzone: 19 };
  const end = { down: 2, distance: 4, yardsToEndzone: 13 };
  const play = {
    id: "p1",
    text: "Six yard run",
    period: { number: 3 },
    clock: { displayValue: "5:33" },
    start,
    end,
  };
  const timeout = {
    id: "p2",
    text: "Timeout",
    period: play.period,
    clock: play.clock,
    start: { down: -1 },
  };
  const current = { id: "d1", team: home, plays: [play, timeout], displayResult: "In Progress" };
  const summary = {
    header: {
      competitions: [
        {
          competitors: [
            { homeAway: "home", team: home, score: "14" },
            { homeAway: "away", team: away, score: "10" },
          ],
          status: { type: { state: "in", completed: false }, period: 3, displayClock: "5:33" },
        },
      ],
    },
    boxscore: {
      teams: [
        {
          homeAway: "home",
          team: home,
          statistics: [{ name: "passingYards", displayValue: "-7" }],
        },
      ],
    },
    drives: { previous: [{ team: home, plays: [play] }], current },
    winprobability: [
      { playId: "p1", homeWinPercentage: 0.6 },
      { playId: "p2", homeWinPercentage: 0.72 },
    ],
  };
  const original = globalThis.fetch;
  globalThis.fetch = (async () => Response.json(summary)) as typeof fetch;
  try {
    const box = await fetchGameBoxscore("123");
    assert.equal(box.teamStats.home.passingYards, -7);
    assert.equal(box.drives.length, 1);
    assert.equal(box.drives[0].isCurrent, true);
    assert.equal(box.drives[0].plays[1].down, null);
    assert.deepEqual(box.fieldPosition, { ...end, possessionTeamId: "PIT" });
    assert.equal(box.momentum?.keyMoments[0].clock, "5:33");
    assert.equal(box.momentum?.keyMoments[0].playText, "Timeout");
    summary.winprobability.splice(1, 0, { playId: "missing", homeWinPercentage: 0.65 });
    const partial = await fetchGameBoxscore("123");
    assert.equal(partial.momentum?.currentHomeWinPct, 72);
    assert.equal(partial.momentum?.winProbability[1].clock, "");
    assert.equal(
      partial.momentum?.winProbability[1].secondsElapsed,
      partial.momentum?.winProbability[0].secondsElapsed,
    );
    current.displayResult = "Punt";
    const punt = await fetchGameBoxscore("123");
    assert.equal(punt.drives[0].isCurrent, false);
    assert.equal(punt.fieldPosition, null);
  } finally {
    globalThis.fetch = original;
  }
});
