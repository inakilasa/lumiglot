import { filmColour } from "@lumiglot/ui";
import { useLayoutEffect, useState } from "react";
import { t } from "../shared/i18n";
import type { FilmProps } from "./film-props";
import { KeyWords } from "./KeyWords";
import { SavedList } from "./SavedList";
import { Subtitles } from "./Subtitles";
import { useFilm } from "./useFilm";
import { Watch } from "./Watch";

const TABS = ["watch", "before", "saved", "subtitles"] as const;
type Tab = (typeof TABS)[number];
const NAMES: Record<Tab, string> = {
  watch: t.tabWatch,
  before: t.tabBefore,
  saved: t.tabSaved,
  subtitles: t.tabSubtitles,
};

export function FilmScreen({
  offline,
  onOther,
  ...props
}: FilmProps & { offline: boolean; onOther: (() => void) | null }) {
  const { screen } = props.playing;
  const [tab, setTab] = useState<Tab>("watch");
  const state = useFilm(props.server, screen);
  const [film, episode] = screen.title.split(/ · (.*)/);
  useLayoutEffect(() => {
    document.documentElement.dataset.film = filmColour(screen.title);
    return () => {
      delete document.documentElement.dataset.film;
    };
  }, [screen.title]);
  return (
    <main className="film">
      <header>
        <div>
          <h1>{film}</h1>
          <p>{[episode, screen.device].filter(Boolean).join(" · ")}</p>
        </div>
        {onOther && (
          <button type="button" className="quiet" onClick={onOther}>
            {t.otherScreen}
          </button>
        )}
      </header>
      {offline && <p role="status">{t.offline}</p>}
      {tab === "watch" && (
        <Watch {...props} state={state} onSubtitles={() => setTab("subtitles")} />
      )}
      {tab === "before" && <KeyWords {...props} film={state.film} />}
      {tab === "saved" && <SavedList {...props} />}
      {tab === "subtitles" && <Subtitles key={screen.itemId} {...props} film={state.film} />}
      <nav>
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            aria-current={tab === name ? "page" : undefined}
            onClick={() => setTab(name)}
          >
            {NAMES[name]}
          </button>
        ))}
      </nav>
    </main>
  );
}
