// Texts of the own subtitle file and of listening (M8-T4). English and peninsular Spanish.
export const ownEn = {
  "box.stopListening": "Stop",
  "listen.listening": "Listening to this tab to find the offset… {s} s",
  "listen.waitPaused": "Listening paused: play the video.",
  "listen.waitRate": "Waiting: set the video's speed to 1× to listen.",
  "listen.waitSeeking": "Waiting for the video…",
  "listen.found": "Offset found: {offset}. Listening has stopped.",
  "listen.foundRate": "Offset found: {offset}, with another frame rate. Listening has stopped.",
  "listen.notFound": "Offset not found. The subtitles keep their previous timing.",
  "listen.stopped": "Listening stopped. Nothing changed.",
  "listen.paused": "Listening stopped: the video was paused for too long.",
  "listen.protected": "Listening stopped: this video is protected (DRM).",
  "listen.lost": "Listening stopped.",
  "listen.frames":
    "Listening stopped: part of this page now comes from another site Lumiglot cannot check.",
  "own.heading": "My subtitle file",
  "own.choose": "Load my subtitles (.srt, .vtt)…",
  "own.none":
    "No subtitles on this page? Load your own file: the box follows this video's own clock.",
  "own.loaded": "File: {name}",
  "own.offset": "Offset: {offset}",
  "own.offsetRate": "Offset: {offset} · frame rate corrected",
  "own.earlier": "−0.5 s",
  "own.later": "+0.5 s",
  "own.earlierLabel": "Show the subtitles half a second earlier",
  "own.laterLabel": "Show the subtitles half a second later",
  "own.lineLabel": "Line to wait for",
  "own.prevLine": "‹",
  "own.nextLine": "›",
  "own.prevLineLabel": "An earlier line",
  "own.nextLineLabel": "A later line",
  "own.lineNow": "This line is being said now",
  "own.remove": "Remove my file",
  "own.beta":
    "Beta: a speech model that listens in the browser itself, as on the phone, will be tried later. For now, if the subtitles are not in time, we recommend matching them by hand: pick the line below and press “This line is being said now” when you hear it.",
  "own.listen": "Find the offset by listening",
  "own.listenNote":
    "Only needed if the file does not match this video. Lumiglot listens to this tab on your device for up to 2½ minutes, the sound keeps playing, and nothing is recorded or sent.",
  "own.stop": "Stop listening",
  "own.noAudioBrowser":
    "This browser cannot listen to a tab. Use −0.5 s / +0.5 s or “This line is being said now”.",
  "own.protected":
    "This video is protected (DRM), so Lumiglot does not listen to it. Use −0.5 s / +0.5 s or “This line is being said now”.",
  "own.listenDenied": "Chrome did not allow listening to this tab. Nothing was recorded.",
  "own.listenFailed": "Listening could not start. Try again after clicking the Lumiglot button.",
  "own.noVideo": "No video on this page to listen to.",
  "own.frames":
    "Lumiglot does not listen to this tab: part of the page comes from another site it cannot check, and it could hold a protected (DRM) video. Use −0.5 s / +0.5 s or “This line is being said now”.",
  "subs.title": "Load my subtitles",
  "subs.intro":
    "Choose an .srt or .vtt file from your computer. It stays in this browser for this tab and page only, until you remove it or close the tab.",
  "subs.pick": "Subtitle file",
  "subs.back": "Back to the video",
  "subs.done": "Loaded “{name}”: {n} lines. Go back to the video.",
  "subs.noTab": "Open this page from the Lumiglot button on the video's tab.",
  "subs.tooLarge": "This file is too large for a subtitle file (1 MB at most).",
  "subs.empty": "This file is empty.",
  "subs.notSubtitles": "This does not look like an .srt or .vtt subtitle file.",
  "subs.tooManyLines": "This file has too many lines (5000 at most).",
  "subs.unreadable": "This file could not be read.",
  "subs.refused": "The subtitle box is not on for that tab's site. Turn it on first.",
};

export type OwnMessageKey = keyof typeof ownEn;

