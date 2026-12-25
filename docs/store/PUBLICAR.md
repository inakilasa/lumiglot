# Lista para publicar (M8-T7) — para Iñaki

Nada de esto está hecho: no se ha creado ninguna cuenta, no se ha subido nada, no se ha publicado nada.
Fecha de lo leído en las tiendas: 25-12-2026; vuelve a mirar las cifras en los paneles antes de pagar.

## 0. Antes de nada, decide
- [ ] **Servicios rechazados** (ADR-0015): Prime Video, Disney+, Max/HBO Max y Filmin quedan rechazados por defecto
  (los tres últimos ni se pudieron leer; Prime se leyó a medias). Si quieres abrir alguno, lee sus condiciones tú en el
  navegador y pide un ADR nuevo. Con Netflix igual (ADR-0012).
- [ ] **Antes de subir, prueba de verdad** (pendientes HUMAN del PROGRESS): YouTube real, Jellyfin real, escucha de pestaña,
  marcos (M8-T2c), móvil vinculado (M8-T5a). La ficha no promete webs concretas, pero conviene saber qué falla.

## 1. Cuentas y tarifas
- [ ] **Chrome Web Store**: cuenta de desarrollador con tu correo (luego no se puede cambiar) y pago único de registro
  (la página oficial no daba la cifra: míralo en el panel; suele ser unos 5 USD). Aceptar el acuerdo de desarrollador.
  La tienda tiene una página sobre verificación en dos pasos (no la leí): mírala. Un editor nuevo puede publicar como máximo dos extensiones.
  https://developer.chrome.com/docs/webstore/register
- [ ] **Firefox AMO**: cuenta de Mozilla en https://addons.mozilla.org/developers/ . Las páginas leídas no hablan de tarifas
  (que se sepa, es gratis; compruébalo en el alta).

## 2. Cosas que hay que cambiar en el código antes de subir
- [ ] **Firefox: id de gecko.** `apps/extension/wxt.config.ts` tiene `lumiglot@lumiglot.invalid`. Cámbialo por un id tuyo
  y definitivo (formato `nombre@dominio` que controles, o un GUID `{...}`); es permanente una vez firmado y AMO comprueba
  que sea único. No pude confirmar en la documentación si AMO acepta `.invalid`: no te la juegues. En MV3 el id es obligatorio.
- [ ] **Chrome: id y clave.** El manifiesto lleva `key` (id de desarrollo `jnnnefjhadaeellfmpclbhnncjoeepgb`). Pasos del
  ADR-0009 (adenda M8-T5a): sube el paquete **sin publicar**, copia del panel la clave pública («View public key» en la
  pestaña Package) a `EXTENSION_PUBLIC_KEY` y el id a `EXTENSION_ID` en `apps/extension/src/link/extension-key.ts`.
  La documentación leída no dice si la tienda quita o conserva `key` en el paquete subido: si el panel protesta, sube sin `key`.
- [ ] **Relé: origen de la extensión.** Añade `chrome-extension://<id de la tienda>` a `LINK_EXTENSION_ORIGINS` en
  `apps/relay/src/config.ts` y **despliega el relé** (tú; yo no lo he desplegado). Sin esto, vincular el móvil falla con
  la extensión de la tienda. Conserva o quita el id de desarrollo, como prefieras. Ajusta el test del relé si hace falta.
- [ ] Sube `version` en `wxt.config.ts` si repites subida (la tienda no acepta la misma versión dos veces).

## 3. Paquetes
- [ ] Chrome: `pnpm --filter @lumiglot/extension build` y zip de `apps/extension/.output/chrome-mv3` (o `wxt zip`).
  Ojo: el build sin `LUMIGLOT_*` es el de producción; no subas `.output-test` ni `.output-e2e`.
- [ ] Firefox: `pnpm --filter @lumiglot/extension build:firefox` y zip de `.output/firefox-mv3`.
  **AMO pide el código fuente** cuando hay código generado o minificado (nuestro caso): zip del repo con lockfile, un
  README con sistema, versiones de Node/pnpm y los comandos exactos; las herramientas deben ser de código abierto.
  https://extensionworkshop.com/documentation/publish/source-code-submission/
  El Firefox no incluye escucha de pestaña ni vinculación: usa la «Versión Firefox» de la descripción.

## 4. Qué subir y dónde pegar cada cosa
| Dónde | Qué | Fuente |
|---|---|---|
| CWS · Ficha | nombre, resumen (112 car., límite 132), descripción, categoría, idioma | `listing-es.md` (principal) y `listing-en.md` (traducción) |
| CWS · Ficha | icono 128 px; 3 capturas 1280×800 por idioma (hasta 5) | `images/` |
| CWS · Privacidad | propósito único; justificación de cada permiso; sin código remoto; tipos de datos; URL de política | `listing-*.md` y `privacy-*.md` |
| AMO · Ficha | nombre, resumen (≤250), descripción (versión Firefox), 1–2 categorías, capturas, icono 32/64, política | `listing-*.md`, `images/` |
| AMO · notas al revisor | justificación de permisos + cómo compilar (README del código fuente) | `listing-es.md` |

- [ ] **URL pública de la política de privacidad** (ambas tiendas la piden en el panel). Opción sin coste: la URL de GitHub
  del archivo `docs/store/privacy-es.md` / `privacy-en.md` en la rama principal, o publicarlos en GitHub Pages.
- [ ] Tipos de datos en el panel de Chrome: lee la nota de `listing-*.md` («Contenido web»); decide si vincular el móvil cifrado
  cuenta como recogida. Certifica Uso Limitado.
- [ ] Capturas: si quieres otras, no uses fotogramas de servicios reales.
- [ ] Revisión: la petición de acceso amplio (`https://*/*` opcional) puede alargar la revisión de Chrome; está explicado en la justificación.

## 5. Después de publicar
- [ ] Anota el id definitivo de Chrome en el ADR-0009 y el estado en el README de la extensión.
- [ ] Vigila que los textos sigan siendo verdad cuando cambie el código (la ficha no nombra servicios ni promete webs).
