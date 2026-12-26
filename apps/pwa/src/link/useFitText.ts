import { type RefObject, useLayoutEffect, useRef } from "react";
import { fitCap, largestFitting, scaledFit } from "./fit-size";

/**
 * Sizes the text inside `box` (its first child is measured) as large as fits the box, up to
 * the learner's scale of the window. Sets `--fit` (px) on the box. Looks again when the box
 * or the text changes. A looked-up word (its panel is open) keeps the size it had.
 */
export function useFitText(box: RefObject<HTMLElement | null>, scale: number): void {
  const refit = useRef<() => void>(() => undefined);
  useLayoutEffect(() => {
    const element = box.current;
    const inner = element?.firstElementChild;
    if (!element || !(inner instanceof HTMLElement)) return;
    let last = "";
    const fit = () => {
      if (element.querySelector(".word-panel")) return;
      const side = Math.min(window.innerWidth, window.innerHeight);
      const signature = `${element.clientWidth}x${element.clientHeight}|${side}|${scale}|${inner.textContent}`;
      if (signature === last) return;
      last = signature;
      const fits = (size: number) => {
        element.style.setProperty("--fit", `${size}px`);
        return (
          inner.offsetHeight <= element.clientHeight && inner.scrollWidth <= element.clientWidth
        );
      };
      const fitted = largestFitting(fitCap(side, Math.max(1, scale)), fits);
      element.style.setProperty("--fit", `${scaledFit(fitted, scale)}px`);
    };
    refit.current = fit;
    fit();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(element);
    window.addEventListener("resize", fit);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [box, scale]);
  // The text changes with the film: look again after every render (cheap when nothing changed).
  useLayoutEffect(() => refit.current());
}
