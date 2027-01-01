// The popup's "My subtitle file" section (M8-T4): load a file, move it by hand, and (Chrome) find the
// offset by listening to this tab after an explicit press. Page text is shown with textContent only.
import { type Browser, browser } from "wxt/browser";
import { listenText } from "../../overlay/listen-text";
import {
  type LISTEN_PROBLEMS,
  listenStartReplySchema,
  type OwnLinesReply,
  type OwnStatus,
  ownLinesReplySchema,
  ownStatusSchema,
} from "../../shared/audio-messages";
import { type MessageKey, pickLanguage, translator } from "../../shared/i18n";
import { formatOffset } from "../../shared/i18n-own";
import { askBox } from "./ask-box";

const t = translator();
const lang = pickLanguage(browser.i18n.getUILanguage());
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const LISTEN_PERMISSIONS: Browser.runtime.ManifestPermission[] = ["tabCapture", "offscreen"];
const PROBLEM_TEXT: Record<(typeof LISTEN_PROBLEMS)[number], MessageKey> = {
  unsupported: "own.noAudioBrowser",
  noFile: "own.listenFailed",
  protected: "own.protected",
  noVideo: "own.noVideo",
  frames: "own.frames",
  denied: "own.listenDenied",
  failed: "own.listenFailed",
};

/** Chrome builds name the listening permissions; Firefox has no tab capture at all. */
export function listenSupported(): boolean {
  const manifest = browser.runtime.getManifest();
  const named = [...(manifest.permissions ?? []), ...(manifest.optional_permissions ?? [])];
  return named.includes("tabCapture") && named.includes("offscreen");
}

const askPage = askBox;

function label() {
  const pairs: Array<[string, MessageKey]> = [
    ["own-heading", "own.heading"],
    ["own-none", "own.none"],
    ["own-choose", "own.choose"],
    ["own-earlier", "own.earlier"],
    ["own-later", "own.later"],
    ["own-line-label", "own.lineLabel"],
    ["own-prev", "own.prevLine"],
    ["own-next", "own.nextLine"],
    ["own-line-now", "own.lineNow"],
    ["own-beta", "own.beta"],
    ["own-listen", "own.listen"],
    ["own-stop", "own.stop"],
    ["own-listen-note", "own.listenNote"],
    ["own-remove", "own.remove"],
  ];
  for (const [id, key] of pairs) $(id).textContent = t(key);
  $("own-earlier").setAttribute("aria-label", t("own.earlierLabel"));
  $("own-later").setAttribute("aria-label", t("own.laterLabel"));
  $("own-prev").setAttribute("aria-label", t("own.prevLineLabel"));
  $("own-next").setAttribute("aria-label", t("own.nextLineLabel"));
}

