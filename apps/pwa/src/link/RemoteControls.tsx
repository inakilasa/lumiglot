import type { CommandBlock } from "@lumiglot/link";
import { useState } from "react";
import type { Translate } from "../i18n/i18n";
import type { LinkService, LinkSnapshot } from "./link-service";
import "./remote-controls.css";

const STEP_MS = 10_000;

interface Props {
  service: LinkService | null;
  snapshot: LinkSnapshot | null;
  timeMs: number | null;
  t: Translate;
}

/**
 * Play, pause and 10-second jumps for a source that can take them (M8-T5a: a browser tab). Only the
 * buttons the source declared are shown; the link checks the rest (term, order, expiry) and a command
 * that cannot be sent says why instead of waiting (commands are never queued, ADR-0009 §4).
 */
export function RemoteControls({ service, snapshot, timeMs, t }: Props) {
  const [blocked, setBlocked] = useState<CommandBlock | null>(null);
  const remote = snapshot?.remote;
  if (!remote || !(remote.caps.play || remote.caps.pause || remote.caps.seek)) return null;
  const send = (kind: "play" | "pause" | "seek", positionMs?: number) => {
    const result = service?.device?.command(kind, positionMs);
    setBlocked(!result ? "not-linked" : "blocked" in result ? result.blocked : null);
  };
  const toggle = remote.playing ? "pause" : "play";
  const jump = (delta: number) => send("seek", Math.max(0, (timeMs ?? 0) + delta));
  return (
    <fieldset className="remote-controls">
      <legend className="visually-hidden">{t("link.remote.label")}</legend>
      {remote.caps.seek && timeMs !== null && (
        <button type="button" onClick={() => jump(-STEP_MS)}>
          {t("link.remote.back")}
        </button>
      )}
      {remote.caps[toggle] && (
        <button type="button" className="primary" onClick={() => send(toggle)}>
          {t(remote.playing ? "link.remote.pause" : "link.remote.play")}
        </button>
      )}
      {remote.caps.seek && timeMs !== null && (
        <button type="button" onClick={() => jump(STEP_MS)}>
          {t("link.remote.forward")}
        </button>
      )}
      <p className="hint" role="status">
        {blocked ? t(`link.remote.blocked.${blocked}`) : ""}
      </p>
    </fieldset>
  );
}
