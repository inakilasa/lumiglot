import { useEffect, useRef } from "react";

/** What went wrong while listening. It scrolls itself into sight: the panel may be further down. */
export function ListenNote({ text }: { text: string }) {
  const note = useRef<HTMLParagraphElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a different problem must be seen too
  useEffect(() => note.current?.scrollIntoView({ block: "nearest" }), [text]);
  return (
    <p className="listen-note" role="alert" ref={note}>
      {text}
    </p>
  );
}
