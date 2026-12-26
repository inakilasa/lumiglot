# Publicar las bibliotecas en npm (opcional, para el mantenedor)

**Es opcional: la app no lo necesita.** La PWA y la extensión usan el código fuente de
`packages/`; nada de aquí cambia lo que ven los usuarios. Publicar sirve para que otras
personas usen `@lumiglot/subtitles` (leer/escribir SRT y WebVTT, alinear pistas) y
`@lumiglot/sync` (dónde está una grabación dentro de unos subtítulos) con `npm install`.

> **Publicar es público y casi permanente.** El nombre y cada versión quedan en npm para
> siempre. Solo se puede borrar una versión en las primeras 72 horas y si nadie depende de
> ella; después solo se puede *deprecar* (ver «Deshacerlo»). Si dudas, no lo hagas.

> Hoy los paquetes están con `"private": true`: `npm install @lumiglot/...` **no funciona** hasta que sigas
> los pasos de abajo.

## Qué se publica (y qué no)

- `@lumiglot/subtitles`: todo menos `pairNativeTrack` (devuelve la forma de guardado de la
  app, que no es un contrato público).
- `@lumiglot/sync`: solo lo estable y puro: `alignEnvelope`, `envelopeCandidates`,
  `cueActivity`, `SpeechDetector`/`detectSpeech`, `smoothActivity`, `StreamResampler`.
  **No** el motor en vivo (micro, modelos de voz, diagnóstico) ni `./testing`.
- Los dos paquetes **no dependen de nada** (ni de `zod`). `@lumiglot/core` no se publica: de
  él solo se usa el tipo `Cue` (4 campos), que se copia dentro de cada paquete al construir
  (`scripts/build-package.mjs`).
- La lista exacta está en `packages/*/src/public.ts`; un test impide que salga algo que no
  exporte también `index.ts`.

## Comprobar sin publicar (cuando quieras)

`pnpm check:packages` (unos 5 s; también corre en CI). Construye `dist/`, empaqueta con
`pnpm pack` fuera del repo, revisa la lista de archivos (sin tests, mapas, rutas privadas ni
secretos), instala los `.tgz` en un proyecto vacío, ejecuta el ejemplo del README con Node
y lo comprueba con TypeScript estricto. No toca la red ni npm.

## Una sola vez: cuenta y nombres

