import type { Page } from "@playwright/test";
import { expectFits, newSteer, toWatch } from "./auto-subtitles";
import { expect, test } from "./fixtures";
import { type MockJellyfin, startMockJellyfin } from "./jellyfin-mock";
import { closeSheet, go, openSheet } from "./nav";

// M8b-T2 (ADR-0017): connect with Quick Connect through the sandboxed bridge, follow a session's
// time, pause it from the phone, disconnect. Against a mock server on this machine only.
test.use({ viewport: { width: 320, height: 700 } });

let mock: MockJellyfin;
test.beforeEach(async () => {
  mock = await startMockJellyfin();
});
test.afterEach(async () => {
  await mock.close();
});

async function connect(page: Page) {
  await go(page, "Settings");
  await expect(page.getByText(/only works with an https address/)).toBeVisible();
  await page.getByLabel("Your Jellyfin server address").fill("http://192.168.1.20:8096");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("must start with https://");
  await page.getByLabel("Your Jellyfin server address").fill(mock.url);
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText("Is this your server?")).toBeVisible();
  await expect(page.getByText("Casa", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Yes, connect" }).click();
  await expect(page.getByText("123456")).toBeVisible();
  mock.state.approved = true;
  await expect(page.getByText(/Connected to/)).toBeVisible({ timeout: 10_000 });
}

test("connects with Quick Connect, follows the TV's time, pauses it and disconnects", async ({
  page,
}) => {
  await toWatch(page, newSteer());
  await connect(page);
  // The main page never talked to the server: only the sandboxed frame did.
  const token = await page.evaluate(() => JSON.stringify(localStorage));
  expect(token).not.toContain("mocktoken");

  await go(page, "Watch");
  await page.getByRole("button", { name: "See what is playing" }).click();
  await page.getByRole("button", { name: /Follow: The Matrix \(1999\)/ }).click();
  // The title from Jellyfin (TMDB 603) starts the subtitle search by itself.
  await expect(page.getByText(/Subtitles ready: \d+ lines/)).toBeVisible();
  await page.getByRole("button", { name: "Start watching" }).click();
  await expect(page.getByText("The time comes from Jellyfin · Salón")).toBeVisible();
  // The TV shows the subtitles in the mode of this phone, and is told only once.
  const told = () => mock.calls.filter((call) => call === "POST /Lumiglot/Screens/session1/View");
  await expect.poll(told).toHaveLength(1);
  await openSheet(page, "Sync");
  // The line to sync by hand follows the TV's time (it moves on while the sheet opens).
  await expect(page.locator("#sheet-sync blockquote")).toHaveText(/^Wake up \d+$/);
  // One source of film time: no microphone while following (in «Sync», only the manual way).
  await expect(page.getByRole("heading", { name: "By hand" })).toBeVisible();
  const listen = page.getByRole("heading", { name: "Automatic" });
  await expect(listen).toHaveCount(0);
  await closeSheet(page);
  for (const name of ["Pause", "Stop following Jellyfin"]) {
    await page.getByRole("button", { name, exact: true }).scrollIntoViewIfNeeded();
    await expectFits(page, [name]);
  }

  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(page.getByText(/Salón · paused/)).toBeVisible({ timeout: 6000 });
  expect(mock.calls).toContain("POST /Sessions/session1/Playing/Pause");
  expect(told()).toHaveLength(1);
  expect(mock.authHeaders.every((h) => h.startsWith('MediaBrowser Client="Lumiglot"'))).toBe(true);

  // A TV that ignores commands: said plainly, and the button is not offered as working.
  mock.state.obeys = false;
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByText(/Your TV has not confirmed the command/)).toBeVisible({
    timeout: 8000,
  });
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByText("Your TV does not accept this command. Use its remote.")).toBeVisible(
    {
      timeout: 8000,
    },
  );

  await go(page, "Settings");
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByText(/The session was ended on your server/)).toBeVisible();
  expect(mock.calls).toContain("POST /Sessions/Logout");
});
