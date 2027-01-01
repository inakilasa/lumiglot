# Ficha de la tienda — español (Chrome Web Store y Firefox AMO)

Cada frase está comprobada con el código (ADR 0010–0015, `apps/extension/README.md`). No se nombra ningún servicio de
streaming como compatible: nadie lo ha probado en un servicio real y la lista del ADR-0015 se rechaza a propósito.

## Nombre (ambas tiendas)
`Lumiglot - subtítulos para aprender idiomas` (43 caracteres; sin otra marca).

## Descripción corta
Chrome "resumen" (límite 132): **112 caracteres**
> Aprende idiomas con películas: cuadro de subtítulos movible, toca una palabra para ver qué significa y guárdala.

AMO "resumen" (límite 250): el mismo texto.

## Descripción completa
Lumiglot pone un cuadro de subtítulos sobre el vídeo que estás viendo, para que aprendas con películas y series en el idioma que estudias.

Qué hace
• Un cuadro de subtítulos transparente que puedes arrastrar y cambiar de tamaño. Se queda donde lo dejes, en cada web.
• Tres modos: subtítulos originales, original + tu idioma, u original + solo las palabras difíciles para tu nivel.
• Pulsa una palabra: un diccionario sin conexión (inglés, francés o italiano a español, y español a inglés) te da su significado y la expresión de la que forma parte. Guárdala para después.
• Tus palabras guardadas se quedan en tu dispositivo. Expórtalas a un archivo y añádelas a la app de Lumiglot en el móvil para repasarlas.
• Tu propio archivo de subtítulos (.srt o .vtt): cárgalo y arregla el desfase con los botones ±0,5 s o con «esta línea se dice ahora». En Chrome también puedes dejar que Lumiglot escuche la pestaña uno o dos minutos para encontrar el desfase solo.
• Opcional: vincula tu móvil (Chrome): el móvil muestra los mismos subtítulos y busca palabras, con cifrado de extremo a extremo.

Tu privacidad
• Sin cuentas, sin anuncios, sin analíticas, sin seguimiento.
• El sonido de una pestaña nunca se graba, guarda ni envía: se analiza en tu dispositivo, solo para ajustar el tiempo de tu archivo de subtítulos, y solo cuando pulsas el botón.
• No se envía nada a ningún sitio salvo que vincules tu móvil; entonces solo viajan mensajes cifrados por un relé que no puede leerlos.

Tú eliges las webs
Lumiglot no hace nada en una web hasta que lo activas en ella con el botón de la barra, y el navegador te pide permiso para esa web concreta. Al desactivarlo, devuelve el acceso. Si el vídeo está dentro de un marco de otra web, permites esa web solo dentro de esa página.

Conviene saber (límites, sin adornos)
• Funciona donde la página tiene un vídeo HTML5 estándar con pistas de subtítulos, o dibuja sus subtítulos como texto de página que se pueda leer. Los subtítulos hechos de imágenes (PGS/VobSub) no se pueden leer. En algunas webs puede no funcionar.
• Algunos servicios están bloqueados a propósito porque sus condiciones de uso no permiten con claridad añadidos sobre su reproductor; la ventana lo explica.
• Nunca toca la protección anticopia (DRM) y nunca descarga vídeo ni subtítulos de una web.
• Escuchar una pestaña y vincular el móvil son solo de Chrome por ahora. Los diccionarios de hoy son de inglés a español, de francés a español, de italiano a español y de español a inglés.
• Gratuito y de código abierto (MIT): https://github.com/inakilasa/lumiglot

## Propósito único (Chrome «Descripción del propósito único»)
Mostrar los subtítulos del vídeo que el usuario ve en un cuadro movible sobre la página, con consulta y guardado de palabras, para ayudarle a aprender un idioma.

