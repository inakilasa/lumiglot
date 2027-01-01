// What Wiktionary keeps apart or the counts cannot tell: function words, and forms whose usual
// reading in films is another one. Written by hand.

const words = (list) => new Set(list.trim().split(/\s+/));
const groups = (text) =>
  text
    .trim()
    .split(/[|\n]/)
    .map((line) => line.trim().split(" "));

/** A lemma and its forms, whatever the sources say. */
export const FIXED =
  groups(`el|la|los|las|lo|un una|unos unas|uno|este esta estos estas|esto|ese esa esos esas|eso
aquel aquella aquellos aquellas|aquello|mi mis|mío mía míos mías|tu tus|tuyo tuya tuyos tuyas|su sus|suyo suya suyos suyas
nuestro nuestra nuestros nuestras|vuestro vuestra vuestros vuestras|yo|tú|vos|él|ella|ello|ellos|ellas|usted ud vd|ustedes uds vds
nosotros nosotras|vosotros vosotras|me|te|se|nos|os|le|les|mí|ti|sí|si|conmigo|contigo|consigo|al|del|de|a|en|con|sin
por|para pa pa'
que|qué|quién quiénes|quien quienes|cuál cuáles|cual cuales|cuánto cuánta cuántos cuántas
cuanto cuanta cuantos cuantas|cuyo cuya cuyos cuyas
cómo|como|dónde|donde|adónde|cuándo|cuando|porque|porqué|pero|aunque|pues|sino|ni|y|e|o|u|no|ya|aún|aun|entonces|también|tampoco
alguno algún alguna algunos algunas|alguien|algo|ninguno ningún ninguna ningunos ningunas|nadie|nada
otro otra otros otras|todo toda todos todas
mucho mucha muchos muchas muchísimo muchísima muchísimos muchísimas|poco poca pocos pocas|tanto tanta tantos tantas
tan|demasiado demasiada demasiados demasiadas
bastante bastantes|varios varias|ambos ambas|cada|cualquiera cualquier cualesquiera
mismo misma mismos mismas mismísimo mismísima|tal tales|medio media medios medias
bueno buen buena buenos buenas buenísimo buenísima|malo mala malos malas|bien|mal|mejor mejores|peor peores
mayor mayores|menor menores|muy|más|menos
grande gran grandes|primero primer primera primeros primeras|segundo segunda segundos segundas
tercero tercer tercera terceros terceras|santo san santa santos santas
dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|cien ciento cientos cientas|mil|miles|aquí|ahí|allí|allá
acá|hoy|ayer|mañana mañanas|ahora|luego|antes|después|nunca|siempre|jamás
hola|adiós|gracias|vale|oh|ah|eh|hey|uh|dios dioses|señor sr señores|señora sra señoras|señorita srta señoritas|don
doña|doctor dr doctores|doctora dra
hijo hijos|hija hijas|hermano hermanos|hermana hermanas|padre padres|madre madres|papá papás papi|mamá mamás mami
abuelo abuelos|abuela abuelas|tío tíos|tía tías|nieto nietos|nieta nietas
niño niños|niña niñas|chico chicos|chica chicas|novio novios|novia novias|esposo esposos|esposa esposas
suegro suegros|suegra suegras|yerno yernos|nuera|primo primos|prima primas|sobrino sobrinos|sobrina sobrinas
rey reyes|reina reinas|actor actores|actriz actrices|caballero caballeros|dama damas|gallo gallos|gallina gallinas
perro perros perrito perritos|perra perras|gato gatos gatito gatitos|vecino vecinos|vecina vecinas
amigo amigos|amiga amigas|héroe héroes|heroína heroínas|monje monjes|monja monjas|mujer mujeres|hombre hombres
embarazada embarazadas|puta putas|puto putos|zorra zorras|bruja brujas|viuda viudas
ser es son era eras éramos erais eran sido siendo eres somos sois sea seas seamos seáis sean sería serías seríamos
ser serían será serás seremos seréis serán seré fuera fueras fuéramos fueran fuese fueses fuesen fue sos
estar está están estado estás estoy estamos estáis esté estés estén estemos estad está|hay
haber he has ha hemos habéis han había habías habíamos habían haya hayas hayamos hayan hubo hubiera hubieras hubiéramos hubieran habrá habrán habría habrías habido habiendo hubiese hubiesen hube
ir voy vas va vamos vais van iba ibas íbamos iban fui fuiste fuimos fueron id yendo ido vaya vayas vayamos vayan vayáis vámonos vete vayámonos
decir di dije dijo dijiste dijeron dice dices dicen digo diga digas digan diré dirá dicho diciendo
tener tenía tenías teníamos tenían ten tenga tengo tienes tiene tienen
hacer haz hace haces hacen hago hacemos hecho hecha hechos hechas|saber sé sabe sabes sabía sabías sabían sepa sepas
ver ve veo ves visto viste vio vean vea
sentir siento sientes siente sienten sientas sentido
sentar sienta siéntate siéntese siéntense sentaos sentado sentada sentados sentadas
creer creo crees cree creen creí crea|poder puedo puede puedes pueden puedas pueda puedan
venir ven viene vienen vienes venga vengas vengan vengo vino vinieron|mirar mira mire miren miras miro
esperar espera espere esperen esperas|pasar pasa paso pase pasas pasado|dejar deja deje dejas dejen déjame
ver velo verlo
pensar piensa piensas pienso|parecer parece|querer quiere quieres quiero querido querida queridos queridas
salir sal salga sale salgan sales|dar da das dan dado di des dé den dando|oír oye oiga oigo oyes oigan oído
callar cállate cállese cállense calla
mostrar muestra|romper roto rota rotos rotas|abrir abierto abierta abiertos abiertas abra abre|cubrir cubierto
morir muerto muerta muertos muertas muera mueras|volver vuelve vuelvo vuelto vuelvas
poner puesto puesta puestos puestas pon pone|escribir escrito escrita escritos escritas
entrar entra entre entren|matar mata mate maten|llamar llama llamas llamo llame|tomar toma tome tomas tomen
ayudar ayúdame ayúdeme|escuchar escucha escuche escuchen escuchas|hablar habla hablas hable|quedar queda quedas quede
llevar lleva|cuidar|andar anda ande|tocar toca toque|parar para pare paren|seguir sigue siga sigan
traer trae traiga trajo trajiste|caer caído caí|beber bebe bebo beba|comer come coma coman|vivir vive vives
buscar busca buscas|gustar gusta gustan|jurar juro|tratar trata tratas|probar|pagar paga pague|doler duele duelen
cortar corta|tirar tira tire|soltar suelta suelte suéltame|cerrar cierra cierre|acabar acaba acabo acabas
terminar termina
entre|para|sobre|hasta|desde|hacia|contra|durante|según|ante|tras|bajo bajos|fuera|dentro|nueva|casa casas|caso casos
parte partes|cuenta cuentas|trabajo trabajos|cara caras|cosa cosas|nuevo nueva nuevos nuevas
viejo vieja viejos viejas|guapo guapa guapos guapas|loco loca locos locas|listo lista listos|lista listas
cerca|acerca|acuerdo acuerdos|ganas|gana|tiro tiros|veras|novela|fría|frío fría fríos frías|rojo roja rojos rojas
blanco blanca blancos blancas|alto alta altos altas|bajo baja bajos bajas|corto corta cortos cortas
largo larga largos largas|derecho derechos|derecha|izquierda|izquierdo|médico médicos médica|fiesta fiestas
mono monos|vela velas|tema temas|temer temo teme temía temes|miedo|suelo suelos|soler suele suelen solía solían
meta metas|meter mete metas métete|libra libras|libre libres|libro libros|contar cuéntame cuente contado
contestar contesta|cantar canta|calle calles|mando|mandar manda|cena cenas|gasto gastos|llegar llegue llegues llegó
vivo viva vivos vivas|presa presas|preso presos|falla|contrato contratos|lata latas
estúpido estúpida estúpidos estúpidas|alma almas|arma armas|agua aguas|valer vale valga valía|valle valles
enfermo enferma enfermos enfermas|seguro segura seguros seguras|despierto despierta despiertos despiertas
máquina máquinas|unir unido unida unidos unidas|unidad unidades
pillar pillado|apostar apuesto apuestas|apuesta|volar volando vuela|vuelo vuelos|nadar nadando
considerar considerando|suma|escuela escuelas|nariz narices|tomate tomates|ratón ratones|rata ratas|caña cañas
cañón cañones|ingenuo ingenua ingenuos ingenuas|suicidio|pie pies|tele tv|creído creída|quizás quizá|creador
dato datos|nota notas|joya joyas|diamante diamantes|pelota pelotas|letra letras|manzana manzanas|dardo dardos
pájaro pajarito pajaritos|grillo grillos|callo callos|cuerno cuernos|cañería cañerías|desecho desechos|auriculares
ingreso ingresos|lente lentes|madrina madrinas|padrino padrinos|ventanilla ventanillas|maestra maestras
camarero camareros|camarera camareras
vista vistas|sed|tratado tratados|significado significados|llegada llegadas|encargado encargada encargados encargadas
detenido detenida detenidos detenidas|prometido prometida prometidos|parecido parecida parecidos parecidas
cometa cometas|coma comas|escape escapes|mejora mejoras|venda vendas|soporte soportes|velo velos|dicha|huida huidas
ida|cole coles|bienes|deberes|modales|medias|corrido corridos|cava cavas|viola violas|encaje encajes|apunte apuntes
muda|yegua yeguas|cazadora cazadoras|aguante|disfrute|empuje|sangrado|recogida|baronesa baronesas
productora productoras|directora directoras`);

