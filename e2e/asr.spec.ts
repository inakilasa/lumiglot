import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { openSheet } from "./nav";

// M5-T6b: optional speech model. The e2e build uses a fake model (VITE_FAKE_ASR): the real
// download, hashing and runtime are covered by unit tests and a manual run under the real CSP.
test.use({
  permissions: ["microphone", "clipboard-read", "clipboard-write"],
  launchOptions: {
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  },
});

const prefs = '{"noticeAccepted":true,"batterySaver":false}';

test("shows the pick with its reason before any download, one tap, progress, reuse, delete", async ({
  page,
}) => {
  await page.addInitScript((value) => localStorage.setItem("lumiglot.mic", value), prefs);
  await openPlayer(page);
  await openSheet(page, "Sync"); // the listening tools live in «Sync»

  const offer = page.locator(".asr-offer");
  await expect(offer).toContainText("Recommended for this film on this device:");
  await expect(offer).toContainText("Moonshine tiny");
  await expect(offer).toContainText("Download: 69 MB. Use Wi-Fi if you can.");
  await expect(offer).toContainText("Memory: should fit.");
  await expect(offer).toContainText("Speed: should keep up easily.");
  await expect(offer).toContainText(
    "Why: it is the fastest and most accurate model for English films.",
  );
  await expect(offer).toContainText("This is an estimate, not a guarantee.");
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => localStorage.getItem("lumiglot.fake-asr-moonshine"))).toBeNull();

  await openSheet(page, "Sync");
  const download = page.getByRole("button", { name: /Download speech model/ });
  await expect(download).toContainText("69 MB");
  await download.click();
  await expect(
    page.getByRole("progressbar", { name: "Downloading the speech model" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel download" }).click();
  await expect(download).toBeVisible();

  await download.click();
  await openSheet(page, "Sync");
  await expect(page.getByText("Speech model ready on this device")).toBeVisible();
  await expect(page.getByText("In use: Moonshine tiny.")).toBeVisible();

  // Reuse after a reload: nothing is downloaded again (the fake model lives on this device).
  await page.reload();
  await openPlayer(page);
  await openSheet(page, "Sync");
  await expect(page.getByText("Speech model ready on this device")).toBeVisible();

  await page.getByRole("button", { name: "Delete speech model" }).click();
  await openSheet(page, "Sync");
  await expect(page.getByRole("button", { name: /Download speech model/ })).toBeVisible();
});

test("listening uses the model when present and frees it on stop", async ({ page }) => {
  await page.addInitScript((value) => {
    localStorage.setItem("lumiglot.mic", value);
    localStorage.setItem("lumiglot.fake-asr", "1");
  }, prefs);
  await openPlayer(page);
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Listening" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("fake-asr-created"))).toBe("1");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Stop listening" }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("fake-asr-disposed")))
    .toBe("1");
});

test("without the model, or when it cannot start, listening still works (envelope only)", async ({
  page,
}) => {
  await page.addInitScript((value) => localStorage.setItem("lumiglot.mic", value), prefs);
  await openPlayer(page);
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Listening" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("fake-asr-created"))).toBeNull();
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Stop listening" }).click();

  await page.evaluate(() => {
    localStorage.setItem("lumiglot.fake-asr", "1");
    localStorage.setItem("lumiglot.fake-asr-broken", "1");
  });
  await page.reload();
  await openPlayer(page);
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "speech model could not start" }),
  ).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Listening" })).toBeVisible();
});

test("opening the player with a downloaded model loads nothing until Start", async ({ page }) => {
  // iPhone hotfix: the model (66 MB) used to load as soon as the player opened.
  await page.addInitScript((value) => {
    localStorage.setItem("lumiglot.mic", value);
    localStorage.setItem("lumiglot.fake-asr", "1");
    const spawned = { count: 0 };
    Object.assign(window, { __workers: spawned });
    const Native = window.Worker;
    window.Worker = class extends Native {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        spawned.count += 1;
      }
    };
  }, prefs);
  await openPlayer(page);
  await openSheet(page, "Sync");
  await expect(page.getByText("Speech model ready on this device")).toBeVisible();
  await page.waitForTimeout(1_500);
  const loaded = await page.evaluate(() => ({
    warmed: sessionStorage.getItem("fake-asr-warmed"),
    created: sessionStorage.getItem("fake-asr-created"),
    workers: (window as unknown as { __workers: { count: number } }).__workers.count,
    mark: localStorage.getItem("lumiglot.asr-active"),
  }));
  expect(loaded).toEqual({ warmed: null, created: null, workers: 0, mark: null });
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("fake-asr-created")))
    .toBe("1");
  expect(await page.evaluate(() => localStorage.getItem("lumiglot.asr-active"))).toBe(
    '{"m":"whisper-tiny-fp32enc-q8dec","s":"session"}',
  );
  // A normal reload while listening is a clean end: no crash note afterwards.
  await page.reload();
  await openPlayer(page);
  await openSheet(page, "Sync");
  await expect(page.getByText("Speech model ready on this device")).toBeVisible();
  await expect(page.getByText(/no longer picks it/)).toHaveCount(0);
});

