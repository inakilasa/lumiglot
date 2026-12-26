import { type ReactNode, useEffect, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { keyStore, tmdbProvider } from "../settings/access";
import { Icon, type IconName } from "../ui/Icon";
import { UpdateNotice } from "../update/UpdateNotice";

interface Props {
  t: Translate;
  /** Remembered titles (continue watching). */
  history: ReactNode;
  /** What plays on Jellyfin, when connected. */
  sourcePanel: ReactNode;
  /** One-time notices (advanced mode because of old data, linked film). */
  notices: ReactNode;
  busy: boolean;
  onFile: () => void;
  onFind: () => void;
  onSample: () => void;
}

/** Whether the search key is already on this device: the search row says what it needs. */
function useHasSearchKey(): boolean | null {
  const [has, setHas] = useState<boolean | null>(null);
  useEffect(() => {
    keyStore()
      .status(tmdbProvider.id)
      .then((names) => setHas(names.length > 0))
      .catch(() => setHas(false));
  }, []);
  return has;
}

function Way({
  icon,
  title,
  help,
  onClick,
  disabled,
}: {
  icon: IconName;
  title: string;
  help: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <li>
      <button type="button" className="start-way" onClick={onClick} disabled={disabled}>
        <Icon name={icon} />
        <strong>{title}</strong>
        <span>{help}</span>
      </button>
    </li>
  );
}

/** Ver: continue a film, or choose one in one of three ways. */
export function WatchHome({
  t,
  history,
  sourcePanel,
  notices,
  busy,
  onFile,
  onFind,
  onSample,
}: Props) {
  const hasKey = useHasSearchKey();
  return (
    <section className="screen" aria-labelledby="watch-home-title">
      <h2 id="watch-home-title">{t("watchHome.title")}</h2>
      <UpdateNotice t={t} />
      {notices}
      {sourcePanel}
      {history}
      <section className="section" aria-labelledby="start-title">
        <h3 id="start-title">{t("watchHome.choose")}</h3>
        <ul className="start-ways">
          <Way
            icon="file"
            title={t("file.title")}
            help={t("watchHome.fileHelp")}
            onClick={onFile}
          />
          <Way
            icon="search"
            title={t("watchHome.find")}
            help={t(hasKey ? "watchHome.findReady" : "watchHome.findHelp")}
            onClick={onFind}
          />
          <Way
            icon="sample"
            title={t("watchHome.sample")}
            help={t("watchHome.sampleHelp")}
            onClick={onSample}
            disabled={busy}
          />
        </ul>
      </section>
    </section>
  );
}
