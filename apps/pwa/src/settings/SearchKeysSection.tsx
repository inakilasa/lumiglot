import type { Translate } from "../i18n/i18n";
import { openSubtitles } from "./access";
import { KeySetup } from "./KeySetup";
import { OpenSubtitlesLogin } from "./OpenSubtitlesLogin";
import type { useKeys } from "./useKeys";

/** Settings → Online search: the two keys, each explained step by step, and the optional login. */
export function SearchKeysSection({ keys, t }: { keys: ReturnType<typeof useKeys>; t: Translate }) {
  return (
    <section className="section" aria-labelledby="settings-search">
      <h3 id="settings-search">{t("settings.search")}</h3>
      <p className="hint">{t("settings.searchHelp")}</p>
      <p className="hint">{t("settings.privacy")}</p>
      <h4>TMDB</h4>
      <KeySetup which="tmdb" keys={keys} t={t} />
      <h4>OpenSubtitles</h4>
      <KeySetup which="os" keys={keys} t={t} />
      <OpenSubtitlesLogin
        session={keys.session}
        canLogIn={keys.hasOs}
        t={t}
        onChange={() => void keys.refresh()}
        onLogout={keys.remover(openSubtitles.id, "loginToken")}
      />
    </section>
  );
}
