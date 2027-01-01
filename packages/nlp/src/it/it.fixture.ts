// The shipped Italian pack, and lines of our own to try it on: words "word" or "word>lemma".
import { readFileSync } from "node:fs";
import { parseDictionary } from "../dictionary/format";
import { buildPack } from "../languages";
import { parseLemmaTableIt } from "./lemma";

const read = (path: string) =>
  readFileSync(new URL(`../../../../data/${path}`, import.meta.url), "utf8");

export const loadItalian = () =>
  buildPack("it", { frequency: read("it/frequency-25k.txt"), lemmas: read("it/lemmas.txt") }).pack;
export const loadItalianTable = () => parseLemmaTableIt(read("it/lemmas.txt"));
export const loadItalianDictionary = () => parseDictionary(read("it-es/dictionary.json"));

export const SENTENCES: readonly (readonly [line: string, words: string])[] = [
  ["Non ce la faccio più.", "non ce la faccio>fare più"],
  [
    "L'uomo dell'altro giorno era un po' strano.",
    "l' uomo dell'>del altro giorno era>essere un>uno po' strano",
  ],
  ["Dov'è la mia borsa?", "dov'>dove è>essere la mia>mio borsa"],
  ["C'è qualcuno? Ci sono io!", "c'>ci è>essere qualcuno ci sono>essere io"],
  ["Portamelo subito, per favore.", "portamelo>portare subito per favore"],
  ["Gliel'ho detto ieri sera.", "gliel'>glielo ho>avere detto>dire ieri sera"],
  ["Dammi una mano con questi libri.", "dammi>dare una>uno mano con questi>questo libri>libro"],
  ["Le uova sono nell'armadietto.", "le uova>uovo sono>essere nell'>nel armadietto"],
  ["Andavano sempre al mare d'estate.", "andavano>andare sempre al mare d'>di estate"],
  ["Gli uomini e le donne ballavano.", "gli uomini>uomo e le donne>donna ballavano>ballare"],
  ["Vorrei andarmene a casa.", "vorrei>volere andarmene>andare a casa"],
  ["Alzati, sono già le otto!", "alzati>alzare sono>essere già le otto"],
  ["Perche' non vieni con me?", "perché non vieni>venire con me"],
  ["Fa' attenzione alle dita.", "fa'>fare attenzione alle>al dita>dito"],
  [
    "Sono stati arrestati dalla polizia.",
    "sono>essere stati>essere arrestati>arrestare dalla>dal polizia",
  ],
  ["Queste ragazze sono bellissime.", "queste>questo ragazze>ragazza sono>essere bellissime>bello"],
  ["Quell'amica di Anna è simpatica.", "quell'>quello amica di anna è>essere simpatica>simpatico"],
  ["'Sto tizio non mi piace.", "'sto>questo tizio non mi piace>piacere"],
  ["Te ne sei accorto?", "te ne sei>essere accorto>accorgere"],
  ["Bisogna dirglielo.", "bisogna>bisognare dirglielo>dire"],
  ["Ho visto degli zii e dei cani.", "ho>avere visto>vedere degli>del zii>zio e dei>del cani>cane"],
  ["Dev'essere tardi, sbrighiamoci.", "dev'>dovere essere tardi sbrighiamoci>sbrigare"],
  ["Com'è finita la partita?", "com'>come è>essere finita>finire la partita"],
  ["Flarnicio dorme.", "flarnicio dorme>dormire"],
];

/** Line → the expressions found, as `canonical: its own words`. */
export const EXPRESSIONS: readonly (readonly [line: string, found: readonly string[]])[] = [
  ["Non ce la faccio più.", ["farcela: ce la faccio"]],
  ["Ce l'ho fatta!", ["farcela: Ce l' fatta"]],
  ["Me ne sono andato via.", ["andarsene: Me ne andato"]],
  ["Dobbiamo andarcene subito.", ["andarsene: andarcene"]],
  ["Mi stai prendendo in giro?", ["prendere in giro: prendendo in giro"]],
  ["Te la sei presa con me?", ["prendersela con: Te la presa con"]],
  ["Ce l'hai con me?", ["avercela con: Ce l' hai con"]],
  ["Ci vogliono tre ore.", ["volerci: Ci vogliono"]],
  ["Ci ho messo tre ore.", ["metterci: Ci messo"]],
  ["Ha buttato tutto via.", ["buttare via: buttato via"]],
  ["Dammi subito una mano.", ["dare una mano: Dammi una mano"]],
  ["Mettiti nei miei panni.", ["mettersi nei panni: Mettiti nei panni"]],
  ["In bocca al lupo!", ["in bocca al lupo: In bocca al lupo"]],
  ["Non vedo l'ora di partire.", ["non vedo l'ora: Non vedo l' ora"]],
  ["Se la sta cavando bene.", ["cavarsela: Se la cavando"]],
  ["Ma chi te lo fa fare?", ["ma chi te lo fa fare: Ma chi te lo fa fare"]],
  ["Gli ho dato buca.", ["dare buca: dato buca"]],
  ["Mi sono reso conto dell'errore.", ["rendersi conto: Mi reso conto"]],
  ["Non me ne importa niente.", ["non me ne importa niente: Non me ne importa niente"]],
  ["Avrei voluto dirtelo prima.", []],
  ["La porta mi porta fortuna.", ["portare fortuna: porta fortuna"]],
  ["Ha messo su una ditta.", ["mettere su: messo su"]],
  ["Devo ancora farmi la doccia.", ["fare la doccia: farmi la doccia"]],
  ["Me la porti domani?", []],
  ["Ho fame. Di che cosa?", ["avere fame: Ho fame", "che cosa: che cosa"]],
];
