# Prueba M8-T5a · La pestaña del navegador manda y el móvil la sigue

> Desde el rediseño (rama `rediseno-interfaz`): esta prueba usa funciones del **modo avanzado**. Actívalo antes en **Ajustes › Interfaz › Modo avanzado**.

Qué se prueba: ves la película en el PC con la extensión de Chrome; el móvil (la app Lumiglot)
sigue el tiempo exacto, muestra los subtítulos, pausa, reanuda y salta, y guarda en el móvil las
palabras que tocas. Sin vincular, el móvil sigue funcionando solo como siempre.

**Antes de nada:** hay que desplegar el relé con el origen nuevo de la extensión (lo hace la sesión
coordinadora tras el merge). Hasta entonces la página «Vincular tu móvil» dirá «No se puede conectar
con el servidor de enlace… puede que el servidor aún no la admita».

## Pasos
1. Compila la extensión (`pnpm --filter @lumiglot/extension build`) y cárgala en Chrome
   (`chrome://extensions` → Modo desarrollador → Cargar descomprimida → `apps/extension/.output/chrome-mv3`).
   Comprueba que el ID es `jnnnefjhadaeellfmpclbhnncjoeepgb`.
2. Abre una página con vídeo que ya uses con Lumiglot (YouTube o tu Jellyfin) y activa el cuadro de
   subtítulos desde el botón de Lumiglot.
3. En el mismo menú, en «Tu móvil», pulsa «Vincular mi móvil…». Se abre la página «Vincular tu móvil».
4. En el móvil: Lumiglot → Ajustes → Dispositivos vinculados → «Escanear un QR» y escanea el código.
   Alternativa: «Mostrar un código corto» en el PC, «Escribir un código» en el móvil y comprueba que
   las seis cifras coinciden en los dos antes de decir que sí.
5. Vuelve a la pestaña de la película, abre el menú de Lumiglot y pulsa
   «Compartir esta pestaña con mi móvil». El botón de la extensión muestra «⇄» en esa pestaña.
6. En el móvil, pulsa «Usar este dispositivo como pantalla de subtítulos».
   - Los subtítulos y el reloj siguen a la película (como mucho un segundo de diferencia a simple vista).
   - «Pausar», «Reproducir», «Atrás 10 s» y «Adelante 10 s» mueven el vídeo del PC.
   - Toca una palabra y «Guardar palabra»: aparece luego en **Mis palabras › Guardadas** del móvil.
7. En el PC, cambia el desfase de tu archivo de subtítulos (±0,5 s) o carga otro archivo: el móvil
   recibe los subtítulos nuevos en unos segundos.
8. Cambia en esa pestaña a otra web: se deja de compartir (no se envía nada de la otra web).
9. Cierra la pestaña: el móvil dice que la pestaña ha dejado de enviar la película y sigue solo.
10. Deja la pestaña compartida y el PC quieto 5–10 minutos (pestaña en segundo plano): el móvil debe
    seguir enlazado. Si deja de seguirla, apúntalo (es lo que no se ha podido probar automáticamente).
11. En «Vincular tu móvil», «Desvincular este navegador» → «Sí, desvincular»: deja de compartir y se
    borra el enlace.

Qué contarme: si el tiempo se desvía, si algún botón del móvil no hace nada (y en qué web), y qué
pasó en el paso 10.
