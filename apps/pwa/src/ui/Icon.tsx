// Lumiglot's own icons: one 24 px grid, 1.8 px round stroke, no fill. Decorative: the
// button next to them always carries the words, so they are hidden from screen readers.

const PATHS = {
  // A screen with a subtitle bar: "Ver" and the black view (bar only).
  watch: "M3 5.5h18v13H3zM7 15h10",
  words: "M6.5 3.5h11v17l-5.5-4-5.5 4z",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  pause: "M8.5 5v14M15.5 5v14",
  play: "M7 4.5v15l12-7.5z",
  // Two arrows apart: fine timing.
  nudge: "M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4",
  black: "M3 5.5h18v13H3zM8 15h8",
  textSize: "M3 19 8.5 5l5.5 14M5.2 14h6.6M15 19l3-7.5 3 7.5M16 16.5h4",
  // Three small rings, so the dots weigh as much as the other icons.
  more: "M4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0",
  // Sound waves: sync by listening.
  listen: "M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4",
  close: "M6 6l12 12M18 6 6 18",
  back: "M15 5l-7 7 7 7",
  chevron: "M9 5l7 7-7 7",
  file: "M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6",
  search: "M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5 20 20",
  sample: "M4 6h16v12H4zM10 9.5v5l4-2.5z",
  devices: "M3 6h12v9H3zM7 19h4M17 9h4v11h-4z",
  check: "M5 12.5l4.5 4.5L19 7",
  offline:
    "M3 3l18 18M8.5 8.8A9 9 0 0 0 5 11M12 18h.01M15.5 12.8A5 5 0 0 1 17 14M2 8.5A14 14 0 0 1 6 6.2M11 5.1A14 14 0 0 1 22 8.5M9 15a4 4 0 0 1 4.2-.9",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
