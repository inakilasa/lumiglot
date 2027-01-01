import { type AsrModelId, asrModel } from "@lumiglot/sync";

/** A short known utterance (LibriSpeech, CC BY 4.0, see public/asr/probe-en.LICENSE.txt). */
export const PROBE_CLIP = {
  path: "asr/probe-en.pcm",
  sha256: "156e1e1821700d4c4ad31a63e6d901a5088d5ee155fafd02a9d0d2de37f771e6",
  bytes: 187_360,
  language: "en",
  text: "mister quilter is the apostle of the middle classes and we are glad to welcome his gospel",
} as const;

/**
 * The language to ask `id` for in the warm-up. The clip is English, and a model of another language
 * answers nothing to it without running: asked for its own, it does run (only the work matters).
 */
export function warmUpLanguage(id: AsrModelId): string {
  const { languages } = asrModel(id);
  return languages === "*" ? PROBE_CLIP.language : (languages[0] ?? PROBE_CLIP.language);
}

/** One second of silence: the warm-up window when the clip cannot be read. */
export const SILENT_WINDOW = new Float32Array(16_000);

export interface ProbeDeps {
  fetch(url: string): Promise<Response>;
  sha256(bytes: Uint8Array): Promise<string>;
}

/** The clip as 16 kHz float samples, or undefined if missing, wrong size or wrong hash. */
export async function loadProbeClip(
  siteBase: string,
  deps: ProbeDeps,
): Promise<Float32Array | undefined> {
  try {
    const response = await deps.fetch(`${siteBase}${PROBE_CLIP.path}`);
    if (!response.ok) return undefined;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length !== PROBE_CLIP.bytes) return undefined;
    if ((await deps.sha256(bytes)) !== PROBE_CLIP.sha256) return undefined;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const samples = new Float32Array(bytes.length / 2);
    for (let i = 0; i < samples.length; i += 1) samples[i] = view.getInt16(i * 2, true) / 32_768;
    return samples;
  } catch {
    return undefined;
  }
}

const words = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

/** At least 80 % of the clip's words heard, in order (WebGPU numeric bugs give garbage or "you"). */
export function matchesProbe(transcript: string, expected: string = PROBE_CLIP.text): boolean {
  const want = words(expected);
  const heard = words(transcript);
  let found = 0;
  let at = 0;
  for (const word of want) {
    const next = heard.indexOf(word, at);
    if (next === -1) continue;
    found += 1;
    at = next + 1;
  }
  return found >= Math.ceil(want.length * 0.8);
}
