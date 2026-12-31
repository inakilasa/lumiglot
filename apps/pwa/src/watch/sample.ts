// "Try an example" (redesign): a short scene written for Lumiglot (our own text, MIT like the
// repo), in English with a Spanish line, so a newcomer sees the player without a film or a key.
import type { StoredTrack } from "@lumiglot/core";
import { uploadTrack } from "./flow";
import { uploadNativeTrack } from "./native";

const LINES: readonly (readonly [string, string])[] = [
  [
    "Hurry up, the last train departs in five minutes.",
    "Date prisa, el último tren sale en cinco minutos.",
  ],
  [
    "I can't find my ticket. I'm sure I tucked it in my coat.",
    "No encuentro mi billete. Estoy seguro de que lo metí en el abrigo.",
  ],
  [
    "Check your pockets again. Don't give up so easily.",
    "Mira otra vez en los bolsillos. No te rindas tan fácilmente.",
  ],
  [
    "Got it! It was stuck between the pages of my book.",
    "¡Ya está! Estaba metido entre las páginas de mi libro.",
  ],
  [
    "Great. Now let's run, or we'll end up sleeping here.",
    "Genial. Ahora corramos, o acabaremos durmiendo aquí.",
  ],
  ["Wait, I think the platform has changed.", "Espera, creo que han cambiado el andén."],
  ["You're right. They announced it a minute ago.", "Tienes razón. Lo anunciaron hace un minuto."],
  [
    "I'd rather walk than wait for a bus that never shows up.",
    "Prefiero ir andando que esperar un autobús que nunca aparece.",
  ],
  [
    "We won't need a bus if we catch this train.",
    "No nos hará falta el autobús si cogemos este tren.",
  ],
  ["The doors are closing. Jump in!", "Se cierran las puertas. ¡Sube!"],
  ["We made it. I can barely breathe.", "Lo conseguimos. Apenas puedo respirar."],
  [
    "Next time, we leave home earlier. Deal?",
    "La próxima vez salimos antes de casa. ¿Trato hecho?",
  ],
];

const LINE_MS = 4000;
const two = (n: number) => String(n).padStart(2, "0");
const stamp = (ms: number) =>
  `00:00:${two(Math.floor(ms / 1000))},${String(ms % 1000).padStart(3, "0")}`;

/** The example as SRT text: line `i` from 1 s + 4 s·i, shown for 3.5 s. */
export function sampleSrt(which: 0 | 1): string {
  return LINES.map((pair, i) => {
    const start = 1000 + i * LINE_MS;
    return `${i + 1}\n${stamp(start)} --> ${stamp(start + 3500)}\n${pair[which]}\n`;
  }).join("\n");
}

/** Stores the example track (English) and, for Spanish speakers, its Spanish line. */
export async function loadSample(title: string, nativeLang: string): Promise<StoredTrack> {
  const english = new File([sampleSrt(0)], "lumiglot-example.en.srt", { type: "text/plain" });
  const track = await uploadTrack(english, "en", title);
  if (nativeLang !== "es") return track;
  const spanish = new File([sampleSrt(1)], "lumiglot-example.es.srt", { type: "text/plain" });
  return uploadNativeTrack(track, spanish, "es");
}
