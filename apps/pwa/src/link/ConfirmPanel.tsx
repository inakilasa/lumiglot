import { useEffect, useRef } from "react";
import type { Translate } from "../i18n/i18n";

interface Props {
  replaces: boolean;
  /** Opened from a link in Safari on iPhone/iPad, not in the app on the home screen. */
  inSafariTab: boolean;
  t: Translate;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Nothing is linked without this tap: a link someone else sent cannot link you silently. */
export function ConfirmPanel({ replaces, inSafariTab, t, onConfirm, onCancel }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <section className="link-panel" aria-labelledby="link-confirm-title">
      {inSafariTab && (
        <div className="link-note">
          <h3>{t("link.safari.title")}</h3>
          <p>{t("link.safari.body")}</p>
        </div>
      )}
      <h3 id="link-confirm-title" ref={title} tabIndex={-1}>
        {t("link.confirm.title")}
      </h3>
      <p>{t("link.confirm.body")}</p>
      {replaces && <p className="feedback error">{t("link.confirm.replaces")}</p>}
      <div className="actions">
        <button type="button" className="primary" onClick={onConfirm}>
          {t(inSafariTab ? "link.confirm.yesSafari" : "link.confirm.yes")}
        </button>
        <button type="button" onClick={onCancel}>
          {t("link.cancel")}
        </button>
      </div>
    </section>
  );
}

/** iOS Safari exposes `navigator.standalone`: false in a browser tab, true from the home screen. */
export function isSafariTabOnIos(): boolean {
  const standalone = (navigator as { standalone?: unknown }).standalone;
  return standalone === false;
}
