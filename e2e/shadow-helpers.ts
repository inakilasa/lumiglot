import { expect, type Page } from "@playwright/test";

/** Chromium's fake microphone (a beep, never real audio). */
export const FAKE_MIC = {
  permissions: ["microphone"],
  launchOptions: {
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  },
};

const word = (text: string, sentence: string, createdAt: number) => ({
  id: `en:${text}`,
  lang: "en",
  kind: "word",
  text,
  sentence,
  titleRef: { title: "The Lighthouse Keeper (2031)" },
  timestampMs: 61_000 + createdAt * 1000,
  createdAt,
});

/** Two saved lines (invented text), added through the words file as a learner would. */
export async function seedSavedLines(page: Page, addLabel: string, chooseLabel: string) {
  await page.getByText(addLabel).click();
  await page.getByLabel(chooseLabel).setInputFiles({
    name: "words.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "lumiglot-backup",
        version: 1,
        exportedAt: 1,
        tables: {
          saved: [
            word("harbour", "I never said I'd leave the harbour.", 2),
            word("storm", "Wait for the storm.", 1),
          ],
        },
      }),
    ),
  });
}

/**
 * Before the app loads: the fake speech model and what it "hears", the system voices
 * (`[]` = none), and a log of mic streams and spoken lines for the checks.
 */
export async function prepare(
  page: Page,
  options: { model: boolean; heard?: string; voices: { lang: string; local: boolean }[] },
) {
  await page.addInitScript((o) => {
    if (o.model) localStorage.setItem("lumiglot.fake-asr-moonshine", "1");
    localStorage.setItem("lumiglot.fake-asr-script", JSON.stringify([o.heard ?? ""]));
    const w = window as unknown as { __streams: MediaStream[]; __spoken: string[] };
    w.__streams = [];
    w.__spoken = [];
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      const stream = await original(c);
      w.__streams.push(stream);
      return stream;
    };
    const voices = o.voices.map((v) => ({
      lang: v.lang,
      localService: v.local,
      default: true,
      name: `Test ${v.lang}`,
      voiceURI: v.lang,
    }));
    // A plain utterance: the real one only accepts real voices.
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      value: class {
        voice: unknown = null;
        lang = "";
        rate = 1;
        onend: unknown = null;
        onerror: unknown = null;
        constructor(readonly text: string) {}
      },
    });
    Object.defineProperty(window, "speechSynthesis", {
      value: Object.assign(new EventTarget(), {
        getVoices: () => voices,
        cancel: () => undefined,
        speak: (u: SpeechSynthesisUtterance) => w.__spoken.push(u.text),
      }),
    });
  }, options);
}

export const liveTracks = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __streams: MediaStream[] }).__streams
        .flatMap((s) => s.getTracks())
        .filter((t) => t.readyState === "live").length,
  );

/** Records until the fake mic has given `seconds` of audio, then stops. */
export async function recordFor(page: Page, recording: RegExp, stopLabel: string) {
  await expect(page.getByRole("status").filter({ hasText: recording })).toBeVisible();
  await page.getByRole("button", { name: stopLabel }).click();
}
