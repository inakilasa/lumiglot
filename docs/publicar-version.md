# Publicar una versión (para el mantenedor)

Una versión sale al **fusionar un PR**. Nada se publica por sorpresa: el flujo `release.yml`
no toca npm ni las tiendas de extensiones; solo escribe el CHANGELOG, pone la etiqueta,
crea la «release» de GitHub y le adjunta los zips de la extensión.

> **La v0.1 espera a las pruebas en dispositivos reales (M3-T8, M5-T7).** No actives nada
> de esto antes, o no fusiones el PR de versión hasta que esas pruebas estén hechas.

## Activarlo (una sola vez)

1. GitHub → *Settings* → *Actions* → *General* → *Workflow permissions*: marca
   **«Allow GitHub Actions to create and approve pull requests»** (los permisos por defecto
   siguen en *read*; el flujo pide los suyos por trabajo).
2. *Settings* → *Secrets and variables* → *Actions* → pestaña **Variables** → *New repository
   variable*: nombre `RELEASE_PLEASE_ENABLED`, valor `true`.

Sin esa variable el flujo se salta y `main` no se pone rojo. Para apagarlo: borra la variable.

## Cómo es el PR de versión

- Se llama **`chore: release 0.1.0`**, rama `release-please--branches--main`.
- Cambia solo: `CHANGELOG.md`, `package.json`, `apps/extension/package.json` (de ahí sale la
  versión del manifiesto de la extensión) y `.release-please-manifest.json`.
- Aparece (o se actualiza solo) cuando entra en `main` un commit `feat:` o `fix:`.
  Los `docs:`, `chore:`, `ci:`… no lo disparan.
- **La primera versión sale como 0.1.0 si el primer commit publicable es un `feat:`**; si fuera un `fix:` saldría 0.0.1: en ese caso añade `Release-As: 0.1.0` al final del cuerpo de un commit (o edita las versiones a mano en el PR).
- Reglas de versión mientras sea 0.x: `feat` → sube el **minor** (0.1 → 0.2), `fix` → patch,
  cambio incompatible (`feat!`) → también minor. El 1.0 lo decides tú (`Release-As: 1.0.0`
  en el cuerpo de un commit).
- El CHANGELOG empieza en el commit `994679b` (`bootstrap-sha`): no vuelca los ~130 PR
  anteriores. **Antes de fusionar la 0.1.0, edita `CHANGELOG.md` en el PR** (lo crea release-please en ese PR; hoy no existe) y añade arriba
  un resumen a mano de 5-8 líneas (qué es Lumiglot, qué hace la PWA y la extensión).

## Los checks del PR (el único truco)

Un PR abierto con el `GITHUB_TOKEN` de Actions **no arranca** los checks obligatorios
(`verify`, `e2e`, CodeQL): GitHub lo impide a propósito. Sin tocar la protección de la rama
ni crear tokens personales: **cierra y vuelve a abrir el PR** (botones *Close* y *Reopen*,
lo haces tú, una persona) y los checks arrancan. Hazlo **después del último cambio** del
PR: cada vez que entra algo nuevo en `main`, el bot actualiza la rama y hay que repetirlo.

## Qué pasa al fusionar

1. Se crea la etiqueta `v0.1.0` y la release de GitHub con las notas del CHANGELOG.
2. Se construyen, desde esa etiqueta, `lumiglot-extension-0.1.0-chrome.zip`,
   `…-firefox.zip` y `…-sources.zip` (para la revisión de Firefox).
3. Se adjuntan a la release junto con `SHA256SUMS` (compruébalo con `sha256sum -c SHA256SUMS`).

Subir los zips a Chrome Web Store o AMO sigue siendo manual y tuyo (M8-T7).

## Deshacerlo

- **Antes de fusionar**: cierra el PR; no pasa nada. Para parar el flujo, borra la variable.
- **Después**: borra la release y la etiqueta (`gh release delete v0.1.0 --cleanup-tag`) y
  revierte el commit de versión en `main` con un PR. Si ya hay un PR de versión fusionado
  que quieres ignorar, pon `last-release-sha` en `release-please-config.json` (ver la
  documentación de release-please) y quítalo después.

## Para el equipo

- Acción fijada por SHA (googleapis/release-please-action v5.0.4, Apache-2.0).
- Las bibliotecas (`@lumiglot/*`) van aparte y a mano, siguen privadas hasta que las publiques (`docs/publicar-npm.md`).
- Sin secretos: solo `GITHUB_TOKEN`. El nombre de la etiqueta se pasa por variable de
  entorno, nunca dentro de un `run:`.
