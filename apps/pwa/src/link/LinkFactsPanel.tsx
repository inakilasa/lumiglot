import { useEffect, useState } from "react";
import type { Translate } from "../i18n/i18n";
import type { LinkService } from "./link-service";

type Copy = { kind: "idle" } | { kind: "copied" } | { kind: "failed"; text: string };

/** What to copy when linking fails (T6): state, role, clock offset, last correction. */
export function LinkFactsPanel({
  service,
  onOpenChange,
  t,
}: {
  service: LinkService | null;
  /** The report is open: a black view keeps its controls on screen meanwhile. */
  onOpenChange?: (open: boolean) => void;
  t: Translate;
}) {
  const [copy, setCopy] = useState<Copy>({ kind: "idle" });
  const [open, setOpen] = useState(false);
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => refresh((n) => n + 1), 1_000);
    return () => clearInterval(timer);
  }, [open]);
  const lines = open ? (service?.factsLines() ?? []) : [];
  const copyReport = () => {
    const text = [`browser: ${navigator.userAgent}`, ...lines].join("\n");
    const write = navigator.clipboard?.writeText(text) ?? Promise.reject(new Error("no clipboard"));
    write.then(
      () => setCopy({ kind: "copied" }),
      () => setCopy({ kind: "failed", text }),
    );
  };
  return (
    <details
      className="link-facts"
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
        onOpenChange?.(event.currentTarget.open);
      }}
    >
      <summary>{t("link.facts.title")}</summary>
      <p className="hint">{t("link.facts.hint")}</p>
      {lines.length > 0 ? <pre>{lines.join("\n")}</pre> : <p>{t("link.facts.none")}</p>}
      <button type="button" disabled={lines.length === 0} onClick={copyReport}>
        {t("link.facts.copy")}
      </button>
      <p role="status">
        {copy.kind === "copied"
          ? t("link.facts.copied")
          : copy.kind === "failed"
            ? t("link.facts.failed")
            : ""}
      </p>
      {copy.kind === "failed" && <textarea readOnly value={copy.text} rows={6} />}
    </details>
  );
}
