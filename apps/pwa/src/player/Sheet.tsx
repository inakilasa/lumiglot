import type { ReactNode } from "react";
import type { Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";

export type SheetName = "sync" | "timing" | "size" | "more";

/**
 * One panel of the player, under the controls. Always mounted (only `hidden`), so what runs
 * inside it, such as listening, never stops when it is folded away.
 */
export function Sheet({
  name,
  open,
  title,
  onClose,
  children,
  t,
}: {
  name: SheetName;
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  t: Translate;
}) {
  return (
    <section
      className="sheet"
      id={`sheet-${name}`}
      hidden={!open}
      aria-labelledby={`sheet-${name}-title`}
    >
      <div className="sheet-head">
        <h3 id={`sheet-${name}-title`}>{title}</h3>
        <button
          type="button"
          className="quiet"
          onClick={onClose}
          aria-label={`${t("player.closePanel")}: ${title}`}
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </section>
  );
}
