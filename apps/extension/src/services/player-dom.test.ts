// Jellyfin-shaped subtitle text, with small fakes of the DOM nodes (no DOM in unit tests).
import { describe, expect, it } from "vitest";
import { readPlayerText } from "./player-dom";

type FakeNode = { nodeType: number; nodeName: string; nodeValue?: string; childNodes: FakeNode[] };
const text = (value: string): FakeNode => ({
  nodeType: 3,
  nodeName: "#text",
  nodeValue: value,
  childNodes: [],
});
const br = (): FakeNode => ({ nodeType: 1, nodeName: "BR", childNodes: [] });
const el = (name: string, ...childNodes: FakeNode[]): FakeNode => ({
  nodeType: 1,
  nodeName: name,
  childNodes,
});

function page(found: Record<string, FakeNode | undefined>): Document {
  return { querySelector: (selector: string) => found[selector] ?? null } as unknown as Document;
}

describe("readPlayerText (Jellyfin custom subtitle element)", () => {
  it("reads lines split by <br>, nested formatting as plain text, and the second language", () => {
    const primary = el(
      "DIV",
      text("\u200EI think "),
      el("I", text("we should")),
      br(),
      text("\u200Etalk."),
    );
    const secondary = el("DIV", text("Creo que deberíamos hablar."));
    const doc = page({
      ".videoSubtitles": el("DIV"),
      ".videoSubtitles .videoSubtitlesInner": primary,
      ".videoSubtitles .videoSecondarySubtitlesInner": secondary,
    });
    expect(readPlayerText(doc)).toEqual({
      present: true,
      primary: ["I think we should", "talk."],
      secondary: ["Creo que deberíamos hablar."],
    });
  });

  it("no element: nothing present", () => {
    expect(readPlayerText(page({}))).toEqual({ present: false, primary: [], secondary: [] });
  });

  it("an element bloated with nodes is read only in part", () => {
    const many = el("DIV", ...Array.from({ length: 1_000 }, () => text("word ")));
    const doc = page({
      ".videoSubtitles": el("DIV"),
      ".videoSubtitles .videoSubtitlesInner": many,
    });
    expect(readPlayerText(doc).primary[0]?.length).toBeLessThanOrEqual(300);
  });
});
