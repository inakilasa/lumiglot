⚠️ DEGRADED: single-context (delegated read-only run)

# Crítica Impeccable — Lumiglot PWA (estado ANTES del rediseño)

- **Evaluación:** A (revisión de diseño). Modo: Operar (superficie de tarea).
- **Objetivo:** `~/lumiglot/apps/pwa` (App.tsx, player/PlayerScreen.tsx, styles.css, a11y.css, watch/*, settings/*).
- **Evidencia:** 18 capturas en `/home/ilacaspi/lumiglot-rediseno/antes/` (360 px y 1024 px: inicio nuevo, ver sin clave, reproductor, vista negra, inicio, guardadas, repaso, test de nivel, ajustes) + `detect-antes.json`.
- **Contexto de uso (PRODUCT.md):** móvil en la mano o en el sofá, a oscuras, junto a la tele; vistazos de un segundo y toque con el pulgar; el subtítulo es el protagonista; un novato debe estar siguiendo una película en menos de un minuto; iPhone 13 con poca memoria.

## Veredicto de especificidad de diseño

**Genérico, no específico del producto.** La interfaz es una página de documento oscura (azul marino #141826 + amarillo #ffc43d + system-ui) que sirve igual para un panel de ajustes que para un reproductor. Nada en la estructura dice «estás viendo una película a oscuras»: el reproductor es un formulario largo de 2.900 px de alto, la navegación son siete píldoras con borde arriba del todo y el subtítulo compite con un reloj amarillo gigante. Lo único realmente específico es la vista negra (#000 puro, solo subtítulos), y aun así arrastra ruido. Los textos, en cambio, sí tienen voz propia: claros, honestos y sin marketing.

## Puntuación heurística (Nielsen, 0-4)

| # | Heurística | Nota | Siguiente punto |
|---|---|---|---|
| 1 | Visibilidad del estado del sistema | 2 | F1, F7, F12 → 3 |
| 2 | Coincidencia con el mundo real | 2 | F6, F13 → 3 |
| 3 | Control y libertad del usuario | 2 | F4, F3 → 3 |
| 4 | Consistencia y estándares | 2 | F3, F9, F15 → 3 |
| 5 | Prevención de errores | 1 | F1, F6, F11 → 2 |
| 6 | Reconocimiento antes que recuerdo | 2 | F4, F8 → 3 |
| 7 | Flexibilidad y eficiencia | 2 | F2, F10 → 3 |
| 8 | Estética y diseño minimalista | 1 | F2, F5, F8 → 2 |
| 9 | Reconocer, diagnosticar y recuperarse de errores | 2 | F1, F11 → 3 |
| 10 | Ayuda y documentación | 3 | F6 → 4 |
| | **Total** | **19/40** | |

Banda: 19/40 = **aceptable con problemas importantes**; los textos sostienen la nota, la estructura la hunde.

## Carga cognitiva

Checklist (8 puntos), evaluado en el reproductor (pantalla principal):

- [ ] Foco único — falla: subtítulo, reloj, modo, nivel, modelo de voz, escucha, sincronía manual, salto a tiempo e idioma de interfaz en una sola columna.
- [ ] Agrupación en trozos ≤4 — falla: unos 25 controles en un único scroll.
- [x] Agrupación visual — parcial pero aceptable (fieldset de modos, tarjeta del modelo recomendado).
- [ ] Jerarquía visual — falla: el reloj (accent, ~4 rem) pesa más que el subtítulo; 5 botones primarios amarillos en la misma página.
- [ ] Una cosa cada vez — falla: configurar y ver ocurren a la vez.
- [ ] Opciones mínimas — falla: 7 pestañas de navegación + 2 de idioma en cada pantalla.
- [x] Memoria de trabajo — correcto: «Subtítulos elegidos: …» y título de la película siguen visibles.
- [ ] Divulgación progresiva — falla: solo «Display» y «Sync diagnostics» van plegados; el modelo de voz (69 MB, memoria, velocidad) se expone entero.

**6 fallos de 8 → carga cognitiva ALTA (arreglo crítico).** Las pantallas secundarias (Guardadas, Repaso, Test) están bien de carga; el problema se concentra en Reproductor y Ajustes.

## Recorrido emocional

1. **Llegada (Inicio nuevo):** calma y honestidad («Early preview…»), pero no hay un siguiente paso: ningún botón «Ver una película». Sensación: «¿y ahora qué?».
2. **Ver (sin claves):** campo vacío + «Search» con aspecto deshabilitado. Nada dice que hacen falta dos claves de API hasta que se busca y falla. **Pico negativo: frustración y abandono.**
3. **Ajustes:** muro de texto técnico (HTTPS, certificado autofirmado, relay, consumer). Para quien no es desarrollador, intimidante.
4. **Reproductor:** la línea del subtítulo aparece, alivio breve; después scroll interminable para encontrar «Start listening». Ansiedad: «¿lo estoy haciendo bien?».
5. **Vista negra:** el mejor momento: silencio, negro, subtítulo. Pero sin señal de cómo volver; la primera vez da miedo de quedarse atrapado.
6. **Guardadas/Repaso/Test:** estados vacíos correctos y amables; el cierre es plano pero honesto.

## Puntos fuertes

1. **Voz y microcopia ejemplares:** plana, exacta, honesta («This is an estimate, not a guarantee», «the audio never leaves it»). Cumple los compromisos de marca.
2. **Base de accesibilidad seria:** objetivos de 44 px en botones, `:focus-visible` global con contorno amarillo, 46 regiones `aria-live/status`, controles ocultos de la vista negra alcanzables por teclado y Esc para esconderlos.
3. **Vista negra #000 real** con subtítulo grande y bloqueo de pantalla (wake lock): la semilla correcta del rediseño.

## Hallazgos

### F1 · P0 · Prevención de errores / Visibilidad — Ver sin claves es un callejón sin salida
- **Dónde:** `watch/TitleSearch.tsx`, `watch/WatchScreen.tsx`; captura `360-02-ver-sin-clave.png`; i18n `watch.error.needKeys`.
- **Qué falla:** un usuario nuevo llega a «Watch», escribe un título y solo entonces recibe un error que le manda a Ajustes a conseguir dos claves (TMDB y OpenSubtitles). La promesa «siguiendo una película en menos de un minuto» es imposible y no se avisa antes.
- **Arreglo:** detectar la falta de claves al entrar en «Watch» y mostrar en su lugar un paso guiado (o, mejor, un camino sin claves: subir .srt / Jellyfin). Botón exacto: «Añadir clave de TMDB».

### F2 · P0 · Estética / Flexibilidad — «Start listening» enterrado en el reproductor
- **Dónde:** `player/PlayerScreen.tsx` + `SyncControls.tsx`; `360-03-reproductor.png` (≈ y=2.150 de 2.927 px).
- **Qué falla:** la acción que pone en marcha la sincronía (la tarea central) está a tres pantallas de scroll, debajo de modos, nivel, display, ajustes ±0,5 s y la tarjeta del modelo de voz. A oscuras y con el pulgar no se encuentra.
- **Arreglo:** al abrir el reproductor sin sincronía, un único estado «Escuchar la película» grande en la zona del pulgar; todo lo demás detrás de un panel «Ajustes de la sesión».

### F3 · P1 · Consistencia / Control — Navegación superior de 7 píldoras
- **Dónde:** `App.tsx` `.top-nav` (l. 166), `styles.css` l. 75-98.
- **Qué falla:** a 360 px la navegación ocupa 2-3 filas (≈160 px) arriba del todo, fuera del alcance del pulgar; la pestaña «Player» aparece y desaparece según haya película, desplazando las demás; el estado activo es solo color de borde + subrayado.
- **Arreglo:** barra inferior de 4 destinos máximo (Ver, Guardadas, Repaso, Ajustes); Test de nivel dentro de Repaso o Ajustes; el reproductor como destino de pantalla completa, no como pestaña.

### F4 · P1 · Control / Reconocimiento — Vista negra sin salida visible
- **Dónde:** `PlayerScreen.tsx` l. 101-110, `useFocusControls.ts`; `360-04-vista-negra.png`.
- **Qué falla:** salir o revelar controles exige tocar «espacio vacío» (atajo invisible) y los controles se vuelven a esconder a los 8 s. Nadie lo descubre sin que se lo digan.
- **Arreglo:** una pista discreta persistente (p. ej. un punto/«Toca para controles» en gris muy bajo que se atenúa tras el primer uso) y un control de salida siempre presente en la esquina inferior.

### F5 · P1 · Estética — El reloj eclipsa al subtítulo
- **Dónde:** `styles.css` l. 228-230 (`clamp(2.5rem, 14vw, 4rem)` en accent) frente a l. 254 (subtítulo `clamp(1.5rem, 6.5vw, 2.1rem)` en blanco).
- **Qué falla:** el elemento más grande y más saturado de la pantalla es el minuto, no la línea. Contradice el principio 1 («el subtítulo primero»).
- **Arreglo:** subtítulo como el elemento tipográfico mayor; reloj pequeño, en gris, junto al título.

### F6 · P1 · Mundo real / Prevención — Ajustes en jerga técnica
- **Dónde:** `settings/SettingsScreen.tsx`, `KeyField.tsx`, `OpenSubtitlesLogin.tsx`; `360-09-ajustes.png`.
- **Qué falla:** «API read access token», «consumer», «relay», «self-signed certificate», párrafo de 9 líneas sobre Jellyfin antes de las claves imprescindibles; no se dice qué clave es obligatoria y cuál opcional ni qué se pierde sin cada una.
- **Arreglo:** ordenar por necesidad (claves para buscar → opcionales → Jellyfin → dispositivos vinculados); una frase por bloque; detalles técnicos plegados.

### F7 · P1 · Visibilidad — Estado de sincronía invisible
- **Dónde:** reproductor; sección «Listen to the film».
- **Qué falla:** no hay un indicador compacto «sincronizado / escuchando / buscando / en pausa» cerca del subtítulo; el estado vive en textos y diagnósticos lejos de la línea.
- **Arreglo:** un chip de estado de una palabra junto al subtítulo, legible en un vistazo.

### F8 · P1 · Estética / Reconocimiento — Selector de idioma de interfaz en todas las pantallas
- **Dónde:** `LanguageSwitcher.tsx` montado en el shell; todas las capturas.
- **Qué falla:** dos botones (uno amarillo relleno) al pie de cada pantalla, incluido el reproductor: el botón más llamativo de Guardadas o Repaso es «English».
- **Arreglo:** moverlo a Ajustes (y a la primera visita si hace falta).

### F9 · P1 · Consistencia — Inflación de botones primarios
- **Dónde:** reproductor: «Black view», «Pause», «Download speech model», «Start listening», «I hear this line now» en amarillo relleno.
- **Qué falla:** cinco primarios en una pantalla = ninguno lo es.
- **Arreglo:** un primario por estado; el resto secundarios o en panel.

### F10 · P2 · Flexibilidad — Simple y avanzado mezclados
- **Dónde:** reproductor y Ajustes.
- **Qué falla:** PRODUCT.md exige modo simple por defecto y avanzado tras un interruptor; hoy todo (modelo de voz, ahorro de batería, diagnóstico, archivo para TV, salto a h/min/s) está en el modo único.
- **Arreglo:** interruptor «Modo avanzado» en Ajustes; en simple, solo subtítulo, pausa, ±0,5 s y «la oigo ahora».

### F11 · P2 · Prevención / Errores — Botones deshabilitados ilegibles
- **Dónde:** Ajustes (Save/Test/Remove, Log in), Watch (Search), salto a tiempo (Go).
- **Qué falla:** gris sobre azul marino, contraste probablemente < 3:1 y sin explicación de por qué están deshabilitados.
- **Arreglo:** dejarlos activos y validar al pulsar con mensaje junto al campo, o explicar la condición.

### F12 · P2 · Visibilidad — Inicio sin siguiente paso
- **Dónde:** `360-01-inicio-nuevo.png`, `1024-01-inicio-nuevo.png`.
- **Qué falla:** eslogan + «Your progress» vacío; ninguna acción. Pantalla muerta para el primer uso.
- **Arreglo:** para usuario nuevo, Inicio = «Ver una película» (o fusionar Inicio y Ver).

### F13 · P2 · Mundo real — Términos sin explicar en el reproductor
- **Dónde:** «Moonshine tiny», «Sync diagnostics», «Subtitle file for a TV», «interim estimate from film word frequency».
- **Arreglo:** nombres de lo que hace («Reconocimiento de voz pequeño»), detalles en avanzado.

### F14 · P2 · Estética — Marcador vacío visible en la vista negra
- **Dónde:** `GlossaryStrip.tsx`; `360-04-vista-negra.png`: «Highlighted words will appear here with their meaning.» en gris con regla blanca.
- **Qué falla:** texto de ayuda permanente y una línea blanca en la vista que debe ser solo subtítulo; ilumina el salón.
- **Arreglo:** ocultar el glosario vacío en la vista negra; sin reglas blancas.

### F15 · P2 · Consistencia — Detector: barra lateral de acento
- **Dónde:** `link/link.css:68`, `shadow/shadow.css:10` (`border-left: 4px solid var(--accent)`).
- **Arreglo:** fondo tintado o etiqueta inicial, como pide el detector.

### F16 · P2 · Ergonomía — Subtítulo arriba, lejos del pulgar y del centro óptico
- **Dónde:** vista negra y reproductor a 360 px; a 1024 px la línea va alineada a la izquierda en una columna de 600 px.
- **Qué falla:** en vertical la línea queda en el tercio superior; en tableta/apaisado no aprovecha el ancho.
- **Arreglo:** subtítulo centrado vertical u ópticamente bajo; ancho y tamaño adaptados a 1024 px.

### F17 · P3 · Estética — Marca repetida en cada pantalla
- **Dónde:** `.app-title` «Lumiglot» en amarillo ~3 rem bajo la navegación.
- **Arreglo:** quitarlo de las pantallas de tarea; dejarlo solo en Inicio.

### F18 · P3 · Consistencia — Controles nativos sin estilo
- **Dónde:** radios del fieldset de modo, checkboxes («Listen without subtitles», «Battery saver»), `select` de nivel; aspecto del navegador por defecto y pequeños.
- **Arreglo:** filas tocables de 44 px con estado claro; segmentado para el modo.

### F19 · P3 · Estética — Zona «Add words from a file» con borde discontinuo
- **Dónde:** `360-06-guardadas.png`. Patrón de zona de arrastre de escritorio en un móvil.
- **Arreglo:** botón secundario normal.

### F20 · P3 · Visibilidad — Tamaño del contenido a 1024 px
- **Dónde:** todas las capturas de 1024 px: columna estrecha con dos tercios vacíos.
- **Arreglo:** decidir un diseño de tableta (iPad como pantalla de subtítulos ya existe en M7c).

## Banderas rojas por persona

**Casey (móvil distraído):** la navegación y «Black view» están arriba; «Start listening» a 2.150 px; el reloj, no la línea, es lo que se ve de un vistazo; si sale y vuelve, debe recorrer el scroll otra vez para encontrar dónde estaba.

**Jordan (primera vez):** Inicio sin botón de acción (F12); «Search» falla por claves que nadie mencionó (F1); Ajustes con HTTPS y certificados (F6); «Moonshine tiny» y «69 MB» sin saber si es obligatorio (F13).

**Sam (accesibilidad):** bien: foco visible, 44 px, regiones vivas, Esc en vista negra. Mal: activo de la navegación por color/borde; botones deshabilitados de bajo contraste (F11); radios/checkbox nativos pequeños (F18); revelar controles por toque en vacío depende del puntero.

**Persona del producto — «Lucía, B1 en el sofá»:** intermedia, ve una serie en la tele con la pareja, móvil boca arriba en el reposabrazos, luz apagada. Mira 1 s, toca una palabra, vuelve a la tele. Banderas: el amarillo saturado del reloj y de cinco botones deslumbra a oscuras; el texto gris de ayuda en la vista negra ilumina; para guardar una palabra necesita precisión porque la línea es pequeña frente al reloj; si los controles se esconden a los 8 s mientras busca «Pause», se frustra.

**Persona del producto — «Marcos, usuario de Anki avanzado»:** quiere todo el poder (Whisper, Jellyfin, diagnóstico, exportar). Banderas: el poder existe, pero mezclado con lo básico y sin interruptor de modo avanzado (F10); sin atajos de teclado visibles en el reproductor a 1024 px; exportar/importar escondido en Guardadas.

## Observaciones menores

- «Subtitles chosen: matrix.en.srt» muestra el nombre de archivo crudo; mejor idioma + fuente.
- El campo «Jump to time» con tres cajas h/min/s es correcto pero pesado; un único campo «1:05:30» con teclado numérico sería más rápido.
- «Last lines» parece un campo de texto (píldora vacía a todo el ancho) y es un desplegable.
- Los enlaces de atribución (FrequencyWords, CC BY-SA) usan el azul por defecto del navegador, fuera de la paleta.
- «Delete all keys from this device» en rojo está bien situado y confirma; mantener.

## Preguntas provocadoras

1. Si el subtítulo es el protagonista, ¿por qué el reproductor no abre ya en vista negra y deja los ajustes como excepción?
2. ¿Puede haber un camino de «primer minuto» que no necesite ninguna clave (archivo .srt, Jellyfin, película de muestra)?
3. ¿Qué cabe en el pulgar en un único vistazo: pausa, ±0,5 s, guardar palabra? ¿Por qué no es eso toda la pantalla?
4. ¿El amarillo #ffc43d es el color correcto para un salón a oscuras, o habría que reservarlo para una sola cosa (la palabra resaltada)?
5. ¿Inicio y Ver deberían ser la misma pantalla?

Questions skipped: run unattended
