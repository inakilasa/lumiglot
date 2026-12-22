import type { DiagnosticsSnapshot, SessionSnapshot, TimelineEntry } from "./diagnostics";
import type { AsrReason, ProbeAsr } from "./engine-types";

/** Rules of thumb for `diagnosticFindings` (dBFS and shares). */
export const FINDING_THRESHOLDS = {
  quietRmsDbfs: -55,
  clippedShare: 0.1,
  littleSpeechShare: 0.15,
  /** Level blocks (≈ s) before level-based findings are trusted. */
  minBlocks: 10,
};

/** What the diagnostics suggest went wrong (or right), most telling first. */
export type FindingCode =
  | "locked"
  | "no-audio"
  | "too-early"
  | "quiet"
  | "clipping"
  | "little-speech"
  | "no-envelope"
  | "ambiguous"
  | "no-model"
  | "asr-errors"
  | "asr-abstained";

export interface Finding {
  code: FindingCode;
  /** Only for `asr-abstained`: its most frequent reason. */
  reason?: AsrReason;
}

function levelFindings(s: DiagnosticsSnapshot): Finding[] {
  const l = s.levelSummary;
  if (!l) return [{ code: "no-audio" }];
  if (l.blocks < FINDING_THRESHOLDS.minBlocks) return [];
  const found: Finding[] = [];
  if (l.meanRmsDbfs < FINDING_THRESHOLDS.quietRmsDbfs) found.push({ code: "quiet" });
  if (l.clippedBlocks / l.blocks > FINDING_THRESHOLDS.clippedShare)
    found.push({ code: "clipping" });
  if (l.meanSpeechShare < FINDING_THRESHOLDS.littleSpeechShare)
    found.push({ code: "little-speech" });
  return found;
}

function envelopeFindings(s: DiagnosticsSnapshot): Finding[] {
  if (s.checkpointCount === 0) return [{ code: "too-early" }];
  if (s.bestMargin === null) return [{ code: "no-envelope" }];
  const minMargin = s.checkpoints.at(-1)?.minMargin ?? 0;
  return s.bestMargin < minMargin ? [{ code: "ambiguous" }] : [];
}

function asrFindings(s: DiagnosticsSnapshot): Finding[] {
  const found: Finding[] = [];
  if (s.asrSkips["no-model"]) found.push({ code: "no-model" });
  if (s.asr.some((a) => a.kind === "asr-error")) found.push({ code: "asr-errors" });
  const abstained = Object.entries(s.asrReasons)
    .filter(([reason]) => reason !== "chosen")
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  const top = abstained[0]?.[0] as AsrReason | undefined;
  if (top && !s.asrReasons.chosen) found.push({ code: "asr-abstained", reason: top });
  return found;
}

/** Pure reading of a snapshot: why listening did not lock, in plain codes the UI translates. */
export function diagnosticFindings(s: DiagnosticsSnapshot): Finding[] {
  if (s.result?.kind === "locked") return [{ code: "locked" }];
  return [...levelFindings(s), ...envelopeFindings(s), ...asrFindings(s)];
}

/** m:ss (or h:mm:ss) of a media time. */
export function clockText(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const [h, m, sec] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}

const pct = (share: number) => `${Math.round(share * 100)}%`;
const num = (value: number, digits = 2) => value.toFixed(digits);
const secs = (ms: number) => `${Math.round(ms / 1000)}s`;

function resultLine(s: SessionSnapshot): string {
  const r = s.result;
  if (!r) return "result: still listening (or stopped)";
  if (r.kind === "undecided") return `result: undecided (${r.reason}) after ${secs(r.heardMs)}`;
  const { score, margin } = r.confidence;
  return `result: locked via ${r.via} at ${clockText(r.mediaTimeMs)} after ${secs(r.heardMs)} (score ${num(score)}, margin ${num(margin)})`;
}

function levelLines(s: DiagnosticsSnapshot): string[] {
  const l = s.levelSummary;
  if (!l) return ["level: no audio blocks"];
  const recent = s.levels.slice(-10).map((b) => `${Math.round(b.rmsDbfs)}/${pct(b.speechShare)}`);
  return [
    `level: mean ${num(l.meanRmsDbfs, 1)} dBFS, max peak ${num(l.maxPeakDbfs, 1)} dBFS, clipped ${l.clippedBlocks}/${l.blocks} s`,
    `speech (VAD): mean ${pct(l.meanSpeechShare)} of frames`,
    `last seconds (rms dBFS/speech): ${recent.join(" ")}`,
  ];
}

