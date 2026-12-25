# ADR-0015 · Other streaming services (refused by default) and the permissions review

Status: accepted by the agent as the safe default (M8-T6); **the maintainer decides** whether any service
leaves the list (see PROGRESS "Blockers") · Date: 2026-12-25

This is a reading of public terms by a coding agent, not legal advice. It follows ADR-0012 (Netflix).

## Context
ADR-0012 refused netflix.com because its terms forbid inserting code and manipulating or obscuring the
service's interface, and because the extension adds a layer over the player and hides the player's own
subtitle text. M8-T6 asks the same question for Prime Video, Disney+, Max (HBO Max) and Filmin, for Spain
where a Spanish version exists. Rule: terms that clearly forbid → refuse; truly ambiguous or **not readable**
→ refuse by default and let the maintainer decide.

## What could be read (2026-12-25, by automated page reading; some pages are rendered by script)
**Prime Video** — read: "Amazon Prime Video Terms of Use - Global" (English), https://www.primevideo.com/help?nodeId=202095490,
"Last Updated: August 26, 2026", and the "Usage Rules", https://www.primevideo.com/usage/en (no date). Quotes:
- 4(k): "You may not (i) transfer, copy or display the Digital Content, except as permitted in this Agreement;" (the list goes on with (ii)–(v); this is the item that matters here)
- 4(k)(iv): "attempt to disable, bypass, modify, defeat, or otherwise circumvent any digital rights management"
- 5(a): "Terms contained in the Conditions of Use of your Video Marketplace (noted here) apply to your use of Software."
- 6(a): "if you violate any of the terms of this Agreement, your rights under this Agreement will automatically terminate"
No clause on browser extensions, inserting code, scraping or accessibility was found in these two pages. NOT read: the
Conditions of Use they incorporate (https://www.primevideo.com/legal/en), the Spanish amazon.es texts. Because the
terms incorporate a document nobody read, and "display the Digital Content, except as permitted" is open to the same
reading as ADR-0012's 1.8(ii), the reading is incomplete. **Decision: refuse (default).**

**Disney+** — NOT read. The Disney+ pages (https://www.disneyplus.com/es-es/legal/subscriber-agreement and three
more) returned only a footer, no agreement text. The general Disney terms for Spain (https://disneytermsofuse.com/spanish-spain/,
"Fecha de entrada en vigor: 15 de Julio", from 2009; not the Disney+ agreement) say: "no haga ninguna modificación del Sitio
o del Contenido" and "ningún Contenido de ningún Sitio podrá usarse si no es como parte del Sitio". The Latin-American
Disney text (https://disneytermsofuse.com/spanish/, "Ultima actualización: mayo 2024", not for Spain) adds "Usted no deberá
eludir o desactivar ninguno de los sistemas o dispositivos electrónicos de protección de contenido". These are other
documents, so they show where the wording tends to go but decide nothing. **Decision: refuse (could not read).**

**Max / HBO Max** — NOT read. https://www.hbomax.com/terms-of-use is only an index of countries; the Spain pages
(https://www.hbomax.com/terms-of-use/es-emea and /en-es-emea) came back as empty shells (client-side rendered); the
old Spanish path returned 404. **Decision: refuse (could not read).**

**Filmin** — NOT read. https://www.filmin.es/condiciones-de-uso, /condiciones-generales and /legal returned 404;
/aviso-legal and the home page returned only "No se han encontrado resultados". **Decision: refuse (could not read).**

## Decision
One list, one code path: `REFUSED_DOMAINS` in `apps/extension/src/shared/sites.ts` (netflix.com, primevideo.com,
disneyplus.com, hbomax.com, max.com, filmin.es, filmin.com, all subdomains) plus every Amazon site (`amazon.<tld>` and its subdomains, e.g. `watch.amazon.com`): Prime Video lives there under many
locale-prefixed paths and moves between pages without reloading, so a path list would leak (security audit). The
shop is refused too; that costs nothing for a film tool. The refusal is evaluated when the script starts, and by host only. Every way in (popup, messages,
page script, frames, listening) goes through `siteOrigin`/`isRefusedSite`, as for Netflix; a frame of a refused site
is refused and nothing below it runs (ADR-0014). The popup and the frame notice say, in Spanish and English, that the
terms do not clearly allow it (or could not be read) and point to the phone. Tests: `sites.test.ts`.
No adapter, no host, no fixture for any of them. DRM is not touched in any way.

Not a legal finding: for three of the four the text was simply not available to the reader, so refusing is the safe
default and not a statement that the terms forbid it.

## What would unblock each (maintainer's choice)
Read the real terms in a browser (Prime: Conditions of Use + amazon.es; Disney+: Contrato de suscripción; Max/HBO Max:
Spain terms; Filmin: condiciones), or get written permission, then remove the domain with a new ADR and a test. Until
then the PWA second-screen route works for all of them.

## YouTube check (ADR-0010, not reopened)
Checked against the code on 2026-12-25: `youtube-dom.ts` reads `.ytp-caption-window-container .caption-window`, the
`.ytp-subtitles-button` state, `ad-showing`/`ad-interrupting` and the live badge; text via `textContent` only; hiding
via an opacity rule (`HIDE_RULE`) only while the box shows lines; no page-world script, no `fetch` or XHR in the adapter
(the only `fetch` in the extension reads its own packaged data files and the link's relay). Embedded players in frames:
generic adapter only (ADR-0014). Same as the ADR says.

## Permissions review (built Chrome and Firefox manifests)
| Item | Where it is used | Without it | What the user sees |
|---|---|---|---|
| `activeTab` | popup reads the address of the tab it was opened on (`popup/main.ts`); makes that tab a valid `tabCapture` target | the popup cannot tell which site it is on, "listen" cannot start | nothing asked at install beyond the install dialog |
| `scripting` | `registerContentScripts` / `unregisterContentScripts` for a site the user turned on (`entrypoints/background.ts`, `frames-admin.ts`); `executeScript` frame census before listening | the box cannot be injected after the user allows a site | nothing extra |
| `storage` | settings, saved words, own subtitle file for one tab (`storage.session`), pending-permission notes | nothing can be remembered | nothing extra |
| optional `tabCapture` (Chrome) | `background/capture.ts`, only after a press on "Find the offset by listening" | the listening button cannot work; own file + manual offset still do | Chrome's own prompt at the first press |
| optional `offscreen` (Chrome) | holds the tab's sound for the detector (`capture.ts`) | same | same prompt |
| optional hosts `https://*/*`, `http://*/*` | only through `permissions.request` for ONE site (or one frame site), from a press in the popup; returned on turning off | the browser would refuse to ask for any site | the browser's prompt naming that site |
| `web_accessible_resources` | none declared (checked in the built manifest) | — | — |
| `content_security_policy` | `script-src 'self'; object-src 'self'; base-uri 'none'; frame-ancestors 'none'` for extension pages | — | — |
| `key` (Chrome only) | fixes the dev/e2e id so the relay can allow it | relay cannot match the id before the store gives one | — |
| gecko `data_collection_permissions` | `required: ["none"]` | — | Firefox shows "no data collected" |
| gecko id | `lumiglot@lumiglot.invalid` — must change before AMO (checklist) | — | — |

**Removed or narrowed: nothing.** Each permission is used and the narrowest form is already in place (no
`<all_urls>`, no `tabs`, no `webNavigation`, no `host_permissions` in the release build, optional hosts per site).
**Added:** `icons` (16/32/48/128; the store needs the 128 px one; drawn from the project's own mark).
`manifest.test.ts` fails when a permission is added that is not in its justified list, when a host appears at install,
when `web_accessible_resources` or `externally_connectable` appears, or when the CSP is loosened.
