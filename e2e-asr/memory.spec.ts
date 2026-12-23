import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { openPlayer } from "../e2e/helpers";
import { watchWorkerHeap } from "./worker-heap";

// iPhone hotfix: peak memory of the page + its speech worker in each step of a real session
// (real model and runtime, fake mic playing a speech file). Not iOS Safari: desktop Chromium on
// Linux, where the page and its dedicated worker share one renderer process. The numbers compare
// versions of the app; they are not an iPhone's budget.
const wav = process.env.ASR_SPEECH_WAV ?? "";
const srt = process.env.ASR_SPEECH_SRT ?? "";
const SESSION_MS = Number(process.env.ASR_SESSION_MS ?? "300000");
const OPEN_WAIT_MS = Number(process.env.ASR_OPEN_WAIT_MS ?? "30000");
/** `moonshine` (default for English films since ADR-0007) or `whisper` (installed first). */
const MODEL = process.env.ASR_MODEL === "whisper" ? "whisper" : "moonshine";

test.skip(!existsSync(wav) || !existsSync(srt), "set ASR_SPEECH_WAV and ASR_SPEECH_SRT");
test.use({
  permissions: ["microphone", "clipboard-read", "clipboard-write"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${wav}`,
      // e.g. "--no-wasm-tier-up": tells V8's WebAssembly compilation memory apart.
      ...(process.env.ASR_JS_FLAGS ? [`--js-flags=${process.env.ASR_JS_FLAGS}`] : []),
    ],
  },
});

const MB = 1024 * 1024;

/** Chromium renderer processes (the page and its dedicated worker share one). */
function renderers(): number[] {
  const pids: number[] = [];
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const cmd = readFileSync(`/proc/${entry}/cmdline`, "utf8");
      if (cmd.includes("--type=renderer")) {
        pids.push(Number(entry));
      }
    } catch {
      // process ended
    }
  }
  return pids;
}

type Field = "VmRSS" | "VmHWM" | "RssAnon" | "RssFile" | "RssShmem";
function statusKb(pid: number, field: Field): number {
  try {
    const line = readFileSync(`/proc/${pid}/status`, "utf8")
      .split("\n")
      .find((l) => l.startsWith(`${field}:`));
    return Number(/(\d+)/.exec(line ?? "")?.[1] ?? "0") * 1024;
  } catch {
    return 0;
  }
}

/** Sums renderer RSS every 50 ms and keeps the peak of the current step. */
function sampler() {
  const steps: { step: string; atPeak: string; peakMb: number; endMb: number; hwmMb: number }[] =
    [];
  let peak = 0;
  let now = 0;
  /** At the peak: each renderer's anonymous / file / shared-memory MB. */
  let atPeak = "";
  const tick = () => {
    const pids = renderers();
    now = pids.reduce((sum, pid) => sum + statusKb(pid, "VmRSS"), 0);
    if (now > peak) {
      const mb = (pid: number, f: Field) => Math.round(statusKb(pid, f) / MB);
      atPeak = pids
        .map((p) => `${p}:${mb(p, "RssAnon")}/${mb(p, "RssFile")}/${mb(p, "RssShmem")}`)
        .join(" ");
    }
    peak = Math.max(peak, now);
  };
  const timer = setInterval(tick, 50);
  const marks: string[] = [];
  return {
    /** A stage the app logged (`MEMSTAGE <name>` on the console, local debugging builds only). */
    mark(stage: string) {
      tick();
      marks.push(`${stage} now ${Math.round(now / MB)} peak ${Math.round(peak / MB)}`);
    },
    marks: () => marks,
    end(step: string) {
      tick();
      const hwm = renderers().reduce((max, pid) => Math.max(max, statusKb(pid, "VmHWM")), 0);
      steps.push({
        step,
        atPeak,
        peakMb: Math.round(peak / MB),
        endMb: Math.round(now / MB),
        hwmMb: Math.round(hwm / MB),
      });
      peak = now;
    },
    stop() {
      clearInterval(timer);
      return steps;
    },
  };
}

async function report(page: Page): Promise<string> {
  await page.locator(".sync-diagnostics").getByRole("button", { name: "Copy report" }).click();
  return page.evaluate(() => navigator.clipboard.readText());
}

/** Transcribed windows listed in the report (one "win" row each). */
const windowsDone = (text: string) => (text.match(/ win \d/g) ?? []).length;

test("peak memory: open the player, first load, a session, stop", async ({ page, browser }) => {
  test.setTimeout(SESSION_MS + 600_000);
  await page.addInitScript(() =>
    localStorage.setItem("lumiglot.mic", '{"noticeAccepted":true,"batterySaver":false}'),
  );
  // Whisper is what a Spanish film offers; an English film then uses the installed Whisper.
  await openPlayer(page, {
    srt: readFileSync(srt, "utf8"),
    lang: MODEL === "whisper" ? "es" : "en",
  });
  const download = page.getByRole("button", { name: /Download speech model/ });
  const ready = page.getByText("Speech model ready on this device");
  await download.click();
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(ready).toBeVisible({ timeout: 180_000 });
  const modelLine = MODEL === "whisper" ? "Model: Whisper tiny" : "Model: Moonshine tiny";

  await page.goto("about:blank"); // a fresh page, as when the phone opens the app again
  const memory = sampler();
  const worker =
    browser.browserType().name() === "chromium" ? await watchWorkerHeap(browser) : null;
  const heaps: Record<string, { usedMb: number; buffersMb: number }> = {};
  const end = (step: string) => {
    memory.end(step);
    if (worker) heaps[step] = worker.take();
  };
  page.on("console", (message) => {
    const text = message.text();
    if (text.startsWith("MEMSTAGE ")) memory.mark(text.slice(9));
  });
  await page.waitForTimeout(2_000);
  end("blank page");
  await openPlayer(page, { srt: readFileSync(srt, "utf8") });
  await expect(ready).toBeVisible();
  await expect(page.getByText(modelLine)).toBeVisible();
  await page.waitForTimeout(OPEN_WAIT_MS); // the old warm-up and the idle WebGPU probe
  end("open player (idle)");

  await page.getByText("Sync diagnostics").click();
  const started = Date.now();
  await page.getByRole("button", { name: "Start listening" }).click();
  await expect
    .poll(async () => windowsDone(await report(page)), { timeout: 240_000, intervals: [2_000] })
    .toBeGreaterThanOrEqual(1);
  end("first load + first window");
  await page.waitForTimeout(Math.max(0, SESSION_MS - (Date.now() - started)));
  const text = await report(page);
  end(`session (${Math.round(SESSION_MS / 60_000)} min)`);
  await page.getByRole("button", { name: "Stop listening" }).click();
  await page.waitForTimeout(15_000);
  end("stop + 15 s");
  const steps = memory.stop();
  await worker?.stop();
  const facts = text.split("\n").filter((l) => /^\s*(asr[.:]|session\.)|lock via/.test(l));
  console.log(`WORKER HEAP PEAKS ${JSON.stringify(heaps)}`);
  console.log(`MODEL ${MODEL}`);
  console.log(`MEMORY ${JSON.stringify(steps)} windows ${windowsDone(text)}\n${facts.join("\n")}`);
  if (memory.marks().length > 0) console.log(`STAGES\n${memory.marks().join("\n")}`);
});
