// Hand-written word lists for priority categories (own work, general knowledge; no external data).

const words = (list: string): ReadonlySet<string> => new Set(list.trim().split(/\s+/));

/** Irregular verbs worth marking. The commonest ones (être, avoir, aller, faire) are too basic. */
export const IRREGULAR_VERBS_FR = words(`
  acquérir apercevoir apparaître appartenir apprendre asseoir atteindre battre boire combattre
  commettre comprendre conclure conduire connaître construire contenir convaincre convenir coudre
  courir couvrir craindre croire croître cueillir cuire découvrir décevoir décrire défendre descendre
  détruire devenir devoir disparaître dormir écrire élire endormir enfuir entretenir éteindre falloir
  fuir inscrire instruire interdire introduire joindre lire maintenir mentir mettre mourir naître
  nuire obtenir offrir ouvrir paraître partir parvenir peindre permettre plaindre plaire pleuvoir
  pouvoir poursuivre prédire prendre prévenir prévoir produire promettre recevoir reconnaître
  reconstruire redevenir rejoindre remettre repartir reprendre résoudre ressentir retenir revenir
  revoir rire satisfaire savoir sentir servir sortir souffrir soumettre sourire soutenir souvenir
  suffire suivre surprendre survivre taire tenir traduire transmettre vaincre valoir venir vivre
  voir vouloir
`);

/** Participles with no regular ending, on top of "-é", "-i" and "-u". */
export const IRREGULAR_PARTICIPLES_FR = words(`
  fait dit écrit décrit inscrit mis permis promis commis remis soumis transmis pris appris compris
  repris surpris assis acquis conquis mort né ouvert couvert découvert offert souffert conduit
  construit détruit produit traduit introduit réduit séduit cuit craint plaint atteint éteint peint
  joint rejoint interdit prédit satisfait clos inclus dissous été eu
  dû pu su vu lu bu cru plu tu reçu aperçu vécu résolu convaincu vaincu
`);

/** Informal words common in films and series. */
export const SLANG_FR = words(`
  mec mecs meuf meufs nana nanas gars gosse gosses môme mômes type pote potes frangin frangine
  flic flics keuf keufs poulet bagnole bagnoles caisse fric pognon thune thunes blé balles sous
  boulot taf taffer bosser bosse bossé bosses bouffe bouffer bouffé clope clopes picoler pinard
  truc trucs machin bidule ouais ouaip nan chuis ben bah wesh kiffer kiffe kiffé relou chelou ouf
  foutre fous fout foutu ficher fichu merde merdique putain bordel chier chiant chiante con conne
  cons connard connasse connerie conneries salaud salope salopard enfoiré enculé cul gueule
  dégueulasse dégueu pété bourré bourrée crevé crevée flingue flipper flippe flippé flippant
  galère rigoler rigole marrant marrante vachement vache sympa nul nulle toubib taule daron daronne
  piger pige pigé chialer saouler soûler saoule mater baraque bouquin bouquins fringues godasses
  causer paumer paumé choper chopé piquer piqué planquer plumard tronche trouille
`);

/** French words that look like a Spanish word but mean something else: word → Spanish meaning. */
export const FALSE_FRIENDS_FR_ES: ReadonlyMap<string, string> = new Map([
  ["attendre", "esperar (no «atender»)"],
  ["entendre", "oír (no «entender»)"],
  ["constipé", "estreñido (no «constipado»)"],
  ["carte", "tarjeta, mapa (no «carta» de correo)"],
  ["nombre", "número (no «nombre»)"],
  ["salir", "ensuciar (no «salir»)"],
  ["subir", "sufrir, soportar (no «subir»)"],
  ["partir", "irse (no «partir» algo)"],
  ["quitter", "dejar, abandonar (no «quitar»)"],
  ["gâteau", "pastel (no «gato»)"],
  ["sol", "suelo (no «sol»)"],
  ["course", "carrera, compra (no «curso»)"],
  ["débile", "imbécil (no «débil»)"],
  ["discuter", "charlar (no «discutir» con enfado)"],
  ["embrasser", "besar (no «abrazar»)"],
  ["équipage", "tripulación (no «equipaje»)"],
  ["exprimer", "expresar (no «exprimir»)"],
  ["habitation", "vivienda (no «habitación»)"],
  ["jubilation", "júbilo (no «jubilación»)"],
  ["jubiler", "alegrarse mucho (no «jubilar»)"],
  ["large", "ancho (no «largo»)"],
  ["légume", "verdura (no «legumbre»)"],
  ["mine", "aspecto, cara (también «mina»)"],
  ["nappe", "mantel (no «napa»)"],
  ["ombre", "sombra (no «hombre»)"],
  ["pourtant", "sin embargo (no «por tanto»)"],
  ["rater", "fallar, perder (no «ratear»)"],
  ["robe", "vestido (no «robo»)"],
  ["sale", "sucio (no «sal» ni «sale»)"],
  ["sable", "arena (no «sable»)"],
  ["sembler", "parecer (no «sembrar»)"],
  ["son", "su, sonido (no «son»)"],
  ["sombre", "oscuro (no «sombra»)"],
  ["timbre", "sello (no «timbre» de la puerta)"],
  ["tirer", "disparar, tirar de (no «tirar» a la basura)"],
  ["vase", "jarrón (no «vaso»)"],
  ["viser", "apuntar (no «avisar»)"],
  ["demander", "pedir, preguntar (no «demandar»)"],
  ["contester", "discutir, impugnar (no «contestar»)"],
  ["chambre", "habitación (no «cámara»)"],
  ["depuis", "desde (no «después»)"],
  ["dos", "espalda (no «dos»)"],
  ["mensonge", "mentira (no «mensaje»)"],
  ["roman", "novela (no «romano»)"],
  ["trépasser", "fallecer (no «traspasar»)"],
  ["enfermer", "encerrar (no «enfermar»)"],
  ["concourir", "competir (no «concurrir»)"],
  ["doubler", "adelantar, doblar (películas)"],
  ["crier", "gritar (no «criar»)"],
]);
