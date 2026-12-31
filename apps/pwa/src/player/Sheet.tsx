import { type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";
import type { Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";

export type SheetName = "sync" | "timing" | "size" | "more";

/** The button that opens a sheet, to give the focus back when it closes. */
export function opener(name: SheetName): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[aria-controls="sheet-${name}"]`);
}

/**
 * One panel of the player, at the thumb over the controls (under them when the screen is short).
 * Always mounted (only `hidden`), so what runs inside it, such as listening, never stops when it
 * is folded away. Opening it moves the focus to its title; Escape or Close gives it back.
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
  const panel = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!open) return;
    heading.current?.focus({ preventScroll: true });
    // On a short or wide screen the panel follows the controls: bring it above the tab bar.
    panel.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  const close = () => {
    onClose();
    opener(name)?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    close();
  };
  return (
    <section
      ref={panel}
      className="sheet"
      id={`sheet-${name}`}
      hidden={!open}
      aria-labelledby={`sheet-${name}-title`}
      onKeyDown={onKeyDown}
    >
      <div className="sheet-head">
        <h3 id={`sheet-${name}-title`} ref={heading} tabIndex={-1}>
          {title}
        </h3>
        <button
          type="button"
          className="quiet sheet-close"
          onClick={close}
          aria-label={`${t("player.closePanel")}: ${title}`}
        >
          <Icon name="close" />
        </button>
      </div>
      <div className="sheet-body">{children}</div>
    </section>
  );
}
