import { useCallback, useEffect, useRef, useState } from "react";

/**
 * `value`, except that while the user is engaged with it (a finger down, a word picked) it
 * stays as it was, so a list never moves under the finger. It catches up `holdMs` after the
 * last touch.
 */
export function useSettled<T>(
  value: T,
  engaged: boolean,
  holdMs = 4_000,
): { shown: T; touch: () => void; release: () => void } {
  const [shown, setShown] = useState(value);
  const [touching, setTouching] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** A finger went down: hold still for as long as it stays down. */
  const touch = useCallback(() => {
    setTouching(true);
    if (timer.current) clearTimeout(timer.current);
  }, []);
  /** The finger went up: keep holding a little, then catch up. */
  const release = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setTouching(false), holdMs);
  }, [holdMs]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  useEffect(() => {
    if (!engaged && !touching) setShown(value);
  }, [value, engaged, touching]);
  return { shown, touch, release };
}
