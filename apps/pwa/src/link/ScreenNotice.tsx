import type { MessageKey, Translate } from "../i18n/i18n";
import type { LinkSnapshot } from "./link-service";
import type { ScreenFeed } from "./useScreenFeed";

/** The one calm sentence about what is happening, most important first. Nothing when all is well. */
export function screenNoticeKey(
  snapshot: LinkSnapshot | null,
  feed: ScreenFeed,
): MessageKey | null {
  if (snapshot?.source === "self") return "link.screen.isSource";
  if (feed.held) return "link.screen.held";
  if (feed.timeMs === null) return "link.screen.waitingPhone";
  if (snapshot?.problem === "offline" || snapshot?.problem === "network") {
    return "link.screen.offline";
  }
  const tab = snapshot?.sourceTab === true;
  if (snapshot?.source === "lost") return tab ? "link.screen.lostTab" : "link.screen.lost";
  if (snapshot?.sourceLeft) return tab ? "link.screen.noSourceTab" : "link.screen.noSource";
  if (feed.rejected) return tab ? "link.screen.noTrackTab" : "link.screen.noTrack";
  if (feed.cues === null) return tab ? "link.screen.waitingCuesTab" : "link.screen.waitingCues";
  return null;
}

export function ScreenNotice({
  snapshot,
  feed,
  t,
}: {
  snapshot: LinkSnapshot | null;
  feed: ScreenFeed;
  t: Translate;
}) {
  const key = screenNoticeKey(snapshot, feed);
  return (
    <p role="status" className={key ? "screen-notice" : "visually-hidden"}>
      {key ? t(key) : ""}
    </p>
  );
}
