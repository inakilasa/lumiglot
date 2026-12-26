# Sistema visual anterior (impeccable document, estado `antes-del-rediseno`)

Registro del mundo que se sustituye; sirve de prueba y de anti-referencia.

- **Fondo y tinta:** azul noche `#141826`, texto crema `#f4f1ea`, apagado `#a9adbb`, un acento amarillo `#ffc43d` (botón principal relleno, título, reloj, enlace activo). Solo modo oscuro (`color-scheme: dark`).
- **Tipografía:** pila del sistema (`system-ui`), sin escala definida; el subtítulo actual a ~1,5–2 rem; el reloj gigante en amarillo.
- **Componentes:** todos los botones son píldoras con borde de 1 px (`border-radius: 999px`); el principal, píldora amarilla rellena. `<details>` con `summary` para lo plegable. Radio y casilla nativos. Sin iconos: flechas Unicode (`→`, `‹ ›`).
- **Disposición:** una columna de 40 rem; navegación de 7 píldoras que se parten en tres filas a 360 px; título «Lumiglot» repetido en cada pantalla; selector de idioma al pie de todas las pantallas.
- **Reproductor:** todo apilado (≈2 900 px de alto a 360 px): título, reloj, subtítulo, glosario, fuente, últimas líneas, vista negra, modo, escucha a ciegas, nivel, visualización, reloj manual, escucha con modelo de voz, batería, diagnóstico, archivo para la tele, sincronización a mano, salto a un minuto.
- **Vista negra:** `.player.focus` negro puro con solo subtítulos; controles al tocar.
- **CSS:** `styles.css` (1 059 líneas, una sola hoja) + `a11y.css`, `link/link.css`, `search/search.css`, `shadow/shadow.css`, `jellyfin/jellyfin.css`. Detector: 2 avisos «side-tab» (borde izquierdo de 4 px en `link.css:68` y `shadow.css:10`).
