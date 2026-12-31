import { lazy, useEffect } from "react";
import type { Translate } from "../i18n/i18n";
import { ScreenBoundary } from "../lazy/ScreenBoundary";
import { Sheet } from "./Sheet";

// Optional, like the linked-devices screen: its code loads only when the panel is opened.
const LinkPanels = lazy(() => import("../link/LinkPanels"));

interface Props {
  open: boolean;
  onClose: () => void;
  /** Keeps the controls of the black view on screen: linking takes longer than a glance. */
  pin: (on: boolean) => void;
  locale: string;
  t: Translate;
}

function Pinned({ pin }: Pick<Props, "pin">) {
  useEffect(() => {
    pin(true);
    return () => pin(false);
  }, [pin]);
  return null;
}

/** Links a device while the film goes on. Closed = unmounted, so camera and codes stop at once. */
export function LinkSheet({ open, onClose, pin, locale, t }: Props) {
  return (
    <Sheet name="link" open={open} title={t("link.title")} onClose={onClose} t={t}>
      {open && (
        <ScreenBoundary t={t}>
          <Pinned pin={pin} />
          <LinkPanels locale={locale} t={t} takesOpened={false} />
        </ScreenBoundary>
      )}
    </Sheet>
  );
}
