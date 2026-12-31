# Crítica de diseño después del rediseño (31-12-2026)

Segunda pasada con la misma pauta que [`critica-antes.md`](critica-antes.md). Es una sola evaluación
(sin una segunda independiente), sobre 136 capturas de la app en 8 combinaciones
(320, 360, 780 × 360 y 1024 px; texto al 100 % y al 200 %; español e inglés; usuario nuevo y con datos)
y 26 de estados vacíos, de carga, de error y sin conexión. Detector automático sobre `apps/pwa/src`:
0 avisos (antes, 2). No se ha probado en un iPhone real.

## Nota

| Heurística | Nota | Por qué no es más |
| --- | --- | --- |
| Estado del sistema | 3 | El estado de sincronía está siempre arriba; falta decir cuánto tarda la búsqueda |
| Lenguaje del usuario | 3 | «Modelo de voz» y «reloj» siguen siendo términos técnicos en modo avanzado |
| Control y libertad | 3 | La salida de la vista negra se aprende tocando, no se anuncia |
| Consistencia | 3 | Dispositivos vinculados aún usa recuadros donde el resto usa filas |
| Prevención de errores | 3 | La clave de TMDB se puede guardar sin probarla |
| Reconocer antes que recordar | 3 | Cinco acciones rápidas con icono y palabra |
| Flexibilidad | 3 | Dos modos; sin atajos de teclado en pantalla grande |
| Estética y economía | 3 | Una acción principal por pantalla; Ajustes sigue siendo largo |
| Recuperarse de errores | 3 | Mensajes con siguiente paso; sin botón de reintentar en la búsqueda |
| Ayuda | 3 | Explicaciones en su sitio; no hay una página de ayuda |
| **Total** | **30/40** | Bien |

Carga cognitiva: 1 fallo de 8 (el panel «Más» en modo avanzado reúne más de cuatro opciones). Antes: 6 de 8.

## Encontrado y corregido en esta pasada

- P1 · En horizontal, los paneles se abrían debajo de la barra inferior.
- P1 · La vista negra heredaba el desplazamiento y cortaba la primera línea; los toques en el borde no hacían nada.
- P1 · Con texto al 200 %, los botones de «Letra» se salían y las pestañas partían palabras.
- P1 · Al negar el micrófono, la explicación quedaba fuera de la vista.
- P1 · «Guardar palabra» quedaba por debajo de los significados y de la atribución del diccionario.
- P2 · El aviso del micrófono dejaba «Entendido, empezar» fuera de la vista.
- P2 · Los errores enseñaban códigos y direcciones a todo el mundo, y un fallo del servicio decía «Algo ha fallado».
- P2 · Selector de archivo del navegador sin traducir en la búsqueda de subtítulos.
- P2 · Importar y exportar tapaban la lista en «Guardadas».
- P2 · Aviso de «sin conexión» repetido al buscar.
- P3 · «Últimas líneas» parecía un campo de texto.
- P3 · «Quitar» y «Vaciar la lista» pesaban más que abrir la película.

## Queda para otra vez

- P2 · En un móvil de 664 px de alto útil, «Oigo esta línea ahora» pide desplazar el panel de Sincronizar.
- P3 · Dispositivos vinculados con filas en vez de recuadros.
- P3 · Atajos de teclado visibles en pantalla grande.
