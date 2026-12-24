import type { RefObject } from "react";
import type { Translate } from "../i18n/i18n";
import type { PairingView } from "./pairing-flow";

interface Props {
  view: PairingView;
  headingRef: RefObject<HTMLHeadingElement | null>;
  t: Translate;
  onShow: () => void;
  onScan: () => void;
  onPaste: () => void;
  /** Short-code linking works in this browser (null while checking). */
  codeSupported: boolean | null;
  onShowCode: () => void;
  onEnterCode: () => void;
}

/** The ways to link (QR, scan, paste, short code), plus what went wrong last time (camera, a bad opened link). */
export function IdlePanel(props: Props) {
  const { view, headingRef, t, onShow, onScan, onPaste } = props;
  return (
    <section className="link-panel" aria-labelledby="link-actions-title">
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
      <h3 id="link-actions-title" ref={headingRef} tabIndex={-1}>
        {t("link.actions.label")}
      </h3>
      <p className="hint">{t("link.actions.help")}</p>
      <div className="link-actions">
        <button type="button" className="primary" onClick={onShow}>
          {t("link.action.show")}
        </button>
        <button type="button" onClick={onScan}>
          {view.kind === "camera" ? t("link.camera.retry") : t("link.action.scan")}
        </button>
        <button type="button" onClick={onPaste}>
          {t("link.action.paste")}
        </button>
      </div>
      {props.codeSupported === false ? (
        <p className="hint code-unsupported">{t("link.code.unsupported")}</p>
      ) : (
        <div className="link-actions">
          <button type="button" onClick={props.onShowCode} disabled={!props.codeSupported}>
            {t("link.action.showCode")}
          </button>
          <button type="button" onClick={props.onEnterCode} disabled={!props.codeSupported}>
            {t("link.action.enterCode")}
          </button>
        </div>
      )}
    </section>
  );
}
