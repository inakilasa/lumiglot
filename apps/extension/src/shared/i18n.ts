// English and peninsular Spanish. Picked from the browser's UI language.
import { browser } from "wxt/browser";

const en = {
  "popup.title": "Lumiglot",
  "popup.site": "This site",
  "popup.noSite": "Open a web page to turn Lumiglot on there.",
  "popup.toggle": "Subtitle box on this site",
  "popup.denied": "The browser did not give access to this site, so nothing was turned on.",
  "popup.textSize": "Text size",
  "popup.opacity": "Box background",
  "popup.adjust": "Move and resize the box",
  "popup.adjustDone": "Done",
  "popup.statusReady": "Ready: waiting for a video.",
  "popup.statusNoPlayer": "No supported player found on this page yet.",
  "popup.statusOff": "Off: nothing is added to this page.",
  "box.label":
    "Lumiglot subtitles. Arrow keys move, Shift makes steps bigger, Alt and left or right changes the width, Home goes back to the usual place.",
  "box.sample": "This is where the subtitles will appear",
  "box.reset": "Back to the usual place",
  "box.resizeLeft": "Make the box wider or narrower from the left",
  "box.resizeRight": "Make the box wider or narrower from the right",
} as const;

export type MessageKey = keyof typeof en;

const es: Record<MessageKey, string> = {
  "popup.title": "Lumiglot",
  "popup.site": "Esta web",
  "popup.noSite": "Abre una página web para activar Lumiglot en ella.",
  "popup.toggle": "Cuadro de subtítulos en esta web",
  "popup.denied": "El navegador no ha dado acceso a esta web, así que no se ha activado nada.",
  "popup.textSize": "Tamaño del texto",
  "popup.opacity": "Fondo del cuadro",
  "popup.adjust": "Mover y cambiar el tamaño del cuadro",
  "popup.adjustDone": "Hecho",
  "popup.statusReady": "Listo: esperando un vídeo.",
  "popup.statusNoPlayer": "Todavía no hay un reproductor compatible en esta página.",
  "popup.statusOff": "Apagado: no se añade nada a esta página.",
  "box.label":
    "Subtítulos de Lumiglot. Las flechas lo mueven, Mayús hace pasos más grandes, Alt con izquierda o derecha cambia el ancho, Inicio lo devuelve a su sitio de siempre.",
  "box.sample": "Aquí aparecerán los subtítulos",
  "box.reset": "Volver al sitio de siempre",
  "box.resizeLeft": "Hacer el cuadro más ancho o más estrecho desde la izquierda",
  "box.resizeRight": "Hacer el cuadro más ancho o más estrecho desde la derecha",
};

export function pickLanguage(uiLanguage: string): "en" | "es" {
  return uiLanguage.toLowerCase().startsWith("es") ? "es" : "en";
}

export function translator(uiLanguage: string = browser.i18n.getUILanguage()) {
  const table: Record<MessageKey, string> = pickLanguage(uiLanguage) === "es" ? es : en;
  return (key: MessageKey): string => table[key];
}
