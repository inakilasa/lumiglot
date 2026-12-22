import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadProbeClip, matchesProbe, PROBE_CLIP } from "./probe-clip";

describe("matchesProbe", () => {
  it("accepts Whisper's usual rendering of the clip", () => {
    expect(
      matchesProbe(
        "Mr. Quilter is the apostle of the middle classes, and we are glad to welcome his gospel.",
      ),
    ).toBe(true);
    expect(
      matchesProbe(
        " Mister Quilter is the apostle of the middle classes and we're glad to welcome his gospel",
      ),
    ).toBe(true);
  });

  it("rejects garbage, loops and silence", () => {
    expect(matchesProbe("")).toBe(false);
    expect(matchesProbe(" you you you you")).toBe(false);
    expect(matchesProbe("!!!!!!!!!!!!!!!!!!!!!!!!")).toBe(false);
    expect(matchesProbe("gospel his welcome to glad are we and classes middle the of")).toBe(false);
  });
});

describe("loadProbeClip", () => {
  const bytes = new Uint8Array(PROBE_CLIP.bytes);
  bytes[0] = 0x00;
  bytes[1] = 0x40; // first sample 0x4000 = 0.5

  it("decodes 16-bit PCM once size and hash match", async () => {
    const clip = await loadProbeClip("https://app.test/", {
      fetch: async (url) => {
        expect(url).toBe("https://app.test/asr/probe-en.pcm");
        return new Response(bytes);
      },
      sha256: async () => PROBE_CLIP.sha256,
    });
    expect(clip?.length).toBe(PROBE_CLIP.bytes / 2);
    expect(clip?.[0]).toBe(0.5);
  });

  it("refuses a wrong hash, a wrong size or a failed request", async () => {
    const sha256 = async () => PROBE_CLIP.sha256;
    expect(
      await loadProbeClip("/", { fetch: async () => new Response(bytes), sha256: async () => "x" }),
    ).toBeUndefined();
    expect(
      await loadProbeClip("/", { fetch: async () => new Response(new Uint8Array(4)), sha256 }),
    ).toBeUndefined();
    expect(
      await loadProbeClip("/", { fetch: async () => new Response("", { status: 404 }), sha256 }),
    ).toBeUndefined();
    expect(
      await loadProbeClip("/", { fetch: () => Promise.reject(new Error("offline")), sha256 }),
    ).toBeUndefined();
  });
});

describe("the shipped clip", () => {
  it("matches its pinned size and hash", () => {
    const bytes = readFileSync(new URL(`../../public/${PROBE_CLIP.path}`, import.meta.url));
    expect(bytes.length).toBe(PROBE_CLIP.bytes);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(PROBE_CLIP.sha256);
  });
});
