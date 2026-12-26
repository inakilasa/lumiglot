// Hand-written English irregular forms (general knowledge, not copied from any list).
// Each line: lemma, then its irregular forms. Forms that are far more common as another word
// ("rose", "bound", "ground", "wound", "lay", "born") are left out on purpose.

const VERBS = `
be am is are was were been being
have has had having
do does did done doing
go goes went gone
say says said
make made
get got gotten
know knew known
think thought
take took taken
see saw seen
come came
give gave given
find found
tell told
feel felt
leave left
keep kept
begin began begun
hold held
bring brought
write wrote written
stand stood
hear heard
mean meant
meet met
run ran
pay paid
sit sat
speak spoke spoken
lie lain lying lies
lead led
grow grew grown
lose lost
fall fell fallen
send sent
build built
understand understood
draw drew drawn
break broke broken
spend spent
drive drove driven
buy bought
wear wore worn
choose chose chosen
seek sought
throw threw thrown
catch caught
deal dealt
win won
forget forgot forgotten
sell sold
fight fought
teach taught
eat ate eaten
sing sang sung
drink drank drunk
swim swam swum
ring rang rung
sink sank sunk
shrink shrank shrunk
stink stank stunk
fly flew flown flies
hide hid hidden
bite bit bitten
ride rode ridden
shake shook shaken
steal stole stolen
freeze froze frozen
wake woke woken
forgive forgave forgiven
blow blew blown
feed fed
flee fled
bleed bled
breed bred
shoot shot
sleep slept
sweep swept
weep wept
creep crept
kneel knelt
dream dreamt
lend lent
bend bent
shine shone
light lit
slide slid
stick stuck
strike struck
swing swung
hang hung
dig dug
spin spun
tear tore torn
swear swore sworn
bear bore borne
beat beaten
become became
overcome overcame
undertake undertook undertaken
mistake mistook mistaken
withdraw withdrew withdrawn
forbid forbade forbidden
arise arose arisen
awake awoke awoken
burn burnt
lay laid
leap leapt
learn learnt
smell smelt
spell spelt
spill spilt
spit spat
spoil spoilt
sting stung
stride strode stridden
strive strove striven
undo undid undone
die dying died dies
tie tying tied ties
show shown
rise risen
spring sprang sprung
cling clung
fling flung
sew sewn
sow sown
mow mown
swell swollen
speed sped
`;

const OTHERS = `
man men
woman women
child children
foot feet
tooth teeth
mouse mice
goose geese
ox oxen
crisis crises
thesis theses
analysis analyses
hypothesis hypotheses
diagnosis diagnoses
criterion criteria
phenomenon phenomena
cactus cacti
fungus fungi
good better best
bad worse worst
far further furthest farther farthest
will won't
can can't
shall shan't
be ain't
`;

function parse(lines: string): Map<string, string> {
  const forms = new Map<string, string>();
  for (const line of lines.trim().split("\n")) {
    const [lemma, ...rest] = line.trim().split(/\s+/);
    if (lemma === undefined) continue;
    for (const form of rest) if (!forms.has(form)) forms.set(form, lemma);
  }
  return forms;
}

/** Irregular verb form → verb lemma (verbs only; no plurals or comparatives). */
export const IRREGULAR_VERB_FORMS: ReadonlyMap<string, string> = parse(VERBS);

/** Irregular form → lemma. Lemmas themselves are not keys. */
export const IRREGULAR: ReadonlyMap<string, string> = new Map([...parse(VERBS), ...parse(OTHERS)]);

/** Words that look inflected but are their own lemma ("news" is not the plural of "new"). */
export const KEEP: ReadonlySet<string> = new Set(
  `news yes its ours yours hers theirs series species physics politics mathematics economics
  lens chaos themselves ourselves yourselves nothing something anything everything morning
  evening during ceiling wedding pudding darling wicked naked sacred rugged crooked
  always perhaps clothes lower pants jeans scissors glasses trousers gonna wanna gotta`.split(
    /\s+/,
  ),
);

/** Common short adjectives; "-er"/"-est" are only stripped to reach one of these. */
export const COMPARABLE: ReadonlySet<string> = new Set(
  `big small fast slow old young long short tall high low strong weak hard soft cold hot warm
  cool nice large late close safe sure rich poor great smart deep cheap dark bright clean clear
  quick quiet loud sweet wide fine kind wild brave tough thick thin fat wet sad mad sick near
  few light rare true simple gentle tight loose happy easy early busy funny pretty heavy lucky
  angry crazy dirty ugly lazy scary silly tiny weird fresh full hungry cute rude brief calm
  fair firm flat free grand harsh huge lame mean neat pale plain proud pure rough sharp shy
  slim steep strange stupid wise young`.split(/\s+/),
);
