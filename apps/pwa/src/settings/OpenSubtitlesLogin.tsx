import { useState } from "react";
import type { MessageKey, Translate } from "../i18n/i18n";
import { errorMessage, loginOpenSubtitles } from "./access";

interface Props {
  loggedIn: boolean;
  canLogIn: boolean;
  t: Translate;
  onChange: () => void;
  onLogout: () => Promise<void>;
}

/** The password is sent once (through the relay) for a token and never stored. */
export function OpenSubtitlesLogin({ loggedIn, canLogIn, t, onChange, onLogout }: Props) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; key: MessageKey } | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await loginOpenSubtitles(username.trim(), password);
      setMessage({ ok: true, key: "settings.os.loggedIn" });
      onChange();
    } catch (error) {
      setMessage({ ok: false, key: errorMessage(error) });
    } finally {
      setPassword("");
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    try {
      await onLogout();
      setMessage(null);
      onChange();
    } catch (error) {
      setMessage({ ok: false, key: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  const feedback = (
    <p
      role={message && !message.ok ? "alert" : "status"}
      aria-live="polite"
      className={`feedback ${message ? (message.ok ? "ok" : "error") : ""}`}
    >
      {message ? t(message.key) : ""}
    </p>
  );

  if (loggedIn) {
    return (
      <div className="actions">
        <p className="key-status">{t("settings.os.loggedIn")}</p>
        <button type="button" disabled={busy} onClick={logout}>
          {t("settings.os.logout")}
        </button>
        {feedback}
      </div>
    );
  }

  return (
    <form className="login" onSubmit={submit}>
      <p className="hint">{t("settings.os.loginHelp")}</p>
      <label>
        {t("settings.os.username")}
        <input
          value={username}
          autoComplete="username"
          onChange={(e) => setUsername(e.target.value)}
        />
      </label>
      <label>
        {t("settings.os.password")}
        <input
          type="password"
          value={password}
          autoComplete="current-password"
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <button type="submit" disabled={busy || !canLogIn || !username.trim() || !password}>
        {t("settings.os.login")}
      </button>
      {feedback}
    </form>
  );
}
