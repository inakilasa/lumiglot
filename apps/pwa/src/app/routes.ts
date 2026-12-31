// Where the app is. Three destinations at the bottom; every other screen belongs to one of them.
export type Screen =
  | "watch" // Ver: continue, choose a film
  | "find" // Ver: title search → subtitles
  | "file" // Ver: own subtitle file, no key and no title
  | "player" // Ver: the open film
  | "prepare" // Ver: words to learn before the open film
  | "quiz" // Ver: short review after the open film
  | "words" // Mis palabras: saved, review, progress
  | "settings" // Ajustes
  | "placement" // Ajustes (and first use): level test
  | "devices" // Ajustes: linked devices
  | "screen"; // a linked subtitle screen (tablet, TV)

export type Destination = "watch" | "words" | "settings";

export const DESTINATIONS: readonly Destination[] = ["watch", "words", "settings"];

/** Screens where the film (or a card of it) has everything: no tab bar, no film bar. */
export const fillsScreen = (screen: Screen): boolean =>
  ["player", "prepare", "quiz"].includes(screen);

export function destinationOf(screen: Screen): Destination {
  if (screen === "words") return "words";
  if (screen === "settings" || screen === "placement" || screen === "devices") return "settings";
  return "watch";
}
