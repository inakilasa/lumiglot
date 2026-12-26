# Prueba M8-T4: tu propio archivo de subtítulos y «Encontrar el desfase escuchando» (Chrome)

> Desde el rediseño (rama `rediseno-interfaz`): esta prueba usa funciones del **modo avanzado**. Actívalo antes en **Ajustes › Interfaz › Modo avanzado**.

Qué probamos: en una página con un vídeo normal sin subtítulos cargas tu propio `.srt` o `.vtt`, el cuadro lo enseña al ritmo del vídeo, lo ajustas a mano y, en Chrome, Lumiglot escucha la pestaña para encontrar el desfase solo. Nadie lo ha probado aún con la captura de pestaña de verdad: los tests usan un micrófono falso.

Necesitas: Chrome 116 o más nuevo, un vídeo tuyo en una web corriente (por ejemplo tu Jellyfin, `http://192.168.x.y:8096`) y un archivo de subtítulos de esa película. Nada de Netflix ni de vídeos protegidos.

1. Prepara la extensión: en la carpeta del proyecto, `pnpm install` y luego `pnpm --filter @lumiglot/extension build`. En Chrome abre `chrome://extensions`, activa «Modo de desarrollador», pulsa «Cargar descomprimida» y elige `apps/extension/.output/chrome-mv3`. Fíjate en que al instalarla no pide nada nuevo (ni micrófono ni «leer todos tus datos»).
2. Abre el vídeo y empieza a verlo. Pulsa el botón de Lumiglot de la barra y activa el cuadro en esa web (Chrome te pide permiso para esa web solo).
3. En la ventanita, en «Mi archivo de subtítulos», pulsa «Cargar mis subtítulos (.srt, .vtt)…». Se abre una pestaña: elige tu archivo, espera a «Cargado…» y vuelve a la pestaña del vídeo.
   - Prueba también un archivo que no sea de subtítulos (una foto, un `.txt` cualquiera) y uno de más de 1 MB: debe decir por qué no lo acepta.
4. Si el archivo encaja con el vídeo, el cuadro ya va bien sin escuchar nada. Pausa, salta hacia delante y hacia atrás: las frases deben seguir al vídeo.
5. Si va adelantado o atrasado, prueba a mano: «−0,5 s» / «+0,5 s», o elige una frase con ‹ › y pulsa «Esta frase se está diciendo ahora» justo cuando la oigas.
6. Ahora estropéalo a propósito (por ejemplo 5 veces «+0,5 s») y pulsa «Encontrar el desfase escuchando» con el vídeo en marcha, en una parte con diálogo.
   - La primera vez Chrome pide permiso. Anota el texto exacto del aviso. Si la ventanita se cierra al aceptar, ábrela otra vez y vuelve a pulsar.
   - Mientras escucha: el cuadro dice «Escuchando esta pestaña… N s» con un botón «Parar», y en la pestaña sale el icono de captura de Chrome. **Tú debes seguir oyendo la película igual que antes** (anota si se corta, se oye doble o baja el volumen).
   - Debe terminar solo, normalmente en menos de un minuto de diálogo: «Desfase encontrado: … Se ha dejado de escuchar.» El icono de captura de la pestaña debe desaparecer.
   - Anota cuánto tardó, el desfase que dio y si luego las frases van bien a lo largo de varios minutos.
7. Formas de parar (repite el paso 6 y para de una forma distinta cada vez; el icono de captura debe irse siempre):
   a. «Parar» en el cuadro. b. «Dejar de escuchar» en la ventanita. c. Pausa el vídeo más de un minuto. d. Cierra la pestaña. e. Ve a otra página o recarga. f. En `chrome://extensions` → Lumiglot → Detalles, quita el permiso. En todos los casos los subtítulos se quedan como estaban.
8. Pon el vídeo a 1,5× y pulsa escuchar: debe decir que lo pongas a 1× y esperar.
9. Carga a propósito los subtítulos de OTRA película o de otro capítulo y escucha: debe acabar en «No se ha encontrado el desfase. Los subtítulos siguen como estaban.» (como mucho dos minutos y medio). Es lo más importante: nunca debe «encontrar» un desfase falso.
10. Si tienes a mano una web con vídeo protegido (DRM) que no sea Netflix, activa el cuadro allí: el botón de escuchar no debe aparecer y debe explicar por qué. En netflix.com la extensión no se activa en ningún caso.
11. «Quitar mi archivo» debe dejar la ventanita como al principio y el cuadro vacío.
12. En Firefox (opcional): cargar archivo y ajustar a mano funcionan; el botón de escuchar no está y explica que ese navegador no puede escuchar una pestaña.

Si algo falla, apunta el paso, qué hiciste, qué viste y, si puedes, una captura de pantalla, y pégalo en el chat.
