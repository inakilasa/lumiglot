import { useEffect, useRef } from "react";
import "./link.css";
import type { Translate } from "../i18n/i18n";
import { ConfirmPanel, isSafariTabOnIos } from "./ConfirmPanel";
import { DevicePanel } from "./DevicePanel";
import { PastePanel } from "./PastePanel";
import { QrPanel } from "./QrPanel";
import { ScanPanel } from "./ScanPanel";
import { useLinkService, useLinkSnapshot } from "./useLinkService";
import { usePairing } from "./usePairing";

interface Props {
  locale: string;
  t: Translate;
  onBack: () => void;
}

export default function LinkedDevicesScreen({ locale, t, onBack }: Props) {
  const service = useLinkService();
  const snapshot = useLinkSnapshot(service);
  const pairing = usePairing(service, t);
  const { view } = pairing;
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => titleRef.current?.focus(), []);

  return (
    <section className="settings linked-devices" aria-labelledby="link-title">
      <button type="button" className="link-back" onClick={onBack}>
        ← {t("link.back")}
      </button>
      <h2 id="link-title" ref={titleRef} tabIndex={-1}>
        {t("link.title")}
      </h2>
      <p>{t("link.intro")}</p>
      <p className="hint">{t("link.privacy")}</p>
      {pairing.notice && (
        <p role="status" className="feedback ok">
          {t(pairing.notice)}
        </p>
      )}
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
      ) : view.kind === "pasting" ? (
        <PastePanel error={view.error} t={t} onSubmit={pairing.pasted} onCancel={pairing.cancel} />
      ) : (
        <>
          {view.kind === "camera" && (
            <p role="alert" className="feedback error">
              {t(`link.camera.${view.problem}`)}
            </p>
          )}
          {view.kind === "opened-bad" && (
            <p role="alert" className="feedback error">
              {t("link.opened.bad")} {t(`link.error.${view.error}`)}
            </p>
          )}
          {view.kind === "already" && <p role="status">{t("link.already")}</p>}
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
          <section className="link-panel" aria-labelledby="link-actions-title">
            <h3 id="link-actions-title">{t("link.actions.label")}</h3>
            <p className="hint">{t("link.actions.help")}</p>
            <div className="link-actions">
              <button type="button" className="primary" onClick={() => void pairing.show()}>
                {t("link.action.show")}
              </button>
              <button type="button" onClick={pairing.scan}>
                {view.kind === "camera" ? t("link.camera.retry") : t("link.action.scan")}
              </button>
              <button type="button" onClick={pairing.paste}>
                {t("link.action.paste")}
              </button>
            </div>
          </section>
        </>
      )}
    </section>
  );
}
