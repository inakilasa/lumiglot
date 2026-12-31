# Auditoría Impeccable (técnica, web): Lumiglot PWA, estado ANTES del rediseño

Fecha: 2026-12-26 · Alcance: `~/lumiglot/apps/pwa` (src/*.css, componentes, index.html, vite.config.ts, csp.ts, check-bundle-budget.ts), `docs/ACCESSIBILITY.md`, `src/a11y/contrast.test.ts`, `e2e/a11y-checks.ts`, salida del detector `impeccable/detect-antes.json` y capturas `antes/*.png` (360 y 1024 px).
Método: solo lectura del código. No se arrancó la app: las capturas son la única evidencia renderizada (Chromium; ningún gesto táctil probado, ni iPhone real). Contrastes calculados a mano con la fórmula WCAG sobre los tokens.
Contexto de uso: móvil a oscuras junto a la tele, iPhone 13 con poca memoria, offline-first, presupuesto de 250 KB de JS inicial (ahora ~181 KB gzip).

## Puntuación

| # | Dimensión | Nota | Hallazgo clave |
|---|-----------|------|----------------|
| 1 | Accesibilidad | 3 | Palabras de la búsqueda a 2,93:1 (`search.css:58-62`), fuera de los tests |
| 2 | Rendimiento | 3 | Bundle sano y con presupuesto; el reproductor entero se vuelve a pintar cada 200 ms sin memo |
| 3 | Temas (tokens) | 2 | Solo 4 tokens de color; estados, radios, espaciado y tipografía en literales |
| 4 | Responsive | 3 | Muy cuidado a 320 px y 200 % de texto; nav de 3 filas y objetivos táctiles de palabra pequeños |
| 5 | Integridad de implementación | 2 | Jerarquía plana (todo píldora), 5 botones amarillos rellenos en el reproductor, 2 «side-tab» |
| **Total** | | **13/20** | **Aceptable (hace falta trabajo notable)** |

## Veredicto de integridad

**No pasa (parcial).** El código es coherente y disciplinado en lo técnico (overflow, foco, forced-colors, presupuesto), pero no expresa un sistema visual propio del producto: un único componente (botón píldora con borde `--muted`, `styles.css:82-90`) sirve para navegación, acciones, opciones y peligro; el primario amarillo relleno (`styles.css:370-374`) se repite sin jerarquía (5 en la pantalla del reproductor, captura `360-03`); la marca «Lumiglot» es un h1 amarillo repetido en todas las pantallas (`App.tsx:187`). El detector encontró 2 avisos `side-tab`, ambos verdaderos positivos (`link/link.css:68`, `shadow/shadow.css:10`); hay un tercer caso que no marcó (`search/search.css:26`, sin radio). Ningún falso positivo.

## Resumen ejecutivo

- Nota: **13/20 (Aceptable)**.
- Hallazgos: **P0: 0 · P1: 2 · P2: 9 · P3: 3**.
- Lo más importante:
  1. Contraste insuficiente de las palabras «oídas» en la búsqueda (2,93:1) y esa vista no está en el recorrido e2e de accesibilidad.
  2. Reproductor: ~2.900 px de scroll a 360 px con todos los controles al mismo nivel y grandes superficies amarillas que deslumbran a oscuras.
  3. Sistema de tokens mínimo: colores de estado, blancos con alfa, radios (7 valores) y tamaños escritos a mano.
  4. Desplegables (`<summary>`) que pierden el triángulo y parecen texto plano.
  5. Clase `.progress` definida dos veces con reglas incompatibles.
- Siguiente paso: tokens y jerarquía (colorize/layout) antes de pulir componentes.

## Hallazgos por gravedad

### [P1] Palabras de la vista de búsqueda por debajo de 4,5:1
- **Ubicación**: `src/search/search.css:58-62` (`.search-word { color: var(--muted); opacity: 0.5 }`); componente `search/SearchView.tsx`.
- **Categoría**: Accesibilidad. **Impacto**: #a9adbb al 50 % sobre #141826 da **2,93:1**; texto de 16 px ilegible a oscuras con el brillo bajado. `contrast.test.ts` solo lee `styles.css` y `link.css`, y `e2e/a11y.spec.ts` no recorre la búsqueda, así que nada lo detecta.
- **WCAG**: 1.4.3 (AA). **Recomendación**: atenuar con un token de color ≥ 4,5:1 en vez de `opacity`; añadir `search.css` y la vista de búsqueda a los tests. **Comando**: `/impeccable colorize`.

### [P1] Reproductor sin jerarquía: todo a la vista y cinco primarios amarillos
- **Ubicación**: `src/player/PlayerScreen.tsx`, `src/mic/ListenPanel.tsx`, `styles.css:370-374` (`button.primary`), captura `antes/360-03-reproductor.png`.
- **Categoría**: Integridad / Responsive. **Impacto**: a 360 px la pantalla mide ~2.900 px; «Vista negra», «Pausa», «Descargar modelo», «Empezar a escuchar» y «Oigo esta línea» son bloques amarillos #ffc43d a ancho completo. En una sala a oscuras son las superficies más luminosas y compiten entre sí; el subtítulo (lo esencial) queda arriba y lo demás exige scroll largo con la película en marcha.
- **Recomendación**: un único primario por estado, agrupar ajustes en secciones plegables o una hoja, superficie de acción de bajo brillo para la noche. **Comando**: `/impeccable layout`, luego `/impeccable quieter`.

### [P2] `<summary>` con `display:flex` pierde el marcador de desplegable
- **Ubicación**: `styles.css:493-497` (.sync-diagnostics), `569-573` (.asr-manual), `842-848` (.import-words), `890-895` (.tv-export), `1043-1047` (.progress-chart).
- **Categoría**: Accesibilidad / Integridad. **Impacto**: en la captura `360-03`, «Choose another model», «Sync diagnostics» y «Subtitle file for a TV» parecen texto; nada indica que se abren (en cambio «Display» conserva ▶). **Recomendación**: mantener `display: list-item` o añadir un indicador propio con estado abierto/cerrado. **Comando**: `/impeccable clarify`.

### [P2] `.progress` definida dos veces con reglas incompatibles
- **Ubicación**: `styles.css:741-752` (flex, progreso de descarga en `watch/TrackPicker.tsx:77`) y `styles.css:991-996` (grid + `margin: 1.5rem 0`, sección «Tu progreso» en `stats/ProgressSection.tsx:25`).
- **Categoría**: Integridad / Temas. **Impacto**: la segunda regla pisa a la primera; la fila de descarga del selector de subtítulos se apila en rejilla con márgenes que no le tocan. **Recomendación**: renombrar una de las dos (`.stats-progress`). **Comando**: `/impeccable polish`.

### [P2] Tokens incompletos y colores literales
- **Ubicación**: `styles.css:1-10` (solo `--bg --fg --muted --accent`); literales `#7bd88f` (`styles.css:149`, `link.css:85`), `#ff8a80` (`styles.css:153,158-159`), `#e5484d` (`styles.css:448`), `rgb(255 255 255 / .12|.35|.04)` (`search.css:32,96,221`), `rgb(255 255 255 / .14)` (`styles.css:981`), `#000` (`link.css:42`); radios 0.25/0.5/0.75 rem, 999px, 4/8/12 px; tamaños de letra sueltos (0.75–2 rem, varios `clamp`).
- **Categoría**: Temas. **Impacto**: cada ajuste para la noche (atenuar, cambiar acento) exige tocar muchos sitios; los tests de contraste buscan literales con regex. **Recomendación**: tokens de estado (`--ok --danger --rec`), superficies (`--surface-1/2`, `--line`), radios, escala tipográfica y de espaciado. **Comando**: `/impeccable colorize` + `/impeccable typeset`.

### [P2] `theme-color` fijo frente a la vista negra
- **Ubicación**: `index.html:7`, `vite.config.ts:36-37` (#141826) frente a `styles.css:643-645` (`--bg: #000` en `:root[data-focus]`). No hay `apple-mobile-web-app-status-bar-style`.
- **Categoría**: Temas. **Impacto**: en la vista negra la barra de estado/sistema queda azul marino sobre negro OLED: una franja iluminada justo donde se quiere oscuridad total. **Recomendación**: actualizar la meta `theme-color` al entrar/salir de la vista negra. **Comando**: `/impeccable polish`.

### [P2] Enlaces con el color del navegador
- **Ubicación**: no hay regla para `a` en ninguna hoja; visible en `antes/1024-09-ajustes.png` (créditos FrequencyWords y CC BY-SA en azul/morado de agente de usuario).
- **Categoría**: Temas. **Impacto**: rompe la paleta y el morado de «visitado» no está verificado en contraste. **Recomendación**: token `--link` y estilo de `a:link/visited`. **Comando**: `/impeccable colorize`.

### [P2] Navegación: 7 píldoras en 3 filas, marca repetida y sin historial
- **Ubicación**: `App.tsx:166-187`, `styles.css:75-99`; capturas `360-05`, `360-07`. No hay `pushState`/`popstate` en `src`.
- **Categoría**: Responsive / Integridad. **Impacto**: a 360 px la nav y el h1 «Lumiglot» ocupan ~190 px antes del contenido en cada pantalla; el gesto «atrás» de iOS o Android no vuelve a la pantalla anterior (sale de la app instalada). **Recomendación**: barra inferior con 4-5 destinos y el resto en Ajustes; h1 = título de la pantalla; historial con `pushState`. **Comando**: `/impeccable layout`.

### [P2] Objetivos táctiles de las palabras del subtítulo
- **Ubicación**: `styles.css:258-266` (`.word { min-height: 0; padding: 0 0.05em }`), `styles.css:599-602` (`.native-line button { min-height: 0 }`).
- **Categoría**: Responsive / Accesibilidad. **Impacto**: palabras cortas («a», «I», «to») miden ~10-15 px de ancho; con la mano y a oscuras se falla el toque. Cabe en la excepción de texto en línea de 2.5.8, pero es la acción principal de la app. **Recomendación**: área de toque ampliada (padding/pseudo-elemento) sin mover el texto. **Comando**: `/impeccable adapt`.

### [P2] El reproductor se vuelve a renderizar entero 5 veces por segundo
- **Ubicación**: `player/useClock.ts:13,39` (TICK_MS = 200, `setTick`), `link/useScreenFeed.ts:15`; no hay `memo` en todo `src` (búsqueda de `memo(` sin resultados); `player/SubtitleView.tsx` recalcula líneas en cada tick.
- **Categoría**: Rendimiento. **Impacto**: en iPhone 13, con Whisper/Moonshine en el worker y el micro activo, re-renderizar panel de escucha, diagnósticos y ajustes cada 200 ms gasta CPU y batería sin necesidad. **Recomendación**: aislar el reloj en el subárbol que lo usa y memoizar paneles estáticos. **Comando**: `/impeccable optimize`.

### [P2] Barras laterales de acento («side-tab», detector)
- **Ubicación**: `link/link.css:68` (`.link-note`), `shadow/shadow.css:10` (`.shadow-target`, con radio), `search/search.css:26` (`.search-note`, no marcado).
- **Categoría**: Integridad. **Impacto**: patrón genérico de plantilla; tres maneras distintas de «nota destacada». **Recomendación**: un único componente de aviso (fondo tintado o icono). **Comando**: `/impeccable distill`.

### [P3] Medición forzada en bucle
- **Ubicación**: `link/useFitText.ts:22-28` (escribe `--fit` y lee `offsetHeight` en cada paso de la búsqueda binaria; protegido por firma), `search/useFlights.ts:29-36` (lee rectángulos tras `append` de cada «flyer»).
- **Categoría**: Rendimiento. **Impacto**: acotado (pocas iteraciones, solo al cambiar texto), pero son reflows síncronos. **Recomendación**: leer todos los rectángulos antes de escribir. **Comando**: `/impeccable optimize`.

### [P3] Foco al cambiar de pantalla desigual
- **Ubicación**: `App.tsx:176-181`; Ajustes, Guardadas, Test y Ver mueven el foco a su título, Inicio y Repaso no.
- **Categoría**: Accesibilidad. **Impacto**: con VoiceOver, tras pulsar «Inicio» o «Review» no se anuncia el cambio. **Recomendación**: mover el foco al h1/h2 de pantalla en todas. **Comando**: `/impeccable harden`.

### [P3] Brillo del texto en la vista negra
- **Ubicación**: `styles.css:3-6` (`--fg #f4f1ea` sobre `#000` = 18,6:1), captura `360-04`.
- **Categoría**: Temas. **Impacto**: a oscuras, blanco casi puro a ese contraste produce halo en OLED y molesta al lado de la tele; no hay un token «texto nocturno» más tenue (~10-12:1 sigue sobrado). **Recomendación**: variante `--fg-night` en `:root[data-focus]`. **Comando**: `/impeccable colorize`.

## Patrones sistémicos

- **Un solo botón para todo**: borde `--muted` + radio 999px en nav, opciones, acciones y peligro; jerarquía solo por relleno amarillo, que además es la superficie más brillante.
- **Literales fuera de tokens** en 4 hojas (styles, link, search, shadow) y radios en dos unidades (rem y px).
- **Pruebas de contraste parciales**: `contrast.test.ts` lee 2 de 7 hojas; el recorrido e2e no incluye búsqueda.
- **Todo visible a la vez**: el reproductor y Ajustes muestran todos los controles en una columna; el patrón `<details>` existe pero se aplica de forma desigual y sin marcador.

## Lo que funciona bien (mantener)

- Reflujo a 320 px y 200 % de texto trabajado a conciencia (`minmax(0,1fr)`, `overflow-wrap: anywhere`, `min-width: 0`).
- Objetivos de 44 px casi en todas partes; inputs a 16 px (sin zoom de iOS); `safe-area-inset` y `100dvh`.
- Foco visible global (`a11y.css:17-20`), estado actual de la nav no solo por color, reglas de `forced-colors`, placeholders con token.
- Movimiento: animaciones solo de `transform`/`opacity`, `prefers-reduced-motion` con alternativas por componente (sin apagar el estado), `will-change` solo en el «flyer» temporal.
- Rendimiento: 181 KB gzip con presupuesto en CI (`check-bundle-budget.ts`), pantallas diferidas, ASR fuera del precache, CSP en meta, `wakeLock` en el reproductor, `registerType: "prompt"` para no recargar en mitad de la película.
- Tokens base con contraste holgado: fg 15,7:1, muted 7,9:1, accent 11,1:1, texto sobre primario 11,1:1; excepción de la vista negra documentada y fijada en test.

## Acciones recomendadas

1. **[P1] `/impeccable colorize`**: tokens completos (estados, superficies, enlace, noche), quitar `opacity` de `.search-word`, ampliar `contrast.test.ts` a todas las hojas.
2. **[P1] `/impeccable layout`**: reordenar el reproductor (subtítulo + una acción principal, el resto agrupado) y la navegación (barra inferior, h1 por pantalla, historial).
3. **[P1] `/impeccable quieter`**: bajar la luminosidad de primarios y superficies para uso a oscuras.
4. **[P2] `/impeccable clarify`**: desplegables con indicador visible.
5. **[P2] `/impeccable distill`**: un componente de aviso en lugar de las tres barras laterales.
6. **[P2] `/impeccable adapt`**: área de toque de las palabras del subtítulo.
7. **[P2] `/impeccable optimize`**: aislar el reloj de 200 ms; agrupar lecturas de layout.
8. **[P2] `/impeccable typeset`**: escala tipográfica en tokens.
9. **[P3] `/impeccable harden`**: foco al cambiar de pantalla en todas.
10. **`/impeccable polish`**: `.progress` duplicada, `theme-color` dinámico y repaso final.

Nota: no se ejecutó `impeccable audit-storage write` porque el encargo prohíbe enviar nada a servicios externos.
