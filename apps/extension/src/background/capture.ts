// Listening to a tab to find the subtitle offset (M8-T4, Chrome only; docs/adr/0013). Started only
// from the popup after the user's press; one capture at a time. The sound is opened and analysed in an
// offscreen document that also plays it back (tab capture mutes the tab otherwise); only speech
// activity values come out, and go to that tab's page script. Every way out closes the document.
import { browser } from "wxt/browser";
import {
  type CaptureReport,
  captureReportSchema,
  type LISTEN_PROBLEMS,
  type ListenStartReply,
  type ToPage,
  toPageSchema,
} from "../shared/audio-messages";
import { createSerial } from "../shared/serial";
import { readSite } from "../shared/settings";
import { siteOrigin } from "../shared/sites";
import { z } from "../shared/zod";
import { boxFrame, onOwnerChange } from "./box-ports";
import { framesForListening } from "./frame-verdict";
import { takeCensus } from "./frames-admin";

const OFFSCREEN_URL = "/offscreen.html";
/** Hard stop even if the page never answers (the page gives up at 150 s). */
const HARD_LIMIT_MS = 180_000;
/** One speech-activity value per 20 ms (the detector's frame). */
const FRAME_MS = 20;
/** While listening, the tab's frames are looked at again this often (a frame can appear later). */
const RECHECK_FRAMES_MS = 4_000;

interface Active {
  tabId: number;
  session: string;
  timer: ReturnType<typeof setTimeout>;
  framesCheckedAt: number;
}
let active: Active | null = null;

export const canCapture = (): boolean =>
  typeof browser.offscreen?.createDocument === "function" &&
  (__FAKE_CAPTURE__ || typeof browser.tabCapture?.getMediaStreamId === "function");

async function offscreenOpen(): Promise<boolean> {
  const contexts = await browser.runtime.getContexts({
    contextTypes: [browser.runtime.ContextType.OFFSCREEN_DOCUMENT],
  });
  return contexts.length > 0;
}

/**
 * Closes the document if one is open (also one left by a worker that was stopped). No permission
 * check first: if one was just taken back, the document may still hold the stream.
 */
export async function closeOffscreen(): Promise<void> {
  await browser.runtime
    .sendMessage({ target: "offscreen", type: "capture-stop" })
    .catch(() => undefined);
  if (typeof browser.offscreen?.closeDocument === "function")
    await browser.offscreen.closeDocument().catch(() => undefined);
}

/** Only the frame holding the box gets listening messages (one box per tab, docs/adr/0014). */
async function toPage(tabId: number, message: ToPage): Promise<unknown> {
  const frameId = boxFrame(tabId);
  if (frameId === null) throw new Error("no box in this tab");
  return browser.tabs.sendMessage(tabId, toPageSchema.parse(message), { frameId });
}

/** Every frame of the tab must be one we can look at, with no protected media (docs/adr/0014). */
async function framesProblem(tabId: number): Promise<"protected" | "frames" | null> {
  const verdict = framesForListening(await takeCensus(tabId));
  return verdict === "ok" ? null : verdict === "protected" ? "protected" : "frames";
}

export function isListening(tabId: number): boolean {
  return active?.tabId === tabId;
}

export async function stopListening(reason: ToPage & { type: "listen-ended" }): Promise<void> {
  const was = active;
  active = null;
  if (was) clearTimeout(was.timer);
  await closeOffscreen();
  if (was) await toPage(was.tabId, reason).catch(() => undefined);
}

async function siteIsOn(tabId: number): Promise<boolean> {
  const tab = await browser.tabs.get(tabId).catch(() => null);
  const origin = siteOrigin(tab?.url);
  return origin !== null && (await readSite(origin)).enabled;
}

async function streamIdFor(tabId: number): Promise<string | null> {
  if (__FAKE_CAPTURE__) return null;
  return browser.tabCapture.getMediaStreamId({ targetTabId: tabId });
}

type Problem = (typeof LISTEN_PROBLEMS)[number];

/** Only a tab on a site the user turned on (never a refused one, docs/adr/0012); then the page
 * checks its own state (a file, a video, not protected) and starts its side. null = go on. */
async function pageRefuses(tabId: number): Promise<Problem | null> {
  if (!(await siteIsOn(tabId))) return "failed";
  const frames = await framesProblem(tabId);
  if (frames !== null) return frames;
  const ready = z
    .object({ ok: z.boolean(), problem: z.enum(["noFile", "protected", "noVideo"]).optional() })
    .safeParse(await toPage(tabId, { type: "listen-begin" }).catch(() => null));
  if (!ready.success) return "failed";
  return ready.data.ok ? null : (ready.data.problem ?? "failed");
}

