// The shipped Spanish pack, and lines of our own to try it on: words "word" or "word>lemma".
import { readFileSync } from "node:fs";
import { parseDictionary } from "../dictionary/format";
import { parseFormTable } from "../form-table";
import { buildPack } from "../languages";

const read = (path: string) =>
  readFileSync(new URL(`../../../../data/${path}`, import.meta.url), "utf8");

export const loadSpanish = () =>
  buildPack("es", { frequency: read("es/frequency-25k.txt"), lemmas: read("es/lemmas.txt") }).pack;
export const loadSpanishTable = () => parseFormTable(read("es/lemmas.txt"));
export const loadSpanishDictionary = () => parseDictionary(read("es-en/dictionary.json"));

export const SENTENCES: readonly (readonly [line: string, words: string])[] = [
  ["¿Dónde está la comisaría?", "dónde está>estar la comisaría"],
  ["No me lo digas.", "no me lo digas>decir"],
  ["Dímelo ahora mismo.", "dímelo>decir ahora mismo"],
  ["Vámonos de aquí.", "vámonos>ir de aquí"],
  ["Se fueron sin decirnos nada.", "se fueron>ir sin decirnos>decir nada"],
  ["Mis hermanas viven lejos.", "mis>mi hermanas>hermana viven>vivir lejos"],
  ["Los peces nadaban en el río.", "los peces>pez nadaban>nadar en el río"],
  ["Ojalá pudiéramos quedarnos.", "ojalá pudiéramos>poder quedarnos>quedar"],
  ["Estaba diciéndoselo a ella.", "estaba>estar diciéndoselo>decir a ella"],
  ["Siéntese, por favor.", "siéntese>sentar por favor"],
  ["Callaos de una vez.", "callaos>callar de una>un vez"],
  ["¿Vos qué querés, che?", "vos qué querés>querer che"],
  ["Tenés que venir.", "tenés>tener que venir"],
  ["Decime la verdad.", "decime>decir la verdad"],
  ["Las cartas están abiertas.", "las cartas>carta están>estar abiertas>abrir"],
  ["Ella era buenísima.", "ella era>ser buenísima>bueno"],
  ["Tambien te quiero.", "también te quiero>querer"],
  ["Éste no es el mío.", "este no es>ser el mío"],
  ["Huyó con los diamantes.", "huyó>huir con los diamantes>diamante"],
  ["Hicimos lo que pudimos.", "hicimos>hacer lo que pudimos>poder"],
  ["Condujeron toda la noche.", "condujeron>conducir toda>todo la noche"],
  ["Las veces que haga falta.", "las veces>vez que haga>hacer falta"],
  ["Flarnicio duerme.", "flarnicio duerme>dormir"],
];

/** Line → the expressions found, as `canonical: its own words`. */
export const EXPRESSIONS: readonly (readonly [line: string, found: readonly string[]])[] = [
  ["Te echo mucho de menos.", ["echar de menos: echo de menos"]],
  ["Me he dado cuenta de todo.", ["darse cuenta de: Me dado cuenta de"]],
  ["No me di cuenta.", ["darse cuenta: me di cuenta"]],
  ["Se me ha ido la cabeza.", ["írsele la cabeza: Se me ido la cabeza"]],
  ["Ya nos las arreglaremos.", ["arreglárselas: nos las arreglaremos"]],
  ["Tienes que arreglártelas.", ["tener que: Tienes que", "arreglárselas: arreglártelas"]],
  ["He vuelto a soñar contigo.", ["volver a: vuelto a", "soñar con: soñar contigo"]],
  ["Cásate conmigo.", ["casarse con: Cásate conmigo"]],
  ["Sigo esperando.", ["seguir + gerundio: Sigo"]],
  ["Llevo dos horas esperando.", []],
  ["Acaba de llegar.", ["acabar de: Acaba de"]],
  ["Estoy a punto de llorar.", ["estar a punto de: Estoy a punto de"]],
  ["Se nos da muy bien.", ["dársele bien: Se nos da bien"]],
  ["Has metido la pata.", ["meter la pata: metido la pata"]],
  ["No me tomes el pelo.", ["tomar el pelo: tomes el pelo"]],
  ["Le costó un ojo de la cara.", ["costar un ojo de la cara: costó un ojo de la cara"]],
  ["Lo haré por mi cuenta.", ["por su cuenta: por mi cuenta"]],
  ["De repente, se puso a llover.", ["de repente: De repente", "ponerse a: se puso a"]],
  ["No la cagues.", ["cagarla: la cagues"]],
  ["Ya no aguanto más.", ["no aguantar más: no aguanto más"]],
  ["Nunca me hace caso.", ["no hacer caso: Nunca hace caso"]],
  ["Hay que irse.", ["hay que: Hay que", "irse: irse"]],
  ["¿Qué onda, güey?", ["qué onda: Qué onda"]],
  ["Me importa una mierda.", ["importar una mierda: importa una mierda"]],
  ["Estamos hartas de ti.", ["estar harto de: Estamos hartas de"]],
  ["¡Vete a la mierda!", ["irse a la mierda: Vete a la mierda"]],
  ["Pónmelo en la mesa.", []],
  ["Tengo mucha hambre.", ["tener hambre: Tengo hambre"]],
];
