import type { MessageKey, Translate } from "../i18n/i18n";
import "./jellyfin.css";
import type { FollowStatus, FollowView } from "./follow-loop";
import { itemTitle } from "./sessions";

const STATUS_KEYS: Record<FollowStatus, MessageKey> = {
  starting: "jellyfin.status.starting",
  following: "jellyfin.status.following",
  trouble: "jellyfin.status.trouble",
  ended: "jellyfin.status.ended",
  "signed-out": "jellyfin.status.signedOut",
};

const NOTICE_KEYS: Record<NonNullable<FollowView["notice"]>, MessageKey> = {
  unconfirmed: "jellyfin.command.unconfirmed",
  refused: "jellyfin.command.refused",
  failed: "jellyfin.command.failed",
};

interface Props {
  view: FollowView;
  /** The item whose subtitles are open; another one playing offers a new search. */
  openItemId: string | null;
  canCommand: boolean;
  t: Translate;
  onFindSubtitles: () => void;
  onLookAgain: () => void;
  onStop: () => void;
}

/** In the player: which Jellyfin session drives the time, and what happened to commands. */
export function JellyfinLine({
  view,
  openItemId,
  canCommand,
  t,
  onFindSubtitles,
  onLookAgain,
  onStop,
}: Props) {
  const { session, status } = view;
  const paused = status === "following" && view.anchor?.paused;
  const otherItem = session && openItemId !== null && session.item.id !== openItemId;
  const notice: MessageKey | null = view.pending
    ? "jellyfin.command.pending"
    : view.notice
      ? NOTICE_KEYS[view.notice]
      : null;
  return (
    <div className="jellyfin-line">
      <p role="status">
        {t(STATUS_KEYS[status])}
        {session ? ` · ${session.device}` : ""}
        {paused ? ` · ${t("jellyfin.paused")}` : ""}
      </p>
      {notice && (
        <p
          role={view.notice ? "alert" : "status"}
          className={view.notice ? "feedback error" : "feedback"}
        >
          {t(notice)}
        </p>
      )}
      {status === "following" && !canCommand && <p className="hint">{t("jellyfin.noCommands")}</p>}
      {otherItem && session && (
        <p>
          {t("jellyfin.nowPlaying")} {itemTitle(session.item)}{" "}
          <button type="button" onClick={onFindSubtitles}>
            {t("jellyfin.findSubtitles")}
          </button>
        </p>
      )}
      <div className="actions">
        {(status === "ended" || status === "trouble") && (
          <button type="button" onClick={onLookAgain}>
            {t("jellyfin.lookAgain")}
          </button>
        )}
        <button type="button" onClick={onStop}>
          {t("jellyfin.stop")}
        </button>
      </div>
    </div>
  );
}
