import type { LinePart } from "../shared/lines";
import type { Line } from "../shared/schemas";
import type { Server } from "../shared/server";
import type { Playing } from "./useScreens";
import type { Words } from "./useWords";

/** What every tab of the film page needs. */
export interface FilmProps {
  server: Server;
  playing: Playing;
  words: Words;
}

/** The word that was tapped. */
export interface Picked {
  part: LinePart;
  line: Line;
}
