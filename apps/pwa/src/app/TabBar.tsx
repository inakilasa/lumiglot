import type { Translate } from "../i18n/i18n";
import { Icon, type IconName } from "../ui/Icon";
import { DESTINATIONS, type Destination } from "./routes";

const ICONS: Record<Destination, IconName> = {
  watch: "watch",
  words: "words",
  settings: "settings",
};

/** The three destinations, at the bottom where the thumb is. */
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
          <Icon name={ICONS[destination]} />
          {t(`nav.${destination}`)}
        </button>
      ))}
    </nav>
  );
}
