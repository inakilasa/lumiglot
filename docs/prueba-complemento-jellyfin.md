# Lumiglot dentro de Jellyfin: instalar y probar

Necesitas Jellyfin 10.11 o 12 y una película con subtítulos de texto (SRT) en inglés y en español.

## Instalar
1. En Jellyfin, como administrador: **Panel de control › Complementos › Repositorios** (en algunas versiones, «Administrar repositorios») y añade:
   `https://inakilasa.github.io/lumiglot/jellyfin/manifest.json`
2. En el catálogo, busca **Lumiglot**, instálalo y reinicia Jellyfin.
3. Abre **Complementos › Lumiglot**, elige tu nivel y guarda. Ahí verás la dirección para el móvil.

A mano, si no quieres usar el catálogo: descomprime el zip en una carpeta `Lumiglot` dentro de la carpeta `plugins` de Jellyfin y reinicia.

## Probar con la tele
1. Pon una película en la tele con tu usuario de Jellyfin.
2. En el móvil, en la misma wifi, abre la dirección. Entra en Jellyfin desde ese navegador o usa un código.
3. Debe salir la frase que se está diciendo. Prueba a pausar, a saltar a la frase anterior y siguiente y a mover la barra.
4. En **En la pantalla**, elige «Dos idiomas» y luego «Palabras difíciles». En las teles con app propia, la película se vuelve a abrir la primera vez por donde ibas.
5. Toca una palabra: la película espera, ves el significado y puedes guardarla. Al cerrar, sigue.

## Dime
- Qué tele y qué app de Jellyfin usas.
- Si la frase del móvil va a la par, adelantada o atrasada, y cuánto.
- Si la tele hace caso a cada botón, y si al volver a abrirse la película sigue donde iba y con el mismo audio.

## Quitarlo
Si activaste los subtítulos en toda la biblioteca, desactívalos y ejecuta la tarea «Lumiglot» en **Tareas programadas**. Después desinstala el complemento.
