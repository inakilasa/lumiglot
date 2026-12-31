# Prueba M8b-T1: archivo de subtítulos para la tele

> Desde el rediseño (rama `rediseno-interfaz`): esta prueba usa funciones del **modo avanzado**. Actívalo antes en **Ajustes › Interfaz › Modo avanzado**.

Qué se prueba: que la tele (o Jellyfin, Kodi, VLC) muestre un `.srt` hecho por Lumiglot, sin segunda pantalla.

## Antes
- Necesitas una película en un pendrive o en tu carpeta de Jellyfin/Kodi, y un `.srt` **tuyo** (subido desde el móvil: de momento solo se permite con archivos que subes tú; ver ADR-0016).
- Opcional: sube también unos subtítulos en español para probar «Original + mi idioma».

## Pasos
1. En Lumiglot, sube tus subtítulos en la pantalla Ver. Abre «Archivo de subtítulos para la tele».
2. Elige el tipo, pulsa «Ver vista previa» y mira las primeras líneas. Pulsa «Guardar archivo».
3. **iPhone**: debería salir la hoja de compartir (guardar en Archivos, o AirDrop al ordenador). Si no sale nada o solo ves «Descarga iniciada», dímelo: es lo que no se ha podido probar.
4. Pasa el archivo a la carpeta de la película y cambia el nombre para que empiece igual: `Pelicula.mkv` → `Pelicula.en.srt`.
5. En la tele, abre el menú de subtítulos y elige la pista. Si no sale, refresca la biblioteca de Jellyfin/Kodi.

## Qué mirar y contármelo
- ¿Salen bien las tildes y la ñ? (Si salen símbolos raros, el archivo necesita BOM: avísame.)
- ¿Se leen las líneas (máx. 42 letras, 3 líneas) y duran lo bastante?
- ¿Va desfasado respecto a la película? Prueba el campo «Mover el archivo en el tiempo» (positivo = más tarde). No es el minuto por el que vas.
- ¿Los tres tipos funcionan: dual, original + palabras difíciles, solo palabras difíciles?
- Jellyfin, Kodi, VLC y la tele: ¿cuáles lo cogen?
