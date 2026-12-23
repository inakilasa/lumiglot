import { useEffect, useId, useRef, useState } from "react";
import type { MessageKey, Translate } from "../i18n/i18n";
import { buildPairLink } from "./pair-link";
import { QrCode } from "./QrCode";

/** Base address of the app (works under a sub-path such as GitHub Pages). */
function appUrl(): string {
  return new URL(import.meta.env.BASE_URL, location.href).href;
}

export function QrPanel({
  secret,
  t,
  onDone,
}: {
  secret: string;
  t: Translate;
  onDone: () => void;
}) {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState<MessageKey | null>(null);
  const id = useId();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  useEffect(() => {
    let live = true;
    void buildPairLink(appUrl(), secret).then((built) => live && setLink(built));
    return () => {
      live = false;
    };
  }, [secret]);

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied("link.qr.copied");
    } catch {
      setCopied("link.qr.copyFailed");
    }
  };

  return (
    <section className="link-panel" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} ref={title} tabIndex={-1}>
        {t("link.qr.title")}
      </h3>
      <p className="hint">{t("link.qr.help")}</p>
      {link ? <QrCode text={link} label={t("link.qr.alt")} /> : <p>{t("link.loading")}</p>}
      <p className="hint">{t("link.qr.keyWarning")}</p>
      <div className="actions">
        <button type="button" onClick={() => void copy()} disabled={!link}>
          {t("link.qr.copy")}
        </button>
        <button type="button" className="primary" onClick={onDone}>
          {t("link.done")}
        </button>
      </div>
      {copied && (
        <p role="status" className={`feedback ${copied === "link.qr.copied" ? "ok" : "error"}`}>
          {t(copied)}
        </p>
      )}
      <details className="link-text">
        <summary>{t("link.qr.asText")}</summary>
        <label htmlFor={`${id}-link`}>{t("link.qr.linkLabel")}</label>
        <textarea id={`${id}-link`} readOnly value={link ?? ""} rows={4} spellCheck={false} />
      </details>
    </section>
  );
}
