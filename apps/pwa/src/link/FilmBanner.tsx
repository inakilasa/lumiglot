import type { Translate } from "../i18n/i18n";
import { useLinkService, useLinkSnapshot } from "./useLinkService";

/**
 * Shown on any screen when another linked device has a film open: one tap makes this device
 * its subtitle screen. Renders nothing for someone who never linked.
 */
export function FilmBanner({ t, onOpen }: { t: Translate; onOpen: () => void }) {
  const snapshot = useLinkSnapshot(useLinkService());
  const film = snapshot?.film;
  if (!film || snapshot.phase !== "linked") return null;
  return (
    <aside className="notice film-banner" aria-label={t("link.screen.title")}>
      <p>
        <strong>{film.title || t("link.screen.title")}</strong> {t("link.screen.bannerOpen")}
      </p>
      <button type="button" className="primary" onClick={onOpen}>
        {t("link.screen.open")}
      </button>
    </aside>
  );
}