test("after a page died with Whisper in memory (old mark): not picked by itself, try again or delete", async ({
  page,
}) => {
  await page.addInitScript((value) => {
    localStorage.setItem("lumiglot.mic", value);
    if (!sessionStorage.getItem("crash-seeded")) {
      localStorage.setItem("lumiglot.fake-asr", "1");
      localStorage.setItem("lumiglot.asr-active", "session"); // left by a page iOS killed (pre-T10)
      sessionStorage.setItem("crash-seeded", "1");
    }
  }, prefs);
  await openPlayer(page);
  await openSheet(page, "Sync"); // the listening tools live in «Sync»
  const note = page.getByRole("alert").filter({ hasText: "no longer picks it by itself" });
  await expect(note).toContainText("Whisper tiny");
  await expect(page.locator(".asr-offer")).toContainText("Moonshine tiny"); // the other one fits
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Listening" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("fake-asr-created"))).toBeNull();
  // The report says where the previous page stopped (stage and model, nothing personal).
  await openSheet(page, "Sync");
  await page.getByText("Sync diagnostics").click();
  await page.locator(".sync-diagnostics").getByRole("button", { name: "Copy report" }).click();
  const report = await page.evaluate(() => navigator.clipboard.readText());
  expect(report).toContain("asr.previousCrash: session (whisper-tiny");
  expect(report).toContain("asr.fit.choice: moonshine-tiny");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Stop listening" }).click();

  // Still there on the next visit: one crash must not become a crash on every other visit.
  await page.reload();
  await openPlayer(page);
  await openSheet(page, "Sync"); // the listening tools live in «Sync»
  await expect(note).toBeVisible();
  await page.getByRole("button", { name: "Try the speech model again" }).click();
  await expect(note).toHaveCount(0);
  await expect(page.locator(".asr-model")).toContainText("In use: Whisper tiny");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Let the phone listen" }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("fake-asr-created")))
    .toBe("1");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: "Stop listening" }).click();

  await page.evaluate(() => localStorage.setItem("lumiglot.asr-active", "load"));
  await page.reload();
  await openPlayer(page);
  await openSheet(page, "Sync"); // the listening tools live in «Sync»
  await expect(note).toBeVisible(); // a crash after "try again" wins over the user's choice
  await note.getByRole("button", { name: "Delete speech model" }).click();
  await expect(note).toHaveCount(0);
  await openSheet(page, "Sync");
  await expect(page.getByRole("button", { name: /Download speech model/ })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("lumiglot.asr-active"))).toBeNull();
});

test("WebGPU runtime: offered on a device with the CPU-only one, never automatic", async ({
  page,
}) => {
  await page.addInitScript((value) => {
    localStorage.setItem("lumiglot.mic", value);
    localStorage.setItem("lumiglot.fake-asr", "1");
    if (!sessionStorage.getItem("gpu-seeded")) {
      localStorage.setItem("lumiglot.fake-asr-gpu", "offer");
      localStorage.setItem("lumiglot.fake-asr-gpu-broken", "1");
      sessionStorage.setItem("gpu-seeded", "1");
    }
  }, prefs);
  await openPlayer(page);
  await openSheet(page, "Sync");
  const offer = page.getByRole("button", { name: "Try graphics acceleration (27 MB)" });
  await expect(offer).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("lumiglot.fake-asr-gpu"))).toBe("offer");

  await offer.click(); // the download fails: nothing changes, the model keeps working
  await expect(page.getByRole("alert").filter({ hasText: "The download failed" })).toBeVisible();
  await openSheet(page, "Sync");
  await expect(page.getByText("Speech model ready on this device")).toBeVisible();

  await page.evaluate(() => localStorage.removeItem("lumiglot.fake-asr-gpu-broken"));
  await offer.click();
  await expect(page.getByText("Graphics acceleration installed")).toBeVisible();
  await page.reload();
  await openPlayer(page);
  await openSheet(page, "Sync");
  await expect(page.getByText("Speech model ready on this device")).toBeVisible();
  await expect(offer).toHaveCount(0);
});

test("the production CSP still blocks blob:/inline scripts and unknown hosts", async ({ page }) => {
  await page.goto("/");
  const csp = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute("content");
  expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval';");
  expect(csp).not.toContain("blob:");

  const violations = await page.evaluate(async () => {
    const seen: string[] = [];
    document.addEventListener("securitypolicyviolation", (e) =>
      seen.push(`${e.violatedDirective}|${e.blockedURI}`),
    );
    const blobUrl = URL.createObjectURL(
      new Blob(["window.__blobRan = true"], { type: "text/javascript" }),
    );
    const script = document.createElement("script");
    script.src = blobUrl;
    document.head.append(script);
    const inline = document.createElement("script");
    inline.textContent = "window.__inlineRan = true";
    document.head.append(inline);
    const hostBlocked = await fetch("https://models.example.invalid/model.onnx").then(
      () => false,
      () => true,
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    return {
      seen,
      hostBlocked,
      ran: Boolean(
        (window as unknown as Record<string, unknown>).__blobRan ||
          (window as unknown as Record<string, unknown>).__inlineRan,
      ),
    };
  });
  expect(violations.ran).toBe(false);
  expect(violations.hostBlocked).toBe(true);
  expect(violations.seen.some((v) => v.startsWith("script-src"))).toBe(true);
  expect(violations.seen.some((v) => v.startsWith("connect-src"))).toBe(true);
});
