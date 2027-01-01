// What Morph-it! keeps apart or counts cannot tell: the two auxiliaries, function words and a few
// forms whose usual reading in films is another one. Written by hand.

const six = (list) => {
  const [S1, S2, S3, P1, P2, P3] = list.split(" ");
  return { S1, S2, S3, P1, P2, P3 };
};

export const AUXILIARIES = {
  essere: {
    ger: { pres: "essendo" },
    part: { past: { S: "stato", SF: "stata", P: "stati", PF: "state" } },
    ind: {
      pres: six("sono sei è siamo siete sono"),
      impf: six("ero eri era eravamo eravate erano"),
      past: six("fui fosti fu fummo foste furono"),
      fut: six("sarò sarai sarà saremo sarete saranno"),
    },
    cond: { pres: six("sarei saresti sarebbe saremmo sareste sarebbero") },
    sub: {
      pres: six("sia sia sia siamo siate siano"),
      impf: six("fossi fossi fosse fossimo foste fossero"),
    },
    impr: { pres: { S2: "sii", P1: "siamo", P2: "siate" } },
  },
  avere: {
    ger: { pres: "avendo" },
    part: { past: { S: "avuto", SF: "avuta", P: "avuti", PF: "avute" } },
    ind: {
      pres: six("ho hai ha abbiamo avete hanno"),
      impf: six("avevo avevi aveva avevamo avevate avevano"),
      past: six("ebbi avesti ebbe avemmo aveste ebbero"),
      fut: six("avrò avrai avrà avremo avrete avranno"),
    },
    cond: { pres: six("avrei avresti avrebbe avremmo avreste avrebbero") },
    sub: {
      pres: six("abbia abbia abbia abbiamo abbiate abbiano"),
      impf: six("avessi avessi avesse avessimo aveste avessero"),
    },
    impr: { pres: { S2: "abbi", P1: "abbiamo", P2: "abbiate" } },
  },
};

/** Nouns Morph-it! lacks, mostly for being too common in speech: [form, lemma]. */
export const MORE_NOUNS =
  `mamma mamme|papà|nonna nonne|nonno nonni|zio zii|cazzo cazzi|stronzo stronzi
stronza stronze|puttana puttane|bimbo bimbi|bimba bimbe|cellulare cellulari|telefonino telefonini
tizio tizi|tesoro tesori|culo culi|palla palle|coglione coglioni|casino casini|fidanzato fidanzati
fidanzata fidanzate|sbirro sbirri|figata figate|cavolo cavoli|schifo schifi|bugia bugie`
    .split(/[|\n]/)
    .flatMap((line) => {
      const [lemma, ...forms] = line.trim().split(" ");
      return [lemma, ...forms].map((form) => [form, lemma]);
    });

