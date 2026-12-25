import { useState } from "react";
import type { Translate } from "../i18n/i18n";
import "./jellyfin.css";
import { apiFor, isFramed, useJellyfinConnection } from "./jellyfin-state";
import { itemTitle, type PlayingSession, playingSessions } from "./sessions";

type Look =
  | { phase: "idle" }
  | { phase: "busy" }
  | { phase: "error" }
  | { phase: "list"; sessions: PlayingSession[] };

/** Watch → "What plays on my Jellyfin": only this user's sessions playing a video (ADR-0017 §4). */
export function JellyfinWatchPanel({
  t,
  onPick,
}: {
  t: Translate;
  onPick: (session: PlayingSession) => void;
}) {
  const connection = useJellyfinConnection();
  const [look, setLook] = useState<Look>({ phase: "idle" });
  if (!connection || isFramed()) return null;

  const lookNow = async () => {
    setLook({ phase: "busy" });
    try {
      const api = await apiFor(connection.base, connection.deviceId, connection.token);
      setLook({
        phase: "list",
        sessions: playingSessions(await api.sessions(), connection.userId),
      });
    } catch {
      setLook({ phase: "error" });
    }
  };
  const sessions = look.phase === "list" ? look.sessions : [];
  return (
    <section className="step" aria-labelledby="jellyfin-watch-title">
      <h3 id="jellyfin-watch-title">{t("jellyfin.watchTitle")}</h3>
      <button type="button" disabled={look.phase === "busy"} onClick={() => void lookNow()}>
        {t(look.phase === "list" ? "jellyfin.lookAgain" : "jellyfin.look")}
      </button>
      <p role={look.phase === "error" ? "alert" : "status"} className="feedback">
        {look.phase === "busy"
          ? t("jellyfin.looking")
          : look.phase === "error"
            ? t("jellyfin.problem.unreachable")
            : look.phase === "list" && sessions.length === 0
              ? t("jellyfin.nothingPlaying")
              : look.phase === "list" && sessions.length > 1
                ? t("jellyfin.chooseOne")
                : ""}
      </p>
      {sessions.length > 0 && (
        <ul className="jellyfin-sessions">
          {sessions.map((session) => (
            <li key={session.id}>
              <button
                type="button"
                className={sessions.length === 1 ? "primary" : undefined}
                onClick={() => onPick(session)}
              >
                {t("jellyfin.follow")}: {itemTitle(session.item)}
                <span className="hint">
                  {session.device}
                  {session.client ? ` · ${session.client}` : ""}
                  {session.paused ? ` · ${t("jellyfin.paused")}` : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
