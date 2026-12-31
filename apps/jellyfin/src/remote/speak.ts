// The phone's own voices. Only ones that work offline: nothing is sent anywhere.
export const canSpeak = "speechSynthesis" in window;

export function speak(text: string, lang: string): void {
  const voice = speechSynthesis.getVoices().find((v) => v.localService && v.lang.startsWith(lang));
  if (!voice) return;
  const words = new SpeechSynthesisUtterance(text);
  words.lang = voice.lang;
  words.voice = voice;
  speechSynthesis.cancel();
  speechSynthesis.speak(words);
}
