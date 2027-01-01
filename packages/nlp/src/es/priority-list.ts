// Hand-written word lists for priority categories (own work, general knowledge; no external data).

const words = (list: string): ReadonlySet<string> => new Set(list.trim().split(/\s+/));

/** Irregular verbs worth marking. The commonest ones (ser, estar, haber, ir) are too basic. */
export const IRREGULAR_VERBS_ES = words(`
  acertar acordar acostar adquirir almorzar andar apostar apretar aprobar arrepentir ascender
  atender atraer atravesar caber caer calentar cerrar cocer colar colgar comenzar comprobar concebir
  conducir confesar confiar conocer conseguir consolar construir contar contener contribuir
  convertir corregir costar crecer deducir defender demostrar derretir descender descubrir
  desaparecer despedir despertar destruir detener devolver disolver distribuir divertir doler dormir
  elegir empezar encender encontrar enterrar entender entretener envolver escribir
  esforzar extender forzar fregar freír gobernar helar herir hervir huir imponer impedir incluir
  inducir influir introducir invertir jugar llover maldecir manifestar mantener medir mentir merecer
  morder morir mostrar mover nacer negar obedecer obtener ofrecer oír oler oponer pedir pensar
  perder permanecer perseguir poner preferir probar producir proponer quebrar reconocer
  recordar reducir referir regar reír renovar rendir repetir requerir resolver retener reunir rodar
  rogar romper satisfacer seducir seguir sembrar sentar sentir servir soler soltar sonar sonreír
  soñar sostener sugerir suponer sustituir temblar tender teñir torcer traducir traer tropezar valer
  vencer vestir volar volcar volver
`);

/** Informal and regional words common in films and series. */
export const SLANG_ES = words(`
  mierda mierdas joder jodido jodida jodidos jodidas jodas coño gilipollas gilipollez gilipolleces
  capullo capullos cabrón cabrones cabrona cabronazo puta putas puto putos putada hostia hostias
  cojones cojonudo cojonuda polla pollas follar follando follado culo culos pendejo pendejos pendeja
  pendejada pendejadas chingar chingado chingada chingón chingona chingones pinche pinches güey wey
  guey carajo cagar cagada cagado cagón marica maricón maricones zorra zorras perra perras
  tío tía tíos tías tronco colega colegas chaval chavala chavales chavalas majo maja guay molar mola
  mogollón curro currar curre pasta pillar pillado pillao flipar flipando flipante flipas chungo
  chunga chulo chula chorrada chorradas bronca cabreo cabreado cabreada cutre pijo pija pijos
  paleto finde peli pelis poli polis pasma madero maderos trullo talego chivato chivata chivarse
  camello camellos porro porros mosqueado pringado pringada cachondo cachonda ligar ligue
  chido chida padrísimo órale ándale híjole chamba chambear chavo chava chavos cuate cuates naco
  plata guita laburo laburar boludo boluda boludos boludez pelotudo pelotuda pelotudos pelotudez che
  pibe piba pibes quilombo mina minas parce parcero parcera bacano bacana gonorrea malparido
  malparida güevón huevón huevona huevones weón hueón pana panas chévere vaina vainas jeva
  polola pololo fome cachar pucha concha gringo gringos gringa borde bordes friki frikis
  rollo movida marrón gorrón jeta careto cachas empanado tope liarla
`);

/**
 * Spanish words that look like an English word and mean something else: word → English meaning.
 * Learners see them marked however common they are, because the wrong meaning also seems to fit.
 */
