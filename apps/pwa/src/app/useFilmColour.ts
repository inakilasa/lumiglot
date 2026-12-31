import { useLayoutEffect } from "react";
import type { FilmColour } from "./film-colour";

function paint(colour: FilmColour | null) {
  const root = document.documentElement;
  if (colour) root.dataset.film = colour;
  else delete root.dataset.film;
  // The browser's own bars follow the page.
  const ground = getComputedStyle(root).getPropertyValue("--c-ground").trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", ground);
}

/** While the film is on screen the whole page takes its colour (null: the app's own ground). */
export function useFilmColour(colour: FilmColour | null) {
  useLayoutEffect(() => {
    paint(colour);
    return () => paint(null);
  }, [colour]);
}
