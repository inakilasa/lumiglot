import { formatPairingCode } from "@lumiglot/link";
import { useEffect, useId, useRef } from "react";
import type { MessageKey, Translate } from "../i18n/i18n";
import { CodeCompare } from "./CodeCompare";
import { CodeEntryForm } from "./CodeEntryForm";
import { currentLinkService } from "./link-runtime";
import type { CodeRole } from "./pairing-flow";
import { type CodeOutcome, useCodePairing } from "./useCodePairing";

interface Props {
  role: CodeRole;
  t: Translate;
  onFinished: (outcome: CodeOutcome) => void;
  onClose: () => void;
}

/** Linking with a short code (M7c-T4b): show it, or type it, then compare six digits. */
export function CodePanel({ role, t, onFinished, onClose }: Props) {
  const id = useId();
  const pairing = useCodePairing(role, onFinished);
  const { state, code, now } = pairing;
  if (role === "enter" && code === null) {
    return <CodeEntryForm t={t} onCode={pairing.start} onCancel={onClose} />;
  }
  const close = () => {
    pairing.cancel();
    onClose();
  };
  const phase = state?.phase ?? "connecting";
  const waitingKey: MessageKey | null =
    phase === "connecting"
      ? "link.code.connecting"
      : phase !== "waiting"
        ? null
        : role === "show"
          ? "link.code.waitingShow"
          : "link.code.waitingEnter";
  return (
    <section className="link-panel code-panel" aria-labelledby={`${id}-title`}>
      {state?.phase === "failed" ? (
        <Failed
          id={id}
          reason={`link.code.failed.${state.reason}`}
          role={role}
          t={t}
          onRetry={role === "show" ? () => pairing.start() : pairing.reset}
          onClose={onClose}
        />
      ) : state?.phase === "comparing" ? (
        <CodeCompare
          titleId={`${id}-title`}
          digits={state.digits}
          confirmedHere={state.confirmedHere}
          confirmedThere={state.confirmedThere}
          replaces={role === "enter" && currentLinkService() !== null}
          t={t}
          onYes={pairing.yes}
          onNo={pairing.no}
        />
      ) : role === "show" ? (
        <ShowCode id={id} code={code} t={t} />
      ) : (
        <Title id={id} text={t("link.code.enterTitle")} />
      )}
      <p role="status" className={waitingKey ? "hint" : "visually-hidden"}>
        {waitingKey ? t(waitingKey) : ""}
      </p>
      {state && "expiresAt" in state && <Countdown ms={state.expiresAt - now} t={t} />}
      {state?.phase !== "failed" && state?.phase !== "done" && (
        <div className="actions">
          <button type="button" onClick={close}>
            {t("link.cancel")}
          </button>
        </div>
      )}
    </section>
  );
}

function Title({ id, text }: { id: string; text: string }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <h3 id={`${id}-title`} ref={title} tabIndex={-1}>
      {text}
    </h3>
  );
}

function ShowCode({ id, code, t }: { id: string; code: string | null; t: Translate }) {
  return (
    <>
      <Title id={id} text={t("link.code.showTitle")} />
      <p
        className="code-big"
        aria-label={`${t("link.code.codeLabel")}: ${code?.split("").join(" ") ?? ""}`}
        role="img"
      >
        <span aria-hidden="true">{code ? formatPairingCode(code) : "…"}</span>
      </p>
      <p className="hint">{t("link.code.showHelp")}</p>
    </>
  );
}

/** Minutes and seconds left; read by screen readers on demand, never announced every second. */
function Countdown({ ms, t }: { ms: number; t: Translate }) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <p className="code-countdown">
      {t("link.code.expiresIn")} <span className="code-countdown-time">{text}</span>
    </p>
  );
}

function Failed(props: {
  id: string;
  reason: MessageKey;
  role: CodeRole;
  t: Translate;
  onRetry: () => void;
  onClose: () => void;
}) {
  const { id, reason, role, t, onRetry, onClose } = props;
  return (
    <>
      <Title id={id} text={t(role === "show" ? "link.action.showCode" : "link.action.enterCode")} />
      <p role="alert" className="feedback error">
        {t(reason)}
      </p>
      <div className="actions">
        <button type="button" className="primary" onClick={onRetry}>
          {t(role === "show" ? "link.code.retryShow" : "link.code.retryEnter")}
        </button>
        <button type="button" onClick={onClose}>
          {t("link.code.close")}
        </button>
      </div>
    </>
  );
}
