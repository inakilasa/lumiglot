// Hand-written check pairs (word as in a subtitle → expected lemma) for the M4-T1a target.
export const LEMMA_PAIRS = `
running run|stopped stop|sitting sit|getting get|planning plan|hopping hop|calling call
kissing kiss|telling tell|added add|hoping hope|coming come|making make|taking take
having have|giving give|living live|loved love|used use|using use|riding ride|writing write
wanted want|needed need|played play|looked look|walking walk|talking talk|asked ask
started start|opened open|visiting visit|happened happen|listening listen|waited wait
changing change|believing believe|leaving leave|moving move|dancing dance|closing close
studied study|tried try|cried cry|married marry|worried worry|carried carry|died die
dying die|lying lie|tied tie|seeing see|agreed agree|freed free|fixing fix|watched watch
went go|gone go|was be|were be|is be|am be|been be|has have|had have|does do|did do
done do|said say|made make|got get|knew know|thought think|took take|saw see|came come
gave give|found find|told tell|felt feel|left leave|kept keep|began begin|brought bring
wrote write|stood stand|heard hear|meant mean|met meet|ran run|paid pay|sat sit|spoke speak
lost lose|fell fall|sent send|built build|bought buy|caught catch|taught teach|ate eat
drank drink|flew fly|hid hide|stole steal|woke wake|forgot forget|chose choose|shot shoot
slept sleep|stuck stick|hung hang|tore tear|swore swear|became become|fought fight
cats cat|dogs dog|boxes box|wishes wish|classes class|watches watch|buses bus|shoes shoe
heroes hero|potatoes potato|houses house|horses horse|studies study|babies baby|cities city
movies movie|knives knife|wives wife|wolves wolf|lives live|leaves leave
halves half|selves self|men man|women woman|children child|feet foot|teeth tooth|mice mouse
geese goose|policemen policeman|gentlemen gentleman|crises crisis|people people
news news|yes yes|this this|his his|its its|us us|bus bus|boss boss|always always
perhaps perhaps|series series|species species|famous famous|minus minus
nothing nothing|something something|morning morning|evening evening|thing thing|king king
during during|wedding wedding|bring bring|spring spring|need need|seed seed|feed feed
speed speed|bed bed|red red|hundred hundred|naked naked
bigger big|biggest big|nicer nice|happier happy|easiest easy|faster fast|closer close
later late|better good|best good|worse bad|worst bad|further far|simpler simple
killer killer|dinner dinner|number number|brother brother|water water|never never
power power|letter letter|forest forest|honest honest|interest interest|summer summer
don't do|doesn't do|didn't do|isn't be|wasn't be|aren't be|haven't have|can't can
won't will|couldn't could|I'm i|you're you|he's he|she'll she|we've we|they'd they
let's let|rabbit's rabbit|James's james|children's child|boss's boss
lower lower|jeans jeans|pants pants|glasses glasses|gonna gonna|wanna wanna|dogs' dog|Don’t do|it’s it|Running run|MICE mouse
spoken speak|chosen choose|frozen freeze|stolen steal|woken wake|hidden hide|bitten bite|forgotten forget|written write|beaten beat|eaten eat|shaken shake|taken take|given give|driven drive|ridden ride|fallen fall|known know|grown grow|blown blow|thrown throw|drawn draw|flown fly|torn tear|worn wear|sworn swear|sung sing|swum swim|begun begin|struck strike
shown show|risen rise|sprang spring|sprung spring|clung cling|flung fling|sewn sew|sown sow|mown mow|swollen swell|sped speed
`
  .trim()
  .split(/\||\n/)
  .map((pair) => pair.trim().split(" ") as [string, string]);
