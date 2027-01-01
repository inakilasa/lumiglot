// English and peninsular Spanish. Picked from the browser's UI language.
import { browser } from "wxt/browser";
import { framesEn, framesEs } from "./i18n-frames";
import { linkEn, linkEs } from "./i18n-link";
import { ownEn, ownEs } from "./i18n-own";

const en = {
  ...ownEn,
  ...framesEn,
  ...linkEn,
  "popup.title": "Lumiglot",
  "popup.site": "This site",
  "popup.noSite": "Open a web page to turn Lumiglot on there.",
  "popup.refusedSite":
    "Lumiglot does not run on this site: its terms of use do not allow, or do not clearly allow, an add-on over the player (or could not be read). You can still use Lumiglot on your phone or tablet while you watch.",
  "popup.toggle": "Subtitle box on this site",
  "popup.denied": "The browser did not give access to this site, so nothing was turned on.",
  "popup.textSize": "Text size",
  "popup.opacity": "Box background",
  "popup.look": "Look of the box",
  "popup.adjust": "Move and resize the box",
  "popup.adjustDone": "Done",
  "popup.statusReady": "Ready: waiting for a video.",
  "popup.statusOwn": "Showing your subtitle file on this video.",
  "popup.statusNoPlayer": "No supported player found on this page yet.",
  "popup.statusOff": "Off: nothing is added to this page.",
  "box.label":
    "Lumiglot subtitles. Arrow keys move, Shift makes steps bigger, Alt and left or right changes the width, Home goes back to the usual place.",
  "box.sample": "This is where the subtitles will appear",
  "box.reset": "Back to the usual place",
  "box.resizeLeft": "Make the box wider or narrower from the left",
  "box.resizeRight": "Make the box wider or narrower from the right",
  "popup.mode": "Subtitles",
  "mode.original": "Original",
  "mode.native": "+ My language",
  "mode.hardWords": "+ Hard words",
  "popup.level": "My level",
  "popup.options": "More options and saved words",
  "popup.bareFullscreen":
    "This video went full screen on its own, so the box cannot show. Use the player's own full-screen button, or the browser's full screen (F11).",
  "notice.noNativeTrack": "No subtitles in your language for this video.",
  "notice.noDictionary": "No dictionary for this language yet.",
  "notice.dictionaryFailed": "The dictionary did not load.",
  "notice.dictionaryLoading": "Loading the dictionary…",
  "notice.glossLangDiffers":
    "The dictionary explains Spanish in English, and the other languages in Spanish.",
  "notice.captionsOff": "Turn on the subtitles (CC button) in the YouTube player to see them here.",
  "notice.noCaptions": "This video has no subtitles to show here.",
  "notice.live": "Live streams are not supported yet.",
  "notice.inFrame":
    "This video is inside a frame from another site. To read it, open the Lumiglot button and allow that site on this page.",
  "notice.unreadable":
    "These subtitles are drawn as pictures (PGS or styled ASS), so Lumiglot cannot read them. Choose a text subtitle (SRT or VTT) in the player.",
  "notice.noSubtitles": "No subtitles Lumiglot can read. Turn on text subtitles in the player.",
  "panel.region": "Word",
  "panel.loading": "Looking it up…",
  "panel.notFound": "Not in the dictionary.",
  "panel.unavailable": "No dictionary for this language yet.",
  "panel.failed": "The dictionary did not load.",
  "panel.expression": "expression",
  "panel.save": "Save word",
  "panel.savePhrase": "Save “{text}”",
  "panel.saving": "Saving…",
  "panel.saved": "Saved",
  "panel.saveFailed": "Could not save. Try again",
  "panel.close": "Close",
  "panel.attribution":
    "Dictionary: FreeDict / WikDict / Wiktionary (kaikki.org, Sean Reed) / Lexique / Morph-it!, CC BY-SA 4.0",
  "pos.n": "noun",
  "pos.nm": "masc. noun",
  "pos.nf": "fem. noun",
  "pos.v": "verb",
  "pos.adj": "adj.",
  "pos.adv": "adv.",
  "pos.prep": "prep.",
  "pos.conj": "conj.",
  "pos.pron": "pron.",
  "pos.det": "det.",
  "pos.intj": "interj.",
  "pos.phrase": "phrase",
  "options.title": "Lumiglot options",
  "options.subtitles": "Subtitles",
  "options.nativeLang": "My language",
  "options.levelFr": "My level in French films",
  "options.levelIt": "My level in Italian films",
  "options.levelEs": "My level in Spanish films",
  "options.pauseOnWord": "Pause the film while a word is open, and resume when I close it",
  "options.saved": "Saved words",
  "options.savedCount": "Saved words: {n}",
  "options.export": "Export saved words",
  "options.exportHint":
    "To study them on your phone: send this file to it, then in the Lumiglot app open Saved words → Add words from a file.",
  "options.delete": "Delete all saved words",
  "options.deleteConfirm": "Delete all saved words ({n})? This cannot be undone.",
  "options.deleteYes": "Yes, delete them",
  "options.deleteNo": "Keep them",
  "options.deleted": "Saved words deleted.",
  "options.exported": "File ready ({n}).",
  "options.exportFailed": "Could not make the file.",
} as const;

