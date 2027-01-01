# Lumiglot dentro de Jellyfin: instalar y probar

Hazlo desde un ordenador o desde el navegador del móvil, con tu usuario **administrador** de Jellyfin. No hay que escribir código.

Necesitas Jellyfin 10.11 o 12. La versión sale en **Panel de control**, arriba. La película puede tener subtítulos o no: los eliges o los buscas desde el móvil.

## Si ya lo tenías instalado: actualizar
1. En **Panel de control › Complementos**, abre **Lumiglot** e instala la versión que empieza por **0.6.1**.
2. Reinicia Jellyfin y vuelve a abrir la página del móvil.
3. En cada película que ya tenía subtítulos de Lumiglot, toca **«Actualizar la tele»** una vez para que salgan con los cambios nuevos.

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
4. En **En la pantalla**, prueba «Original», «Palabras difíciles» y «Dos idiomas».
5. Toca una palabra: la película espera, ves el significado y puedes guardarla. Al cerrar, sigue.

## 5. Elegir los subtítulos de la película
Con la película puesta, toca **Subtítulos**, abajo en el móvil. Hay dos huecos: **Para estudiar** y **Traducción**. En cada uno toca **Elegir** o **Cambiar** y usa lo que prefieras:
- **De la película:** salen todos los que tiene, también los que no dicen su idioma. «Ver unas frases» te ayuda a reconocerlos.
- **Buscar en internet:** la primera vez pide tu clave de OpenSubtitles, la misma que usas en la app. Tu usuario y contraseña son opcionales y dan más descargas al día.
- **Desde este móvil:** un archivo .srt o .vtt.

La elección se queda guardada para esa película y vale para toda la casa. Hace falta un usuario administrador o con permiso para gestionar subtítulos.

**Si van a destiempo**, en esa misma pestaña adelántalos o atrásalos medio segundo, o toca «Ajustar de oído» y pulsa la frase justo cuando la oigas.

**Si sale «Actualizar la tele»**, tócalo: la película se vuelve a abrir por donde ibas, ya con los cambios.

### Lo que verás en la tele
- **Jellyfin en un navegador:** las palabras difíciles salen marcadas en color sobre la película.
- **App propia de la tele** (Fire TV, Android TV y otras): la palabra difícil sale en MAYÚSCULAS dentro de la frase y su traducción en una línea aparte, debajo. La primera vez, la película se vuelve a abrir por donde ibas.
- **Cuánto se queda la traducción:** hasta 10 segundos, aunque cambie la frase o haya silencio. Hay dos a la vez como mucho; si llega una tercera, se quita la más antigua.

- **Dos idiomas:** la frase original arriba, una línea en blanco y la traducción debajo, con un guion. La traducción se queda unos 4 segundos más. Si el diálogo sigue, ves la anterior y la actual; al llegar una tercera se quita la más antigua.
- **El modo que eliges en el móvil** se pone solo en la tele, también en la siguiente película. Puede tardar unos segundos. Si luego cambias los subtítulos con el mando de la tele, se respeta. También funciona con la app de Lumiglot cuando sigue a Jellyfin, si la tele ya tiene puestos unos subtítulos de Lumiglot.

### Si quieres color en la app de la tele
En **Panel de control › Complementos › Lumiglot**, marca «Color y palabras a un lado en las apps de la tele» y guarda. Después, en el móvil, toca «Actualizar la tele». Si la app no sabe dibujar el color, el servidor lo pinta sobre la imagen y trabaja bastante más. Si va a tirones, desmárcalo.
En Fire TV y Android TV, la app 0.20 o posterior puede dibujarlo ella misma: está en sus ajustes avanzados de reproducción, como opción experimental para subtítulos ASS.

## Si algo falla
- **El móvil no abre la dirección:** comprueba que está en la misma wifi. Si la dirección empieza por `127.0.0.1` o `localhost`, cambia esa parte por la que usas para entrar en Jellyfin desde el móvil.
- **No sale la película en el móvil:** usa el mismo usuario en la tele y en el móvil.
- **No deja elegir subtítulos:** tu usuario no tiene permiso para gestionarlos. Entra con el administrador.
- **OpenSubtitles no acepta la clave o has llegado al límite:** revisa la clave, o entra también con tu usuario.
- **No hay «Palabras difíciles»:** solo funcionan de inglés, francés o italiano a español, y de español a inglés, y con subtítulos de texto, no de imagen.

## Dime
- Qué tele y qué app de Jellyfin usas.
- Si la frase del móvil va a la par, adelantada o atrasada, y cuánto.
- Si la tele hace caso a cada botón, y si al volver a abrirse la película sigue donde iba y con el mismo audio.

## Instalar a mano, sin el catálogo
Descomprime el zip de tu versión (acaba en 11 para Jellyfin 10.11 y en 12 para Jellyfin 12) en una carpeta llamada `Lumiglot`, dentro de la carpeta `plugins` de Jellyfin, y reinicia Jellyfin.

## Quitarlo
Si activaste los subtítulos en toda la biblioteca, desactívalos y ejecuta la tarea «Lumiglot» en **Tareas programadas**. Después desinstala el complemento.
