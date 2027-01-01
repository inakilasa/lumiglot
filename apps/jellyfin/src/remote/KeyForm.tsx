import { type ComponentProps, type FormEvent, useState } from "react";
import { t } from "../shared/i18n";
import type { Subtitles } from "../shared/schemas";
import type { SubtitleActions } from "./useSubtitles";

interface Props {
  data: Subtitles;
  actions: SubtitleActions;
  isOpen: boolean;
}

type FieldProps = ComponentProps<"input"> & { label: string; onText: (text: string) => void };

const Field = ({ label, onText, ...input }: FieldProps) => (
  <label>
    {label}
    <input autoComplete="off" {...input} onChange={(event) => onText(event.target.value)} />
  </label>
);

/** The person's own OpenSubtitles key and, for more downloads a day, their account. */
export function KeyForm({ data, actions, isOpen }: Props) {
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const save = async (event: FormEvent) => {
    event.preventDefault();
    const saved = await actions.account("Account", { key: key.trim() || null, name, password });
    setPassword("");
    if (saved) setKey("");
  };
  return (
    <details open={isOpen || undefined}>
      <summary>{data.hasKey ? t.keySaved : t.keyTitle}</summary>
      <p>{t.keyText}</p>
      {data.hasKey && <p>{data.signedIn ? t.accountOn : t.accountOff}</p>}
      <form onSubmit={(event) => void save(event)}>
        <Field
          label={data.hasKey ? t.keyNew : t.key}
          type="password"
          required={!data.hasKey}
          pattern="\s*[A-Za-z0-9_\-]{8,128}\s*"
          value={key}
          onText={setKey}
        />
        <Field
          label={t.accountName}
          autoCapitalize="none"
          maxLength={200}
          value={name}
          onText={setName}
        />
        <Field
          label={t.accountPassword}
          type="password"
          maxLength={200}
          value={password}
          onText={setPassword}
        />
        <button type="submit" className="main-action">
          {t.save}
        </button>
        {data.hasKey && (
          <button
            type="button"
            className="quiet"
            onClick={() => void actions.account("Account/Forget", {})}
          >
            {t.forgetKey}
          </button>
        )}
      </form>
    </details>
  );
}
