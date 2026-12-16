// M5-T2 spike: Markdown tables from bench-browser.mjs output.
// Usage: node scripts/asr-spike/summarize.mjs results.json [more.json ...]
import { readFileSync } from "node:fs";

const results = process.argv
  .slice(2)
  .flatMap((file) => JSON.parse(readFileSync(file, "utf8")).results);
const pct = (n, d) => (d === 0 ? "–" : `${Math.round((100 * n) / d)} %`);

console.log("| Config | Threads | Model MB | Cold load | Warm load |");
console.log("|---|---|---|---|---|");
for (const r of results) {
  if (r.skipped) {
    console.log(`| ${r.config} | – | – | skipped: ${r.skipped} | – |`);
    continue;
  }
  console.log(
    `| ${r.config} | ${r.threads} | ${r.modelMB} | ${r.coldLoadMs} ms | ${r.warmLoadMs} ms |`,
  );
}

console.log(
  "\n| Config | Condition | WER (12 utt.) | Window | Right / wrong / abstain | Median ms | p90 ms |",
);
console.log("|---|---|---|---|---|---|---|");
for (const r of results.filter((x) => !x.skipped)) {
  for (const f of r.films) {
    for (const w of f.windows) {
      console.log(
        `| ${r.config} | ${f.condition} | ${f.wer.wer} | ${w.windowSec} s | ${w.right} / ${w.wrong} / ${w.abstain} | ${w.medianMs} | ${w.p90Ms} |`,
      );
    }
  }
}

// Verify use (M5-T3/T4): accept a lock when its score ≥ τ. Good = true position passes,
// bad = some wrong position passes (would confirm a wrong lock). Only windows where at least
// MIN_WORDS different words were heard count: below that matchTranscript abstains anyway.
const MIN_WORDS = 3;
const words = (text) =>
  // Same folding as transcriptWords in @lumiglot/sync: drop [Music]/(laughs), strip accents.
  new Set(
    text
      .split(/[[\]()]/)
      .filter((_, i) => i % 2 === 0) // rough "[tag]"/"(tag)" removal, linear (counting only)
      .join(" ")
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) ?? [],
  ).size;
console.log("\n| Config | Window | τ | Judged | True passes | Wrong passes |");
console.log("|---|---|---|---|---|---|");
for (const r of results.filter((x) => !x.skipped)) {
  const byWindow = new Map();
  for (const f of r.films) {
    for (const w of f.windows) {
      const judged = w.trials.filter((t) => words(t.text) >= MIN_WORDS);
      byWindow.set(w.windowSec, [...(byWindow.get(w.windowSec) ?? []), ...judged]);
    }
  }
  for (const [windowSec, trials] of byWindow) {
    for (const tau of [0.4, 0.5, 0.6]) {
      const truePass = trials.filter((t) => t.trueScore >= tau).length;
      const wrongPass = trials.filter((t) => t.wrongScore >= tau).length;
      console.log(
        `| ${r.config} | ${windowSec} s | ${tau} | ${trials.length} | ${pct(truePass, trials.length)} | ${wrongPass} |`,
      );
    }
  }
}
