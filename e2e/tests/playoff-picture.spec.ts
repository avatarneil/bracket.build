import AxeBuilder from "@axe-core/playwright";
import type { PictureTeam, PlayoffPicture } from "../../src/lib/playoff-picture/types";
import { mockPostseasonSchedule, mockRegularSchedule } from "../fixtures/mock-data";
import { expect, test } from "../fixtures/test-fixtures";

const base: PictureTeam = {
  id: "PIT",
  name: "Steelers",
  displayName: "Pittsburgh Steelers",
  logoUrl: "https://a.espncdn.com/i/teamlogos/nfl/500/scoreboard/pit.png",
  conference: "AFC",
  division: "North",
  rank: 6,
  record: "8–6–1",
  status: "alive",
  playoffOdds: 0.85,
  divisionOdds: 0.03,
  byeOdds: 0,
  next: { gameId: "1", winChance: 0.64, ifWin: 0.97, ifLose: 0.64, clinchesWithWin: false },
  records: [
    { record: "10–6–1", chance: 0.36, playoffOdds: 1 },
    { record: "8–8–1", chance: 0.17, playoffOdds: 0.34 },
  ],
  paths: [
    {
      steps: [
        { gameId: "1", winnerId: "PIT", loserId: "TEN" },
        { gameId: "2", winnerId: "NYG", loserId: "TEN" },
      ],
      chance: 0.43,
    },
  ],
  help: [],
};
const settled = { playoffOdds: 1, next: null, records: [], paths: [] };
const picture: PlayoffPicture = {
  seasonYear: 2026,
  simulations: 20_000,
  gamesLeft: 33,
  hasPaths: true,
  updatedAt: 1_798_400_000_000,
  games: {
    "1": { week: 17, date: "2027-01-03T18:00Z", homeId: "TEN", awayId: "PIT", isInProgress: false },
    "2": { week: 18, date: "2027-01-10T18:00Z", homeId: "NYG", awayId: "TEN", isInProgress: false },
  },
  teams: [
    { ...base, ...settled, id: "BUF", name: "Bills", rank: 1, status: "division" },
    base,
    { ...base, ...settled, id: "TEN", name: "Titans", rank: 15, status: "eliminated" },
    { ...base, id: "NYG", name: "Giants", conference: "NFC", division: "East", rank: 3 },
  ],
};

test.describe("Playoff picture", () => {
  test.beforeEach(async ({ page, seedUser: _seedUser, mockEspnApi: _mockEspnApi }) => {
    await page.route("**/api/playoff-picture", (route) => route.fulfill({ json: picture }));
    await page.unroute("**/api/schedule**");
    await page.route("**/api/schedule**", (route) => {
      const isPostseason = route.request().url().includes("phase=postseason");
      const schedule = isPostseason ? mockPostseasonSchedule : mockRegularSchedule;
      return route.fulfill({
        json: {
          ...schedule,
          seasonYear: 2026,
          currentSeasonYear: 2026,
          currentPhase: "regular",
          phaseAvailability: { preseason: true, regular: true, postseason: false },
        },
      });
    });
  });

  test("opens from the regular season and shows odds with a win and a loss", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "See the playoff picture" }).click();
    await expect(page).toHaveURL(/phase=postseason/);
    await expect(page.getByRole("heading", { name: "Playoff picture" })).toBeVisible();
    await expect(page).toHaveTitle(/NFL Playoff Picture 2026/);

    await expect(page.getByTestId("picture-team-PIT").getByRole("button")).toHaveAccessibleName(
      /Steelers.*Playoff odds 85%.*With a win 97%.*With a loss 64%/,
    );
    await expect(page.getByTestId("picture-team-BUF")).toContainText("Clinched division");
    await expect(page.getByTestId("picture-team-TEN")).toContainText("Eliminated");
    await expect(page.getByTestId("picture-team-TEN").getByRole("button")).toHaveCount(0);
  });

  test("expands a team’s paths and keeps them in the URL", async ({ page }) => {
    await page.goto("/?phase=postseason&season=2026");
    const team = page.getByTestId("picture-team-PIT");
    await team.getByRole("button").press("Enter");
    await expect(page).toHaveURL(/team=PIT/);
    await expect(team).toContainText("Steelers beat Titans");
    await expect(team).toContainText("Giants beat Titans");
    await expect(team).toContainText("43% chance");
    await expect(team.getByRole("table", { name: "By final record" })).toContainText("10–6–1");

    await page.reload();
    await expect(team.getByRole("button")).toHaveAttribute("aria-expanded", "true");
    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.filter(({ impact }) => ["serious", "critical"].includes(impact ?? "")),
    ).toEqual([]);
    await team.getByRole("button").click();
    await expect(page).not.toHaveURL(/team=/);
  });

  test("switches conferences on a phone without overflowing", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto("/?phase=postseason&season=2026");
    await expect(page.getByTestId("picture-AFC")).toBeVisible();
    await expect(page.getByTestId("picture-NFC")).toBeHidden();
    await page.getByRole("button", { name: "NFC", exact: true }).click();
    await expect(page).toHaveURL(/conf=NFC/);
    await expect(page.getByTestId("picture-NFC")).toBeVisible();
    await expect(page.getByTestId("picture-AFC")).toBeHidden();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
  });

  test("recovers when the odds fail to load", async ({ page }) => {
    await page.route("**/api/playoff-picture", (route) => route.fulfill({ status: 502, json: {} }));
    await page.goto("/?phase=postseason&season=2026");
    await expect(page.getByRole("heading", { name: "Playoff picture unavailable" })).toBeVisible();
    await page.unroute("**/api/playoff-picture");
    await page.route("**/api/playoff-picture", (route) => route.fulfill({ json: picture }));
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByTestId("picture-team-PIT")).toBeVisible();
  });
});
