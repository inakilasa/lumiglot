// Texts of the linked phone (M8-T5a): the popup's share section, the link page and the badge.
// English and peninsular Spanish.
export const linkEn = {
  "link.badgeTitle": "Lumiglot · this tab is shared with your phone",
  "link.popup.heading": "Your phone",
  "link.popup.notPaired":
    "Link your phone to follow the film from it: time, subtitles, pause and jumps.",
  "link.popup.pair": "Link my phone…",
  "link.popup.manage": "Linked phone…",
  "link.popup.share": "Share this tab with my phone",
  "link.popup.stop": "Stop sharing",
  "link.popup.sharingHere": "This tab is shared with your phone.",
  "link.popup.sharingOther": "Another tab is shared. Sharing this one stops sharing that one.",
  "link.popup.noBox": "Turn the subtitle box on for this site first, then share the tab.",
  "link.popup.firefox": "Linking a phone works in Chrome only for now.",
  "link.title": "Link your phone",
  "link.ownDevices": "Link only your own devices. Nothing is shared until you share a tab.",
  "link.qrHeading": "Scan with your phone",
  "link.qrHint": "On your phone: Lumiglot → Settings → Linked devices → Scan a QR (or the camera).",
  "link.qrAlt": "QR code to link your phone",
  "link.showText": "Show the link as text",
  "link.linkText": "Link for your phone",
  "link.codeHeading": "Or use a short code",
  "link.codeShow": "Show a short code",
  "link.codeHint": "On your phone: Lumiglot → Settings → Linked devices → “Enter a code”.",
  "link.code": "Code: {code}",
  "link.codeWaiting": "Waiting for your phone…",
  "link.compare": "Do these digits match the ones on your phone?",
  "link.yes": "Yes, they match",
  "link.no": "No",
  "link.waitOther": "Waiting for your phone to confirm…",
  "link.codeDone": "Phone linked.",
  "link.codeFailed": "Linking did not finish. Try again with a new code.",
  "link.codeLeaked":
    "Linking did not finish after the link was sent. Another device might have it: unlink this browser below, then link your phone again.",
  "link.unlinkFailed": "Could not unlink. Try again.",
  "link.relink": "Link a phone again",
  "link.showQr": "Show the QR code to link another phone",
  "link.deviceLabel": "Browser (Lumiglot)",
  "link.codeUnsupported": "This browser cannot use short codes. Use the QR code.",
  "link.statusHeading": "Now",
  "link.notPaired": "No phone linked yet.",
  "link.paired": "Your phone is linked. Share a tab from the Lumiglot button on the film's page.",
  "link.sharing": "Sharing a tab with your phone.",
  "link.connecting": "Connecting to the link server…",
  "link.devices": "Connected now: {names}",
  "link.noDevices": "Your phone is not connected right now. Open Lumiglot on it.",
  "link.offline":
    "No internet connection. The film plays on; the phone follows again when the connection is back.",
  "link.unreachable":
    "Cannot reach the link server. Check the connection. If this version of the extension is new, the server may not accept it yet: try again later.",
  "link.full": "The room is full (4 devices). Unlink a device you no longer use.",
  "link.stop": "Stop sharing",
  "link.unlink": "Unlink this browser",
  "link.unlinkConfirm":
    "Unlink? Your phone will no longer follow this browser until you link again.",
  "link.unlinkYes": "Yes, unlink",
  "link.unlinkNo": "Keep it",
  "link.unlinked": "Unlinked. The link was deleted from this browser.",
  "link.firefox":
    "Linking a phone is not available in Firefox yet: the link server only accepts the Chrome extension for now.",
  "link.sent":
    "What the phone gets: the film's time, play state, title and subtitles. Never the sound, the page's address or its text.",
} as const;

