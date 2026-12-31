import { useEffect, useRef } from "react";
import type { MessageKey, Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";
import LinkPanels from "./LinkPanels";

interface Props {
  locale: string;
  t: Translate;
  /** Where the way back leads: the screen it was opened from. */
  backLabel: MessageKey;
  onBack: () => void;
  /** Opens this device as a subtitle screen. */
  onOpenScreen: () => void;
}

export default function LinkedDevicesScreen({ locale, t, backLabel, onBack, onOpenScreen }: Props) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => titleRef.current?.focus(), []);
  return (
    <section className="settings linked-devices" aria-labelledby="link-title">
      <button type="button" className="quiet link-back" onClick={onBack}>
        <Icon name="back" />
        {t(backLabel)}
      </button>
      <h2 id="link-title" ref={titleRef} tabIndex={-1}>
        {t("link.title")}
      </h2>
      <p>{t("link.intro")}</p>
      <LinkPanels locale={locale} t={t} onOpenScreen={onOpenScreen} takesOpened />
    </section>
  );
}
