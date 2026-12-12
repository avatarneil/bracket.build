import { nickname, teamName } from "./teams";
import type { BoxScoreFact, GameContext, Metric, TeamGame } from "./types";

const number = new Intl.NumberFormat("en-US").format;
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format;
const price = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  .format;
const yards = (n: number) => `${number(n)} ${n === 1 ? "yard" : "yards"}`;
const count = (n: number | null, min = 0): n is number =>
  n !== null && Number.isSafeInteger(n) && n >= min;

// Shuffle ties per matchup, never per request. The URL index must survive a reload.
function order(key: string) {
  let hash = 2166136261;
  for (const char of key) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

type Topic = "score" | "punts" | "penalties" | "passing" | "rushing" | "defense" | "distance";
type Candidate = {
  topic: Topic;
  priority: "surprise" | "comparison" | "conversion";
  rank: number;
  fact: BoxScoreFact;
};

function inputs(game: TeamGame, metrics: Metric[]) {
  return metrics.map((metric) => ({
    team: teamName(game.team, game.season),
    metric,
    value: game.metrics[metric]!,
  }));
}

function perspective(context: GameContext, i: number, candidates: Candidate[]) {
  const team = context.teams[i];
  const live = context.status === "live";
  const soFar = live ? " so far" : "";
  const have = live ? "have" : "had";
  const other = context.teams[1 - i];
  const us = nickname(team.team, team.season);
  const them = nickname(other.team, other.season);
  const m = team.metrics;
  const opp = other.metrics;
  function add(
    topic: Topic,
    slug: string,
    priority: Candidate["priority"],
    text: string,
    calculation: string,
    own: Metric[],
    opposing: Metric[] = [],
  ) {
    const id = `box:${slug}:${team.team}`;
    candidates.push({
      topic,
      priority,
      rank: order(`${context.eventId}:${id}`),
      fact: {
        id,
        kind: "box",
        text,
        calculation,
        inputs: [...inputs(team, own), ...inputs(other, opposing)],
      },
    });
  }
  return { us, them, m, opp, live, have, soFar, add };
}

type Perspective = ReturnType<typeof perspective>;

function scoreboard({ us, them, m, opp, soFar, live, add }: Perspective) {
  const { points, totalYards, fieldGoals, takeaways } = m;
  if (!live && count(points) && count(opp.points) && points > opp.points) {
    if (count(totalYards) && count(opp.totalYards) && opp.totalYards > totalYards) {
      const gap = opp.totalYards - totalYards;
      add(
        "score",
        "wrong-scoreboard",
        gap >= 100 ? "surprise" : "comparison",
        `The ${them} won ${opp.totalYards}–${totalYards} in yards. The ${us} won ${points}–${opp.points} in the unit the league insists on using.`,
        `The ${them} gained ${yards(gap)} more and lost by ${points - opp.points}.`,
        ["totalYards", "points"],
        ["totalYards", "points"],
      );
    }
    if (count(opp.takeaways) && count(takeaways) && opp.takeaways - takeaways >= 2) {
      add(
        "defense",
        "gift-receipt",
        "surprise",
        `The ${us} lost the turnover battle ${opp.takeaways}–${takeaways} and won the game ${points}–${opp.points}. Apparently the gifts didn’t come with batteries.`,
        `The ${them} took the ball away ${opp.takeaways - takeaways} more times than the ${us} did.`,
        ["takeaways", "points"],
        ["takeaways", "points"],
      );
    }
    if (count(fieldGoals, 2) && 3 * fieldGoals <= points && 3 * fieldGoals > opp.points) {
      add(
        "score",
        "kick-only",
        "surprise",
        `Erase everything the ${us} scored except field goals. They still win ${3 * fieldGoals}–${opp.points}. Somewhere a kicker is updating his résumé.`,
        `${fieldGoals} field goals × 3 points = ${3 * fieldGoals}. Extra points don’t count here.`,
        ["fieldGoals", "points"],
        ["points"],
      );
    }
    if (opp.points === 0 && count(opp.totalYards, 100)) {
      add(
        "score",
        "free-parking",
        "surprise",
        `The ${them} went ${yards(opp.totalYards)} and came home with zero points. That’s a very long walk to check if the fridge has anything new.`,
        `The ${them} gained ${yards(opp.totalYards)} on offense. Final score, ${us} ${points}, ${them} 0.`,
        ["points"],
        ["points", "totalYards"],
      );
    }
    if (opp.points > 0 && points === opp.points * 2) {
      add(
        "score",
        "copy-paste",
        "comparison",
        `The ${them} scored ${opp.points}. The ${us} scored exactly that, saw how it looked, and ordered another one.`,
        `${opp.points} + ${opp.points} = ${points}. That’s the final score doubled on the nose.`,
        ["points"],
        ["points"],
      );
    }
    if (opp.points > 0 && points > opp.points * 2) {
      add(
        "score",
        "double-or-nothing",
        "comparison",
        `Even if the ${them} found a second copy of their score in the laundry, the ${us} would still win ${points}–${opp.points * 2}.`,
        `${opp.points} × 2 = ${opp.points * 2} points. The ${us} scored ${points}.`,
        ["points"],
        ["points"],
      );
    }
  }
  if (
    count(points, 7) &&
    count(opp.points, 7) &&
    count(totalYards, 100) &&
    count(opp.totalYards, 100) &&
    totalYards / points >= 2 * (opp.totalYards / opp.points)
  ) {
    add(
      "score",
      "airport-prices",
      "comparison",
      `At a dollar per yard, the ${them} paid $${price(opp.totalYards / opp.points)} per point${soFar}. The ${us} paid $${price(totalYards / points)}. Apparently they bought theirs at the airport.`,
      `Divide each team’s total yards by its points, including points scored on defense or special teams. Prices rounded to the nearest cent.`,
      ["points", "totalYards"],
      ["points", "totalYards"],
    );
  }
  if (count(fieldGoals, 3) && count(points, 3 * fieldGoals) && 6 * fieldGoals >= points) {
    add(
      "score",
      "three-pointers",
      "comparison",
      `The ${us} got ${fieldGoals * 3} of their ${points} points${soFar} from field goals. This is a basketball offense with a very deep three-point line.`,
      `${fieldGoals} made field goals × 3 points = ${fieldGoals * 3}. That’s at least half their points.`,
      ["fieldGoals", "points"],
    );
  }
}

function penaltyBox({ us, them, m, opp, have, soFar, live, add }: Perspective) {
  const { points, penalties, penaltyYards, rushingYards } = m;
  if (!live && penalties === 0 && count(opp.penalties, 3)) {
    add(
      "penalties",
      "perfect-attendance",
      "surprise",
      `The ${us} finished with zero penalties. All ${opp.penalties} went to the ${them}. One group project where somebody did all the work.`,
      `The ${us} accounted for 0 of ${opp.penalties} recorded penalties. Declined flags don’t count.`,
      ["penalties"],
      ["penalties"],
    );
  }
  if (count(penalties, 5) && count(points) && !live && penalties >= points) {
    add(
      "penalties",
      "point-per-penalty",
      "surprise",
      `Pay the ${us} one point per penalty instead of counting their actual points. They’d ${penalties === points ? "finish with exactly the same score" : "do better"}. ${penalties} penalties, ${points} points.`,
      `At one point per penalty, that’s ${penalties} points ${penalties === points ? "either way" : `instead of ${points}`}.`,
      ["penalties", "points"],
    );
  }
  if (count(penaltyYards, 40) && count(rushingYards) && penaltyYards > rushingYards) {
    add(
      "penalties",
      "yellow-offense",
      "comparison",
      `The ${us} ${have} ${yards(rushingYards)} rushing and ${penaltyYards} penalty yards${soFar}. Yellow is their leading rusher.`,
      `Penalty yards exceed rushing yards by ${yards(penaltyYards - rushingYards)}. Penalties are tracked separately from offensive yards.`,
      ["rushingYards", "penaltyYards"],
    );
  }
}

function punting({ us, m, have, soFar, live, add }: Perspective) {
  const { puntYards, punts, totalYards, points } = m;
  if (count(puntYards, 100) && count(totalYards) && puntYards > totalYards) {
    add(
      "punts",
      "foot-over-offense",
      puntYards - totalYards >= 100 ? "surprise" : "comparison",
      `The ${us} ${have} ${yards(totalYards)} of offense${soFar}. Their punts traveled ${number(puntYards)}. The secret to moving the ball was giving it away.`,
      `Gross punt yards beat total offense by ${yards(puntYards - totalYards)}. Returns aren’t subtracted.`,
      ["puntYards", "totalYards"],
    );
  }
  if (!live && punts === 0 && count(points, 20)) {
    add(
      "punts",
      "day-off",
      "surprise",
      `The ${us} scored ${points} points and punted zero times. The punter could’ve worn jeans.`,
      `The box score lists 0 punts for the ${us}. This says nothing about holding for kicks.`,
      ["punts", "points"],
    );
  }
  if (count(puntYards, 200) && count(punts, 3)) {
    const extra = puntYards - 200;
    add(
      "punts",
      "round-trip",
      "conversion",
      `The ${us} ${have} ${number(puntYards)} punt yards${soFar}. That’s enough to go from one goal line to the other, come all the way back${extra ? `, and walk ${yards(extra)} to ask what happened on third down` : ". Right back where the offense left them"}.`,
      `${punts} punts. Two trips of 100 yards leave ${yards(extra)} of gross punt distance.`,
      ["punts", "puntYards"],
    );
  }
}

function defense({ us, them, m, opp, have, soFar, add }: Perspective) {
  const { sacksMade, takeaways } = m;
  if (
    count(sacksMade, 3) &&
    count(opp.passingAttempts, 10) &&
    count(opp.completions) &&
    opp.passingAttempts >= opp.completions &&
    sacksMade > opp.passingAttempts - opp.completions
  ) {
    const misses = opp.passingAttempts - opp.completions;
    add(
      "defense",
      "faster-than-mail",
      "surprise",
      `The ${us} ${have} more sacks (${sacksMade}) than the ${them} ${have} incomplete passes (${misses})${soFar}. Easier to catch the quarterback than the ball.`,
      `${opp.passingAttempts} attempts − ${opp.completions} completions = ${misses} passes that weren’t completed. Sacks aren’t pass attempts.`,
      ["sacksMade"],
      ["passingAttempts", "completions"],
    );
  }
  if (count(takeaways, 3) && count(opp.punts) && takeaways > opp.punts) {
    add(
      "defense",
      "self-checkout",
      "comparison",
      `The ${us} ${have} ${takeaways} takeaways${soFar}. The ${them} ${have} only ${opp.punts} ${opp.punts === 1 ? "punt" : "punts"}. Why wait for delivery when you can pick it up yourself?`,
      `${takeaways} takeaways − ${opp.punts} punts = ${takeaways - opp.punts} more possessions taken than punt attempts by the ${them}.`,
      ["takeaways"],
      ["punts"],
    );
  }
}

function passing({ us, them, m, opp, have, soFar, live, add }: Perspective) {
  const { completions, passingAttempts, netPassingYards, rushingYards } = m;
  if (
    count(m.passingTouchdowns, 2) &&
    count(m.interceptionsThrown, 2) &&
    m.passingTouchdowns === m.interceptionsThrown
  ) {
    add(
      "passing",
      "equal-opportunity",
      "surprise",
      `The ${us} ${have} ${m.passingTouchdowns} touchdown passes and ${m.interceptionsThrown} interceptions thrown${soFar}. Both fan bases keep asking them to throw it again.`,
      `One interception thrown per touchdown pass. These are team totals, even if multiple players threw passes.`,
      ["passingTouchdowns", "interceptionsThrown"],
    );
  }
  if (
    count(completions, 15) &&
    count(opp.passingAttempts, 10) &&
    completions > opp.passingAttempts
  ) {
    add(
      "passing",
      "head-start",
      "comparison",
      `Give the ${them} credit for completing every pass they tried${soFar}. That gets them to ${opp.passingAttempts}. The ${us} ${have} ${completions} completions without the help.`,
      `${completions} completions − ${opp.passingAttempts} opposing pass attempts = a head start of ${completions - opp.passingAttempts}.`,
      ["completions"],
      ["passingAttempts"],
    );
  }
  if (count(passingAttempts, 20) && count(rushingYards) && passingAttempts > rushingYards) {
    add(
      "passing",
      "one-yard",
      "comparison",
      `The ${us} ${have} ${passingAttempts} pass attempts and ${rushingYards} rushing yards${soFar}. A fan inching forward one yard per throw would be ahead of the run game.`,
      `${passingAttempts} throws × 1 yard puts the fan ${yards(passingAttempts - rushingYards)} ahead.`,
      ["passingAttempts", "rushingYards"],
    );
  }
  if (!live && count(passingAttempts, 30) && m.passingTouchdowns === 0) {
    add(
      "passing",
      "couch-qb",
      "comparison",
      `You tied the ${us} in touchdown passes. They needed ${passingAttempts} attempts to get to zero.`,
      `The ${us} threw 0 touchdowns on ${passingAttempts} attempts. We’re assuming you watched from the couch.`,
      ["passingAttempts", "passingTouchdowns"],
    );
  }
  if (
    !live &&
    netPassingYards !== null &&
    Number.isSafeInteger(netPassingYards) &&
    netPassingYards < 0
  ) {
    add(
      "passing",
      "parked",
      "surprise",
      `A parked car beat the ${us} in net passing yards, 0 to ${netPassingYards}.`,
      `Net passing yards include yards lost on sacks. The car stayed put and won by ${yards(-netPassingYards)}.`,
      ["netPassingYards"],
    );
  }
  if (
    count(completions, 10) &&
    completions === opp.completions &&
    count(netPassingYards) &&
    count(opp.netPassingYards) &&
    netPassingYards - opp.netPassingYards >= 50
  ) {
    add(
      "passing",
      "same-order",
      "surprise",
      `Both teams ${have} ${completions} completions${soFar}. The ${us} got ${netPassingYards} net passing yards. The ${them} got ${opp.netPassingYards}. Same order, wildly different portion sizes.`,
      `${netPassingYards} − ${opp.netPassingYards} = ${yards(netPassingYards - opp.netPassingYards)} apart after sacks.`,
      ["completions", "netPassingYards"],
      ["completions", "netPassingYards"],
    );
  }
}

function rushing({ us, them, m, opp, have, soFar, add }: Perspective) {
  const { rushingYards, rushingAttempts, passingAttempts } = m;
  if (count(rushingYards, 100) && count(opp.totalYards) && rushingYards > opp.totalYards) {
    add(
      "rushing",
      "delete-pass",
      "surprise",
      `Hide the passing column. The ${us} ${have} ${rushingYards} rushing yards${soFar}. Now give the column back to the ${them}. Still just ${opp.totalYards} total yards.`,
      `${rushingYards} − ${opp.totalYards} = ${yards(rushingYards - opp.totalYards)} more on the ground alone.`,
      ["rushingYards"],
      ["totalYards"],
    );
  }
  if (count(rushingAttempts, 20) && count(passingAttempts, 10)) {
    const difference = rushingAttempts - passingAttempts;
    if (difference === 0) {
      add(
        "rushing",
        "perfect-balance",
        "surprise",
        `The ${us} ${have} ${rushingAttempts} runs and ${passingAttempts} pass attempts${soFar}. The offensive coordinator may just be flipping the play sheet over after every snap.`,
        `${rushingAttempts} rushing attempts = ${passingAttempts} pass attempts. Sacks are in neither count.`,
        ["rushingAttempts", "passingAttempts"],
      );
    } else if (difference >= passingAttempts) {
      add(
        "rushing",
        "run-again",
        "comparison",
        `The ${us} ${have} ${rushingAttempts} runs to ${passingAttempts} pass attempts${soFar}. You could cross out every other run and the run column would still be at least as long.`,
        `Keep the odd-numbered runs and you get ${Math.ceil(rushingAttempts / 2)}. Compare that with ${passingAttempts} pass attempts.`,
        ["rushingAttempts", "passingAttempts"],
      );
    }
  }
  if (count(rushingAttempts, 15) && count(rushingYards) && rushingYards >= 5 * rushingAttempts) {
    if (rushingYards >= 6 * rushingAttempts) {
      add(
        "rushing",
        "yard-tax",
        "comparison",
        `Tax the ${us} one yard on every run${soFar}. They’d still average ${decimal((rushingYards - rushingAttempts) / rushingAttempts)} yards a carry. The government gets ${yards(rushingAttempts)}.`,
        `(${rushingYards} rushing yards − ${rushingAttempts} yards in taxes) ÷ ${rushingAttempts} carries, rounded to a tenth.`,
        ["rushingYards", "rushingAttempts"],
      );
    } else {
      add(
        "rushing",
        "skip-third",
        "comparison",
        `Two average ${us} runs cover ${decimal((2 * rushingYards) / rushingAttempts)} yards${soFar}. On paper, third down could’ve been an email.`,
        `2 × ${rushingYards} rushing yards ÷ ${rushingAttempts} runs. That’s enough for a first down from first and 10, on average.`,
        ["rushingYards", "rushingAttempts"],
      );
    }
  }
  if (count(rushingAttempts, 15) && count(rushingYards) && rushingYards <= 3 * rushingAttempts) {
    add(
      "rushing",
      "fourth-down",
      "comparison",
      `Three average ${us} runs from first and 10 buy you fourth and ${decimal((10 * rushingAttempts - 3 * rushingYards) / rushingAttempts)}${soFar}. The “and a cloud of dust” part is going great.`,
      `10 − (3 × ${rushingYards} rushing yards ÷ ${rushingAttempts} runs), rounded to a tenth of a yard.`,
      ["rushingYards", "rushingAttempts"],
    );
  }
}

function combinedTotals({ us, them, m, opp, have, soFar, live, add }: Perspective) {
  const { penalties, penaltyYards, punts, completions, totalYards } = m;
  if (count(penalties, 1) && count(opp.penalties, 1) && penalties + opp.penalties >= 12) {
    const spares = penalties + opp.penalties - 12;
    add(
      "penalties",
      "jury-duty",
      "conversion",
      `One juror per penalty and this game ${live ? "has" : "had"} enough for a jury of 12${spares ? ` plus ${spares} ${spares === 1 ? "alternate" : "alternates"}` : ""}${soFar}. The defendant pleads “everybody holds.”`,
      `${penalties} + ${opp.penalties} = ${penalties + opp.penalties} penalties. Set aside 12 and ${spares} remain.`,
      ["penalties"],
      ["penalties"],
    );
  }
  if (count(penaltyYards, 1) && count(opp.penaltyYards, 1)) {
    const total = penaltyYards + opp.penaltyYards;
    if (total >= 100) {
      const fields = Math.floor(total / 100);
      const extra = total % 100;
      add(
        "penalties",
        "flag-march",
        "conversion",
        `Put both teams’ ${number(total)} penalty yards${soFar} end to end. The officials could walk the ball from goal line to goal line ${fields === 1 ? "once" : `${fields} times`}${extra ? ` and still have ${yards(extra)} to explain` : ". Exactly. Please reset the game clock"}.`,
        `${penaltyYards} + ${opp.penaltyYards} = ${number(total)} yards. It’s 100 yards between goal lines.`,
        ["penaltyYards"],
        ["penaltyYards"],
      );
    }
  }
  if (count(punts, 1) && count(opp.punts, 1) && punts + opp.punts >= 10) {
    const total = punts + opp.punts;
    add(
      "punts",
      "tennis",
      "comparison",
      `The ${us} and ${them} ${have} ${total} punts between them${soFar}. At what point do we put up a net and call this tennis?`,
      `${punts} + ${opp.punts} = ${total} punts. No claim that they were consecutive.`,
      ["punts"],
      ["punts"],
    );
  }
  if (count(completions, 1) && count(opp.completions, 1) && completions + opp.completions >= 52) {
    const extra = completions + opp.completions - 52;
    add(
      "passing",
      "full-deck",
      "conversion",
      `Deal a card for every completed pass${soFar}. At ${52 + extra} catches, ${extra ? `you’re ${extra} ${extra === 1 ? "card" : "cards"} into a second deck` : "that’s the whole deck"}. The jokers are calling for pass interference.`,
      `${completions} + ${opp.completions} = ${52 + extra} completed passes. A deck has 52 cards without jokers.`,
      ["completions"],
      ["completions"],
    );
  }
  if (count(totalYards, 1) && count(opp.totalYards, 1) && totalYards + opp.totalYards >= 880) {
    const extra = totalYards + opp.totalYards - 880;
    add(
      "distance",
      "half-mile",
      "comparison",
      `These offenses ${have} half a mile of yardage${soFar}${extra ? `, plus ${yards(extra)}` : " exactly"}. At this point the chains need an oil change.`,
      `${totalYards} + ${opp.totalYards} = ${number(totalYards + opp.totalYards)} yards. Half a mile is 880 yards.`,
      ["totalYards"],
      ["totalYards"],
    );
  }
}

export function boxScoreFacts(context: GameContext): BoxScoreFact[] {
  if (context.status === "pre") return [];
  const candidates: Candidate[] = [];
  for (const i of [0, 1]) {
    const side = perspective(context, i, candidates);
    scoreboard(side);
    penaltyBox(side);
    punting(side);
    defense(side);
    passing(side);
    rushing(side);
    if (i === 0) combinedTotals(side);
  }

  const priority = { surprise: 0, comparison: 1, conversion: 2 };
  candidates.sort((a, b) => priority[a.priority] - priority[b.priority] || a.rank - b.rank);
  const topics = new Set<Topic>();
  const seen = new Set<string>();
  const result: BoxScoreFact[] = [];
  for (const { topic, fact } of candidates) {
    const keys = fact.inputs.map(({ team, metric }) => `${team}:${metric}`);
    if (topics.has(topic) || keys.some((key) => seen.has(key))) continue;
    topics.add(topic);
    keys.forEach((key) => seen.add(key));
    result.push(fact);
  }
  return result;
}
