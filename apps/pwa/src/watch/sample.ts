// "Try an example" (redesign): a short scene written for Lumiglot (our own text, MIT like the
// repo), in every language to study, with its line in the language of the dictionary, so a newcomer sees the player without a film or a key.
import type { StoredTrack } from "@lumiglot/core";
import { glossLangOf, readsGlosses, type StudyLang, studyLangOf } from "@lumiglot/nlp";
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

/** The same scene in French and in Italian, line by line. */
const FRENCH: readonly string[] = [
  "Dépêche-toi, le dernier train part dans cinq minutes.",
  "Je ne trouve pas mon billet. Je suis sûr de l'avoir glissé dans mon manteau.",
  "Regarde encore dans tes poches. Ne baisse pas les bras si vite.",
  "Ça y est ! Il était coincé entre les pages de mon livre.",
  "Génial. Maintenant on court, ou on va finir par dormir ici.",
  "Attends, je crois que le quai a changé.",
  "Tu as raison. Ils l'ont annoncé il y a une minute.",
  "Je préfère marcher plutôt que d'attendre un bus qui n'arrive jamais.",
  "On n'aura pas besoin de bus si on attrape ce train.",
  "Les portes se ferment. Saute !",
  "On a réussi. J'ai du mal à respirer.",
  "La prochaine fois, on part plus tôt de la maison. Ça marche ?",
];

const ITALIAN: readonly string[] = [
  "Sbrigati, l'ultimo treno parte tra cinque minuti.",
  "Non trovo il biglietto. Sono sicuro di averlo messo nel cappotto.",
  "Guarda di nuovo nelle tasche. Non arrenderti così presto.",
  "Ce l'ho fatta! Era finito tra le pagine del mio libro.",
  "Meno male. Adesso corriamo, o ci tocca dormire qui.",
  "Aspetta, mi sa che hanno cambiato binario.",
  "Hai ragione. L'hanno annunciato un minuto fa.",
  "Preferisco andare a piedi che aspettare un autobus che non arriva mai.",
  "Non ci serve l'autobus, se prendiamo questo treno.",
  "Si chiudono le porte. Salta su!",
  "Ce l'abbiamo fatta. Non ce la faccio più.",
  "La prossima volta usciamo di casa prima. Ci stai?",
];

/** The scene in the language being learnt; English where there is no version of it. */
export const sampleLangFor = (targetLang: string): StudyLang => studyLangOf(targetLang) ?? "en";

const LINE_MS = 4000;
const two = (n: number) => String(n).padStart(2, "0");
const stamp = (ms: number) =>
  `00:00:${two(Math.floor(ms / 1000))},${String(ms % 1000).padStart(3, "0")}`;

/** The example as SRT text: line `i` from 1 s + 4 s·i, shown for 3.5 s. */
export function sampleSrt(lang: StudyLang): string {
  return LINES.map(([english, spanish], i) => {
    const text = { en: english, es: spanish, fr: FRENCH[i] ?? "", it: ITALIAN[i] ?? "" }[lang];
    const start = 1000 + i * LINE_MS;
    return `${i + 1}\n${stamp(start)} --> ${stamp(start + 3500)}\n${text}\n`;
  }).join("\n");
}

/** Stores the example track and, for who reads it, its line in the language of the dictionary. */
export async function loadSample(
  title: string,
  lang: StudyLang,
  nativeLang: string,
): Promise<StoredTrack> {
  const file = (code: StudyLang) =>
    new File([sampleSrt(code)], `lumiglot-example.${code}.srt`, { type: "text/plain" });
  const track = await uploadTrack(file(lang), lang, title);
  const gloss = studyLangOf(glossLangOf(lang)) ?? "es";
  return readsGlosses(nativeLang, lang) ? uploadNativeTrack(track, file(gloss), gloss) : track;
}
