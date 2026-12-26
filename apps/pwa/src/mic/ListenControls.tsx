import type { ReactNode } from "react";
import type { Translate } from "../i18n/i18n";
import { ListenNotice } from "./ListenNotice";
import type { useListening } from "./useListening";

interface Props {
  phase: ReturnType<typeof useListening>["phase"];
  /** The privacy notice is open (first use of the microphone). */
  reading: boolean;
  /** "Identify again", when there is something to identify again. */
  identify: ReactNode;
  canIdentify: boolean;
  /** The speech model offered before the first search, if any. */
  offer: ReactNode;
  onStop: () => void;
  onBegin: () => void;
  onCancelNotice: () => void;
  onAccept: () => void;
  t: Translate;
}

/** Listening now (state, Identify again, Stop), the privacy notice, or the way to start. */
export function ListenControls(p: Props) {
  const { t } = p;
  if (p.phase !== "idle")
    return (
      <>
        <p className="listening-indicator" role="status">
          <span className="listening-dot" aria-hidden="true" />
          {t(`listen.phase.${p.phase}`)}
        </p>
        <p className="hint">{t("listen.onDevice")}</p>
        {p.identify}
        <button type="button" className={p.canIdentify ? undefined : "primary"} onClick={p.onStop}>
          {t("listen.stop")}
        </button>
      </>
    );
  if (p.reading) return <ListenNotice onCancel={p.onCancelNotice} onAccept={p.onAccept} t={t} />;
  return (
    <>
      <p className="hint">{t("listen.help")}</p>
      {p.offer && (
        <>
          <p className="listen-note">{t("listen.noModelOffer")}</p>
          {p.offer}
        </>
      )}
      {p.identify}
      <button type="button" className={p.canIdentify ? undefined : "primary"} onClick={p.onBegin}>
        {t("listen.start")}
      </button>
    </>
  );
}
