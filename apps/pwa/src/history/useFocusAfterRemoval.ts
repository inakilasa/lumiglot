import { type RefObject, useEffect, useRef } from "react";

/**
 * After a removal focus lands on the item that took its place, else on the list's heading.
 * Set `.current` to the removed index; the focus moves when `watched` (the list) next changes.
 */
export function useFocusAfterRemoval(root: RefObject<HTMLElement | null>, watched: unknown) {
  const focusAt = useRef<number | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once per list change
  useEffect(() => {
    const index = focusAt.current;
    if (index === null) return;
    focusAt.current = null;
    const buttons = root.current?.querySelectorAll<HTMLElement>(".history-open");
    const target = buttons?.[Math.min(index, (buttons?.length ?? 0) - 1)];
    (target ?? root.current?.querySelector<HTMLElement>("h3"))?.focus();
  }, [watched]);
  return focusAt;
}