export const ownEs: Record<OwnMessageKey, string> = {
  "box.stopListening": "Parar",
  "listen.listening": "Escuchando esta pestaña para encontrar el desfase… {s} s",
  "listen.waitPaused": "Escucha en pausa: reanuda el vídeo.",
  "listen.waitRate": "En espera: pon el vídeo a velocidad 1× para escuchar.",
  "listen.waitSeeking": "Esperando al vídeo…",
  "listen.found": "Desfase encontrado: {offset}. Se ha dejado de escuchar.",
  "listen.foundRate":
    "Desfase encontrado: {offset}, con otra velocidad de fotogramas. Se ha dejado de escuchar.",
  "listen.notFound": "No se ha encontrado el desfase. Los subtítulos siguen como estaban.",
  "listen.stopped": "Escucha parada. No ha cambiado nada.",
  "listen.paused": "Escucha parada: el vídeo ha estado en pausa demasiado tiempo.",
  "listen.protected": "Escucha parada: este vídeo está protegido (DRM).",
  "listen.frames":
    "Escucha parada: ahora parte de esta página viene de otra web que Lumiglot no puede revisar.",
  "listen.lost": "Escucha parada.",
  "own.heading": "Mi archivo de subtítulos",
  "own.choose": "Cargar mis subtítulos (.srt, .vtt)…",
  "own.none":
    "¿Esta página no tiene subtítulos? Carga tu propio archivo: el cuadro sigue el reloj de este vídeo.",
  "own.loaded": "Archivo: {name}",
  "own.offset": "Desfase: {offset}",
  "own.offsetRate": "Desfase: {offset} · velocidad de fotogramas corregida",
  "own.earlier": "−0,5 s",
  "own.later": "+0,5 s",
  "own.earlierLabel": "Mostrar los subtítulos medio segundo antes",
  "own.laterLabel": "Mostrar los subtítulos medio segundo después",
  "own.lineLabel": "Frase que esperar",
  "own.prevLine": "‹",
  "own.nextLine": "›",
  "own.prevLineLabel": "Una frase anterior",
  "own.nextLineLabel": "Una frase posterior",
  "own.lineNow": "Esta frase se está diciendo ahora",
  "own.remove": "Quitar mi archivo",
  "own.beta":
    "Beta: más adelante se probará un modelo de voz que escuche en el propio navegador, como en el móvil. De momento, si los subtítulos no van a la par, te recomendamos ajustarlos a mano: elige la frase aquí abajo y pulsa «Esta frase se está diciendo ahora» cuando la oigas.",
  "own.listen": "Encontrar el desfase escuchando",
  "own.listenNote":
    "Solo hace falta si el archivo no encaja con este vídeo. Lumiglot escucha esta pestaña en tu dispositivo hasta 2 minutos y medio, el sonido sigue oyéndose y no se graba ni se envía nada.",
  "own.stop": "Dejar de escuchar",
  "own.noAudioBrowser":
    "Este navegador no puede escuchar una pestaña. Usa −0,5 s / +0,5 s o «Esta frase se está diciendo ahora».",
  "own.protected":
    "Este vídeo está protegido (DRM), así que Lumiglot no lo escucha. Usa −0,5 s / +0,5 s o «Esta frase se está diciendo ahora».",
  "own.listenDenied": "Chrome no ha permitido escuchar esta pestaña. No se ha grabado nada.",
  "own.listenFailed":
    "No se ha podido empezar a escuchar. Vuelve a intentarlo tras pulsar el botón de Lumiglot.",
  "own.noVideo": "En esta página no hay ningún vídeo que escuchar.",
  "own.frames":
    "Lumiglot no escucha esta pestaña: parte de la página viene de otra web que no puede revisar y podría tener un vídeo protegido (DRM). Usa −0,5 s / +0,5 s o «Esta frase se está diciendo ahora».",
  "subs.title": "Cargar mis subtítulos",
  "subs.intro":
    "Elige un archivo .srt o .vtt de tu ordenador. Se queda en este navegador solo para esta pestaña y esta página, hasta que lo quites o cierres la pestaña.",
  "subs.pick": "Archivo de subtítulos",
  "subs.back": "Volver al vídeo",
  "subs.done": "Cargado «{name}»: {n} frases. Vuelve al vídeo.",
  "subs.noTab": "Abre esta página desde el botón de Lumiglot en la pestaña del vídeo.",
  "subs.tooLarge": "Este archivo es demasiado grande para unos subtítulos (1 MB como máximo).",
  "subs.empty": "Este archivo está vacío.",
  "subs.notSubtitles": "Esto no parece un archivo de subtítulos .srt o .vtt.",
  "subs.tooManyLines": "Este archivo tiene demasiadas frases (5000 como máximo).",
  "subs.unreadable": "No se ha podido leer este archivo.",
  "subs.refused":
    "El cuadro de subtítulos no está activado en la web de esa pestaña. Actívalo primero.",
};

/** "+2,4 s" / "+2.4 s": signed seconds with one decimal. */
export function formatOffset(ms: number, lang: "en" | "es"): string {
  const seconds = (Math.round(ms / 100) / 10).toFixed(1);
  const signed = ms > 0 ? `+${seconds}` : ms < 0 ? `−${seconds.replace("-", "")}` : "0.0";
  return `${lang === "es" ? signed.replace(".", ",") : signed} s`;
}
