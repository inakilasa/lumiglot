# Lumiglot dentro de Jellyfin: instalar y probar

Hazlo desde un ordenador o desde el navegador del móvil, con tu usuario **administrador** de Jellyfin. No hay que escribir código.

Necesitas Jellyfin 10.11 o 12. La versión sale en **Panel de control**, arriba. La película debe tener subtítulos de texto (SRT) en inglés y en español.

## 1. Añadir el catálogo de Lumiglot
1. Abre Jellyfin en el navegador y entra en **Panel de control**, dentro del menú.
2. Toca **Complementos** y después **Repositorios** (en algunas versiones, «Administrar repositorios»).
3. Toca el botón de añadir. En el nombre pon `Lumiglot` y en la dirección pega esto:
   `https://inakilasa.github.io/lumiglot/jellyfin/manifest.json`
4. Guarda.

## 2. Instalar
1. Vuelve a **Complementos** y busca **Lumiglot**. Si no sale, mira en «Disponibles» o «Catálogo».
2. Ábrelo y toca **Instalar**. Jellyfin puede avisar de que no es un complemento oficial: es normal.
3. En **Panel de control**, toca **Reiniciar** y espera un minuto. Reiniciar corta lo que alguien esté viendo.

## 3. Elegir tu nivel
1. Entra otra vez en **Complementos › Lumiglot** y abre sus ajustes.
2. Elige tu nivel y toca **Guardar**.
3. Ahí mismo sale la **dirección para el móvil**. Es la de tu Jellyfin acabada en `/Lumiglot/`.

## 4. Usarlo
1. Pon una película en la tele con tu usuario de Jellyfin.
2. En el móvil, conectado a la misma wifi, abre la dirección del paso anterior y entra con tu usuario de Jellyfin o con un código.
3. Debe salir la frase que se está diciendo. Prueba a pausar, a saltar de frase y a mover la barra.
4. En **En la pantalla**, elige «Dos idiomas» y luego «Palabras difíciles».
5. Toca una palabra: la película espera, ves el significado y puedes guardarla. Al cerrar, sigue.

### Lo que verás en la tele
- **Jellyfin en un navegador:** las palabras difíciles salen marcadas en color sobre la película.
- **App propia de la tele** (por ejemplo, Android TV): salen como subtítulos normales, sin color. La primera vez, la película se vuelve a abrir por donde ibas.

## Si algo falla
- **El móvil no abre la dirección:** comprueba que está en la misma wifi. Si la dirección empieza por `127.0.0.1` o `localhost`, cambia esa parte por la que usas para entrar en Jellyfin desde el móvil.
- **No sale la película en el móvil:** usa el mismo usuario en la tele y en el móvil.
- **No hay «Palabras difíciles»:** solo funcionan de inglés a español y con subtítulos de texto, no de imagen.

## Dime
- Qué tele y qué app de Jellyfin usas.
- Si la frase del móvil va a la par, adelantada o atrasada, y cuánto.
- Si la tele hace caso a cada botón, y si al volver a abrirse la película sigue donde iba y con el mismo audio.

## Instalar a mano, sin el catálogo
Descomprime el zip de tu versión (acaba en 11 para Jellyfin 10.11 y en 12 para Jellyfin 12) en una carpeta llamada `Lumiglot`, dentro de la carpeta `plugins` de Jellyfin, y reinicia Jellyfin.

## Quitarlo
Si activaste los subtítulos en toda la biblioteca, desactívalos y ejecuta la tarea «Lumiglot» en **Tareas programadas**. Después desinstala el complemento.
