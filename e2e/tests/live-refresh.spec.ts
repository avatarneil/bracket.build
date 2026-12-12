import { expect, test } from "../fixtures/test-fixtures";
import {
  mockGameBoxscore,
  mockPreseasonSchedule,
  mockInProgressGame,
  mockNoGames,
} from "../fixtures/mock-data";

test("refreshes live schedule and selected stats every ten seconds", async ({
  page,
  seedUser: _seedUser,
  mockEspnApi: _mockEspnApi,
}) => {
  await page.clock.install();
  await page.setViewportSize({ width: 1440, height: 900 });
  let scheduleRequests = 0;
  let statsRequests = 0;
  let homeScore = 14;
  const game = mockPreseasonSchedule.games[0];
  await page.route("**/api/schedule**", (route) => {
    scheduleRequests++;
    return route.fulfill({ json: mockPreseasonSchedule });
  });
  await page.route("**/api/game-stats/**", (route) => {
    statsRequests++;
    return route.fulfill({
      json: {
        ...mockGameBoxscore,
        eventId: game.id,
        isInProgress: true,
        isComplete: false,
        homeTeamId: game.homeTeam.id,
        awayTeamId: game.awayTeam.id,
        homeScore,
        awayScore: 9,
      },
    });
  });
  await page.goto("/");
  await page.getByTestId(`live-dashboard-game-${game.id}`).click();
  const panel = page.getByTestId("game-stats-panel");
  await expect(panel.locator("span").filter({ hasText: /^14$/ })).toBeVisible();
  const initialScheduleRequests = scheduleRequests;
  const initialStatsRequests = statsRequests;
  homeScore = 17;
  await page.clock.fastForward(10_000);
  await expect.poll(() => scheduleRequests).toBeGreaterThan(initialScheduleRequests);
  await expect.poll(() => statsRequests).toBeGreaterThan(initialStatsRequests);
  await expect(panel.locator("span").filter({ hasText: /^17$/ })).toBeVisible();
});

test("detects kickoff without reloading a schedule with no live games", async ({
  page,
  seedUser: _seedUser,
  mockEspnApi: _mockEspnApi,
}) => {
  await page.clock.install();
  await page.setViewportSize({ width: 1440, height: 900 });
  let started = false;
  await page.route("**/api/schedule**", (route) =>
    route.fulfill({
      json: {
        ...mockPreseasonSchedule,
        games: [{ ...mockPreseasonSchedule.games[0], isInProgress: started }],
      },
    }),
  );
  await page.goto("/");
  await expect(page.getByText("No games are live", { exact: true })).toBeVisible();
  started = true;
  await page.clock.fastForward(60_000);
  await expect(page.getByTestId("live-game-count")).toHaveText("1");
});

