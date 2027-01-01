// Hand-written word lists for priority categories (own work, general knowledge; no external data).

const words = (list: string): ReadonlySet<string> => new Set(list.trim().split(/\s+/));

/** Irregular verbs worth marking. The commonest ones (essere, avere, andare, fare) are too basic. */
export const IRREGULAR_VERBS_IT = words(`
  accendere accogliere accorgere aggiungere ammettere appartenere appendere apprendere aprire assumere
  attendere bere chiedere chiudere cogliere commettere compiere comporre comprendere concedere
  concludere condurre confondere conoscere contenere convincere coprire correggere correre crescere
  cuocere decidere deludere difendere diffondere dipendere dipingere dire dirigere disporre
  distinguere distruggere divenire dividere dolere dovere eleggere emergere esplodere esporre
  esprimere estrarre fingere fondere friggere giungere illudere immergere imporre insistere
  intendere interrompere introdurre invadere leggere mantenere mettere mordere morire muovere
  nascere nascondere offendere offrire opporre ottenere parere perdere permettere piacere piangere
  piovere porgere porre possedere potere prendere pretendere prevedere produrre promettere proporre
  proteggere provvedere pungere raccogliere radere raggiungere reggere rendere resistere respingere
  ridere ridurre riempire riflettere rimanere rimpiangere risolvere rispondere ritenere riuscire
  rivolgere rompere salire sapere scegliere scendere sciogliere scommettere scomparire sconfiggere
  scoprire scorrere scrivere scuotere sedere smettere soffrire sorgere sorprendere sorridere
  sospendere sostenere sparire spegnere spendere spingere stringere succedere supporre svolgere
  tacere tendere tenere togliere tradurre trarre trascorrere trattenere uccidere udire uscire valere
  vedere venire vincere vivere volere volgere
`);

/** Verbs that build their past with "essere", against the Spanish habit of "haber". */
export const WITH_ESSERE = words(`
  andare apparire arrivare arrossire bastare cadere capitare comparire crescere dimagrire
  dipendere divenire diventare durare entrare esistere esplodere essere evadere fuggire giungere
  guarire impazzire importare ingrassare intervenire invecchiare mancare morire nascere parere
  partire passare piacere restare rientrare rimanere risalire risultare ritornare riuscire salire
  scadere scappare scendere scomparire scoppiare sembrare servire sopravvivere sparire spuntare
  stare succedere svanire svenire tornare uscire venire costare accadere avvenire
`);

/** Informal and regional words common in films and series. */
export const SLANG_IT = words(`
  cazzo cazzi cazzata cazzate cazzone incazzare incazzato incazzata stronzo stronza stronzi stronze
  stronzata stronzate coglione coglioni minchia minchiata minchiate figo figa fico fighissimo figata
  ficata sfiga sfigato sfigata casino casini palle balle balla bordello puttana puttane puttanata
  puttanate troia zoccola mignotta bastardo bastarda bastardi vaffanculo fanculo affanculo culo merda
  merdoso cesso sbirro sbirri sbirra pula madama tizio tizia tipo tipa tipi ragazzaccio marmocchio
  moccioso mocciosi sballo sballato canna canne spinello spacciare spaccio sbronza sbronzo ciucco
  rimorchiare scopare trombare pomiciare limonare fregare fregato fregatura fottere fottuto fottuti
  fottiti beccare beccato sgamare pischello pischella bamboccio raga bella boh mah beh uffa daje
  aò 'mbè mortacci ammazza cacchio cavolo accidenti tosto tosta forte figurati sclerare sclero
  strafatto fatto paranoia menata menare rompipalle rompiscatole leccaculo paraculo cornuto cornuta
  scemo scema cretino cretina deficiente pirla fesso fessa babbeo ciccione ciccio bambolina pupa
  grana quattrini testone piotta sgancia sganciare ganzo mitico 'sto 'sta 'sti 'ste mo' guaglione
  guagliò picciotto picciotti bischero belin schiattare crepare tirchio
`);

/**
 * Italian words that look like a Spanish word and mean something else: word → Spanish meaning.
 * They are the trap of two close languages, so learners see them marked however common they are.
 */
