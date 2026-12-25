# Extensión Lumiglot — Política de privacidad

Última actualización: 25-12-2026 · Se aplica a la extensión Lumiglot para Chrome y Firefox.

**Resumen: Lumiglot no tiene cuentas, ni analíticas, ni seguimiento. Nada sale de tu dispositivo salvo que vincules tu
propio móvil, y entonces solo viaja cifrado.**

## Qué trata la extensión y dónde se queda
- **Tus ajustes y palabras guardadas** (almacenamiento del navegador). Nunca salen del dispositivo. Puedes exportar tus
  palabras guardadas a un archivo o borrarlas todas desde la página de opciones.
- **La clave compartida con tu móvil** (solo si vinculas uno) se guarda en la base de datos propia de la extensión hasta que desvincules.
- **El texto de subtítulos leído de la página en la que activaste Lumiglot.** Se muestra en el cuadro y se usa para
  buscar palabras, en memoria mientras la página está abierta. No se envía a ningún sitio. Una palabra que guardas
  conserva su frase de ejemplo y el título de la película tal como aparece en la página, en tu dispositivo.
- **Tu propio archivo de subtítulos** se lee en tu dispositivo y se guarda en el almacenamiento de sesión del navegador
  solo para esa pestaña; solo vuelve a estar disponible en esa misma página y se borra al pulsar «Quitar mi archivo», al cerrar la pestaña o al cerrar el navegador.
- **Audio de la pestaña (Chrome, opcional).** Solo tras pulsar «Encontrar el desfase escuchando», el audio de esa
  pestaña se analiza en tu dispositivo para distinguir voz de silencio y ajustar así el tiempo de tu archivo. No se
  graba, ni se guarda, ni se envía. Se detiene solo a los pocos minutos y al cerrar la pestaña.
- **El diccionario** viene dentro de la extensión; buscar una palabra no necesita red.

## Qué se envía, y cuándo
Nada, salvo si **vinculas tu móvil** (solo Chrome, opcional). Entonces, mientras se comparte una pestaña: las líneas de
subtítulos de esa pestaña (y el campo del título de la película), la posición y el estado de reproducción y las
órdenes que envía tu móvil (reproducir, pausar, saltar) viajan entre tu navegador y tu móvil por el relé del proyecto,
un Cloudflare Worker. Van **cifradas de extremo a extremo** (AES-256-GCM) con una clave hecha solo de secretos que
tienen tus dos dispositivos; el relé reenvía los bytes cifrados, no puede leerlos y no guarda nada. Como cualquier
servidor, puede ver la dirección de red de la conexión, un identificador de sala derivado sin vuelta atrás y el tamaño y
el momento de los mensajes. Se deja de compartir al parar o desvincular. Detalles: `docs/SECURITY-MODEL.md` en el
repositorio del proyecto.

## Lo que no hacemos
Sin telemetría, sin analíticas, sin publicidad, sin código de terceros, sin venta ni cesión de datos, sin usar datos
para crédito o publicidad, sin código remoto. El uso de datos cumple los requisitos de Uso Limitado de la Chrome Web
Store. Lumiglot nunca toca la protección anticopia (DRM) y nunca descarga vídeo ni subtítulos de una web.

## Permisos
Explicados uno a uno en `docs/store/listing-es.md` y `docs/adr/0015`. El acceso a una web es opcional, se pide una web
cada vez al activar Lumiglot en ella y se devuelve al desactivarlo.

## Menores, cambios, contacto
La extensión no recoge nada de nadie, menores incluidos. Si cambia esta política, cambia la fecha de arriba y el texto
nuevo se publica en el repositorio. Dudas: abre una incidencia en https://github.com/inakilasa/lumiglot/issues
(problemas de seguridad: en privado, ver `SECURITY.md`). Lumiglot es de código abierto (MIT): puedes leer lo que hace.
