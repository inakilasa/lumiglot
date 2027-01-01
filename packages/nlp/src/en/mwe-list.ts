// Hand-written English structures and collocations, and the syntax all the expression lists share.
// The level is the one a learner is expected to meet the expression at: a guess, not an exam list.
// Every expression needs its Spanish meaning in data/en-es/expressions.txt (a test checks it).
//
// Words are matched by lemma, so write base forms ("turn off" also finds "turned it off").
// - "+" between verb and particle = separable: an object may sit in between ("turn+off").
// - Slots: "one's"/"someone's" = possessive (my, your, Anna's), "oneself" = reflexive,
//   "someone" = any one word. In collocations, "a"/"an"/"the" stand for an optional determiner.
// - "=word" = only that spelling; words with an apostrophe always are ("can't help"). "'d" alone
//   also matches the end of a word ("you'd").
// - "$" at the end = only before a pause ("for good$" is not in "for good people").
// - "(be)" = part of the name, not searched. "pattern>name" = named another way.
import type { CefrLevel } from "../frequency";

export type ExpressionsByLevel = Readonly<Partial<Record<CefrLevel, string>>>;

export const STRUCTURES: ExpressionsByLevel = {
  A2: `
=used to|how about|what about|would like to|'d like to>would like to
`,
  B1: `
(be) =made out of|'s =got to>have got to|it's been a while|it's up to|ever since|by now
at this point|on top of that|no way to|not =used to>be used to|be =used to it>be used to
be =used to this>be used to|be =used to that>be used to|'m =used to>be used to
're =used to>be used to|get used to|(be) =supposed to|(be) able to|(be) about to|had better
'd better>had better|would rather|'d rather>would rather|have =got to>have got to
've =got to>have got to|as soon as|as long as|as well as|as if|as though|even though|even if
instead of|in case|in case of|in order to|so that|no longer|not anymore|at least|at all$
each other|one another|what if|how come|too bad|no wonder|why don't you|feel like|look like
sound like|such a|so far|by the time|plenty of|rather than
`,
  B2: `
as far as I'm concerned|get the hell out|get the hell out of|might as well|may as well
no matter what|no matter how|no matter who|no matter where|can't help|couldn't help|can't stand
couldn't stand|can't wait|couldn't care less|could use a|(be) =bound to|(be) likely to
(be) =meant to|(be) =worth it|(be) better off|(be) on one's way|(be) =fed up with|(be) sick of
(be) tired of|(be) fond of|(be) in charge|as far as|as far as I know|as for|what's the point
there's no point|it's no use|it's time to|it's about time|it turns out|have something to do with
have nothing to do with|other than|by no means|=given that|let alone|not to mention|nothing but
anything but|if only|on behalf of|on the verge of|the sooner the better|what the hell|who the hell
the hell out of
`,
  C1: `
for the sake of|for one's sake|in spite of|were it not for|so much for|so as not to|insofar as
be that as it may
`,
};

/** Common word pairs that can be understood word by word: no level, so never proposed on their own. */
export const COLLOCATIONS = `
make a decision|make a mistake|make an effort|make money|make a promise|make a deal|make a call
make a point|make a choice|make noise|make progress|do the homework|do a job|do the dishes
do the laundry|do business|take a shower|take a picture|take a photo|take a risk|take a look
take a seat|take part|take a nap|take a walk|have a look|have a chance|have a party|have a drink
have breakfast|have lunch|have dinner|pay a visit|catch a cold|catch the bus|catch the train
keep a promise|break a promise|break the rules|tell a lie|tell a story|tell a joke|save time
waste time|spend time|get a job|heavy rain|strong coffee|fast food|commit a crime|run a business
give a speech|ask a question|ask a favour|ask a favor|answer the phone|lose weight|gain weight
miss the bus|set an alarm
`;
