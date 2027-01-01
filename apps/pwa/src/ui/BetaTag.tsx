import type { Translate } from "../i18n/i18n";

/** Marks a feature that works but has not been tried enough; it takes the colour of its text. */
export function BetaTag({ t }: { t: Translate }) {
  return <span className="beta-tag">{t("beta.tag")}</span>;
}
