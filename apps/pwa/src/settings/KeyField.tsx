import { useId, useState } from "react";
import type { MessageKey, Translate } from "../i18n/i18n";

interface Props {
  label: string;
  help: string;
  isSet: boolean;
  t: Translate;
  onSave: (value: string) => Promise<void>;
  onRemove: () => Promise<void>;
  onTest?: () => Promise<void>;
  /** Message after a successful test (some services only check the connection, not the key). */
  testOkKey?: MessageKey;
  errorOf: (error: unknown) => MessageKey;
}

type Feedback = { kind: "ok" | "error"; key: MessageKey } | null;

/** One user key: masked input, never shows the stored value back. */
export function KeyField(props: Props) {
  const { label, help, isSet, t, onSave, onRemove, onTest, errorOf } = props;
  const testOkKey = props.testOkKey ?? "settings.testOk";
  const id = useId();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  async function run(action: () => Promise<void>, success: MessageKey) {
    setBusy(true);
    setFeedback(null);
    try {
      await action();
      setFeedback({ kind: "ok", key: success });
    } catch (error) {
      setFeedback({ kind: "error", key: errorOf(error) });
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(async () => {
      await onSave(value);
      setValue("");
    }, "settings.saved");

  return (
    <div className="key-field">
      <label htmlFor={id}>{label}</label>
      <p className="hint" id={`${id}-help`}>
        {help}
      </p>
      <p className="key-status" id={`${id}-status`}>
        {t(isSet ? "settings.keySet" : "settings.keyNotSet")}
      </p>
      <input
        id={id}
        type="password"
        autoComplete="new-password"
        aria-invalid={feedback?.kind === "error" ? true : undefined}
        aria-describedby={`${id}-help ${id}-status ${id}-feedback`}
        spellCheck={false}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <div className="actions">
        <button type="button" disabled={busy || value.trim() === ""} onClick={save}>
          {t("settings.save")}
        </button>
        {onTest && (
          <button type="button" disabled={busy || !isSet} onClick={() => run(onTest, testOkKey)}>
            {t("settings.test")}
          </button>
        )}
        <button
          type="button"
          disabled={busy || !isSet}
          onClick={() => run(onRemove, "settings.removed")}
        >
          {t("settings.remove")}
        </button>
      </div>
      <p
        id={`${id}-feedback`}
        role={feedback?.kind === "error" ? "alert" : "status"}
        aria-live="polite"
        className={`feedback ${feedback?.kind ?? ""}`}
      >
        {feedback ? t(feedback.key) : ""}
      </p>
    </div>
  );
}