/** "verb first" and its noun after it, or the other way round: [form, second lemma]. */
export const SECOND =
  groups(`coma comer|comas comer|parecido parecer|parecida parecer|parecidos parecer|detenido detener
detenida detener|detenidos detener|prometido prometer|tratado tratar|tratados tratar|escape escapar|mejora mejorar
venda vender|velo ver|velos ver|dicha decir|cometa cometer|cometas cometer|huida huir|corrido correr|viola violar
disfrute disfrutar|aguante aguantar|encargado encargar|deberes deber|bienes bien|medias medio|mates mates|pega pega
levante levante|
como comer|nada nadar|para parar|sobre sobre|vino vino|casa casar|cuenta contar|fuera ser|era era|fue ir|fuera ir
fueras ir|fueran ir|fuese ir|fui ser|fuiste ser|fuimos ser|fueron ser
sé ser|ve ir|ven ver|siento sentar|sienta sentir|sientes sentar|siente sentar|creo crear|cree crear|crea crear
paso paso|pasado pasado|pase pase|hecho hecho|hechos hecho|dicho dicho|puesto puesto|puestos puesto|puesta puesta
muerto muerto|muerta muerto|muertos muerto
mira mira|espera espera|llama llama|llamas llama|toma toma|ayuda ayudar|habla habla|hablas habla|escucha escucha
queda queda|busca busca|trabajo trabajar|parte partir|cara caro|caras caro|di dar|vista ver|visto visto|viste vestir
entre entrar|mata mata|lista listo|derecha derecho|bajo bajar|baja bajar
camino caminar|pregunta preguntar|preguntas preguntar|prueba probar|pruebas probar|juego jugar|cambio cambiar
cena cenar|sueño soñar|sal sal|salida salir|entrada entrar|llamada llamar|comida comer|bebida beber|cuento contar
encuentro encontrar|recuerdo recordar|intento intentar|deseo desear|odio odiar|amo amo|ama amar
llamado llamar|sentido sentido|oído oído|querido querido|querida querido|vivo vivir|viva vivir|vivas vivir
cerca cercar|mando mandar|gana ganar|ganas ganar|temo temer|temes temer|meta meter|metas meter|cojo cojo|corte cortar
corta cortar|tira tira|toca tocar|para parir|vela velar|velas vela|libro librar|libra librar
duda dudar|dudas dudar|culpa culpar|falta faltar|causa causar|lucha luchar|marcha marchar|muestra muestra
cuesta costar|cuestan costar|cuida cuidar|cocina cocinar|visita visitar|nota notar|firma firmar|cura curar
trata trata|trato tratar|regreso regresar|vuelta volver|vuelo volar|tiro tirar|pago pagar|robo robar|suelta suelto
beso besar|abrazo abrazar|disparo disparar|dispara disparar|fallo fallar|falla fallar|limpia limpio|gasto gastar
apoyo apoyar|ruego rogar|juro jurar|lamento lamentar|sospecha sospechar|suelo soler|traje traer|media medio
medias media|segundo segundo|canta cantar|canto cantar|daño dañar|calma calmar|marca marcar|cargo cargar|carga cargar
charla charlar|pelea pelear|pesca pescar|caza cazar|mezcla mezclar|quema quemar|guarda guardar|apuesto apuesto
apuesta apostar|descanso descansar|almuerzo almorzar|desayuno desayunar|calle callar|nuevas nuevo|vale valer
anda andar|estado estado|estados estado|ido ido|roto roto|rota roto|abierto abierto|abierta abierto|cubierto cubierto
tarde tardar|tardes tardar|uso usar|paga paga|compra compra|cuido cuidar|lleva llevar|entrega entregar
estudio estudiar|viaje viajar|baile bailar|ataque atacar|siembra sembrar|suena sonar|sueña soñar|siga seguir
hace hacer|perdido perdido|perdida perdido|escrito escrito|cierre cierre|toque toque|pasa pasa|deja dejar
dejas dejar`);

