// Hand-written word lists for priority categories (own work, general knowledge; no external data).

/** Informal words and spellings common in films and series. */
export const SLANG: ReadonlySet<string> = new Set(
  `dude bro buddy mate pal guys gonna wanna gotta kinda sorta lemme gimme dunno ain't y'all
   awesome sucks suck freaking freakin damn dammit crap bullshit bloody  screw screwed
  nope yep yeah yup nah        buck bucks
  cops cop dough nerd geek jerk loser lame sketchy shady legit hella  wasted trashed smashed
  busted busting  buzz  dork goof freak weirdo creep hottie babe hun sis bruh fam
  snitch  narc cuz crib  hubby hangover dumb booze nuts bonkers cuckoo whack wack
  sucker punk thug homie bummer bummed stoked psyched pumped fishy`.split(/\s+/),
);

/** English words that look like a Spanish word but mean something else: word → Spanish meaning. */
export const FALSE_FRIENDS_ES: ReadonlyMap<string, string> = new Map([
  ["actually", "en realidad (no «actualmente»)"],
  ["assist", "ayudar (no «asistir» a un acto)"],
  ["attend", "asistir a (no «atender»)"],
  ["argument", "discusión (no «argumento»)"],
  ["carpet", "alfombra (no «carpeta»)"],
  ["constipated", "estreñido (no «constipado»)"],
  ["embarrassed", "avergonzado (no «embarazada»)"],
  ["exit", "salida (no «éxito»)"],
  ["success", "éxito (no «suceso»)"],
  ["library", "biblioteca (no «librería»)"],
  ["sensible", "sensato (no «sensible»)"],
  ["sympathetic", "comprensivo (no «simpático»)"],
  ["realize", "darse cuenta (no «realizar»)"],
  ["pretend", "fingir (no «pretender»)"],
  ["introduce", "presentar a alguien (no «introducir»)"],
  ["lecture", "conferencia, clase (no «lectura»)"],
  ["large", "grande (no «largo»)"],
  ["parents", "padres (no «parientes»)"],
  ["fabric", "tela (no «fábrica»)"],
  ["soap", "jabón (no «sopa»)"],
  ["rope", "cuerda (no «ropa»)"],
  ["resume", "reanudar (no «resumir»)"],
  ["eventually", "al final (no «eventualmente»)"],
  ["injury", "herida, lesión (no «injuria»)"],
  ["mayor", "alcalde (no «mayor»)"],
  ["notice", "darse cuenta (no «noticia»)"],
  ["policy", "política, norma (no «policía»)"],
  ["recipe", "receta (no «recibo»)"],
  ["advertisement", "anuncio (no «advertencia»)"],
  ["career", "carrera profesional (no «carrera» universitaria)"],
  ["college", "universidad (no «colegio»)"],
  ["demand", "exigir (no «demandar»)"],
  ["disgust", "asco (no «disgusto»)"],
  ["dormitory", "residencia (no «dormitorio»)"],
  ["jam", "mermelada o atasco (no «jamón»)"],
  ["preservative", "conservante (no «preservativo»)"],
  ["quiet", "tranquilo (no «quieto»)"],
  ["remove", "quitar (no «remover»)"],
  ["sane", "cuerdo (no «sano»)"],
  ["support", "apoyar (no «soportar»)"],
]);
