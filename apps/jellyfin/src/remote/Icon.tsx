const PATHS = {
  play: "M8 5.5v13l11-6.5z",
  pause: "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z",
  back: "M6 5h2.5v14H6zM19 5.5v13L9.5 12z",
  next: "M15.5 5H18v14h-2.5zM5 5.5v13l9.5-6.5z",
  quieter: "M4 9.5v5h3.5L12 19V5L7.5 9.5zM15 11h6v2h-6z",
  louder: "M4 9.5v5h3.5L12 19V5L7.5 9.5zM15 11h2V9h2v2h2v2h-2v2h-2v-2h-2z",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
