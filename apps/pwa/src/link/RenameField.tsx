import { type FormEvent, useEffect, useId, useState } from "react";
import type { MessageKey, Translate } from "../i18n/i18n";
import { cleanLabel, MAX_LABEL } from "./link-store";

interface Props {
  label: string;
  t: Translate;
  onRename: (label: string) => Promise<boolean>;
}

/** The name the other devices see for this one (sent inside the encrypted hello). */
export function RenameField({ label, t, onRename }: Props) {
  const id = useId();
  const [value, setValue] = useState(label);
  const [feedback, setFeedback] = useState<MessageKey | null>(null);
  useEffect(() => setValue(label), [label]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const clean = cleanLabel(value);
    if (!clean || clean === label) return;
    setFeedback((await onRename(clean)) ? "link.name.saved" : "link.failed");
  };
  return (
    <form className="key-field" onSubmit={(event) => void submit(event)}>
      <label htmlFor={id}>{t("link.name.label")}</label>
      <input
        id={id}
        value={value}
        maxLength={MAX_LABEL}
        autoComplete="off"
        onChange={(event) => {
          setValue(event.target.value);
          setFeedback(null);
        }}
      />
      <div className="actions">
        <button type="submit">{t("link.name.save")}</button>
      </div>
      {feedback && (
        <p role="status" className={`feedback ${feedback === "link.failed" ? "error" : "ok"}`}>
          {t(feedback)}
        </p>
      )}
    </form>
  );
}
