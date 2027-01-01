import { formatClock, type SavedItem } from "@lumiglot/core";
import { useEffect, useRef } from "react";
import { useAsrModel } from "../asr/useAsrModel";
import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { BetaTag } from "../ui/BetaTag";
import { ModelVoice, ShadowModelNote } from "./ShadowExtras";
import { ShadowLine } from "./ShadowLine";
import { useModelVoice } from "./useModelVoice";
import "./shadow.css";

interface Props {
  items: readonly SavedItem[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  t: Translate;
}

/**
 * Shadowing (M9-T1): the learner repeats a saved line aloud, outside the film. Opened only by
 * the learner's tap; the recording never leaves memory and goes with the line or the screen.
 */
export function ShadowPractice({ items, index, onIndex, onClose, t }: Props) {
  const item = items[index];
  const lang = item?.lang ?? "en";
  const model = useAsrModel(lang);
  const voice = useModelVoice(lang);
  const { stop: stopVoice } = voice;
  const titleRef = useRef<HTMLHeadingElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: on each new line, focus its heading and silence the voice.
  useEffect(() => {
    titleRef.current?.focus();
    stopVoice();
  }, [index, stopVoice]);
  if (!item) return null;
  const line = item.sentence || item.text;
  const where = [
    item.titleRef?.title,
    item.timestampMs === undefined ? undefined : formatClock(item.timestampMs),
  ].filter(Boolean);
  return (
    <section className="shadow" aria-labelledby="shadow-title">
      <h2 id="shadow-title" ref={titleRef} tabIndex={-1}>
        {t("shadow.title")} <BetaTag t={t} />
      </h2>
      <p className="hint">
        {fill(t("shadow.count"), { n: String(index + 1), total: String(items.length) })}
      </p>
      <blockquote className="shadow-target" lang={item.lang}>
        <p>{line}</p>
        {where.length > 0 && <footer className="hint">{where.join(" · ")}</footer>}
      </blockquote>
      <ModelVoice line={line} voice={voice} t={t} />
      <ShadowLine
        key={item.id}
        line={line}
        lang={item.lang}
        createTranscriber={model.createTranscriber}
        canCompare={model.use !== undefined}
        beforeRecord={stopVoice}
        t={t}
      />
      <ShadowModelNote model={model} t={t} />
      <p className="hint">{t("shadow.privacy")}</p>
      <div className="actions">
        {index + 1 < items.length && (
          <button type="button" onClick={() => onIndex(index + 1)}>
            {t("shadow.next")}
          </button>
        )}
        <button type="button" onClick={onClose}>
          {t("shadow.back")}
        </button>
      </div>
    </section>
  );
}
