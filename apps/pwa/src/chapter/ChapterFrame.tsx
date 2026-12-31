import { type ReactNode, useEffect, useRef } from "react";
import type { Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";

interface Props {
  title: string;
  film: string | undefined;
  onBack: () => void;
  children: ReactNode;
  t: Translate;
}

/** A screen of the open film, on its colour: what it is, which film, and the way back at the top. */
export function ChapterFrame({ title, film, onBack, children, t }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="screen chapter" aria-labelledby="chapter-title">
      <button type="button" className="round" aria-label={t("chapter.back")} onClick={onBack}>
        <Icon name="back" />
      </button>
      <h2 id="chapter-title" ref={heading} tabIndex={-1}>
        {title}
      </h2>
      {film && <p className="hint">{film}</p>}
      {children}
    </section>
  );
}