export function createOwnSection(tabId: number) {
  label();
  let lines: OwnLinesReply = { lines: [], next: 0 };
  let picked = 0;
  let loaded = false;
  let problem: MessageKey | null = null;
  /** Why the frames of this page forbid listening (docs/adr/0014), from the popup's frame census. */
  let framesBlock: MessageKey | null = null;

  const showLine = () => {
    $("own-line").textContent = lines.lines[picked]?.text.replace(/\n/g, " ") ?? "";
    $<HTMLButtonElement>("own-prev").disabled = picked <= 0;
    $<HTMLButtonElement>("own-next").disabled = picked >= lines.lines.length - 1;
  };
  const loadLines = async () => {
    const reply = ownLinesReplySchema.safeParse(await askPage(tabId, { type: "own-lines" }));
    lines = reply.success ? reply.data : { lines: [], next: 0 };
    picked = Math.min(lines.next, Math.max(0, lines.lines.length - 1));
    showLine();
  };

  const render = (status: OwnStatus | null) => {
    const own = status?.own ?? null;
    $("own").hidden = status === null || !status.hasVideo;
    $("own-none").hidden = own !== null;
    $("own-choose").hidden = own !== null;
    $("own-loaded").hidden = own === null;
    if (own && !loaded) void loadLines();
    loaded = own !== null;
    if (!own || !status) return;
    $("own-name").textContent = t("own.loaded", { name: own.name });
    const offset = formatOffset(own.map.offsetMs, lang);
    $("own-offset").textContent = t(own.map.scale === 1 ? "own.offset" : "own.offsetRate", {
      offset,
    });
    const canListen = listenSupported() && !status.protectedVideo && framesBlock === null;
    const listening = status.listen?.phase === "listening";
    $("own-audio").hidden = !canListen;
    $("own-audio-absent").hidden = canListen;
    $("own-audio-absent").textContent = t(
      status.protectedVideo
        ? "own.protected"
        : listenSupported()
          ? (framesBlock ?? "own.noAudioBrowser")
          : "own.noAudioBrowser",
    );
    $("own-listen").hidden = listening;
    $("own-stop").hidden = !listening;
    // The same line the box says, also after the end ("not found" must not vanish with the box).
    $("own-listen-state").textContent = problem
      ? t(problem)
      : status.listen
        ? listenText({ ...status.listen, map: own.map, end: status.listen.end ?? "lost" }, t, lang)
        : "";
  };

  const send = (message: object) => browser.runtime.sendMessage(message).catch(() => null);
  const control = async (message: object) => {
    const reply = ownStatusSchema.safeParse(await askPage(tabId, message));
    if (reply.success) render(reply.data);
  };

  $("own-choose").addEventListener("click", () => {
    void browser.tabs.create({ url: browser.runtime.getURL(`/subtitles.html?tabId=${tabId}`) });
  });
  $("own-earlier").addEventListener(
    "click",
    () => void control({ type: "own-nudge", deltaMs: -500 }),
  );
  $("own-later").addEventListener("click", () => void control({ type: "own-nudge", deltaMs: 500 }));
  $("own-prev").addEventListener("click", () => {
    picked = Math.max(0, picked - 1);
    showLine();
  });
  $("own-next").addEventListener("click", () => {
    picked = Math.min(lines.lines.length - 1, picked + 1);
    showLine();
  });
  $("own-line-now").addEventListener("click", async () => {
    const line = lines.lines[picked];
    if (!line) return;
    await control({ type: "own-line-now", id: line.id });
    await loadLines();
  });
  $("own-listen").addEventListener("click", async () => {
    const button = $<HTMLButtonElement>("own-listen");
    if (button.disabled) return;
    button.disabled = true; // a double press must not ask twice
    try {
      await listen();
    } finally {
      button.disabled = false;
    }
  });
  const listen = async () => {
    problem = null;
    // Straight from the press, nothing awaited before: Chrome asks for the two optional permissions
    // the first time and answers at once afterwards. (The e2e build has them from the start.)
    const optional = browser.runtime.getManifest().optional_permissions ?? [];
    const granted =
      !optional.includes("tabCapture") ||
      (await browser.permissions.request({ permissions: LISTEN_PERMISSIONS }).catch(() => false));
    if (!granted) {
      problem = "own.listenDenied";
      $("own-listen-state").textContent = t(problem);
      return;
    }
    const reply = listenStartReplySchema.safeParse(await send({ type: "listen-start", tabId }));
    if (!reply.success || !reply.data.ok)
      problem = PROBLEM_TEXT[(reply.success && reply.data.problem) || "failed"];
    await control({ type: "status" });
  };
  $("own-stop").addEventListener("click", async () => {
    await send({ type: "listen-stop", tabId });
    await control({ type: "status" });
  });
  $("own-remove").addEventListener("click", async () => {
    await send({ type: "own-clear", tabId });
    loaded = false;
    await control({ type: "status" });
  });
  const blockListening = (reason: "protected" | "unseen" | null) => {
    framesBlock = reason === null ? null : reason === "protected" ? "own.protected" : "own.frames";
  };
  return { render, blockListening };
}
