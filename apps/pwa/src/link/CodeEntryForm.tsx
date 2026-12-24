import { type CodeError, parsePairingCode } from "@lumiglot/link";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";

interface Props {
  t: Translate;
  onCode: (code: string) => void;
  onCancel: () => void;
}

/**
 * The other device's code. Number pad on phones, no autocorrect, 16 px+ text so iOS does not
 * zoom; spaces and dashes (also when pasted) are ignored; the check digit catches typos here.
 */
export function CodeEntryForm({ t, onCode, onCancel }: Props) {
  const id = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState<CodeError | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parsePairingCode(text);
    if (parsed.ok) onCode(parsed.code);
    else {
      setError(parsed.error);
      input.current?.focus();
    }
  };
  return (
    <form className="link-panel code-entry" onSubmit={submit} aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} ref={title} tabIndex={-1}>
        {t("link.code.enterTitle")}
      </h3>
      <label htmlFor={id}>{t("link.code.enterLabel")}</label>
      <p className="hint" id={`${id}-help`}>
        {t("link.code.enterHelp")}
      </p>
      <input
        id={id}
        ref={input}
        className="code-input"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="go"
        maxLength={40}
        value={text}
        aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
        aria-invalid={error ? true : undefined}
        onChange={(event) => {
          setText(event.target.value);
          setError(null);
        }}
      />
      {error && (
        <p role="alert" id={`${id}-error`} className="feedback error">
          {t(`link.code.error.${error}`)}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="primary">
          {t("link.code.enterSubmit")}
        </button>
        <button type="button" onClick={onCancel}>
          {t("link.cancel")}
        </button>
      </div>
    </form>
  );
}
