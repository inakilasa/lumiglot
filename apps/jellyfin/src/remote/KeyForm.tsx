import { type FormEvent, useState } from "react";
import { t } from "../shared/i18n";
import type { Subtitles } from "../shared/schemas";
import type { SubtitleActions } from "./useSubtitles";

interface Props {
  data: Subtitles;
  actions: SubtitleActions;
  isOpen: boolean;
}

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
        <label>
          {data.hasKey ? t.keyNew : t.key}
          <input
            type="password"
            autoComplete="off"
            required={!data.hasKey}
            pattern="\s*[A-Za-z0-9_\-]{8,128}\s*"
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
        </label>
        <label>
          {t.accountName}
          <input
            autoComplete="off"
            autoCapitalize="none"
            maxLength={200}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          {t.accountPassword}
          <input
            type="password"
            autoComplete="off"
            maxLength={200}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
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
