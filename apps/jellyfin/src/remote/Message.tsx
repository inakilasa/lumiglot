import type { ReactNode } from "react";

/** A whole screen with one thing to say. */
export function Message({
  title,
  text,
  children,
}: {
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  return (
    <main className="message">
      <h1>{title}</h1>
      {text && <p>{text}</p>}
      {children}
    </main>
  );
}
