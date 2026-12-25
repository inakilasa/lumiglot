import { useCallback, useEffect, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { JellyfinSettings } from "../jellyfin/JellyfinSettings";
import { disconnectStored, reloadConnection } from "../jellyfin/jellyfin-state";
import {
  errorMessage,
  keyStore,
  type OpenSubtitlesSession,
  openSubtitles,
  openSubtitlesSession,
  testOpenSubtitles,
  testTmdb,
  tmdbProvider,
} from "./access";
import { KeyField } from "./KeyField";
import { OpenSubtitlesLogin } from "./OpenSubtitlesLogin";

const TMDB_KEY = "readAccessToken";

export function SettingsScreen({ t, onOpenDevices }: { t: Translate; onOpenDevices: () => void }) {
  const [tmdbSet, setTmdbSet] = useState<string[]>([]);
  const [osSet, setOsSet] = useState<string[]>([]);
  const [session, setSession] = useState<OpenSubtitlesSession>({ loggedIn: false });
  const [storageError, setStorageError] = useState(false);
  const [jellyfinLocal, setJellyfinLocal] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const refresh = useCallback(async () => {
    try {
      setTmdbSet(await keyStore().status(tmdbProvider.id));
      setOsSet(await keyStore().status(openSubtitles.id));
      setSession(await openSubtitlesSession());
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, []);
  useEffect(() => {
    titleRef.current?.focus();
    void refresh();
  }, [refresh]);
  const removeOpenSubtitlesKey = async () => {
    // A login token without its API key is useless and would linger: drop both.
    await keyStore().remove(openSubtitles.id, "loginToken");
    await remover(openSubtitles.id, "apiKey")();
  };

  const saver = (providerId: string, name: string) => async (value: string) => {
    await keyStore().save(providerId, name, value);
    await refresh();
  };
  const remover = (providerId: string, name: string) => async () => {
    await keyStore().remove(providerId, name);
    await refresh();
  };
  const clearAll = async () => {
    if (!window.confirm(t("settings.clearAllConfirm"))) return;
    // The Jellyfin session is ended on the server first, then every key goes.
    setJellyfinLocal((await disconnectStored()) === false);
    await keyStore().clearAll();
    reloadConnection();
    await refresh();
  };

  return (
    <section className="settings" aria-labelledby="settings-title">
      <h2 id="settings-title" ref={titleRef} tabIndex={-1}>
        {t("settings.title")}
      </h2>
      {storageError && (
        <p role="alert" className="feedback error">
          {t("settings.error.storage")}
        </p>
      )}
      <h3>{t("settings.devices")}</h3>
      <p className="hint">{t("settings.devicesHelp")}</p>
      <div className="actions">
        <button type="button" onClick={onOpenDevices}>
          {t("settings.devices")}
          <span aria-hidden="true"> →</span>
        </button>
      </div>

      <h3>{t("jellyfin.title")}</h3>
      <JellyfinSettings t={t} />

      <p className="hint">{t("settings.privacy")}</p>

      <h3>TMDB</h3>
      <KeyField
        label={t("settings.tmdb.label")}
        help={t("settings.tmdb.help")}
        isSet={tmdbSet.includes(TMDB_KEY)}
        t={t}
        onSave={saver(tmdbProvider.id, TMDB_KEY)}
        onRemove={remover(tmdbProvider.id, TMDB_KEY)}
        onTest={testTmdb}
        errorOf={errorMessage}
      />

      <h3>OpenSubtitles</h3>
      <KeyField
        label={t("settings.os.label")}
        help={t("settings.os.help")}
        isSet={osSet.includes("apiKey")}
        t={t}
        onSave={saver(openSubtitles.id, "apiKey")}
        onRemove={removeOpenSubtitlesKey}
        onTest={testOpenSubtitles}
        testOkKey="settings.os.testOk"
        errorOf={errorMessage}
      />
      <OpenSubtitlesLogin
        session={session}
        canLogIn={osSet.includes("apiKey")}
        t={t}
        onChange={() => void refresh()}
        onLogout={remover(openSubtitles.id, "loginToken")}
      />

      <button type="button" className="danger" onClick={clearAll}>
        {t("settings.clearAll")}
      </button>
      {jellyfinLocal && (
        <p role="status" className="feedback">
          {t("jellyfin.disconnectedLocal")}
        </p>
      )}
      <p className="attribution">{t("settings.tmdbAttribution")}</p>
      <p className="attribution">
        {t("settings.frequencyAttribution")}{" "}
        <a href="https://github.com/hermitdave/FrequencyWords" rel="noreferrer" target="_blank">
          FrequencyWords
        </a>{" "}
        (Hermit Dave, OpenSubtitles 2018) ·{" "}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noreferrer" target="_blank">
          CC BY-SA 4.0
        </a>
      </p>
    </section>
  );
}
