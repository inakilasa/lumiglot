# Prueba M8-T2c: vídeos dentro del marco de otra web

> Desde el rediseño (rama `rediseno-interfaz`): esta prueba usa funciones del **modo avanzado**. Actívalo antes en **Ajustes › Interfaz › Modo avanzado**.

Qué probamos: una página cuyo vídeo lo pone otra web dentro de un marco (`<iframe>`). Activas la página, Lumiglot te dice qué otra web pone el vídeo y, si pulsas, pide permiso SOLO para esa web y SOLO la usa dentro de esta página. Los tests lo hacen con páginas nuestras en `127.0.0.1` y `localhost`; el aviso real de permiso del navegador no lo ha visto ningún test.

Necesitas: Chrome 116+ (y, si quieres, Firefox 140+), y una página con un vídeo normal (sin DRM) puesto en un marco de otra web. Si no tienes una a mano, usa nuestras páginas de prueba (paso 0). Nada de Netflix ni de plataformas con vídeo protegido.

0. Páginas de prueba (opcional): en la carpeta del proyecto, `pnpm install`, luego `node apps/extension/test-page/serve.mjs 4180` y abre `http://127.0.0.1:4180/host.html?src=http%3A%2F%2Flocalhost%3A4180%2Fgeneric.html` (página en 127.0.0.1, vídeo en un marco de localhost).
1. Prepara la extensión: `pnpm --filter @lumiglot/extension build`; en `chrome://extensions` activa «Modo de desarrollador», «Cargar descomprimida» y elige `apps/extension/.output/chrome-mv3` (si ya la tenías, pulsa «Actualizar»).
2. Abre la página, pulsa el botón de Lumiglot y activa «Cuadro de subtítulos en esta web». Chrome pide permiso para esa web. Sobre el vídeo debe salir: «Este vídeo está dentro de un marco de otra web. Para leerlo, abre el botón de Lumiglot y permite esa web en esta página.»
3. En la ventanita, en «Vídeo de otra web», lee el texto: debe decir qué web pone el vídeo y que solo la usará dentro de esta página. Pulsa «Permitir … en esta página».
   - Anota el texto exacto del aviso de Chrome (debe nombrar solo esa web). Si la ventanita se cierra al aceptar, vuelve a abrirla: debe poner «… está permitido dentro de esta página.» y el cuadro debe salir sobre el vídeo.
   - Si dices que no: «El navegador no ha dado acceso a esa web, así que no ha cambiado nada.»
4. Con el cuadro en el vídeo del marco, prueba lo de siempre: subtítulos de la página, «Original + mi idioma», tocar una palabra (el vídeo se pausa), «Guardar palabra», mover el cuadro (recarga: debe volver a su sitio), y pantalla completa con el botón del propio reproductor (el cuadro debe seguir ahí). Haz scroll en la página y cambia el tamaño de la ventana: el cuadro debe ir con el vídeo. Solo debe haber UN cuadro.
5. Abre la web del marco sola (su dirección en una pestaña nueva) y otra página distinta que tenga el mismo marco: en ninguna debe salir el cuadro.
6. Vuelve a la página y pulsa «Quitar …»: el cuadro del marco se va y vuelve el aviso. Permite otra vez, apaga el interruptor de la página y enciéndelo: el marco NO debe volver solo (hay que pulsar «Permitir» de nuevo). En `chrome://extensions` → Lumiglot → Detalles → acceso a sitios, mira que el permiso de esa web se ha quitado cuando ya nadie lo usa.
7. Tu propio archivo y escuchar (Chrome): con el vídeo en el marco permitido, carga un `.srt` (como en `docs/prueba-m8-t4-escuchar-pestana.md`) y pulsa «Encontrar el desfase escuchando». En una página con OTROS marcos de webs que Lumiglot no puede revisar (anuncios, por ejemplo) no debe escuchar y debe explicar: «parte de la página viene de otra web que no puede revisar y podría tener un vídeo protegido (DRM)». Anota en qué webs reales pasa: si pasa casi siempre, habrá que pensar otra regla.
8. Un YouTube incrustado en otra web: el cuadro solo ofrece tu propio archivo; los subtítulos de YouTube ahí no se leen (no está soportado). Anótalo si ves otra cosa.
9. Firefox (opcional): repite 2–6. Con Firefox anterior al 148 solo funcionan los marcos puestos directamente en la página, no los marcos dentro de marcos.

Cuéntame: el texto de los avisos de Chrome/Firefox, cualquier página donde salgan dos cuadros o ninguno, y si algo se queda encendido después de «Quitar» o de apagar la página.
