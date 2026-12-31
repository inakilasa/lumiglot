import type { Translate } from "../i18n/i18n";
import { DESTINATIONS, type Destination } from "./routes";

/** The three destinations, in plain words, at the bottom where the thumb is. */
export function TabBar({
  current,
  onGo,
  t,
}: {
  current: Destination;
  onGo: (destination: Destination) => void;
  t: Translate;
}) {
  return (
    <nav className="tabbar" aria-label={t("nav.label")}>
      {DESTINATIONS.map((destination) => (
        <button
          key={destination}
          type="button"
          aria-current={destination === current ? "page" : undefined}
          onClick={() => onGo(destination)}
        >
          {t(`nav.${destination}`)}
        </button>
      ))}
    </nav>
  );
}
