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
  if (snapshot?.source === "lost") return "link.screen.lost";
  if (snapshot?.source === "none") return "link.screen.noSource";
  if (feed.rejected) return "link.screen.noTrack";
  if (feed.cues === null) return "link.screen.waitingCues";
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
