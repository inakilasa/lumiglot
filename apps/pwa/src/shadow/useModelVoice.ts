import { useCallback, useEffect, useState } from "react";
import { pickVoice, type VoiceChoice } from "./voices";

const synth = (): SpeechSynthesis | undefined =>
  typeof speechSynthesis === "undefined" ? undefined : speechSynthesis;

/**
 * The system voice for `lang`, if a local one exists (voices can arrive late: `voiceschanged`).
 * `speak` reads the line; anything speaking stops when the line or screen changes, or the page hides.
 */
export function useModelVoice(lang: string) {
  const [choice, setChoice] = useState<VoiceChoice<SpeechSynthesisVoice>>({ kind: "none" });
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    const s = synth();
    if (!s) return;
    const look = () => setChoice(pickVoice(s.getVoices(), lang));
    look();
    s.addEventListener("voiceschanged", look);
    const hidden = () => document.visibilityState === "hidden" && s.cancel();
    document.addEventListener("visibilitychange", hidden);
    return () => {
      s.removeEventListener("voiceschanged", look);
      document.removeEventListener("visibilitychange", hidden);
      s.cancel();
      setSpeaking(false);
    };
  }, [lang]);

  const speak = useCallback(
    (text: string) => {
      const s = synth();
      if (!s || choice.kind !== "local") return;
      s.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = choice.voice;
      utterance.lang = choice.voice.lang;
      utterance.rate = 0.9;
      const done = () => setSpeaking(false);
      utterance.onend = done;
      utterance.onerror = done;
      setSpeaking(true);
      s.speak(utterance);
    },
    [choice],
  );
  const stop = useCallback(() => {
    synth()?.cancel();
    setSpeaking(false);
  }, []);
  return { choice, speaking, speak, stop };
}