const FALSE_FRIENDS = `
angolo = esquina, rincón (no solo «ángulo») | campagna = campo, campaña (no solo «campaña»)
appena = recién, en cuanto, apenas (no solo «apenas») | lettera = carta, letra (no solo «letra»)
piegare = doblar (no «plegar» ni «pegar») | fiasco = fracaso, frasco (no solo «frasco»)
passaggio = paso, pasaje (en coche: «llevar a alguien») | radere = afeitar (no «raer»)
abito = traje, vestido (no «hábito») | accostare = acercar, arrimar (no «acostar»)
acero = arce (no «acero») | aceto = vinagre (no «aceite») | affatto = en absoluto (no «afecto»)
ancora = todavía, otra vez (no «ahora»)
autista = conductor, chófer (también «autista») | bara = ataúd (no «vara» ni «barra»)
bravo = bueno (en algo), listo (no «bravo») | brutto = feo (no «bruto»)
bullo = matón, acosador (no «bulla») | burro = mantequilla (no «burro»)
caldo = calor, caliente (no «caldo») | camera = habitación, cámara (no solo «cámara»)
camino = chimenea (no «camino») | cantina = bodega, sótano (no «cantina»)
cappello = sombrero (no «cabello») | carta = papel, carta de juego (no «carta» de correo)
cattivo = malo (no «cautivo») | colazione = desayuno (no «colación»)
contestare = protestar, rebatir (no «contestar»)
discutere = hablar de, debatir (no solo «discutir»)
equipaggio = tripulación (no «equipaje») | esito = resultado (no «éxito»)
falda = capa, ala (no «falda») | fame = hambre (no «fama») | fermare = parar, detener (no «firmar»)
fracasso = estruendo, estrépito (no «fracaso») | gamba = pierna (no «gamba»)
grazioso = bonito, mono (no «gracioso») | guardare = mirar (no «guardar»)
guidare = conducir, guiar (no solo «guiar») | imbarazzo = vergüenza, apuro (no «embarazo»)
imbarazzato = avergonzado, incómodo (no «embarazado») | imbarazzare = avergonzar (no «embarazar»)
investire = atropellar, invertir (no solo «investir») | largo = ancho (no «largo»)
levare = quitar (no «llevar») | licenziare = despedir del trabajo (no «licenciar»)
loro = ellos, su (no «loro») | maglia = camiseta, jersey (no «malla»)
mancia = propina (no «mancha») | mantello = capa, manto (no «mantel»)
negozio = tienda (no «negocio»)
nudo = desnudo (no «nudo») | officina = taller (no «oficina»)
olio = aceite (no «olio» ni «olor») | osso = hueso (no «oso»)
parente = pariente, familiar (no «padre») | pasto = comida (no «pasto»)
posta = correo (no «puesta») | posto = sitio, asiento (no solo «puesto»)
premere = apretar, importar (no «premiar») | presto = pronto, temprano (no «presto»)
prima = antes, primera (no «prima») | primo = primero (no «primo»)
pronto = listo, diga (al teléfono) (no «pronto») | rata = plazo, cuota (no «rata»)
roba = cosas, cosa (no «roba» ni «ropa») | rumore = ruido (no «rumor»)
salire = subir (no «salir») | seta = seda (no «seta»)
spalla = hombro (no «espalda»)
stanza = habitación (no «estancia»)
stirare = planchar (no «estirar») | straniero = extranjero (no «extraño»)
subire = sufrir, soportar (no «subir») | succedere = ocurrir, pasar (no «suceder» a alguien)
successo = éxito, ocurrido (no «suceso») | tasca = bolsillo (no «tasca»)
tassa = impuesto, tasa (no «taza») | tirare = lanzar, tirar de (no «tirar» a la basura)
topo = ratón (no «topo») | tovaglia = mantel (no «toalla») | truffa = estafa (no «trufa»)
ufficio = oficina (no «oficio») | vaso = jarrón, maceta (no «vaso») | sembrare = parecer (no «sembrar»)
sugo = salsa (no «jugo»)
lenzuolo = sábana (no «lienzo») | polso = muñeca, pulso (no solo «pulso»)
palco = escenario, palco (no solo «palco»)
curare = cuidar, tratar (no solo «curar») | salutare = saludar, despedirse (no solo «saludar»)
assistere = presenciar, atender (no solo «asistir») | pretendere = exigir (no «pretender»)
lasciare = dejar (no «lanzar») | attendere = esperar (no «atender») | intendere = querer decir (no solo «entender»)
ritirare = recoger, retirar (no solo «retirar»)
fregare = timar, robar, fregar (no solo «fregar») | tappa = etapa (no «tapa»)
salvare = salvar, guardar (un archivo) (no solo «salvar») | timbro = sello (no «timbre»)
tenda = tienda de campaña, cortina (no «tienda»)
messa = misa (no «mesa») | palazzo = edificio, palacio (no solo «palacio»)
sposare = casarse con (no «esposar»)
sequestrare = secuestrar, confiscar (no solo «secuestrar»)
divisa = uniforme (no solo «divisa») | fattoria = granja (no «factoría»)
mobile = mueble, móvil (no solo «móvil»)
`;
export const FALSE_FRIENDS_IT_ES: ReadonlyMap<string, string> = new Map(
  FALSE_FRIENDS.trim()
    .split(/[|\n]/)
    .map((pair) => pair.trim().split(" = ") as [string, string]),
);
