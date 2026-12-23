import {
  type DiagnosticsSnapshot,
  diagnosticFindings,
  formatReport,
  type SyncDiagnostics,
} from "@lumiglot/sync";
import { useEffect, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { useDiagnosticsSnapshot } from "./useDiagnosticsSnapshot";

interface Props {
  diagnostics: SyncDiagnostics | null;
  /** Open view = keep the focus-view controls on screen. */
  onOpenChange?: (open: boolean) => void;
  /** More report lines (the link's state, M7c-T5), read when the report is copied. */
  extraLines?: () => string[];
  t: Translate;
}

/** `failed` keeps the text to select by hand (frozen, so refreshes don't drop the selection). */
type CopyState = { kind: "idle" } | { kind: "copied" } | { kind: "failed"; text: string };

const COPIED_SHOWN_MS = 4000;

const pct = (share: number) => `${Math.round(share * 100)}%`;

const modelKey = (env: Readonly<Record<string, string>>) => {
  if (env["asr.load"] === "failed") return "diag.model.failed";
  return env["asr.model"] === "ready" ? "diag.model.ready" : "diag.model.absent";
};

/**
 * Auto-sync diagnostics (M7b-T3): what the phone hears and why it did or did not lock.
 * Numbers and transcript snippets only, on this device; the report is copied by the learner.
 */
export function DiagnosticsPanel({ diagnostics, onOpenChange, extraLines, t }: Props) {
  const [open, setOpen] = useState(false);
  const snapshot = useDiagnosticsSnapshot(diagnostics, open);
  return (
    <details
      className="sync-diagnostics"
      onToggle={(event) => {
        const next = event.currentTarget.open;
        setOpen(next);
        onOpenChange?.(next);
      }}
    >
      <summary>{t("diag.title")}</summary>
      <p className="hint">{t("diag.private")}</p>
      {snapshot ? (
        <DiagnosticsBody snapshot={snapshot} extraLines={extraLines} t={t} />
      ) : (
        <p>{t("diag.empty")}</p>
      )}
    </details>
  );
}

function DiagnosticsBody({
  snapshot,
  extraLines,
  t,
}: {
  snapshot: DiagnosticsSnapshot;
  extraLines: (() => string[]) | undefined;
  t: Translate;
}) {
  const [copy, setCopy] = useState<CopyState>({ kind: "idle" });
  useEffect(() => {
    if (copy.kind !== "copied") return;
    const timer = setTimeout(() => setCopy({ kind: "idle" }), COPIED_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [copy]);
  const report = () =>
    formatReport(snapshot, [
      `when: ${new Date().toISOString()}`,
      `browser: ${navigator.userAgent}`,
      ...(extraLines?.() ?? []),
    ]);
  const copyReport = () => {
    const text = report();
    const write = navigator.clipboard?.writeText(text) ?? Promise.reject(new Error("no clipboard"));
    write.then(
      () => setCopy({ kind: "copied" }),
      () => setCopy({ kind: "failed", text }),
    );
  };
  const level = snapshot.levels.at(-1);
  const checkpoint = snapshot.checkpoints.at(-1);
  const asr = snapshot.asr.findLast((a) => a.kind === "asr");
  return (
    <>
      <ul className="diag-findings">
        {diagnosticFindings(snapshot).map((f) => (
          <li key={f.code}>
            {t(`diag.finding.${f.code}`)}
            {f.reason && ` ${t(`diag.reason.${f.reason}`)}`}
          </li>
        ))}
      </ul>
      <dl className="diag-values">
        <dt>{t("diag.level")}</dt>
        <dd>
          {level ? `${Math.round(level.rmsDbfs)} dBFS` : "—"}
          <meter
            aria-label={t("diag.level")}
            min={-90}
            max={0}
            low={-55}
            high={-3}
            value={level?.rmsDbfs ?? -90}
          />
        </dd>
        <dt>{t("diag.speech")}</dt>
        <dd>{level ? pct(level.speechShare) : "—"}</dd>
        <dt>{t("diag.margin")}</dt>
        <dd>
          {checkpoint?.margin == null ? "—" : checkpoint.margin.toFixed(3)}
          {checkpoint &&
            ` / ${checkpoint.minMargin} · ${t(`diag.decision.${checkpoint.decision}`)}`}
        </dd>
        <dt>{t("diag.asr")}</dt>
        <dd>
          {t(modelKey(snapshot.environment))}
          {` · ${snapshot.asrStarted} ${t("diag.asrRuns")}`}
          {asr && ` · ${t(`diag.reason.${asr.reason}`)}`}
        </dd>
        {asr && (
          <>
            <dt>{t("diag.heard")}</dt>
            <dd className="diag-snippet">{asr.snippet || "—"}</dd>
          </>
        )}
      </dl>
      <button type="button" onClick={copyReport}>
        {t("diag.copy")}
      </button>
      {copy.kind !== "idle" && (
        <p role="status" className="hint">
          {t(copy.kind === "copied" ? "diag.copied" : "diag.copyFailed")}
        </p>
      )}
      {copy.kind === "failed" && (
        <textarea
          className="diag-report"
          readOnly
          value={copy.text}
          aria-label={t("diag.report")}
        />
      )}
    </>
  );
}
