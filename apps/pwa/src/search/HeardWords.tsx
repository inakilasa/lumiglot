import type { Translate } from "../i18n/i18n";
import type { HeardWord, SearchPlace } from "./search-state";

/** Newest words last; the visible tail is capped by CSS (overflow hidden), the state by the reducer. */
export function HeardWords({
  words,
  places,
  t,
}: {
  words: readonly HeardWord[];
  places: readonly SearchPlace[];
  t: Translate;
}) {
  return (
    <ul className="search-words" aria-label={t("search.heard")} lang="und">
      {words.map((w) => {
        const place = places.find((p) => p.id === w.place && !p.fading);
        return (
          <li
            key={w.id}
            data-word-id={w.id}
            className={place ? "search-word matched" : "search-word"}
            data-lead={place?.rank === 0 ? "true" : undefined}
          >
            {w.text}
            {place && <sup aria-hidden="true">{place.rank + 1}</sup>}
          </li>
        );
      })}
    </ul>
  );
}
