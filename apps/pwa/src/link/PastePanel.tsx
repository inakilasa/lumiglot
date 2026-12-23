import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";
import type { PairLinkError } from "./pair-link";

interface Props {
  error: PairLinkError | null;
  t: Translate;
  onSubmit: (text: string) => void;
  onCancel: () => void;
}

export function PastePanel({ error, t, onSubmit, onCancel }: Props) {
  const id = useId();
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => input.current?.focus(), []);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(text);
  };
  return (
    <form className="link-panel" onSubmit={submit}>
      <label htmlFor={id}>{t("link.paste.label")}</label>
      <p className="hint" id={`${id}-help`}>
        {t("link.paste.help")}
      </p>
      <textarea
        id={id}
        ref={input}
        rows={3}
        value={text}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        aria-describedby={`${id}-help`}
        aria-invalid={error ? true : undefined}
        onChange={(event) => setText(event.target.value)}
      />
      {error && (
        <p role="alert" className="feedback error">
          {t(`link.error.${error}`)}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="primary">
          {t("link.paste.submit")}
        </button>
        <button type="button" onClick={onCancel}>
          {t("link.cancel")}
        </button>
      </div>
    </form>
  );
}
