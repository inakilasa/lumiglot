import type { Profile } from "@lumiglot/core";
import { useEffect, useRef, useState } from "react";
import type { ProfilePatch } from "../data/profile";
import type { Locale, Translate } from "../i18n/i18n";
import { JellyfinSettings } from "../jellyfin/JellyfinSettings";
import {
  disconnectStored,
  reloadConnection,
  useJellyfinConnection,
} from "../jellyfin/jellyfin-state";
import { useLinkService } from "../link/useLinkService";
import { Icon } from "../ui/Icon";
import type { UiMode } from "../ui-mode/features";
import { useUiMode } from "../ui-mode/UiModeContext";
import { keyStore } from "./access";
import { InterfaceSection } from "./InterfaceSection";
import { SearchKeysSection } from "./SearchKeysSection";
import { StudySection } from "./StudySection";
import { useKeys } from "./useKeys";

interface Props {
  t: Translate;
  locale: Locale;
  onLocale: (locale: Locale) => void;
  profile: Profile;
  onProfile: (patch: ProfilePatch) => void;
  onMode: (mode: UiMode) => void;
  onOpenDevices: () => void;
  onOpenTest: () => void;
}

/** Ajustes, by sections: interface, languages and level, online search, sources, devices, data. */
export function SettingsScreen(props: Props) {
  const { t, onOpenDevices } = props;
  const { mode, show } = useUiMode();
  const keys = useKeys();
  const [jellyfinLocal, setJellyfinLocal] = useState(false);
  const jellyfin = Boolean(useJellyfinConnection());
  const linked = useLinkService() !== null;
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => titleRef.current?.focus(), []);
  const clearAll = async () => {
    if (!window.confirm(t("settings.clearAllConfirm"))) return;
    // The Jellyfin session is ended on the server first, then every key goes.
    setJellyfinLocal((await disconnectStored()) === false);
    await keyStore().clearAll();
    reloadConnection();
    await keys.refresh();
  };

  return (
    <section className="screen settings" aria-labelledby="settings-title">
      <h2 id="settings-title" ref={titleRef} tabIndex={-1}>
        {t("settings.title")}
      </h2>
      {keys.storageError && (
        <p role="alert" className="feedback error">
          {t("settings.error.storage")}
        </p>
      )}
      <InterfaceSection
        mode={mode}
        onMode={props.onMode}
        locale={props.locale}
        onLocale={props.onLocale}
        t={t}
      />
      <StudySection
        profile={props.profile}
        onProfile={props.onProfile}
        locale={props.locale}
        onTest={props.onOpenTest}
        t={t}
      />
      <SearchKeysSection keys={keys} t={t} />
      {show("jellyfin", jellyfin) && (
        <section className="section" aria-labelledby="settings-jellyfin">
          <h3 id="settings-jellyfin">{t("jellyfin.title")}</h3>
          <JellyfinSettings t={t} />
        </section>
      )}
      {show("linkedDevices", linked) && (
        <section className="section" aria-labelledby="settings-devices">
          <h3 id="settings-devices">{t("settings.devices")}</h3>
          <p className="hint">{t("settings.devicesHelp")}</p>
          <button type="button" onClick={onOpenDevices}>
            <Icon name="devices" />
            {t("settings.devices")}
          </button>
        </section>
      )}
      <section className="section" aria-labelledby="settings-data">
        <h3 id="settings-data">{t("settings.data")}</h3>
        <button type="button" className="danger" onClick={clearAll}>
          {t("settings.clearAll")}
        </button>
        {jellyfinLocal && (
          <p role="status" className="feedback">
            {t("jellyfin.disconnectedLocal")}
          </p>
        )}
      </section>
      <section className="section" aria-labelledby="settings-credits">
        <h3 id="settings-credits">{t("settings.credits")}</h3>
        <p className="hint">{t("app.status")}</p>
        <p className="attribution">{t("settings.tmdbAttribution")}</p>
        <p className="attribution">
          {t("settings.frequencyAttribution")}{" "}
          <a href="https://github.com/hermitdave/FrequencyWords" rel="noreferrer" target="_blank">
            FrequencyWords
          </a>{" "}
          (Hermit Dave, OpenSubtitles 2018) ·{" "}
          <a
            href="https://creativecommons.org/licenses/by-sa/4.0/"
            rel="noreferrer"
            target="_blank"
          >
            CC BY-SA 4.0
          </a>
        </p>
        <p className="attribution">{t("settings.fontAttribution")}</p>
      </section>
    </section>
  );
}
