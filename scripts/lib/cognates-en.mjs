// Which Spanish words an English speaker reads without help: their first meaning is the same
// word with the usual changes of ending ("posible" possible, "atención" attention, "hospital").

const SPANISH = [
  [/ción$/, "tion"],
  [/sión$/, "sion"],
  [/dad$/, "ty"],
  [/mente$/, "ly"],
  [/ísimo$/, "e"],
  [/encia$/, "ence"],
  [/ancia$/, "ance"],
  [/([cg])ia$/, "$1y"],
  [/ía$/, "y"],
  [/ario$/, "ary"],
  [/orio$/, "ory"],
  [/(ic|iv|os|ct|nt|pt|st|it|ut|rn|id|rt|rs|ns|ss)[oa]$/, "$1"],
  [/al$/, "al"],
  [/([a-zñ]{3,}[^aeiou])[ao]$/, "$1"],
  [/ñ/g, "n"],
  [/^es(?=[ptcq])/, "s"],
  [/f/g, "ph"],
];
const MARK = /[\u0300\u0301\u0308]/g;
const plain = (text) => text.normalize("NFD").replace(MARK, "");
/** Letters both languages write in their own way. */
const same = (text) =>
  plain(text)
    .replace(/ph/g, "f")
    .replace(/th/g, "t")
    .replace(/ch/g, "c")
    .replace(/qu/g, "c")
    .replace(/k/g, "c")
    .replace(/y/g, "i")
    .replace(/(.)\1/g, "$1")
    .replace(/ous$/, "os")
    .replace(/e$/, "");

const spelled = (spanish) => SPANISH.reduce((out, [from, to]) => out.replace(from, to), spanish);

/** Whether the first meaning is the same word. Short words must be very alike. */
export function readsInEnglish(spanish, meanings) {
  if (spanish.length < 4) return false;
  const forms = new Set([same(spanish), same(spelled(spanish))]);
  const [meaning = ""] = meanings;
  return !meaning.includes(" ") && forms.has(same(meaning.toLowerCase()));
}
