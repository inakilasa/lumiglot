# Prueba M8b-T2 · Jellyfin como fuente (para el mantenedor)

> Desde el rediseño (rama `rediseno-interfaz`): esta prueba usa funciones del **modo avanzado**. Actívalo antes en **Ajustes › Interfaz › Modo avanzado**.

Qué se prueba: el móvil sigue la hora de lo que se reproduce en tu Jellyfin, sin micrófono, y lo pausa o mueve (ADR-0017).

## Antes
- Tu Jellyfin tiene que abrirse por **https con un certificado válido** (tu proxy inverso o un nombre de tu VPN con https). `http://192.168.x.y:8096` no sirve: el navegador lo bloquea.
- En Jellyfin, «Hosts CORS» debe seguir en `*` (es lo normal) y Quick Connect activado (Panel de control > General).
- Usa la versión publicada de la PWA (https) o la de la PR.

## Pasos
1. En el iPhone: Lumiglot > Ajustes > Jellyfin. Lee el aviso de https. Escribe primero una dirección http: debe decir que tiene que empezar por https://.
2. Escribe la dirección https de tu servidor > «Comprobar». Debe salir el nombre de tu servidor y «¿Es este tu servidor?» > «Sí, conectar».
3. Sale un código de 6 cifras. En otro dispositivo con Jellyfin abierto con tu usuario: Ajustes > Quick Connect > escribe el código. El móvil debe pasar a «Conectado a …».
4. Pon una película en la tele con Jellyfin (anota qué app: web, Android TV, etc.).
5. En el móvil: Ver > «Ver qué se reproduce». Debe salir la película con el nombre de la tele. Si hay varias, elige. Pulsa «Seguir: …».
6. Debe buscar los subtítulos sola (si tienes la clave de TMDB). Pulsa «Empezar a ver».
7. Comprueba que los subtítulos van con la tele (anota cuánto se adelantan o retrasan, a ojo). Pausa la tele con su mando: el móvil debe pausar en unos 2 s. Salta en la tele: el móvil debe saltar.
   Mientras sigue a Jellyfin no sale «Escuchar la película»: vuelve al pulsar «Dejar de seguir».
8. Pulsa «Pausa» en el móvil: la tele debe pausar. Si tu tele no hace caso, a la segunda debe decir «Tu tele no acepta esta orden».
9. Si tienes el iPad vinculado como pantalla, debe seguir también.
10. Ajustes > Jellyfin > «Desconectar». En Jellyfin, Panel de control > Dispositivos: «Lumiglot» ya no debe estar.

## Qué anotar
- Qué app de Jellyfin usa la tele y si acepta órdenes.
- Desfase aproximado de los subtítulos y si salta al pausar/saltar.
- Cualquier mensaje raro, y si en Safari del iPhone falla algo que en Chrome no.