/** Forms that are first the verb, though a noun is written the same. */
export const VERB_FIRST =
  words(`viste haciendo buenas lance suelta cuelga pega quita quema pinta salva venda presta tira grita jura fuma
  lava coge busca sube sigue contesta canta cuesta
  dispara aguanta agarra arranca levanta espere disculpe disculpa perdona perdone termina funciona importa ocurre
  sucede cállate detente muestra`);

/** Entries that are no word of their own, or that films never mean. */
export const NOT_LEMMAS =
  words(`xadre chicx novix vecine amigue todes hemo somo ere tenía dije veras ta fué órden sere vera verme piensar
  perar temar permisar dolar tranquilar vivar
  valía encontrada pagaré hace bebes acabo lleves juro dan tuviera sentada bebe meno ario vendo polis patas narices quiet like`);

/** Names, English and noise the source list is full of: nothing to teach or to ask in a level test. */
export const NOT_SPANISH =
  words(`the you of and new york jack john charlie frank sam i uh um hmm mm ja je b c d f g h j k l m n p q r s t v w
  x z ii iii iv vi vii
  michael david max jimmy george james ben nick mike robert sarah mary henry peter paul joe tom harry ray jane danny
  tommy johnny billy steve alex mark richard eddie lee will martin
  francia inglaterra londres américa europa méxico chicago washington mr mrs miss lady sir street king black white
  house sub trans http www com iris yes pos ros cas ups
  bob tony charles pete leo roso romo papo playo californio mino teto luca áfrico japón japon to do ma edo anca`);
