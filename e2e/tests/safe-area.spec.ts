import { expect, test } from "../fixtures/test-fixtures";
import { mockPreseasonSchedule } from "../fixtures/mock-data";

// iPhone PWA insets. iOS also blurs about 20px of content below the status bar.
const INSETS = { top: 62, bottom: 34 };
const STATUS_BAR_BLUR = 20;

test("keeps dialogs clear of the iOS PWA status bar and home indicator", async ({
  page,
  browserName,
  seedUser: _seedUser,
  mockEspnApi: _mockEspnApi,
}) => {
  test.skip(browserName !== "chromium", "Only Chromium can emulate safe-area insets");
  const viewport = { width: 402, height: 874 };
  await page.setViewportSize(viewport);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: INSETS });
  await page.route("**/api/schedule**", (route) => route.fulfill({ json: mockPreseasonSchedule }));
  await page.goto("/");
  await page
    .getByRole("button", { name: "View live updates for Seattle Seahawks at Tennessee Titans" })
    .click();

  const dialog = page.getByTestId("game-stats-dialog");
  await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();
  // Measure the settled dialog, after its entrance scale animation.
  await dialog.evaluate((element) =>
    Promise.all(element.getAnimations().map((animation) => animation.finished)),
  );
  const box = await dialog.boundingBox();

  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(INSETS.top + STATUS_BAR_BLUR);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height - INSETS.bottom);
});
