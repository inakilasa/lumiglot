import type { MergePlan, ParsedWords } from "@lumiglot/core";
import { useRef, useState } from "react";
import { studyDb } from "../data/db";
import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { commit, ImportProblemError, preview, readWordsFile } from "./import-words";

interface Pending {
  words: ParsedWords;
  plan: MergePlan;
}

type View =
  { step: "idle" } | { step: "confirm"; pending: Pending } | { step: "done"; plan: MergePlan };

const problemKey = {
  notFile: "saved.add.errNotFile",
  tooBig: "saved.add.errTooBig",
  tooMany: "saved.add.errTooMany",
  read: "saved.add.errRead",
} as const;

/** "Add words": merges a file into the saved words. Separate from anything that replaces data. */
export function ImportWords({ t, onDone }: { t: Translate; onDone: () => void }) {
  const [view, setView] = useState<View>({ step: "idle" });
  const [problem, setProblem] = useState<ImportProblemError["problem"] | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setProblem(error instanceof ImportProblemError ? error.problem : "read");
      setView({ step: "idle" });
    } finally {
      // Choosing the same file again must fire a new change event.
      if (input.current) input.current.value = "";
      setBusy(false);
    }
  };

  const choose = (file: File | undefined) =>
    run(async () => {
      if (file === undefined) return;
      const words = await readWordsFile(file);
      setView({ step: "confirm", pending: { words, plan: await preview(studyDb(), words) } });
    });

  const confirm = (pending: Pending) =>
    run(async () => {
      const plan = await commit(studyDb(), pending.words);
      setView({ step: "done", plan });
      onDone();
    });

  const cancel = () => {
    setView({ step: "idle" });
    if (input.current) input.current.value = "";
  };

  return (
    <details className="import-words">
      <summary>{t("saved.add.title")}</summary>
      <p className="hint">{t("saved.add.help")}</p>
      {/* The browser's own (untranslated) file control stays in the tab order but is not drawn. */}
      <label className="file-button">
        <span>{t("saved.add.choose")}</span>
        <input
          id="import-words-file"
          ref={input}
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={(e) => void choose(e.target.files?.[0])}
        />
      </label>
      {problem !== null && <p role="alert">{t(problemKey[problem])}</p>}
      {view.step === "confirm" && (
        <Summary t={t} pending={view.pending} busy={busy} onConfirm={confirm} onCancel={cancel} />
      )}
      {view.step === "done" && (
        <p role="status">
          {fill(t("saved.add.done"), { n: String(view.plan.toAdd.length) })}
          {view.plan.toComplete.length > 0 &&
            ` ${fill(t("saved.add.completed"), { n: String(view.plan.toComplete.length) })}`}
        </p>
      )}
    </details>
  );
}

function Summary(props: {
  t: Translate;
  pending: Pending;
  busy: boolean;
  onConfirm: (pending: Pending) => void;
  onCancel: () => void;
}) {
  const { t, pending, busy } = props;
  const { plan, words } = pending;
  const nothing = plan.toAdd.length === 0 && plan.toComplete.length === 0;
  return (
    <div className="import-summary">
      {words.hasOtherData && <p className="hint">{t("saved.add.fullBackup")}</p>}
      <ul>
        <li>{fill(t("saved.add.new"), { n: String(plan.toAdd.length) })}</li>
        <li>{fill(t("saved.add.already"), { n: String(plan.alreadySaved) })}</li>
        {plan.toComplete.length > 0 && (
          <li>{fill(t("saved.add.completed"), { n: String(plan.toComplete.length) })}</li>
        )}
        <li>{fill(t("saved.add.bad"), { n: String(words.unreadable) })}</li>
      </ul>
      {nothing && <p>{t("saved.add.nothing")}</p>}
      <div className="row">
        {!nothing && (
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => props.onConfirm(pending)}
          >
            {t("saved.add.confirm")}
          </button>
        )}
        <button type="button" disabled={busy} onClick={props.onCancel}>
          {nothing ? t("saved.add.close") : t("saved.add.cancel")}
        </button>
      </div>
    </div>
  );
}
