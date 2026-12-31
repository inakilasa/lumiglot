import { useCallback, useEffect, useRef, useState } from "react";

export const CONTROLS_SHOWN_MS = 8000;

/**
 * Focus view: controls stay in the page (screen readers and keyboard reach them) but are
 * visually hidden; revealing them starts a timer that hides them again unless the learner
 * keeps interacting. Also marks the document so the app chrome (nav) follows.
 */
export function useFocusControls(focus: boolean) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pinned = useRef(false);

  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setOpen(false);
  }, []);
  const reveal = useCallback(() => {
    clearTimeout(timer.current);
    setOpen(true);
    if (!pinned.current) timer.current = setTimeout(() => setOpen(false), CONTROLS_SHOWN_MS);
  }, []);
  const hideLater = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), CONTROLS_SHOWN_MS);
  }, []);
  /** While pinned (e.g. diagnostics being read) the controls do not hide on their own. */
  const pin = useCallback(
    (on: boolean) => {
      pinned.current = on;
      if (on) clearTimeout(timer.current);
      else hideLater();
    },
    [hideLater],
  );

  const hidden = focus && !open;
  useEffect(() => {
    const root = document.documentElement;
    if (focus) root.dataset.focus = hidden ? "hidden" : "open";
    else delete root.dataset.focus;
    return () => {
      delete root.dataset.focus;
    };
  }, [focus, hidden]);
  useEffect(() => () => clearTimeout(timer.current), []);
  // The controls were further down the page: the black view starts at its own top.
  useEffect(() => {
    if (focus) window.scrollTo(0, 0);
  }, [focus]);

  return { hidden, reveal, hide, pin };
}
