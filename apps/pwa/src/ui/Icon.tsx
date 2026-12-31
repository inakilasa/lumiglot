// Lumiglot's own icons: one 24 px grid, 1.8 px round stroke, no fill. Decorative: the
// button next to them always carries the words, so they are hidden from screen readers.

const PATHS = {
  pause: "M8.5 5v14M15.5 5v14",
  play: "M7 4.5v15l12-7.5z",
  // Three small rings, so the dots weigh as much as the other icons.
  more: "M4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0",
  close: "M6 6l12 12M18 6 6 18",
  back: "M15 5l-7 7 7 7",
  sound: "M4 10v4h4l5 4V6L8 10zM16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11",
  file: "M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6",
  search: "M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5 20 20",
  sample: "M4 6h16v12H4zM10 9.5v5l4-2.5z",
  devices: "M3 6h12v9H3zM7 19h4M17 9h4v11h-4z",
  // A screen with waves: «link a device». Filled while one is connected.
  cast: "M3 8V6h18v12h-7M3 11.5A6.5 6.5 0 0 1 9.5 18M3 15a3 3 0 0 1 3 3",
  castOn:
    "M3 8V6h18v12h-7M3 11.5A6.5 6.5 0 0 1 9.5 18M3 15a3 3 0 0 1 3 3M9 9.5h8.5M12 12h5.5M13.5 14.5h4",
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