test("failed refresh keeps the score and field, and a retry can reach final", async ({
  page,
  seedUser: _seedUser,
  mockEspnApi: _mockEspnApi,
}) => {
  const game = mockPreseasonSchedule.games[0];
  let state = "live";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/schedule**", (route) => route.fulfill({ json: mockPreseasonSchedule }));
  await page.route("**/api/game-stats/**", (route) =>
    state === "offline"
      ? route.fulfill({ status: 503 })
      : route.fulfill({
          json: {
            ...mockGameBoxscore,
            eventId: game.id,
            homeTeamId: "TEN",
            awayTeamId: "SEA",
            homeScore: state === "live" ? 13 : 20,
            isInProgress: state === "live",
            isComplete: state === "final",
            fieldPosition: { possessionTeamId: "TEN", down: 1, distance: 2, yardsToEndzone: 2 },
          },
        }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "1 live", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const refresh = dialog.getByRole("button", { name: "Refresh" });
  await expect(dialog.getByText("Total Yards")).toBeVisible();
  await expect(
    dialog.getByRole("img", { name: /Titans moving right, 1st & Goal at SEA 2/ }),
  ).toBeVisible();
  state = "offline";
  await refresh.click();
  await expect(dialog.getByText(/Update failed/)).toBeVisible();
  await expect(dialog.getByText("13", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Total Yards")).toBeVisible();
  state = "final";
  await refresh.click();
  await expect(dialog.getByText("FINAL", { exact: true })).toBeVisible();
  await expect(dialog.getByText(/Update failed/)).toHaveCount(0);
  await expect(refresh).toHaveCount(0);
  await expect(dialog.getByTestId("live-field-position")).toHaveCount(0);
});

test("switches live games on mobile with Plays open and follows the newest drive", async ({
  page,
  seedUser: _seedUser,
  mockEspnApi: _mockEspnApi,
}) => {
  const first = mockPreseasonSchedule.games[0];
  const second = { ...first, id: "401873298", homeTeam: first.awayTeam, awayTeam: first.homeTeam };
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route("**/api/schedule**", (route) =>
    route.fulfill({ json: { ...mockPreseasonSchedule, games: [first, second] } }),
  );
  await page.route("**/api/game-stats/**", (route) => {
    const game = route.request().url().endsWith(second.id) ? second : first;
    const team = game.homeTeam;
    return route.fulfill({
      json: {
        ...mockGameBoxscore,
        eventId: game.id,
        homeTeamId: team.id,
        awayTeamId: game.awayTeam.id,
        isComplete: false,
        isInProgress: true,
        drives: [
          {
            ...mockGameBoxscore.drives[0],
            teamAbbr: team.id,
            isCurrent: true,
            result: "",
            plays: [
              {
                id: "1",
                text: team.name + " rush for five yards",
                quarter: 3,
                clock: "8:20",
                down: 1,
                distance: 10,
              },
            ],
          },
        ],
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "2 live", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Plays" }).click();
  const drive = dialog.getByRole("button", { name: /Current drive/ });
  await expect(drive).toHaveAttribute("aria-expanded", "true");
  await expect(dialog.getByText("Titans rush for five yards")).toBeVisible();
  await drive.click();
  await expect(drive).toHaveAttribute("aria-expanded", "false");
  await dialog.getByRole("button", { name: "Next game" }).click();
  await expect(dialog.getByText("Seahawks rush for five yards")).toBeVisible();
  await expect(page).toHaveURL(/game=schedule-401873298&tab=plays/);
  await dialog.getByRole("tab", { name: "Momentum" }).click();
  await expect(dialog.getByText("25% → 38%")).toBeVisible();
  await expect(dialog.locator(".recharts-area-area")).toBeVisible();
});

test("a playoff kickoff appears even when no picks populate the divisional round", async ({
  page,
  seedUser: _seedUser,
  mockEspnApi: _mockEspnApi,
}) => {
  await page.clock.install();
  let live = false;
  const result = { ...mockNoGames, afc: { ...mockNoGames.afc, divisional: [mockInProgressGame] } };
  await page.route("**/api/standings", (route) =>
    route.fulfill({ json: live ? result : mockNoGames }),
  );
  await page.route("**/api/standings/stream", (route) =>
    route.fulfill({
      contentType: "text/event-stream",
      body: `data: ${JSON.stringify(result)}\n\n`,
    }),
  );
  await page.route("**/api/game-stats/1", (route) =>
    route.fulfill({
      json: { ...mockGameBoxscore, ...mockInProgressGame, eventId: "1" },
    }),
  );
  await page.goto("/");
  await page.getByTestId("view-toggle").click();
  await expect(page.getByText("No playoff games yet")).toBeVisible();
  live = true;
  await page.clock.fastForward(60_000);
  const card = page.getByTestId("live-game-card-afc-divisional-1");
  await expect(card).toContainText("Denver Broncos");
  await expect(card).toContainText("Pittsburgh Steelers");
  await expect(card).toContainText("Red zone");
  await card.click();
  await expect(page.getByRole("dialog")).toHaveAccessibleName(
    "Steelers at Broncos live game details",
  );
  await expect(page.getByRole("dialog").getByText("Total Yards")).toBeVisible();
  await expect(page).toHaveURL(/game=afc-divisional-1/);
});
