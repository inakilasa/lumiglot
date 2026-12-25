# ADR-0014 · Videos inside another site's frame

Status: accepted (M8-T2c) · Date: 2026-12-25

## Context
Many pages show their film in an `<iframe>` of another site (a player host). ADR-0011 left it out:
the box ran in the top page only and said "the video is in another site's frame". The user should be
able to turn such a frame on, site by site, without the extension spreading to that site everywhere.

## What the browsers give (read 2026-12-25)
Chrome docs (developer.chrome.com, through Context7: content scripts "Frames" and "Inject in related
frames", `scripting.RegisteredContentScript`, `activeTab`, `tabs.sendMessage`); MDN (`activeTab`,
`scripting.registerContentScripts`, `runtime.MessageSender`) and MDN browser-compat-data for
`Location.ancestorOrigins`.
- `allFrames: true` on a registered script: "each frame is checked independently for URL
  requirements". A frame needs a host permission for its OWN site; the page's permission is not enough.
- `matchOriginAsFallback` / `match_origin_as_fallback` only covers `about:`, `data:`, `blob:`,
  `filesystem:` frames, matched on the creator's origin. A player on its own `https://` site is not
  such a frame: **not used**.
- `activeTab` grants the host permission of the tab's main frame origin only (Chrome), the active
  tab only (Firefox). It gives nothing for another site's frame.
- Host permissions are per site, not per embedder: a browser cannot grant "player.example only inside
  page.example". Match patterns have no port (ADR-0011).
- `tabs.sendMessage(tab, msg, { frameId })` reaches one frame; `MessageSender.frameId` (0 = top)
  and, in Chrome, `MessageSender.origin` come from the browser, not from the page.
- `location.ancestorOrigins`: Chrome 20+, Firefox 148+ (no pref). Our Firefox minimum is 140.

## Decision
1. **Permission, one frame site at a time, inside one page.** When the page is on and the top page
   sees a frame of another site big enough to be the film, the popup says: "El vídeo de esta página
   lo pone otra web: player.example." and "Para leer sus subtítulos, Lumiglot necesita permiso del
   navegador para player.example. Solo lo usará dentro de page.example; en otras páginas que
   muestren player.example no hará nada." Only the press on "Permitir player.example en esta página"
   asks the browser, for that site's pattern only (`optional_host_permissions`, already in the
   manifest; nothing new at install). The grant is stored NARROW, in our own settings:
   `site:<page>.frames[<frame>]`. The browser permission is wide by nature, so the page script that
   starts in a frame asks the background, which allows it only if the TAB's page (from
   `sender.tab.url`) is on and lists that frame's site. A frame site allowed in one page does
   nothing in another page and does not turn its own site on as a page (e2e). "Quitar
   player.example" takes it back; turning the page off forgets its frames (on again, each needs a
   new press; e2e); the permission is
   given back as soon as no page that is on, and no allowed frame, needs it.
2. **The box lives inside the frame.** Evidence: when a frame's element goes full screen, the top
   document's full-screen element is the `<iframe>` and only it is drawn (top layer): nothing of the
   top page can show over it, so the box must be in the frame anyway. Inside the frame, scrolling and
   resizing of the page move the frame and the box with it, nested frames need no coordinate relay
   through sites we cannot read, and clicks follow the same rules as a top-page video. Checked in the
   e2e: a nested frame, the top page scrolled and both frames resized (box inside the picture), full
   screen started inside the frame (box shown), a click on the picture still reaching the player.
   Cost: the box cannot leave the frame's rectangle (as with a small player).
3. **One box per tab.** Every running copy (top page and allowed frames) holds a port to the
   background (`box-ports.ts`) and says whether its frame has a film-sized video. `BoxOwners` picks
   one: the top page with a video (today's behaviour, unchanged) > a frame with a video (lowest frame
   id; stable when the worker restarts) > the top page without a video (its notice). The others
   build nothing. A removed or navigated frame closes its port; the box moves. The popup and the
   listening messages go to that frame only (`frameId`), never to every frame.
4. **Messages.** Only `runtime` ports and messages of this extension, each zod-checked, with the
   sender's tab, frame id, URL and (Chrome) origin from the browser. No `window.postMessage`, no DOM
   events, no wildcard targets. Pages cannot reach the extension (no `externally_connectable`). The
   frame says where it sits from its own `location.ancestorOrigins`; the chain must end at the tab's
   page, hold no refused site, and every frame in between must be the page's own site or one allowed
   in it. Messages from a frame are answered only while its port is accepted (so the ancestor check
   also gates lookups, saving and the own file). Without `ancestorOrigins` (Firefox < 148) only a direct child of
   the page runs. Page text, cues and saved words never go to the page.
5. **Refused sites.** `isRefusedSite`/`siteOrigin` (ADR-0012) refuse netflix.com as page and as frame;
   a frame anywhere below a refused frame does not run (ancestor chain). The popup names a refused
   frame without a button. No code for any other commercial platform.
6. **Protected media and listening (closes the ADR-0013 limit).** Before listening, and again every
   4 s while it runs, the background takes a census with `executeScript({ allFrames: true })`:
   every frame it may reach reports its origin, its ancestors' origins, whether any `<video>`/`<audio>`
   (in the document, its shadow roots, and same-origin frames inside) has MediaKeys, and the frames it
   cannot read. Listening runs only if (a) no seen frame has protected media, and (b) every frame is
   accounted for: each listed frame is matched by a seen frame of that origin whose parent has the
   lister's origin, ancestors are all seen origins, and anything unknown (sandboxed or `data:` frame,
   frame in a closed shadow root without the API to see it, `<object>`/`<embed>`, a frame count that
   does not match `window.length`, more than 50 frames) refuses. This is wider than "only when the
   video is in the top page and there is no unseen frame": a video in an allowed frame can be
   listened to when every frame is seen. The popup says why it does not listen ("parte de la página
   viene de otra web que no puede revisar y podría tener un vídeo protegido"); a frame that appears
   later stops the listening with that reason. We prefer refusing over hearing a protected player:
   pages with ad frames of sites without our permission are refused, and only the manual offset is left
   there. `webNavigation.getAllFrames` would list frames by id, but costs a new permission ("Read your
   browsing history"); not taken.
7. **What works in a frame.** The generic adapter only: the frame's text tracks, two languages, the
   player's drawn Jellyfin text, own file, ±0.5 s and "this line is being said now", listening
   (Chrome), word panel, pause on word, saving words, the box's place (kept per page and frame site).
   **An embedded YouTube player is not supported**: the YouTube adapter is made for the watch page
   and is not used in frames; there the generic adapter only offers the own file (YouTube's captions
   are not read). Videos in shadow roots are still not looked for by the adapters.

## Limits
- A frame behind another site's frame is only offered once that middle site is allowed (the census
  only lists frames inside frames it can reach).
- The real permission prompt is not in any test: the e2e build holds `127.0.0.1` and `localhost` up
  front. What it leaves untested: the prompt itself, the popup closed by it (finished by the
  background from a `pendingframe:` note, unit-tested), and a refusal.
- Firefox: frames work through the same code; not in the e2e (Chromium only). Firefox has no tab
  listening.
- The top page saves the box's place in one write without reading first (as before this task: a page
  that is going away may not finish a read); a drag made just as the site is turned off could write
  "on" back. A frame's place is written after a fresh read.
- To review again in M8-T6 (permissions review before the stores).