export const linkEs: Record<keyof typeof linkEn, string> = {
  "link.badgeTitle": "Lumiglot · esta pestaña se comparte con tu móvil",
  "link.popup.heading": "Tu móvil",
  "link.popup.notPaired":
    "Vincula tu móvil para seguir la película desde él: tiempo, subtítulos, pausa y saltos.",
  "link.popup.pair": "Vincular mi móvil…",
  "link.popup.manage": "Móvil vinculado…",
  "link.popup.share": "Compartir esta pestaña con mi móvil",
  "link.popup.stop": "Dejar de compartir",
  "link.popup.sharingHere": "Esta pestaña se comparte con tu móvil.",
  "link.popup.sharingOther":
    "Ya compartes otra pestaña. Si compartes esta, aquella deja de compartirse.",
  "link.popup.noBox":
    "Activa primero el cuadro de subtítulos en esta web y luego comparte la pestaña.",
  "link.popup.firefox": "Por ahora, vincular el móvil solo funciona en Chrome.",
  "link.title": "Vincular tu móvil",
  "link.ownDevices":
    "Vincula solo tus propios dispositivos. No se comparte nada hasta que compartas una pestaña.",
  "link.qrHeading": "Escanéalo con tu móvil",
  "link.qrHint":
    "En tu móvil: Lumiglot → Ajustes → Dispositivos vinculados → Escanear un QR (o con la cámara).",
  "link.qrAlt": "Código QR para vincular tu móvil",
  "link.showText": "Mostrar el enlace como texto",
  "link.linkText": "Enlace para tu móvil",
  "link.codeHeading": "O usa un código corto",
  "link.codeShow": "Mostrar un código corto",
  "link.codeHint":
    "En tu móvil: Lumiglot → Ajustes → Dispositivos vinculados → «Escribir un código».",
  "link.code": "Código: {code}",
  "link.codeWaiting": "Esperando a tu móvil…",
  "link.compare": "¿Coinciden estas cifras con las de tu móvil?",
  "link.yes": "Sí, coinciden",
  "link.no": "No",
  "link.waitOther": "Esperando a que tu móvil confirme…",
  "link.codeDone": "Móvil vinculado.",
  "link.codeFailed": "La vinculación no ha terminado. Inténtalo de nuevo con un código nuevo.",
  "link.codeLeaked":
    "La vinculación no ha terminado después de enviar el enlace. Puede que otro dispositivo lo tenga: desvincula este navegador aquí abajo y vuelve a vincular tu móvil.",
  "link.unlinkFailed": "No se ha podido desvincular. Inténtalo de nuevo.",
  "link.relink": "Vincular otra vez un móvil",
  "link.showQr": "Mostrar el código QR para vincular otro móvil",
  "link.deviceLabel": "Navegador (Lumiglot)",
  "link.codeUnsupported": "Este navegador no puede usar códigos cortos. Usa el código QR.",
  "link.statusHeading": "Ahora",
  "link.notPaired": "Todavía no hay ningún móvil vinculado.",
  "link.paired":
    "Tu móvil está vinculado. Comparte una pestaña desde el botón de Lumiglot en la página de la película.",
  "link.sharing": "Compartiendo una pestaña con tu móvil.",
  "link.connecting": "Conectando con el servidor de enlace…",
  "link.devices": "Conectado ahora: {names}",
  "link.noDevices": "Tu móvil no está conectado ahora. Abre Lumiglot en él.",
  "link.offline":
    "No hay conexión a internet. La película sigue; el móvil vuelve a seguirla cuando vuelva la conexión.",
  "link.unreachable":
    "No se puede conectar con el servidor de enlace. Comprueba la conexión. Si esta versión de la extensión es nueva, puede que el servidor aún no la admita: vuelve a intentarlo más tarde.",
  "link.full": "La sala está llena (4 dispositivos). Desvincula alguno que ya no uses.",
  "link.stop": "Dejar de compartir",
  "link.unlink": "Desvincular este navegador",
  "link.unlinkConfirm":
    "¿Desvincular? Tu móvil dejará de seguir a este navegador hasta que vuelvas a vincularlo.",
  "link.unlinkYes": "Sí, desvincular",
  "link.unlinkNo": "Mantenerlo",
  "link.unlinked": "Desvinculado. El enlace se ha borrado de este navegador.",
  "link.firefox":
    "Vincular el móvil todavía no está disponible en Firefox: por ahora el servidor de enlace solo admite la extensión de Chrome.",
  "link.sent":
    "Qué recibe el móvil: el tiempo de la película, si está en pausa, el título y los subtítulos. Nunca el sonido, la dirección de la página ni su texto.",
};
