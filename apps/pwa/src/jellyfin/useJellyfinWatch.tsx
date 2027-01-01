// App glue for Jellyfin (ADR-0017 §7): pick a session, find its subtitles, follow its time.
import type { Profile, StoredTrack } from "@lumiglot/core";
import type { SubtitleMode } from "@lumiglot/nlp";
import { useCallback, useMemo, useState } from "react";
import type { Translate } from "../i18n/i18n";
import type { SourceControl } from "../link/useLinkSource";
import type { PlayerClock } from "../player/useClock";
import { chosenMode } from "../player/useSubtitleMode";
import type { Selection } from "../watch/flow";
import { defaultStudyLang, readLastLang } from "../watch/study-lang";
import { JellyfinLine } from "./JellyfinLine";
import { useJellyfinConnection } from "./jellyfin-state";
import type { ScreenMode } from "./protocol";
import type { PlayingItem, PlayingSession } from "./sessions";
import { searchTextFor, selectionForItem } from "./title";
import { useJellyfinSource } from "./useJellyfinSource";

/** The same mode, as the plugin of the server calls it. */
const ON_TV: Record<SubtitleMode, ScreenMode> = {
  original: "original",
  native: "dual",
  hardWords: "words",
};

interface Options {
  clock: PlayerClock;
  track: StoredTrack | null;
  profile: Profile;
  t: Translate;
  /** A clear catalog match: the subtitle search starts by itself. */
  onSearch: (selection: Selection, lang: string) => void;
  /** No clear match: the title search box is filled with this text. */
  onPrefill: (text: string) => void;
}

export function useJellyfinWatch({ clock, track, profile, t, onSearch, onPrefill }: Options) {
  const { targetLang } = profile;
  const connection = useJellyfinConnection();
  const [followed, setFollowed] = useState<{ sessionId: string; itemId: string } | null>(null);
  const source = useJellyfinSource(
    connection,
    followed?.sessionId ?? null,
    clock,
    track?.id ?? null,
    track && ON_TV[chosenMode(profile, Boolean(track.native))],
  );

  const findFor = useCallback(
    async (item: PlayingItem) => {
      const selection = await selectionForItem(item);
      if (selection) onSearch(selection, defaultStudyLang(targetLang, readLastLang()));
      else onPrefill(searchTextFor(item));
    },
    [onSearch, onPrefill, targetLang],
  );
  const pick = useCallback(
    async (session: PlayingSession) => {
      setFollowed({ sessionId: session.id, itemId: session.item.id });
      await findFor(session.item);
    },
    [findFor],
  );
  const { view, caps, command, wake } = source;
  const control = useMemo<SourceControl | undefined>(
    () => (followed ? { caps, onCommand: command } : undefined),
    [followed, caps, command],
  );
  const current = view?.session;
  const line =
    followed && view ? (
      <JellyfinLine
        view={view}
        openItemId={followed.itemId}
        canCommand={caps.play || caps.pause || caps.seek}
        t={t}
        onFindSubtitles={() => current && void pick(current)}
        onLookAgain={wake}
        onStop={() => setFollowed(null)}
      />
    ) : null;
  return { playerClock: source.playerClock, line, control, pick, connected: Boolean(connection) };
}
