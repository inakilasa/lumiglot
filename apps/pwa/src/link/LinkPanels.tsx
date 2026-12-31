import { useEffect, useRef } from "react";
import "./link.css";
import type { Translate } from "../i18n/i18n";
import { CodePanel } from "./CodePanel";
import { ConfirmPanel, isSafariTabOnIos } from "./ConfirmPanel";
import { DevicePanel } from "./DevicePanel";
import { IdlePanel } from "./IdlePanel";
import { LinkFactsPanel } from "./LinkFactsPanel";
import { PastePanel } from "./PastePanel";
import { QrPanel } from "./QrPanel";
import { ScanPanel } from "./ScanPanel";
import { useCodeSupport } from "./useCodeSupport";
import { useLinkService, useLinkSnapshot } from "./useLinkService";
import { usePairing } from "./usePairing";

interface Props {
  locale: string;
  t: Translate;
  /** Opens this device as a subtitle screen. Absent over a film: this device is its remote. */
  onOpenScreen?: () => void;
}

const PANELS = new Set(["confirm", "showing", "scanning", "pasting", "code"]);

/** Linking and the linked devices: the body of their screen, and of the player's panel. */
export default function LinkPanels({ locale, t, onOpenScreen }: Props) {
  const service = useLinkService();
  const snapshot = useLinkSnapshot(service);
  // Over a film, a link the app is opened with goes to the linked-devices screen, not here.
  const pairing = usePairing(service, t, onOpenScreen !== undefined);
  const { view, notice } = pairing;
  const codeSupported = useCodeSupport();
  const actionsRef = useRef<HTMLHeadingElement>(null);
  const inPanel = PANELS.has(view.kind);
  const wasInPanel = useRef(false);
  useEffect(() => {
    // Back from a panel (Done, Cancel, Stop…): focus where the next step starts.
    if (wasInPanel.current && !inPanel) actionsRef.current?.focus();
    wasInPanel.current = inPanel;
  }, [inPanel]);

  return (
    <div className="linked-devices">
      <p role="status" className={notice ? `feedback ${notice.tone}` : "visually-hidden"}>
        {notice ? t(notice.key) : ""}
      </p>
      {view.kind === "confirm" ? (
        <ConfirmPanel
          replaces={view.replaces}
          inSafariTab={view.from === "opened" && isSafariTabOnIos()}
          t={t}
          onConfirm={pairing.confirm}
          onCancel={pairing.cancel}
        />
      ) : view.kind === "showing" && service ? (
        <QrPanel secret={service.secret} t={t} onDone={pairing.cancel} />
      ) : view.kind === "scanning" ? (
        <ScanPanel
          error={view.error}
          t={t}
          onText={pairing.scanned}
          onCameraFailed={pairing.cameraFailed}
          onCancel={pairing.cancel}
        />
      ) : view.kind === "code" ? (
        <CodePanel
          key={view.role}
          role={view.role}
          t={t}
          onFinished={pairing.codeFinished}
          onClose={pairing.cancel}
        />
      ) : view.kind === "pasting" ? (
        <PastePanel error={view.error} t={t} onSubmit={pairing.pasted} onCancel={pairing.cancel} />
      ) : (
        <>
          {service && snapshot && (
            <DevicePanel
              snapshot={snapshot}
              locale={locale}
              t={t}
              onRename={(label) => service.rename(label)}
              onUnlink={() => void pairing.unlink()}
              onReplace={() => void pairing.replace()}
            />
          )}
          {onOpenScreen && service && snapshot?.source !== "self" && (
            <section className="link-panel" aria-labelledby="link-screen-title">
              <h3 id="link-screen-title">{t("link.screen.title")}</h3>
              <p className="hint">{t("link.screen.help")}</p>
              <button type="button" className="primary" onClick={onOpenScreen}>
                {t("link.screen.open")}
              </button>
            </section>
          )}
          {service && <LinkFactsPanel service={service} t={t} />}
          <IdlePanel
            view={view}
            headingRef={actionsRef}
            t={t}
            onShow={() => void pairing.show()}
            onScan={pairing.scan}
            onPaste={pairing.paste}
            codeSupported={codeSupported}
            onShowCode={pairing.showCode}
            onEnterCode={pairing.enterCode}
          />
        </>
      )}
      <p className="hint">{t("link.privacy")}</p>
    </div>
  );
}
