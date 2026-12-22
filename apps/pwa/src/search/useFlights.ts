import { type RefObject, useLayoutEffect, useRef } from "react";
import type { Flight } from "./search-state";

const FLIGHT_MS = 900;

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Each new batch of matched words flies from its chip in the heard list to its place on the
 * timeline (Web Animations API, transform + opacity only). The flyer is a throw-away span with
 * the word as a text node. Reduced motion: no flight, the chip is already linked to its place.
 */
export function useFlights(root: RefObject<HTMLElement | null>, flights: Flight[], seq: number) {
  const shown = useRef(0);
  useLayoutEffect(() => {
    const host = root.current;
    if (!host || seq === shown.current) return;
    shown.current = seq;
    if (reducedMotion() || typeof host.animate !== "function") return;
    const base = host.getBoundingClientRect();
    for (const [index, flight] of flights.entries()) fly(host, base, flight, index);
  }, [root, flights, seq]);
}

function fly(host: HTMLElement, base: DOMRect, flight: Flight, index: number) {
  const from = host.querySelector(`[data-word-id="${flight.wordId}"]`);
  const to = host.querySelector(`[data-place-id="${flight.placeId}"]`);
  if (!from || !to) return;
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const flyer = document.createElement("span");
  flyer.className = "search-flyer";
  flyer.textContent = flight.text;
  flyer.setAttribute("aria-hidden", "true");
  host.append(flyer);
  const start = `translate(${a.left - base.left}px, ${a.top - base.top}px)`;
  const end = `translate(${b.left - base.left}px, ${b.top - base.top}px) scale(0.6)`;
  const run = flyer.animate(
    [
      { transform: start, opacity: 0.95 },
      { transform: end, opacity: 0 },
    ],
    { duration: FLIGHT_MS, delay: index * 90, easing: "cubic-bezier(.3,.1,.2,1)", fill: "both" },
  );
  run.onfinish = () => flyer.remove();
  run.oncancel = () => flyer.remove();
}