1. Cuenta en [npmjs.com](https://www.npmjs.com/) con **2FA activada** (app de autenticación).
2. Crea la organización/ámbito **`lumiglot`** (*Add Organization*, plan gratuito para
   paquetes públicos). Sin ámbito propio no puedes publicar `@lumiglot/...`. Si el nombre
   está cogido, hay que renombrar los paquetes antes (`name` en cada `package.json`, y sus
   imports en el repo): dímelo y lo preparo.
3. **Primera publicación a mano.** npm solo deja configurar la «publicación de confianza»
   en un paquete que **ya existe**, así que la primera versión se sube desde tu terminal
   (esta primera no lleva *provenance*):
   1. En un PR, pon `"private": false` en `packages/subtitles/package.json` y en
      `packages/sync/package.json` y fusiónalo. (`"private": true` es el seguro: mientras
      esté, ni el flujo ni `pnpm publish` publican nada.)
   2. En local, con `main` al día: `npm login`, y después
      `pnpm --recursive --filter "@lumiglot/subtitles" --filter "@lumiglot/sync" publish --access public --no-git-checks`.
      Pide el código de 2FA. Añade `--dry-run` antes para ensayar.
4. **Publicación de confianza** (sin tokens): en npmjs.com, cada paquete → *Settings* →
   *Trusted publishing* → GitHub Actions: usuario `inakilasa`, repositorio `lumiglot`,
   archivo de flujo **`publish-npm.yml`**, entorno **`npm-publish`**. Después, en el mismo
   sitio, marca **«Require two-factor authentication and disallow tokens»**. Pasados 2 días
   sin una publicación válida, npm caduca esa configuración.
5. En GitHub: *Settings* → *Environments* → *New environment* `npm-publish` y añade a ti como
   **Required reviewer** (así cada publicación te pide un «Approve») y en *Deployment branches*
   deja solo `main`. **Hazlo antes** de poner `"private": false` o la variable: si el entorno no
   existe, GitHub lo crea sin revisores. Después *Settings* →
   *Secrets and variables* → *Actions* → *Variables*: `NPM_PUBLISH_ENABLED` = `true`.

## Las siguientes versiones (unos clics)

1. Sube a mano `version` en el `package.json` de la biblioteca que cambió (ver «Versiones») y
   fusiona ese PR.
2. GitHub → *Actions* → **Publish to npm** → *Run workflow* en `main`, dejando
   **«Dry run» marcado**: construye, empaqueta, prueba y ensaya `pnpm publish --dry-run`.
3. Si va bien: vuelve a lanzarlo **quitando la marca de «Dry run»**. Espera tu *Approve* del
   entorno `npm-publish`, publica con *provenance* (el paquete muestra «Built and signed on
   GitHub Actions» y enlaza al commit) y no usa ningún token.

El flujo se salta solo si falta `NPM_PUBLISH_ENABLED`, si no estás en `main` o si algún paquete
sigue con `"private": true`. Para apagarlo: borra la variable.

## Versiones

Las bibliotecas **no** entran en release-please (que solo versiona la app y la extensión,
`docs/publicar-version.md`): van por separado, a mano, con
[semver](https://semver.org/lang/es/). Hoy `0.1.0`. En `0.x`, un cambio incompatible sube el
*minor* y todo lo demás el *patch*. `pnpm publish` no repite una versión ya publicada.
Cambiar `public.ts` de forma incompatible = subir versión.

## Deshacerlo

- **Antes de la primera publicación:** no hay nada que deshacer; no actives la variable.
- **Hasta 72 h después de publicar** y si nadie depende de ella:
  `npm unpublish @lumiglot/sync@0.1.0` (pide 2FA). El número de versión no se puede reutilizar.
- **Más tarde:** `npm deprecate @lumiglot/sync@0.1.0 "Motivo y qué usar en su lugar"`. La versión
  sigue descargable pero avisa. Para todo el paquete: `npm deprecate @lumiglot/sync "…"`.
  Saca una versión corregida con número nuevo.
- Para frenar publicaciones futuras: borra la variable `NPM_PUBLISH_ENABLED` y/o pon otra vez
  `"private": true`.

## Para el equipo

- Construcción sin dependencias nuevas: `scripts/build-package.mjs` copia a una carpeta
  temporal lo alcanzable desde `src/public.ts`, apunta el import de tipos de `@lumiglot/core`
  a una copia de `cue.ts`, añade `.js` a los imports relativos y compila con el TypeScript del
  repo. `dist/` no entra en git. `pnpm pack` y `pnpm publish` lo construyen solos (`prepack`).
- `publishConfig.exports` sustituye a `exports` solo al empaquetar: dentro del repo las apps
  siguen usando el `.ts`.
- Documentación consultada: [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
  (requiere npm ≥ 11.5.1 y Node ≥ 22.14, runner de GitHub),
  [provenance](https://docs.npmjs.com/generating-provenance-statements/),
  [política de unpublish](https://docs.npmjs.com/policies/unpublish/) y
  [pnpm publish](https://pnpm.io/cli/publish). **No he podido confirmar de forma oficial** que
  npm no permita configurar la publicación de confianza antes de que exista el paquete; las
  guías de la comunidad y la propia documentación (se configura desde la página del paquete)
  indican que no, por eso la primera vez es manual.
- La publicación con *provenance* por OIDC necesita npm ≥ 11.5.1; pnpm 12 lo hace él mismo, pero la
  primera ejecución real del flujo hay que mirarla (si falla, mira el log y la configuración del
  *trusted publisher*: nombre exacto del archivo y del entorno).
- Nada de esto se ha ejecutado contra npm: ni login, ni nombres reservados, ni publicación.
