// Which Italian words a Spanish speaker reads without help: their first meaning is the same word with
// the usual changes of spelling ("famiglia" familia, "attenzione" atención, "università" universidad).

const ITALIAN = [
  [/zione$/, "cion"],
  [/sione$/, "sion"],
  [/gione$/, "jion"],
  [/tà$/, "dad"],
  [/tù$/, "tud"],
  [/zia$/, "cia"],
  [/zio$/, "cio"],
  [/ggio$/, "je"],
  [/mento$/, "miento"],
  [/are$/, "ar"],
  [/ere$/, "er"],
  [/ire$/, "ir"],
  [/rre$/, "r"],
  [/([lnrd])e$/, "$1"],
  [/ph/g, "f"],
  [/gli/g, "li"],
  [/gn/g, "ñ"],
  [/ch/g, "k"],
  [/qu/g, "k"],
  [/gh/g, "g"],
  [/c(?=[aou])/g, "k"],
  [/z/g, "c"],
];
const SPANISH = [
  [/ch/g, "ch"],
  [/qu/g, "k"],
  [/gu(?=[ei])/g, "g"],
  [/c(?=[aou])/g, "k"],
  [/ll/g, "l"],
  [/z/g, "c"],
  [/h/g, ""],
];

const MARK = /[\u0300\u0301\u0308]/g;
const plain = (text) => text.normalize("NFD").replace(MARK, "").normalize("NFC");
const single = (text) => text.replace(/(.)\1/g, "$1");
const apply = (text, rules) => rules.reduce((out, [from, to]) => out.replace(from, to), text);

function distance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next.push(
        Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)),
      );
    row = next;
  }
  return row[b.length];
}

/** Whether the meaning `spanish` is written almost like `italian`. Short words must be the same. */
export function looksAlike(italian, spanish) {
  const it = single(plain(apply(italian, ITALIAN)));
  const es = single(plain(apply(spanish.toLowerCase(), SPANISH)));
  if (it[0] !== es[0]) return false;
  const longest = Math.max(it.length, es.length);
  const allowed = longest >= 9 ? 2 : longest >= 5 ? 1 : 0;
  return distance(it, es) <= allowed;
}