export type MessageKey = keyof typeof en;

const es: Record<MessageKey, string> = {
  ...framesEs,
  ...linkEs,
  ...ownEs,
  "popup.title": "Lumiglot",
  "popup.site": "Esta web",
  "popup.noSite": "Abre una página web para activar Lumiglot en ella.",
  "popup.refusedSite":
    "Lumiglot no funciona en esta web: sus condiciones de uso no permiten, o no permiten con claridad, un añadido sobre el reproductor (o no se pudieron leer). Puedes usar Lumiglot en el móvil o la tableta mientras la ves.",
  "popup.toggle": "Cuadro de subtítulos en esta web",
  "popup.denied": "El navegador no ha dado acceso a esta web, así que no se ha activado nada.",
  "popup.textSize": "Tamaño del texto",
  "popup.opacity": "Fondo del cuadro",
  "popup.look": "Aspecto del cuadro",
  "popup.adjust": "Mover y cambiar el tamaño del cuadro",
  "popup.adjustDone": "Hecho",
  "popup.statusReady": "Listo: esperando un vídeo.",
  "popup.statusOwn": "Mostrando tu archivo de subtítulos en este vídeo.",
  "popup.statusNoPlayer": "Todavía no hay un reproductor compatible en esta página.",
  "popup.statusOff": "Apagado: no se añade nada a esta página.",
  "box.label":
    "Subtítulos de Lumiglot. Las flechas lo mueven, Mayús hace pasos más grandes, Alt con izquierda o derecha cambia el ancho, Inicio lo devuelve a su sitio de siempre.",
  "box.sample": "Aquí aparecerán los subtítulos",
  "box.reset": "Volver al sitio de siempre",
  "box.resizeLeft": "Hacer el cuadro más ancho o más estrecho desde la izquierda",
  "box.resizeRight": "Hacer el cuadro más ancho o más estrecho desde la derecha",
  "popup.mode": "Subtítulos",
  "mode.original": "Original",
  "mode.native": "+ Mi idioma",
  "mode.hardWords": "+ Palabras difíciles",
  "popup.level": "Mi nivel",
  "popup.options": "Más opciones y palabras guardadas",
  "popup.bareFullscreen":
    "Este vídeo se ha puesto a pantalla completa él solo y el cuadro no puede mostrarse. Usa el botón de pantalla completa del propio reproductor o la pantalla completa del navegador (F11).",
  "notice.noNativeTrack": "Este vídeo no tiene subtítulos en tu idioma.",
  "notice.noDictionary": "Aún no hay diccionario para este idioma.",
  "notice.dictionaryFailed": "El diccionario no se ha cargado.",
  "notice.dictionaryLoading": "Cargando el diccionario…",
  "notice.glossLangDiffers":
    "El diccionario explica el español en inglés y los demás idiomas en español.",
  "notice.captionsOff":
    "Activa los subtítulos (botón CC) en el reproductor de YouTube para verlos aquí.",
  "notice.noCaptions": "Este vídeo no tiene subtítulos que mostrar aquí.",
  "notice.live": "Las emisiones en directo aún no están soportadas.",
  "notice.inFrame":
    "Este vídeo está dentro de un marco de otra web. Para leerlo, abre el botón de Lumiglot y permite esa web en esta página.",
  "notice.unreadable":
    "Estos subtítulos se dibujan como imágenes (PGS o ASS con estilos) y Lumiglot no puede leerlos. Elige en el reproductor unos subtítulos de texto (SRT o VTT).",
  "notice.noSubtitles":
    "No hay subtítulos que Lumiglot pueda leer. Activa unos subtítulos de texto en el reproductor.",
  "panel.region": "Palabra",
  "panel.loading": "Buscando…",
  "panel.notFound": "No está en el diccionario.",
  "panel.unavailable": "Aún no hay diccionario para este idioma.",
  "panel.failed": "El diccionario no se ha cargado.",
  "panel.expression": "expresión",
  "panel.save": "Guardar palabra",
  "panel.savePhrase": "Guardar «{text}»",
  "panel.saving": "Guardando…",
  "panel.saved": "Guardada",
  "panel.saveFailed": "No se ha podido guardar. Inténtalo otra vez",
  "panel.close": "Cerrar",
  "panel.attribution":
    "Diccionario: FreeDict / WikDict / Wiktionary (kaikki.org, Sean Reed) / Lexique / Morph-it!, CC BY-SA 4.0",
  "pos.n": "nombre",
  "pos.nm": "nombre masc.",
  "pos.nf": "nombre fem.",
  "pos.v": "verbo",
  "pos.adj": "adj.",
  "pos.adv": "adv.",
  "pos.prep": "prep.",
  "pos.conj": "conj.",
  "pos.pron": "pron.",
  "pos.det": "det.",
  "pos.intj": "interj.",
  "pos.phrase": "frase",
  "options.title": "Opciones de Lumiglot",
  "options.subtitles": "Subtítulos",
  "options.nativeLang": "Mi idioma",
  "options.levelFr": "Mi nivel en las películas en francés",
  "options.levelIt": "Mi nivel en las películas en italiano",
  "options.levelEs": "Mi nivel en las películas en español",
  "options.pauseOnWord": "Pausar la película mientras hay una palabra abierta y seguir al cerrarla",
  "options.saved": "Palabras guardadas",
  "options.savedCount": "Palabras guardadas: {n}",
  "options.export": "Exportar palabras guardadas",
  "options.exportHint":
    "Para estudiarlas en el móvil: pásale este archivo y, en la app de Lumiglot, abre Palabras guardadas → Añadir palabras desde un archivo.",
  "options.delete": "Borrar todas las palabras guardadas",
  "options.deleteConfirm": "¿Borrar todas las palabras guardadas ({n})? No se puede deshacer.",
  "options.deleteYes": "Sí, borrarlas",
  "options.deleteNo": "Conservarlas",
  "options.deleted": "Palabras borradas.",
  "options.exported": "Archivo listo ({n}).",
  "options.exportFailed": "No se ha podido crear el archivo.",
};

export function pickLanguage(uiLanguage: string): "en" | "es" {
  return uiLanguage.toLowerCase().startsWith("es") ? "es" : "en";
}

export function translator(uiLanguage: string = browser.i18n.getUILanguage()) {
  const table: Record<MessageKey, string> = pickLanguage(uiLanguage) === "es" ? es : en;
  return (key: MessageKey, values?: Record<string, string | number>): string => {
    const text = table[key];
    if (!values) return text;
    return text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
  };
}
