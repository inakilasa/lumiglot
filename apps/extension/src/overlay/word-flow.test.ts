import { expect, it, vi } from "vitest";
import type { LookupReply } from "../shared/messages";
import { createWordFlow, type WordFlowDeps } from "./word-flow";

const reply: LookupReply = {
  status: "ready",
  results: [
    { term: "turn off", kind: "expression", text: "turn it off", senses: [["v", ["apagar"], []]] },
    { term: "off", kind: "word", senses: [["adv", ["fuera"], []]] },
  ],
};

function flowWith(found: LookupReply) {
  const save = vi.fn(async () => true);
  const nothing = () => undefined;
  const deps = {
    session: { capabilities: {}, playing: () => false, language: () => "en", title: () => "Film" },
    data: { lookup: async () => found, save },
    panel: {
      isOpen: () => false,
      open: nothing,
      focusFirst: nothing,
      showEntries: nothing,
      setSaveState: nothing,
      closeButton: { focus: nothing },
    },
    settings: () => ({ pauseOnWord: false }),
    glossHint: () => null,
    changed: nothing,
    fallbackFocus: nothing,
  } as unknown as WordFlowDeps;
  const flow = createWordFlow(deps);
  const word = { text: "off", index: 8, line: "turn it off" };
  flow.open(word as Parameters<typeof flow.open>[0], "turn it off", 1_000);
  return { flow, save };
}

it("saves the word, or the whole expression it is part of", async () => {
  const { flow, save } = flowWith(reply);
  flow.savePhrase(); // not known yet
  expect(save).not.toHaveBeenCalled();
  await Promise.resolve();
  flow.savePhrase();
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ kind: "phrase", text: "turn it off", sentence: "turn it off" }),
  );
  flow.save();
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "word", text: "off" }));
});

it("has no expression to save for a word alone", async () => {
  const { flow, save } = flowWith({ status: "ready", results: reply.results.slice(1) });
  await Promise.resolve();
  flow.savePhrase();
  expect(save).not.toHaveBeenCalled();
});
