import type { SavedItem } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { clozeField, csvField, savedItemsToAnkiCsv } from "./anki-csv";

const item = (over: Partial<SavedItem> = {}): SavedItem => ({
  id: "1",
  lang: "en",
  kind: "word",
  text: "rabbit",
  sentence: "Follow the White Rabbit.",
  createdAt: 0,
  ...over,
});

describe("clozeField", () => {
  it("hides the word keeping the line's casing", () => {
    expect(clozeField(item())).toBe("Follow the White {{c1::Rabbit}}.");
  });
  it("adds a cloze below the line when the word is not in it", () => {
    expect(clozeField(item({ text: "owl" }))).toBe("Follow the White Rabbit.<br>{{c1::owl}}");
  });
  it("escapes HTML and defuses cloze markers", () => {
    const html = clozeField(
      item({ sentence: "<img src=x onerror=1> rabbit }} {{", text: "rabbit" }),
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
    expect(html).toContain("{{c1::rabbit}}");
    expect(html).toContain("&#125;&#125; &#123;&#123;");
  });
});

describe("csvField", () => {
  it.each(["=1+1", "+1", "-1", "@SUM(A1)", "\t=1"])("neutralises %j", (value) => {
    expect(csvField(value).startsWith('"&#8203;')).toBe(true);
  });
  it("doubles quotes and flattens newlines", () => {
    expect(csvField('say "hi"\nnow')).toBe('"say ""hi"" now"');
  });
});

describe("savedItemsToAnkiCsv", () => {
  it("has the import header and one row per item", () => {
    const out = savedItemsToAnkiCsv([
      item({ note: "conejo", titleRef: { title: "Alice" }, timestampMs: 61_000 }),
    ]);
    expect(out.startsWith("#separator:tab\n#html:true\n#notetype:Cloze\n#tags column:3\n")).toBe(
      true,
    );
    const cells = (out.trimEnd().split("\n")[4] ?? "").split("\t");
    expect(cells[0]).toBe('"Follow the White {{c1::Rabbit}}."');
    expect(cells[1]).toContain("<b>rabbit</b><br>conejo<br>Alice");
    expect(cells[2]).toBe('"lumiglot en"');
  });
  it("is just the header for no items", () => {
    expect(savedItemsToAnkiCsv([]).trimEnd().split("\n")).toHaveLength(4);
  });
  it("cannot be tricked into extra clozes", () => {
    const out = savedItemsToAnkiCsv([item({ sentence: "{{{c2::x}}} rabbit", text: "rabbit" })]);
    const cloze = (out.split("\n")[4] ?? "").split("\t")[0] ?? "";
    expect(cloze.match(/\{\{/g)).toHaveLength(1);
    expect(cloze.match(/\}\}/g)).toHaveLength(1);
  });
  it("cannot inject a hint through ::", () => {
    expect(clozeField(item({ sentence: "a b::hint c", text: "b::hint" }))).toBe(
      "a {{c1::b&#58;&#58;hint}} c",
    );
  });
});