const FALSE_FRIENDS = `
abusar = to take advantage of, abuse (not only “to abuse”)
actual = current, present (not “actual”)
actualidad = the present, current affairs (not “actuality”)
actualmente = currently, nowadays (not “actually”) | advertir = to warn, notice (not “to advertise”)
agenda = diary, address book (not only “agenda”) | agonía = death throes, agony (not only “agony”)
alumno = pupil, student (not “alumnus”) | anciano = old person, elderly (not “ancient”)
aplicación = app, diligence (not a job “application”)
apuntar = to note down, aim (not “to appoint”) | arena = sand (not only “arena”)
argumento = plot, reasoning (not an angry “argument”) | asistir = to attend (not “to assist”)
asistencia = attendance, help (not only “assistance”)
atender = to pay attention, serve (not “to attend”)
bachillerato = sixth form, high school (not “bachelor's degree”)
bizarro = brave, dashing, lately also odd (not only “bizarre”)
bombero = firefighter (not “bomber”) | campo = countryside, field (not “camp”)
carácter = personality, temper (not a film's “character”) | carbón = coal (not “carbon”)
cargo = post, charge (not “cargo”) | carpeta = folder (not “carpet”)
carta = letter, menu, playing card (not “cart”) | casual = by chance (not “casual” clothes)
casualidad = coincidence (not “casualty”) | chocar = to crash, collide (not “to choke”)
colegio = school (not “college”) | collar = necklace (not a shirt's “collar”)
comodidad = comfort (not “commodity”) | compromiso = commitment, engagement (not “compromise”)
conductor = driver (not an orchestra's “conductor”)
conferencia = lecture, long-distance call (not only “conference”)
confidente = informer, confidant (not “confident”)
constipado = a cold, having a cold (not “constipated”) | contestar = to answer (not “to contest”)
copa = glass, drink, cup (not a “cup” of tea)
corresponder = to belong, return (a feeling) (not only “to correspond”)
crimen = murder, serious crime (not every “crime”) | cuestión = matter, issue (not “question”)
curso = course, school year (not a golf “course”) | decepción = disappointment (not “deception”)
decepcionar = to disappoint (not “to deceive”) | delito = crime, offence (not “delight”)
demandar = to sue (not “to demand”) | demanda = lawsuit, demand (not only “demand”)
desgracia = misfortune, tragedy (not “disgrace”)
desgraciado = wretched, unlucky, bastard (not “disgraceful”) | desmayo = faint (not “dismay”)
destituir = to dismiss from office (not “destitute”)
dirección = address, direction, management (not only “direction”)
director = head, manager, film director (not only “director”)
discusión = argument, row (not only “discussion”) | discutir = to argue (not only “to discuss”)
disgusto = upset, annoyance (not “disgust”) | disgustar = to upset, displease (not “to disgust”)
diversión = fun (not “diversion”) | editor = publisher, editor (not only “editor”)
educado = polite (not “educated”) | educación = manners, education (not only “education”)
embarazada = pregnant (not “embarrassed”) | embarazo = pregnancy (not “embarrassment”)
embarazoso = embarrassing (not about a pregnancy) | emocionante = exciting, moving (not “emotional”)
enviar = to send (not “to envy”) | equipo = team, equipment (not only “equipment”)
escolar = of school (not “scholar”) | espada = sword (not “spade”)
estimado = dear (in letters) (not “estimated”)
estrechar = to shake (hands), make narrower (not “to stretch”)
eventual = temporary, possible (not “eventual”)
eventualmente = possibly, by chance (not “eventually”)
excitar = to arouse (not “to excite” about a plan) | éxito = success (not “exit”)
experimentar = to experience, experiment (not only “to experiment”)
extrañar = to miss, surprise (not “strange”) | extraño = strange, stranger (not “extra”)
fábrica = factory (not “fabric”) | familiar = relative, of the family (not only “familiar”)
fatal = awful, terribly, fatal (not only “fatal”) | fastidioso = annoying (not “fastidious”)
firma = signature, company (not “firm”, hard) | formal = reliable, formal (not only “formal”)
frase = sentence, phrase (not only “phrase”) | gracioso = funny (not “gracious”)
genial = great, brilliant (not “genial”) | grabar = to record (not “to grab”)
grosería = rude word, rudeness (not “grocery”) | habitación = room (not “habitation”)
idioma = language (not “idiom”) | ignorar = not to know, ignore (not only “to ignore”)
ilusión = hope, excitement (not only “illusion”) | inhabitable = uninhabitable (not “inhabitable”)
injuria = insult (not “injury”) | ingenuidad = naivety (not “ingenuity”)
ingenuo = naive (not “ingenious”) | intentar = to try (not “to intend”)
introducir = to insert, bring in (not “to introduce” a person)
intoxicado = poisoned (not drunk, “intoxicated”) | intoxicación = poisoning (not drunkenness)
jubilación = retirement (not “jubilation”) | jubilado = retired, pensioner (not “jubilant”)
largo = long (not “large”) | lectura = reading (not “lecture”) | librería = bookshop (not “library”)
librero = bookseller, bookcase (not “librarian”)
localizar = to find, track down (not “to localise”) | marca = brand, mark (not only “mark”)
marrón = brown (not “maroon”) | mascota = pet, mascot (not only “mascot”)
mayor = older, bigger, adult (not “mayor”) | media = stocking, half, average (not “media”)
miseria = extreme poverty (not “misery”) | miserable = wretched, mean (not only sad, “miserable”)
molestar = to bother, annoy (not “to molest”) | molestia = nuisance, trouble (not “molestation”)
motorista = motorcyclist (not “motorist”) | moroso = bad payer (not “morose”)
notar = to notice, feel (not “to note” down) | noticia = piece of news (not “notice”)
once = eleven (not “once”) | oficio = trade, job (not “office”)
ordinario = vulgar, common (not only “ordinary”) | oración = prayer, sentence (not “oration”)
pariente = relative (not “parent”) | particular = private, particular (not only “particular”)
pastel = cake, pie (not only “pastel”) | patrón = boss, pattern (not a customer, “patron”)
pan = bread (not “pan”) | pie = foot (not “pie”)
plata = silver, money (Latin America) (not “plate”) | planta = plant, floor, sole (not only “plant”)
política = politics, policy (not only “policy”) | policía = police, police officer (not “policy”)
preocupado = worried (not “preoccupied”) | preservativo = condom (not “preservative”)
presumir = to show off (not “to presume”) | pretender = to intend, try, expect (not “to pretend”)
pretendiente = suitor (not “pretender”) | procurar = to try, make sure (not “to procure”)
profesor = teacher (not only a university “professor”)
propaganda = advertising, propaganda (not only “propaganda”) | propio = own (not “proper”)
quitar = to take away, take off (not “to quit”) | raro = strange (not only “rare”)
rato = a while (not “rat”) | realizar = to carry out, make (not “to realise”)
recordar = to remember, remind (not “to record”) | red = net, network (not “red”)
reflexión = thought, reflection (not in a mirror)
registrar = to search, record (not only “to register”)
relación = relationship, connection (not a “relation”, relative)
remover = to stir, move (not “to remove”) | rendir = to perform, pay off (not “to render”)
restar = to subtract, remain (not “to rest”) | resumir = to sum up (not “to resume”)
resumen = summary (not a CV, “résumé”) | reunión = meeting, gathering (not only “reunion”)
revolver = to stir, go through (not “to revolve”) | robar = to steal, rob (not only “to rob”)
ropa = clothes (not “rope”) | sano = healthy (not “sane”) | sauce = willow (not “sauce”)
sensato = sensible (not “sensate”) | sensible = sensitive (not “sensible”)
sentencia = ruling, sentence of a court (not a written “sentence”)
señalar = to point at, point out (not “to signal” only)
simpático = nice, friendly (not “sympathetic”) | simpatía = friendliness, liking (not “sympathy”)
sopa = soup (not “soap”) | soportar = to put up with, bear (not “to support”)
soporte = stand, holder (not emotional “support”)
suburbio = poor outskirts (not a wealthy “suburb”) | suceso = event, incident (not “success”)
sujeto = individual, held (not only a “subject”)
suspender = to fail (an exam), suspend (not only “to suspend”) | tabla = board, plank (not “table”)
taller = workshop, garage (not “taller”) | talón = heel, cheque (not “talon”)
terrorífico = terrifying (not “terrific”) | tópico = cliché (not “topic”)
trampa = trap, cheating (not “tramp”) | tuna = student music group, prickly pear (not “tuna”)
últimamente = lately (not “ultimately”) | último = last, latest (not “ultimate”)
vago = lazy (not only “vague”) | vaso = glass (not “vase”)
vicioso = depraved, addicted (not only “vicious”) | violador = rapist (not “violator”)
violar = to rape, break (the law) (not only “to violate”)
advertencia = warning (not “advertisement”) | aviso = notice, warning (not “advice”)
avisar = to let know, warn (not “to advise”) | billón = trillion (not “billion”)
bufete = law firm (not “buffet”) | cínico = shameless liar, cynic (not only “cynical”)
cuota = fee, instalment (not only “quota”) | dormitorio = bedroom (not “dormitory”)
fiscal = public prosecutor (not only “fiscal”) | gripe = flu (not “gripe”)
guardia = guard, police officer (not only “guard”)
informal = unreliable, casual (not only “informal”) | mole = bulk, Mexican sauce (not “mole”)
nudo = knot (not “nude”) | ordenar = to tidy, order (not food, in Spain)
parada = stop (not “parade”) | pinta = look, pint (not only “pint”)
plaza = square, place (not only “plaza”) | pulpo = octopus (not “pulp”)
quieto = still, not moving (not “quiet”) | rentar = to rent (Latin America), yield
ruin = mean, despicable (not “ruin”) | sable = sabre (not “sable”) | tarjeta = card (not “target”)
tinta = ink (not “tint”) | tormenta = storm (not “torment”)
trasladar = to move, transfer (not “to translate”) | tutor = guardian, tutor (not only “tutor”)
vagón = railway carriage (not “wagon”) | excitado = aroused, worked up (not “excited” about a plan)
complexión = build, body type (not “complexion”)
`;
export const FALSE_FRIENDS_ES_EN: ReadonlyMap<string, string> = new Map(
  FALSE_FRIENDS.trim()
    .split(/[|\n]/)
    .map((pair) => pair.trim().split(" = ") as [string, string]),
);