export const FIXED = `il i|lo|la|l'|le|gli|uno un una un'|del dello della dell' dei degli delle
al allo alla all' ai agli alle|dal dallo dalla dall' dai dagli dalle|nel nello nella nell' nei negli nelle
sul sullo sulla sull' sui sugli sulle|col coi|di d'|a ad|e ed|o od|da|in|con|su|per|tra|fra
ci c'|ce|ne n'|mi m'|me|ti t'|te|si s'|vi v'|ve|se|sé|lui|lei|loro|noi|voi|io|tu|glielo gliel' gliela glieli gliele gliene
mio mia miei mie|tuo tua tuoi tue|suo sua suoi sue|nostro nostra nostri nostre|vostro vostra vostri vostre
questo questa questi queste quest' 'sto 'sta 'sti 'ste|quello quella quelli quelle quell' quel quei quegli
che|chi|cui|cosa cose|cos'|dove dov'|come com'|quando quand'|quanto quanta quanti quante quant'|quale quali qual
anche anch'|neanche neanch'|niente nient'|ogni|qualche|qualcosa|qualcuno qualcun qualcun'|nessuno nessun nessuna nessun'
tutto tutta tutti tutte tutt'|altro altra altri altre altr'|alcuno alcun alcuna alcuni alcune|ciascuno ciascun ciascuna
molto molta molti molte|poco poca pochi poche|po'|tanto tanta tanti tante|troppo troppa troppi troppe
stesso stessa stessi stesse|certo certa certi certe|parecchio parecchia parecchi parecchie|entrambi entrambe
bello bella belli belle bellissimo bellissima bellissimi bellissime bel bei begli bell'|buono buona buoni buone buon buon'|grande grandi gran grand'
santo santa santi sante san sant'|povero povera poveri povere pover'|bravo brava bravi brave brav'
no|non|sì|ok|qui|qua|là|lì|ora|ancora|sempre|mai|più|già|poi|solo|bene ben|male mal|meglio|peggio|via|mentre|fuori|dentro|sopra|sotto|prima|dopo|presto
adesso|allora|così|forse|subito|insieme|oggi|ieri|domani|stasera|stanotte|stamattina|magari|ormai|anzi|mica|infatti|comunque|dunque|quindi|però|ma|perché|salve|tardi|faro fari|vita vite|uccidere ucciso uccisa uccisi uccise|finire finito finita finiti finite|decidere deciso|sbagliare|nascere nato nata nati nate|figurati|scegliere scelto|signorina signorine|caffè|incinta incinte|yoga|florida|amica amiche|lisa|sicuro sicura sicuri sicure|migliore migliori miglior|peggiore peggiori peggior
ehi|oh|ah|eh|beh be'|boh|mah|dai|ecco|ciao|grazie|prego|scusa scusi scusate|cazzo cazzi|merda|pronto pronta pronti pronte
andare va' vattene andar|uscita uscite|scantinato scantinati|commissariato commissariati|candidato candidata candidati candidate|mezzo mezza mezzi mezze mezz'|senza senz'|biondo bionda biondi bionde|sedere sedete sedetevi sediamo sediamoci sedeva sedevano sedevo sedevi sedendo sedetti sedette siediti siedi|ferita ferite|entrata entrate|fare fa' far fatto fatti fatta fatte|dire di' dimmi diglielo detto detta detti dette|vedere visto visti viste|stare sta' star stia statti|perdere perduto perduta perse|discutere discusso|sole|madame|mini|piantare piantala piantatela piantiamola|bianco bianca bianche bianchi|pagina pagine|dare da' dato data|essere esser era fosse fossi state sei stato stata stati|avere aver|volere voglia|trattare tratta|morte|dovere dev' devo
amare amo|parere pare|casa case|parte parti|volta volte|tempo tempi|sera sere|mano mani|uovo uova|dito dita|braccio braccia
uomo uomini|signore signori signor|signora signore|dottore dottori dottor|ragazzo ragazzi|ragazza ragazze|moglie mogli|amico amici|amica amiche
pazzo pazza pazzi pazze|stanco stanca stanchi stanche|morto morta|perduto|nuovo nuova nuovi nuove|ultimo ultima ultimi ultime
primo primi|capo capi|conto conti|accordo accordi|bisogno bisogni|paura paure|idea idee|cena cene|festa feste|caso casi|giro giri|posto posti|piano piani|vista viste|sbagliato sbagliata sbagliati sbagliate
due|tre|quattro|cinque|sette|otto|nove|dieci|mille mila|cento`
  .split(/[|\n]/)
  .map((line) => line.trim().split(" "));

/** Other readings worth showing, and needed to find expressions: [form, lemma]. */
export const SECOND =
  `sei sei|stato stato|stati stato|fatto fatto|fatti fatto|detto detto|finito finito|morto morire|morta morire
dai dare|vista vedere|sale salire|uscita uscire|entrata entrare|dato dato|era era|voglia voglia|porta portare|scusa scusare|piace piacere`
    .split(/[|\n]/)
    .map((pair) => pair.split(" "));

/** Names and English the source list is full of: nothing to teach or to ask about in a level test. */
export const NOT_ITALIAN = new Set(
  `new city lady man with the you and bob alice marco barbara maya veronica isabella romeo franco lisa
   oscar florida india bell hall west han van von jena lord god street park top fan house blue girl
   boy night back black white tara bond strip mister miss lucy jack off on it my your his her out
   best good bad love life world king queen take live call sub trans royal real congrega company
   country dance hard open plaza sound stand station body page mega liberty argentina ucraina america
   teen comment medium yankee hippy`.split(/\s+/),
);

/** Nouns that look like a participle and are heard more than it. */
export const NOUNS_FIRST = new Set(
  `attesa appetito permesso sorriso paga lava scopa tagliando imbarazzato caduta ricaduta uso scorta
   sopravvissuto pentito infiltrato bandito battuta cascata chiacchierata circuito commesso compito compromesso concorso
   conflitto contenuto contratto coperta corsa corso cotta deputato detenuto difesa discorso divisa
   esercito ferita filmato finta fritto gelato impiegato impresa letto morso morte offerta offesa
   parata partita peccato percorso perito peso pianta posata posta posto privato prodotto proposta promessa puntata
   requisito richiesta ricorso rimorso rimpianto ripresa risposta risultato rivolta rosa rotta scelta
   scommessa sconfitta scossa sindacato soccorso sorpresa sorta sorte sospettato spesa spinta stretta
   subito svolta tabulato telefonata tesi tessuto testata tratto vestito volta volto`.split(/\s+/),
);

/** Verbs whose participle is another, far more common word: "porto", "discreto", "retta". */
export const RARE_PARTICIPLES = new Set(["porgere", "discernere", "reggere", "perseguire"]);
