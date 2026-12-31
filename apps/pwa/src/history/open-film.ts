/** The film open now, as its cover on Watch needs it. */
export interface OpenFilm {
  title: string | undefined;
  timeMs: number;
  onBack: () => void;
  /** Tells whether its cover is in sight (the film bar would only repeat it). */
  onCover: (shown: boolean) => void;
}
