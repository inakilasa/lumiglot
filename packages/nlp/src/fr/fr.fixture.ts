// The shipped French pack, and lines of our own to try it on: words "word" or "word>lemma".
import { readFileSync } from "node:fs";
import { parseDictionary } from "../dictionary/format";
import { buildPack } from "../languages";

const read = (path: string) =>
  readFileSync(new URL(`../../../../data/${path}`, import.meta.url), "utf8");

export const loadFrench = () =>
  buildPack("fr", { frequency: read("fr/frequency-25k.txt"), lemmas: read("fr/lemmas.txt") }).pack;
export const loadFrenchDictionary = () => parseDictionary(read("fr-es/dictionary.json"));

export const SENTENCES: readonly (readonly [line: string, words: string])[] = [
  ["Qu'est-ce que tu veux ?", "qu'>que est>être ce que tu veux>vouloir"],
  ["J’ai vu l’homme.", "j'>je ai>avoir vu>voir l'>le homme"],
  ["A-t-elle mangé ?", "a>avoir elle mangé>manger"],
  ["Donne-le-moi !", "donne>donner le moi"],
  ["Va-t'en !", "va>aller t'>te en"],
  ["Peut-être aujourd'hui.", "peut-être aujourd'hui"],
  ["Mon grand-père est là-bas.", "mon grand-père est>être là-bas"],
  ["On a rendez-vous à midi.", "on a>avoir rendez-vous à midi"],
  ["S'il vient, je pars.", "si il vient>venir je pars>partir"],
  ["Il s'en va.", "il s'>se en va>aller"],
  ["Ma soeur a les yeux bleus.", "ma>mon sœur a>avoir les yeux>œil bleus>bleu"],
  ["Les chevaux couraient vite.", "les chevaux>cheval couraient>courir vite"],
  ["Ils auraient dû partir.", "ils auraient>avoir dû>devoir partir"],
  ["C'est quelqu'un de gentil.", "c'>ce est>être quelqu'un de gentil"],
  ["Jusqu'à demain, c'est-à-dire lundi.", "jusqu'>jusque à demain c'est-à-dire lundi"],
  ["Ces filles sont belles.", "ces>ce filles>fille sont>être belles>beau"],
  ["Tais-toi et écoute.", "tais>taire toi et écoute>écouter"],
  ["Nous finissons nos devoirs.", "nous finissons>finir nos>notre devoirs>devoir"],
  ["Ça va, t'inquiète.", "ça va>aller t'>te inquiète>inquiéter"],
  ["Cet homme-là ment.", "cet>ce homme là ment>mentir"],
  ["Lorsqu'il neigeait, je lisais.", "lorsqu'>lorsque il neigeait>neiger je lisais>lire"],
  ["Flarnix dort.", "flarnix dort>dormir"],
];

/** Line → the expressions found, as `canonical: its own words`. */
export const EXPRESSIONS: readonly (readonly [line: string, found: readonly string[]])[] = [
  ["Je me suis rendu compte trop tard.", ["se rendre compte: me rendu compte"]],
  ["J'en ai vraiment marre de toi.", ["en avoir marre: en ai marre"]],
  ["Je n'ai pas envie de dormir.", ["avoir envie de: ai envie de"]],
  ["As-tu besoin d'aide ?", ["avoir besoin de: As besoin d'"]],
  ["Dépêche-toi !", ["se dépêcher: Dépêche toi"]],
  ["Allez-vous-en !", ["s'en aller: Allez vous en"]],
  ["Comment allez-vous en France ?", []],
  ["Vous trompez tout le monde.", ["tout le monde: tout le monde"]],
  ["Vous vous trompez.", ["se tromper: vous trompez"]],
  ["Je me couche tôt.", ["se coucher: me couche"]],
  ["Laisse-moi tranquille.", ["laisser tranquille: Laisse tranquille"]],
  ["Ne prends pas ça au sérieux.", ["prendre au sérieux: prends au sérieux"]],
  ["Il ne boit que du café.", ["ne … que: ne que"]],
  ["Je ne fume plus.", ["ne … plus: ne plus"]],
  ["Je ne pense pas que tu viennes.", []],
  ["Il a pété les plombs.", ["péter les plombs: pété les plombs"]],
  ["J'ai envie. De quoi ?", []],
];
