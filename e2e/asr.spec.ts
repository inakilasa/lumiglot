import { expect, test } from "@playwright/test";
import { openPlayer } from "./helpers";

// M5-T6b: optional speech model. The e2e build uses a fake model (VITE_FAKE_ASR): the real
// download, hashing and runtime are covered by unit tests and a manual run under the real CSP.
test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  },
});

const prefs = '{"noticeAccepted":true,"batterySaver":false}';

test("asks before downloading, shows progress, reuse after reload, delete", async ({
  page,
  context,
}) => {
  await page.addInitScript((value) => localStorage.setItem("lumiglot.mic", value), prefs);
  await openPlayer(page);

  const download = page.getByRole("button", { name: /Download speech model/ });
  await expect(download).toContainText("80 MB");
  await download.click();
  await expect(page.getByText("Use Wi-Fi if you can")).toBeVisible();
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(download).toBeVisible();

  await download.click();
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(
    page.getByRole("progressbar", { name: "Downloading the speech model" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel download" }).click();
  await expect(download).toBeVisible();

  await download.click();
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(page.getByText("Speech model ready on this device")).toBeVisible();

  // Reuse after a reload: nothing is downloaded again (the fake model lives on this device).
  await page.reload();
  await openPlayer(page);
  await expect(page.getByText("Speech model ready on this device")).toBeVisible();

  await page.getByRole("button", { name: "Delete speech model" }).click();
  await expect(page.getByRole("button", { name: /Download speech model/ })).toBeVisible();
});

test("listening uses the model when present and frees it on stop", async ({ page }) => {
  await page.addInitScript((value) => {
    localStorage.setItem("lumiglot.mic", value);
    localStorage.setItem("lumiglot.fake-asr", "1");
  }, prefs);
  await openPlayer(page);
  // M7b-T7: the model warms up as soon as listening is on screen, before the mic is opened.
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("fake-asr-warmed"))).toBe("1");
  await page.getByRole("button", { name: "Start listening" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Listening" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("fake-asr-created"))).toBe("1");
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
  await page.getByRole("button", { name: "Start listening" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Listening" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("fake-asr-created"))).toBeNull();
  expect(await page.evaluate(() => sessionStorage.getItem("fake-asr-warmed"))).toBeNull();
  await page.getByRole("button", { name: "Stop listening" }).click();

  await page.evaluate(() => {
    localStorage.setItem("lumiglot.fake-asr", "1");
    localStorage.setItem("lumiglot.fake-asr-broken", "1");
  });
  await page.reload();
  await openPlayer(page);
  await page.getByRole("button", { name: "Start listening" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "speech model could not start" }),
  ).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Listening" })).toBeVisible();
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
  const offer = page.getByRole("button", { name: "Try graphics acceleration (27 MB)" });
  await expect(offer).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("lumiglot.fake-asr-gpu"))).toBe("offer");

  await offer.click(); // the download fails: nothing changes, the model keeps working
  await expect(page.getByRole("alert").filter({ hasText: "The download failed" })).toBeVisible();
  await expect(page.getByText("Speech model ready on this device")).toBeVisible();

  await page.evaluate(() => localStorage.removeItem("lumiglot.fake-asr-gpu-broken"));
  await offer.click();
  await expect(page.getByText("Graphics acceleration installed")).toBeVisible();
  await page.reload();
  await openPlayer(page);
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