## Justificación de permisos (Chrome; mismo texto como nota para el revisor en AMO)
- **activeTab** — La ventana emergente lee la dirección de la pestaña en la que el usuario pulsó el botón, para saber qué web activar. También hace de esa pestaña un objetivo válido para escucharla, que el usuario inicia con un botón.
- **scripting** — Cuando el usuario permite una web, registra el script del cuadro de subtítulos solo para esa web, y lo quita al desactivarla. También lista los marcos de la página para comprobar que no hay vídeo protegido antes de escuchar.
- **storage** — Guarda los ajustes, las palabras guardadas y (para una pestaña, en almacenamiento de sesión) el archivo de subtítulos propio. Todo se queda en el dispositivo.
- **tabCapture (opcional, Chrome)** — Solo cuando el usuario pulsa «Encontrar el desfase escuchando»: oye el audio de esa pestaña para compararlo con su archivo de subtítulos. El sonido se analiza en el dispositivo (voz / no voz), nunca se graba, guarda ni envía. Termina solo en 3 minutos como máximo.
- **offscreen (opcional, Chrome)** — Necesario para analizar el sonido de la pestaña (una página de la extensión no puede hacerlo en segundo plano). Solo mientras se escucha; se cierra al terminar.
- **Acceso opcional a webs `https://*/*` y `http://*/*`** — La extensión debe funcionar en la web de vídeo que el usuario elija, que no se puede saber de antemano; por eso los declara como OPCIONALES y pide UNA web cada vez, al activarla ahí, y devuelve el acceso al desactivarla. `http` es para servidores multimedia caseros en una dirección de red local. Al instalar no se pide nada.
- **Código remoto** — Ninguno. Todo el código va en el paquete. Las páginas de la extensión usan `script-src 'self'`.

## Respuestas sobre uso de datos
- **¿Recoges o vendes datos del usuario?** No. Sin analíticas, sin telemetría, sin publicidad, sin código de terceros, sin venta ni cesión de datos.
- **Se queda en el dispositivo:** ajustes, palabras guardadas, el archivo de subtítulos propio (solo la sesión), el diccionario (incluido en el paquete), el texto de subtítulos leído de la página (en memoria mientras la página está abierta; se conservan las últimas líneas solo para poder retroceder).
- **Audio de la pestaña:** se analiza en local para ajustar el tiempo de su archivo; nunca se graba, guarda ni transmite.
- **Móvil vinculado (opcional, Chrome):** al emparejar su propio móvil, las líneas de subtítulos de la pestaña compartida (y su campo de título de película), la posición de reproducción y las órdenes del móvil viajan al móvil por el relé del proyecto (un Cloudflare Worker). Van cifradas de extremo a extremo con una clave que solo tienen los dos dispositivos; el relé reenvía bytes y no puede leerlos. Técnicamente el relé puede ver el identificador de sala (derivado, sin vuelta atrás), el tamaño y el momento de los mensajes y la dirección de red de la conexión, como cualquier servidor. El relé no guarda nada. Solo se comparte mientras el usuario comparte una pestaña y termina al parar o desvincular.
- **Tipos de datos en el panel de Chrome:** «Contenido web» (texto de subtítulos leído de la página) se procesa en el dispositivo y, solo si el usuario vincula un móvil, se envía cifrado a su propio dispositivo. Si el panel lo cuenta como «recogida», declara «Contenido web» con finalidad «funcionalidad de la app» y sin venta ni otro uso. Certifica el Uso Limitado.
- **Consentimiento de datos de AMO:** el manifiesto dice `data_collection_permissions: required: ["none"]`.
- **Política de privacidad:** `docs/store/privacy-es.md` (publicarla en una URL pública; ver PUBLICAR.md).

## Notas para Firefox AMO
Categorías: «Language Support» y «Photos, Music & Video» (hasta dos). La versión de Firefox no tiene escucha de pestaña ni vinculación del móvil, y su ventana lo dice; quita esas viñetas de la descripción de AMO.

### Versión Firefox de «Qué hace»
Igual que arriba, sin la frase de escuchar la pestaña y sin «Opcional: vincula tu móvil». En privacidad, borra «No se envía nada a ningún sitio salvo que vincules tu móvil; …» y escribe «No se envía nada a ningún sitio.»