function checkpointLines(s: SessionSnapshot): string[] {
  return s.checkpoints.map((c) => {
    const peaks = c.candidates
      .slice(0, 4)
      .map((p) => `${clockText(p.mediaEndMs)}(${num(p.score)})`)
      .join(" ");
    const margin = c.margin === null ? "none" : num(c.margin, 3);
    const held = c.held ? " (held: rejected position)" : "";
    return `  @${secs(c.heardMs)} win ${secs(c.windowMs)} speech ${pct(c.speechShare)} margin ${margin}/${c.minMargin} → ${c.decision}${held}; peaks ${peaks || "-"}`;
  });
}

/** Ranked places of one window, short: film time, evidence (bits) × windows, matched words. */
function placesText(a: ProbeAsr): string {
  return a.candidates
    .slice(0, 3)
    .map((c) => {
      const words = c.matches.slice(0, 4).map((m) => `${m.word}#${m.cue}`);
      return `${clockText(c.mediaEndMs)} ${num(c.bits, 1)}b×${c.windows}${words.length ? ` [${words.join(" ")}]` : ""}`;
    })
    .join(", ");
}

function asrLines(s: SessionSnapshot): string[] {
  const skips = Object.entries(s.asrSkips).map(([k, v]) => `${k}×${v}`);
  const head = `asr: ${s.asrStarted} started; skipped ${skips.join(" ") || "none"}`;
  const rows = s.asr.flatMap((a) =>
    a.kind === "asr-error"
      ? [`  @${secs(a.heardMs)} error: ${a.message}`]
      : [
          `  @${secs(a.heardMs)} win ${secs(a.windowMs)} ${a.reason}${a.locked ? " (locked)" : ""} ${num(a.score, 1)} bits, lead ${num(a.margin, 1)}, words ${a.words} "${a.snippet}"`,
          `    places: ${placesText(a) || "-"}`,
        ],
  );
  return [head, ...rows];
}

function timelineLine(e: TimelineEntry): string {
  const head = `  #${e.session} `;
  if (e.kind === "lock")
    return `${head}lock via ${e.via} at ${clockText(e.mediaTimeMs)} after ${secs(e.heardMs)} (score ${num(e.score)}, margin ${num(e.margin, 3)})`;
  if (e.kind === "undecided") return `${head}undecided (${e.reason}) after ${secs(e.heardMs)}`;
  if (e.kind === "relocated")
    return `${head}relocated via ${e.via} to ${clockText(e.mediaTimeMs)} (${e.offsetMs > 0 ? "+" : ""}${secs(e.offsetMs)})`;
  if (e.kind === "reject") return `${head}rejected by the learner at ${clockText(e.mediaTimeMs)}`;
  return `${head}manual sync ended the search`;
}

/** The sessions before "Identify again": the wrong lock and the checkpoints that led to it. */
function earlierLines(s: DiagnosticsSnapshot): string[] {
  return s.earlier.flatMap((e) => [
    `earlier session #${e.session}: ${resultLine(e)}; checkpoints ${e.checkpointCount} (last ${e.checkpoints.length})`,
    ...checkpointLines(e),
    ...asrLines(e),
  ]);
}

/** Plain-text report for the maintainer (no audio; transcript snippets are capped). */
export function formatReport(s: DiagnosticsSnapshot, header: readonly string[] = []): string {
  const env = Object.entries(s.environment).map(([k, v]) => `${k}: ${v}`);
  const findings = diagnosticFindings(s).map((f) => f.code + (f.reason ? ` (${f.reason})` : ""));
  return [
    "Lumiglot auto-sync report",
    ...header,
    ...env,
    resultLine(s),
    `findings: ${findings.join(", ") || "none"}`,
    ...levelLines(s),
    `checkpoints: ${s.checkpointCount} (last ${s.checkpoints.length}); best margin ${s.bestMargin === null ? "none" : num(s.bestMargin, 3)}`,
    ...checkpointLines(s),
    ...asrLines(s),
    `timeline (session #${s.session} now):`,
    ...(s.timeline.length ? s.timeline.map(timelineLine) : ["  none"]),
    ...earlierLines(s),
  ].join("\n");
}
