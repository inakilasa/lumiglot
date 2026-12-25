import { useEffect, useRef } from "react";
import { recordStats } from "./record";

/** Adds to today's record when the blind-listening counts (kept in memory) grow. */
export function useBlindStats(counts: { passed: number; asked: number }, lang: string): void {
  const before = useRef({ passed: 0, asked: 0 });
  useEffect(() => {
    const blindPassed = Math.max(0, counts.passed - before.current.passed);
    const blindAsked = Math.max(0, counts.asked - before.current.asked);
    before.current = { passed: counts.passed, asked: counts.asked };
    if (blindPassed > 0 || blindAsked > 0) recordStats(lang, { blindPassed, blindAsked });
  }, [counts.passed, counts.asked, lang]);
}
