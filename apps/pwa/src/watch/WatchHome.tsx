import { type ReactNode, useEffect, useState } from "react";
import { filmColour } from "../app/film-colour";
import type { Translate } from "../i18n/i18n";
import { keyStore, tmdbProvider } from "../settings/access";
import { Icon, type IconName } from "../ui/Icon";
import { UpdateNotice } from "../update/UpdateNotice";

interface Props {
  t: Translate;
  /** Remembered titles (continue watching). */
  history: ReactNode;
  /** Nothing opened yet: the example is the cover of the screen. */
  newcomer: boolean;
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

/** For a newcomer the first film is one tap away: the example, as the cover of the screen. */
function SampleCover({ t, busy, onSample }: Pick<Props, "t" | "busy" | "onSample">) {
  return (
    <button
      type="button"
      className="cover on-field"
      data-film={filmColour(t("sample.title"))}
      onClick={onSample}
      disabled={busy}
    >
      <strong className="cover-title">{t("watchHome.sample")}</strong>
      <span className="cover-foot">
        <span>{t("watchHome.sampleHelp")}</span>
        <span className="cover-play">
          <Icon name="play" />
        </span>
      </span>
    </button>
  );
}

/** Ver: the last film as a cover, the ones before it, and three ways to choose another. */
export function WatchHome({
  t,
  history,
  newcomer,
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
      {newcomer && <SampleCover t={t} busy={busy} onSample={onSample} />}
      <section className="start" aria-labelledby="start-title">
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
          {!newcomer && (
            <Way
              icon="sample"
              title={t("watchHome.sample")}
              help={t("watchHome.sampleHelp")}
              onClick={onSample}
              disabled={busy}
            />
          )}
        </ul>
      </section>
    </section>
  );
}
