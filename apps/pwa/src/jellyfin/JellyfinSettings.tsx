import { useState } from "react";
import type { Translate } from "../i18n/i18n";
import { JellyfinConnect } from "./JellyfinConnect";
import { disconnect, isFramed, useJellyfinConnection } from "./jellyfin-state";

/** Settings → Jellyfin: connect, status, disconnect (ADR-0017 §3). */
export function JellyfinSettings({ t }: { t: Translate }) {
  const connection = useJellyfinConnection();
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState<"revoked" | "local" | null>(null);

  if (isFramed()) return <p className="hint">{t("jellyfin.framed")}</p>;
  if (connection === undefined) return null;
  const feedback = left && (
    <p role="status" className="feedback ok">
      {t(left === "revoked" ? "jellyfin.disconnected" : "jellyfin.disconnectedLocal")}
    </p>
  );
  if (!connection) {
    return (
      <>
        {feedback}
        <JellyfinConnect t={t} />
      </>
    );
  }
  const leave = async () => {
    setBusy(true);
    try {
      setLeft((await disconnect(connection)) ? "revoked" : "local");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="step">
      <p role="status">
        {t("jellyfin.connectedTo")}{" "}
        <strong>{connection.serverName || t("jellyfin.unnamed")}</strong> ·{" "}
        <span className="break-anywhere">{connection.base}</span>
      </p>
      <p className="hint">{t("jellyfin.tokenHelp")}</p>
      <button type="button" className="danger" disabled={busy} onClick={() => void leave()}>
        {t("jellyfin.disconnect")}
      </button>
    </div>
  );
}
