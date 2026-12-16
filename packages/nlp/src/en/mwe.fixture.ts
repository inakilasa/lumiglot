// Hand-written subtitle-like lines → expressions a learner should see (M4-T2 recall target).
// Each line: sentence, " => ", expected canonical forms separated by ";".
const LINES = `
Turn it off, please. => turn off
Can you turn the lights off before you leave? => turn off
She turned down the offer. => turn down
I'll pick you up at eight. => pick up
Pick up the phone! => pick up
Put your coat on, it's cold. => put on
We had to put the meeting off until Monday. => put off
I can't put up with this noise anymore. => put up with
The plane took off an hour late. => take off
He takes after his father. => take after
Don't give up now. => give up
Give it back to me! => give back
I got up at six this morning. => get up
Get out of my house! => get out
She never got over him. => get over
How do you get along with your sister? => get along
You won't get away with this. => get away with
We need to get rid of the body. => get rid of
Can you look after the kids tonight? => look after
I'm looking for my keys. => look for
Look it up in the dictionary. => look up
I'm really looking forward to seeing you. => look forward to
Come back here! => come back
Oh, come on, you're kidding. => come on
Come in, the door's open. => come in
She came up with a brilliant plan. => come up with
I came across an old photo of us. => come across
Go on, tell me what happened. => go on
They went out last night. => go out
Go away and leave me alone. => go away
The alarm went off at five. => go off
We went through a lot together. => go through
I found out the truth yesterday. => find out
We'll figure it out. => figure out
It'll all work out in the end. => work out
I'll sort it out tomorrow. => sort out
Hang on a second. => hang on
We used to hang out every weekend. => hang out
She hung up on me! => hang up
Hold on, I'm coming. => hold on
I can barely keep up with you. => keep up with
You let me down. => let down
Let go of my arm! => let go
They broke up last year. => break up
My car broke down on the highway. => break down
Somebody broke into our flat. => break into
Why did you bring it up? => bring up
They called off the wedding. => call off
I'll call you back later. => call back
Calm down, everything is fine. => calm down
Cheer up, it's not the end of the world. => cheer up; it's not the end of the world
We checked out of the hotel at noon. => check out
I ended up sleeping on the couch. => end up
Everything is falling apart. => fall apart
He didn't even show up. => show up
Shut up and listen. => shut up
Wake up, we're late! => wake up
I grew up in a small town. => grow up
We ran out of milk. => run out of
Guess who I ran into at the store. => run into
I'm counting on you. => count on
Stop messing with me. => mess with
It's time to move on. => move on
He passed out after two drinks. => pass out
I'll pay you back, I promise. => pay back
They set up a new company. => set up
Throw it away. => throw away
Try it on, it'll fit you. => try on
Back off, man! => back off
Just chill out. => chill out
Stop making things up. => make up
I'll make it up to you. => make up
Write it down so you don't forget. => write down
I'll deal with it. => deal with
Let's call it a day. => call it a day
This test is a piece of cake. => piece of cake
I'm feeling a bit under the weather. => under the weather
That car cost me an arm and a leg. => cost someone an arm and a leg
Come on, spill the beans! => come on; spill the beans
By the way, your mother called. => by the way
I think he's getting cold feet. => get cold feet
You're pulling my leg. => pull someone's leg
I can't make up my mind. => make up one's mind
She changed her mind at the last minute. => change one's mind; last minute
Keep an eye on him. => keep an eye on
He lost his temper again. => lose one's temper
She called me out of the blue. => out of the blue
Stop beating around the bush. => beat around the bush
Take it easy, man. => take it easy
You'll get the hang of it. => get the hang of
At the end of the day, it's your choice. => at the end of the day
You're driving me crazy. => drive someone crazy
He really gets on my nerves. => get on someone's nerves
Pull yourself together! => pull oneself together
I fell in love with her at first sight. => fall in love; at first sight
You have to make a decision. => make a decision
We all make mistakes. => make a mistake
Pay attention to what I'm saying. => pay attention
I'm going to take a shower. => take a shower
It's raining cats and dogs out there. => rain cats and dogs
`;

export interface MweCase {
  sentence: string;
  expected: string[];
}

export const MWE_CASES: MweCase[] = LINES.trim()
  .split("\n")
  .map((line) => {
    const [sentence = "", expected = ""] = line.split(" => ");
    return { sentence, expected: expected.split(";").map((e) => e.trim()) };
  });

/** Lines with no listed expression, where the finder should stay quiet. */
export const NEGATIVE_LINES = [
  "Put the book on the table.",
  "I looked at the sky.",
  "She is in the kitchen.",
  "We walked to the station.",
  "He gave me a book.",
];
