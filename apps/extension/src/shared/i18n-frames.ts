// Texts of videos inside another site's frame (M8-T2c, docs/adr/0014). English and peninsular Spanish.
export const framesEn = {
  "frames.heading": "Video from another site",
  "frames.found": "The video on this page is played by another site: {site}.",
  "frames.askNote":
    "To read its subtitles Lumiglot needs the browser's permission for {site}. It will only use it inside {page}; on other pages that show {site} it does nothing.",
  "frames.allow": "Allow {site} on this page",
  "frames.allowed": "{site} is allowed inside this page.",
  "frames.allowedNote": "Lumiglot only uses it inside {page}.",
  "frames.remove": "Remove {site}",
  "frames.refused":
    "The video on this page comes from {site}, where Lumiglot does not run: its terms of use do not allow it, or not clearly.",
  "frames.denied": "The browser did not give access to that site, so nothing changed.",
};

export const framesEs: Record<keyof typeof framesEn, string> = {
  "frames.heading": "Vídeo de otra web",
  "frames.found": "El vídeo de esta página lo pone otra web: {site}.",
  "frames.askNote":
    "Para leer sus subtítulos, Lumiglot necesita permiso del navegador para {site}. Solo lo usará dentro de {page}; en otras páginas que muestren {site} no hará nada.",
  "frames.allow": "Permitir {site} en esta página",
  "frames.allowed": "{site} está permitido dentro de esta página.",
  "frames.allowedNote": "Lumiglot solo lo usa dentro de {page}.",
  "frames.remove": "Quitar {site}",
  "frames.refused":
    "El vídeo de esta página viene de {site}, donde Lumiglot no funciona: sus condiciones de uso no lo permiten, o no con claridad.",
  "frames.denied": "El navegador no ha dado acceso a esa web, así que no ha cambiado nada.",
};
