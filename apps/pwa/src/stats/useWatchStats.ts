import { accumulate, dayKey, drain, type Pending, stepMs } from "@lumiglot/core";
import { useEffect } from "react";
import { tryExclusive } from "./exclusive";
import { localZone, recordStats } from "./record";

const TICK_MS = 5_000;
const FLUSH_MS = 60_000;

/**
 * Counts real wall time while `counting` (clock running, subtitles open, not held), on any
 * screen of the app and with the phone locked: the film plays on the TV, not on this screen.
 * Ticks of a throttled hidden page are capped too, so a locked phone undercounts rather than overcounts. Steps between
 * ticks are capped, so a frozen page adds little; a seek adds nothing (it is not wall time). It
 * writes about once a minute, when it stops and when the page hides.
 */
export function useWatchStats(counting: boolean, lang: string | null): void {
  useEffect(() => {
    if (!counting || lang === null) return;
    let pending: Pending | null = null;
    let last = Date.now();
    let lastWrite = last;
    let owner = false;
    let release: (() => void) | null = null;
    let stopped = false;

    const write = () => {
      if (pending === null) return;
      const { seconds, rest } = drain(pending);
      if (seconds > 0) recordStats(lang, { watchedSec: seconds }, pending.day);
      pending = rest;
      lastWrite = Date.now();
    };
    const tick = () => {
      const now = Date.now();
      const step = stepMs(last, now);
      last = now;
      if (!owner || step === 0) return;
      const next = accumulate(pending, dayKey(now, localZone()), step);
      if (next.closed) {
        const { seconds } = drain(next.closed);
        if (seconds > 0) recordStats(lang, { watchedSec: seconds }, next.closed.day);
      }
      pending = next.pending;
      if (now - lastWrite >= FLUSH_MS) write();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") write();
      else last = Date.now(); // the gap while the page was asleep is not counted
    };

    void tryExclusive("lumiglot-watch-stats").then((got) => {
      if (stopped) return got?.();
      owner = got !== null;
      release = got;
      last = Date.now();
    });
    const timer = setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", write);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", write);
      tick();
      write();
      release?.();
    };
  }, [counting, lang]);
}
