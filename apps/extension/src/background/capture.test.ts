// The background's start/stop logic of listening (M8-T4) against a fake browser: whatever order the
// presses, the tab and Chrome's answers come in, no offscreen document stays open by mistake.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.stubGlobal("__FAKE_CAPTURE__", false);

/** Resolves when the test says so (to stop "in the middle" of a start). */
function gate() {
  let open: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
}

const fake = {
  documents: 0,
  created: 0,
  createGate: null as ReturnType<typeof gate> | null,
  pageReply: { ok: true } as unknown,
  offscreenReply: { ok: true } as unknown,
  siteOn: true,
  toPage: [] as unknown[],
  /** What the frame census sees (docs/adr/0014). */
  frames: [
    {
      frameId: 0,
      origin: "https://video.example",
      ancestors: [] as string[],
      protectedMedia: false,
      inline: 0,
      incomplete: false,
      children: [] as Array<{ origin: string; area: number }>,
    },
  ],
};

vi.mock("./box-ports", () => ({ boxFrame: () => 0, onOwnerChange: () => undefined }));
vi.mock("./frames-admin", () => ({ takeCensus: async () => fake.frames }));

vi.mock("../shared/settings", () => ({
  readSite: async () => ({ enabled: fake.siteOn }),
}));

vi.mock("wxt/browser", () => ({
  browser: {
    offscreen: {
      Reason: { USER_MEDIA: "USER_MEDIA" },
      createDocument: async () => {
        await fake.createGate?.opened;
        if (fake.documents > 0) throw new Error("Only a single offscreen document may be created.");
        fake.documents++;
        fake.created++;
      },
      closeDocument: async () => {
        fake.documents = Math.max(0, fake.documents - 1);
      },
    },
    tabCapture: { getMediaStreamId: async () => "stream-id" },
    runtime: {
      ContextType: { OFFSCREEN_DOCUMENT: "OFFSCREEN_DOCUMENT" },
      getContexts: async () => Array.from({ length: fake.documents }, () => ({})),
      sendMessage: async (message: { type: string }) =>
        message.type === "capture-start" ? fake.offscreenReply : { ok: true },
    },
    tabs: {
      get: async () => ({ url: "https://video.example/watch" }),
      sendMessage: async (_tab: number, message: { type: string }) => {
        fake.toPage.push(message);
        return message.type === "listen-begin" ? fake.pageReply : { ok: true };
      },
    },
  },
}));

const { isListening, startListening, stopListening } = await import("./capture");
const stop = () => stopListening({ type: "listen-ended", reason: "stopped" });

beforeEach(async () => {
  await stop();
  Object.assign(fake, {
    documents: 0,
    created: 0,
    createGate: null,
    pageReply: { ok: true },
    offscreenReply: { ok: true },
    siteOn: true,
    toPage: [],
  });
});

describe("startListening / stopListening", () => {
  it("opens one document, and a stop closes it and tells the page", async () => {
    expect(await startListening(7)).toEqual({ ok: true });
    expect(isListening(7)).toBe(true);
    expect(fake.documents).toBe(1);
    await stop();
    expect(fake.documents).toBe(0);
    expect(isListening(7)).toBe(false);
    expect(fake.toPage.at(-1)).toEqual({ type: "listen-ended", reason: "stopped" });
  });

  it("a stop while the document is still being made leaves nothing open", async () => {
    fake.createGate = gate();
    const starting = startListening(7);
    await vi.waitFor(() => expect(isListening(7)).toBe(true));
    await stop();
    fake.createGate.open();
    expect(await starting).toEqual({ ok: false, problem: "denied" });
    expect(fake.documents).toBe(0);
    expect(isListening(7)).toBe(false);
  });

  it("a double press starts one capture after the other, never two documents", async () => {
    fake.createGate = gate();
    const first = startListening(7);
    const second = startListening(7);
    fake.createGate.open();
    expect(await first).toEqual({ ok: true });
    expect(await second).toEqual({ ok: true });
    expect(fake.documents).toBe(1);
    expect(isListening(7)).toBe(true);
  });

  it("refused by the page or the site: nothing opens, and the reason comes back", async () => {
    fake.pageReply = { ok: false, problem: "protected" };
    expect(await startListening(7)).toEqual({ ok: false, problem: "protected" });
    fake.pageReply = { ok: true };
    fake.siteOn = false;
    expect(await startListening(7)).toEqual({ ok: false, problem: "failed" });
    expect(fake.created).toBe(0);
    expect(isListening(7)).toBe(false);
  });

  it("a frame it cannot look at, or protected media in a frame: nothing opens (docs/adr/0014)", async () => {
    const top = fake.frames[0];
    if (!top) throw new Error("no top frame");
    fake.frames = [{ ...top, children: [{ origin: "https://player.example", area: 1 }] }];
    expect(await startListening(7)).toEqual({ ok: false, problem: "frames" });
    fake.frames = [
      { ...top, children: [{ origin: "https://player.example", area: 1 }] },
      {
        ...top,
        frameId: 3,
        origin: "https://player.example",
        ancestors: [top.origin],
        protectedMedia: true,
      },
    ];
    expect(await startListening(7)).toEqual({ ok: false, problem: "protected" });
    expect(fake.created).toBe(0);
    expect(fake.toPage).toEqual([]); // the page was not even asked
    fake.frames = [top];
  });

  it("the offscreen document fails to open the stream: closed again, 'denied'", async () => {
    fake.offscreenReply = { ok: false };
    expect(await startListening(7)).toEqual({ ok: false, problem: "denied" });
    expect(fake.documents).toBe(0);
    expect(isListening(7)).toBe(false);
  });
});