/** Opens the capture in the offscreen document; throws if it did not start or was stopped meanwhile. */
async function openCapture(tabId: number, session: string, stillMine: () => boolean) {
  const streamId = await streamIdFor(tabId);
  if (!stillMine()) throw new Error("stopped while starting");
  if (!(await offscreenOpen()))
    await browser.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: [browser.offscreen.Reason.USER_MEDIA],
      justification: "Hear this tab's dialogue on the device to time the user's own subtitle file.",
    });
  if (!stillMine()) throw new Error("stopped while starting");
  const started = z.object({ ok: z.boolean() }).safeParse(
    await browser.runtime.sendMessage({
      target: "offscreen",
      type: "capture-start",
      session,
      streamId,
    }),
  );
  if (!stillMine() || !started.success || !started.data.ok) throw new Error("not started");
}

async function start(tabId: number): Promise<ListenStartReply> {
  if (!canCapture()) return { ok: false, problem: "unsupported" };
  if (active) await stopListening({ type: "listen-ended", reason: "stopped" });
  // Registered before the first await: any stop (button, tab closed, navigation) cancels this start.
  const session = crypto.randomUUID();
  const timer = setTimeout(
    () => void stopListening({ type: "listen-ended", reason: "notFound" }),
    HARD_LIMIT_MS,
  );
  active = { tabId, session, timer, framesCheckedAt: Date.now() };
  const stillMine = () => active?.session === session;
  try {
    const refused = await pageRefuses(tabId);
    if (refused === null) {
      await openCapture(tabId, session, stillMine);
      return { ok: true };
    }
    if (stillMine()) {
      active = null; // refused before anything opened: just forget this start
      clearTimeout(timer);
    }
    return { ok: false, problem: refused };
  } catch {
    // Whatever happened, nothing may stay open: close the document even if a stop ran meanwhile.
    if (stillMine()) await stopListening({ type: "listen-ended", reason: "lost" });
    else if (!active) await closeOffscreen();
    return { ok: false, problem: "denied" };
  }
}

// One start at a time (a double press must not open two documents); a stop is never queued.
const oneAtATime = createSerial();

export function startListening(tabId: number): Promise<ListenStartReply> {
  return oneAtATime(() => start(tabId));
}

/** Reports from the offscreen document: frames go to the tab that is being listened to. */
export function onCaptureReport(raw: unknown): boolean {
  const report = captureReportSchema.safeParse(raw);
  if (!report.success) return false;
  forward(report.data);
  return true;
}

function forward(report: CaptureReport): void {
  const now = active;
  if (!now) {
    void closeOffscreen(); // a capture nobody is listening to any more
    return;
  }
  if (report.session !== now.session) return;
  if (__FAKE_CAPTURE__ && report.type === "capture-frames") noteFakeMicStart(report);
  if (report.type === "capture-ended") {
    void stopListening({ type: "listen-ended", reason: "lost" });
    return;
  }
  recheckFrames(now);
  const { endWallMs, values } = report;
  // A page with no live session (reloaded, stopped) answers ok: false: stop listening then too.
  toPage(now.tabId, { type: "listen-frames", endWallMs, values }).then(
    (reply) => {
      const live = z.object({ ok: z.literal(true) }).safeParse(reply).success;
      if (!live && active?.session === report.session)
        void stopListening({ type: "listen-ended", reason: "lost" });
    },
    () => void stopListening({ type: "listen-ended", reason: "lost" }),
  );
}

function recheckFrames(now: Active): void {
  if (Date.now() - now.framesCheckedAt < RECHECK_FRAMES_MS) return;
  now.framesCheckedAt = Date.now();
  void framesProblem(now.tabId).then((problem) => {
    if (problem !== null && active?.session === now.session)
      void stopListening({ type: "listen-ended", reason: problem });
  });
}

/**
 * E2E build only: when the fake microphone's file started, on the same clock the page lays the
 * frames out with (first batch's end minus its length), so the test can know the exact offset.
 */
function noteFakeMicStart(report: CaptureReport & { type: "capture-frames" }): void {
  const mark = globalThis as { lumiglotFakeMicStart?: { session: string; wallMs: number } };
  if (mark.lumiglotFakeMicStart?.session === report.session) return;
  mark.lumiglotFakeMicStart = {
    session: report.session,
    wallMs: report.endWallMs - report.values.length * FRAME_MS,
  };
}

/** The tab closed or went to another page, or a permission was taken back: stop. */
export function watchCaptureEnds(): void {
  browser.tabs.onRemoved.addListener((tabId) => {
    if (isListening(tabId)) void stopListening({ type: "listen-ended", reason: "lost" });
  });
  browser.tabs.onUpdated.addListener((tabId, change) => {
    if (isListening(tabId) && (change.url !== undefined || change.status === "loading"))
      void stopListening({ type: "listen-ended", reason: "lost" });
  });
  browser.permissions.onRemoved.addListener(() => {
    if (active) void stopListening({ type: "listen-ended", reason: "lost" });
  });
  // The box moved to another frame or went away (a frame removed or navigated): stop.
  onOwnerChange((tabId) => {
    if (isListening(tabId)) void stopListening({ type: "listen-ended", reason: "lost" });
  });
  void closeOffscreen(); // a document left open by a worker that was stopped
}
