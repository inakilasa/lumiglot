import type { ReactNode } from "react";

/** Taps on these keep their own meaning; anything else counts as "empty area". */
export function isInteractive(target: EventTarget): boolean {
  return (
    target instanceof Element &&
    target.closest("button, a, input, select, summary, label, details, .controls, .word-panel") !==
      null
  );
}

/** Controls group: visually hidden in focus view, revealed by focus or interaction. */
export function FocusControls({
  enabled,
  hidden,
  reveal,
  children,
}: {
  enabled: boolean;
  hidden: boolean;
  reveal: () => void;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: capture handlers only extend the auto-hide timer; the controls inside are the real widgets.
    <div
      className={hidden ? "controls controls-hidden" : "controls"}
      onFocusCapture={() => enabled && reveal()}
      onPointerDownCapture={() => enabled && !hidden && reveal()}
      onKeyDownCapture={() => enabled && !hidden && reveal()}
    >
      {children}
    </div>
  );
}
