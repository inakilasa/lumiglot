import type { CatalogItem } from "@lumiglot/core";
import { filmColour } from "@lumiglot/ui";
import { type ReactNode, useEffect, useState } from "react";
import { PosterRow } from "../catalog/PosterRow";
import { rowsFor } from "../catalog/rows";
import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { LinkButton } from "../link/LinkButton";
import { hasCatalogKey } from "../settings/access";
import { Icon, type IconName } from "../ui/Icon";
import { UpdateNotice } from "../update/UpdateNotice";
import { HomeSearch } from "./HomeSearch";
import { languageName } from "./language-name";

interface Props {
  t: Translate;
  locale: string;
  /** Remembered titles (continue watching). */
  history: ReactNode;
  /** Nothing opened yet: the example is the cover of the screen. */
  newcomer: boolean;
  /** What plays on Jellyfin, when connected. */
  sourcePanel: ReactNode;
  /** Language of the example. */
  sampleLang: string;
  /** One-time notices (advanced mode because of old data, linked film). */
  notices: ReactNode;
  busy: boolean;
  onFile: () => void;
  onFind: () => void;
  /** Text for the catalog's search. */
  onSearch: (query: string) => void;
  /** A poster of the row on this screen. */
  onTitle: (item: CatalogItem) => void;
  onSample: () => void;
  /** Link a device. */
  onLink: () => void;
}

/** Whether the catalog's key is on this device: without it there are no posters to show here. */
function useHasCatalogKey(): boolean {
  const [has, setHas] = useState(false);
  useEffect(() => {
    void hasCatalogKey().then(setHas);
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
function SampleCover({
  t,
  help,
  busy,
  onSample,
}: Pick<Props, "t" | "busy" | "onSample"> & { help: string }) {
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
        <span>{help}</span>
        <span className="cover-play">
          <Icon name="play" />
        </span>
      </span>
    </button>
  );
}

const [TRENDING] = rowsFor(undefined, "en");

/** Ver: the last film as a cover, the ones before it, what is on now and the ways to choose another. */
export function WatchHome({
  t,
  locale,
  history,
  newcomer,
  sampleLang,
  sourcePanel,
  notices,
  busy,
  onFile,
  onFind,
  onSearch,
  onTitle,
  onSample,
  onLink,
}: Props) {
  const hasKey = useHasCatalogKey();
  const sampleHelp = fill(t("watchHome.sampleHelp"), { lang: languageName(locale, sampleLang) });
  return (
    <section className="screen" aria-labelledby="watch-home-title">
      <div className="home-head">
        <h2 id="watch-home-title">{t("watchHome.title")}</h2>
        <div className="home-actions">
          <LinkButton t={t} onClick={onLink} />
        </div>
      </div>
      <HomeSearch t={t} onSearch={(query) => (query ? onSearch(query) : onFind())} />
      <UpdateNotice t={t} />
      {notices}
      {sourcePanel}
      {history}
      {newcomer && <SampleCover t={t} help={sampleHelp} busy={busy} onSample={onSample} />}
      {hasKey && TRENDING && (
        <PosterRow
          row={TRENDING}
          targetLang="en"
          locale={locale}
          t={t}
          allLabel={t("catalog.title")}
          onPick={onTitle}
          onAll={onFind}
        />
      )}
      <section className="start" aria-labelledby="start-title">
        <h3 id="start-title">{t("watchHome.choose")}</h3>
        <ul className="start-ways">
          <Way
            icon="search"
            title={t("watchHome.find")}
            help={t(hasKey ? "watchHome.findReady" : "watchHome.findHelp")}
            onClick={onFind}
          />
          <Way
            icon="file"
            title={t("file.title")}
            help={t("watchHome.fileHelp")}
            onClick={onFile}
          />
          {!newcomer && (
            <Way
              icon="sample"
              title={t("watchHome.sample")}
              help={sampleHelp}
              onClick={onSample}
              disabled={busy}
            />
          )}
        </ul>
      </section>
    </section>
  );
}
