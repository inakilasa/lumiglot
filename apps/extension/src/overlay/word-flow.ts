// Clicking a word: freeze the film (if the user wants and the adapter can), look the word up,
// offer to save it, and put everything back on closing.
import type { AdapterSession } from "../services/adapter";
import type { Settings } from "../shared/settings";
import type { ClickedWord } from "./box";
import type { DataClient } from "./data-client";
import type { PanelView } from "./word-panel";

export interface WordFlowDeps {
  session: AdapterSession;
  data: DataClient;
  panel: PanelView;
  settings(): Settings;
  /** Said above the entries when the glosses are not in the learner's language. */
  glossHint(settings: Settings): string | null;
  /** The panel appeared, changed or went: lay things out again. */
  changed(): void;
  /** Where focus goes when the panel closes and the word is gone. */
  fallbackFocus(): void;
}

export interface WordFlow {
  open(word: ClickedWord, cueText: string, timeMs: number | null): void;
  save(): void;
  close(): void;
}

interface Current {
  word: ClickedWord;
  cueText: string;
  timeMs: number | null;
}

export function createWordFlow(deps: WordFlowDeps): WordFlow {
  const { session, data, panel } = deps;
  let current: Current | undefined;
  let pausedByUs = false;
  let sequence = 0;

  const open: WordFlow["open"] = (word, cueText, timeMs) => {
    const settings = deps.settings();
    // Only pause a film that was playing, and only when the adapter can; resume exactly that one.
    if (
      !panel.isOpen() &&
      settings.pauseOnWord &&
      session.capabilities.pause &&
      session.playing()
    ) {
      session.pause();
      pausedByUs = true;
    }
    current = { word, cueText, timeMs };
    const mine = ++sequence;
    panel.open(word.text);
    deps.changed();
    panel.focusFirst();
    const from = word.index;
    void data.lookup(session.language(), word.line, from, from).then((reply) => {
      if (mine !== sequence) return; // another word was clicked meanwhile
      panel.showEntries(reply, deps.glossHint(settings));
      deps.changed();
    });
  };

  const save: WordFlow["save"] = () => {
    if (!current) return;
    const { word, cueText, timeMs } = current;
    const mine = sequence;
    panel.setSaveState("saving");
    void data
      .save({
        lang: session.language(),
        text: word.text,
        sentence: cueText,
        title: session.title(),
        timestampMs: timeMs,
      })
      .then((ok) => {
        if (mine !== sequence) return;
        panel.setSaveState(ok ? "saved" : "failed");
        if (ok) panel.closeButton.focus();
      });
  };

  const close: WordFlow["close"] = () => {
    if (!panel.isOpen()) return;
    sequence += 1;
    panel.close();
    if (pausedByUs) session.play();
    pausedByUs = false;
    const element = current?.word.element;
    current = undefined;
    deps.changed();
    if (element?.isConnected) element.focus();
    else deps.fallbackFocus();
  };

  return { open, save, close };
}
