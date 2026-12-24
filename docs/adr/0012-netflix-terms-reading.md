# ADR-0012 · Netflix adapter: terms reading (dropped)

Status: accepted: **dropped** by the maintainer (M8-T3) · Date: 2026-12-24

This is a reading of public terms by a coding agent, not legal advice.

## Context
M8-T3 planned a Netflix adapter on the same route as YouTube (ADR-0010): in the user's own
signed-in tab, a content script reads the subtitle text the player already draws on screen, shows it
in our movable box, and hides Netflix's own subtitle text visually (opacity) while the box shows lines.
No stream or subtitle-file download, no DRM contact, no network request, no page-world script, no
automation of browsing.

## What was read
Netflix Terms of Use, https://help.netflix.com/legal/termsofuse, page marked "Last Updated:
April 10, 2026", read on 2026-12-24. Section 1.8 starts "Unless otherwise explicitly authorized, you
agree not to:" and lists, among others:

- 1.8(vi): "insert any code or product or manipulate the content of the Netflix service in any way;"
- 1.8(iii): "circumvent, remove, alter, deactivate, degrade, block, obscure or thwart any of the
  content protections or other elements of the Netflix service, including the graphical user
  interface, …"
- 1.8(vii): "use any data mining, data gathering or extraction method;"
- 1.8(ii): "archive, reproduce, distribute, modify, display, … create derivative works from, … or use
  content and information contained on or obtained from or through the Netflix service;"
- 1.4: the service and its content are "for your personal, non-commercial use only".

The terms do not mention browser extensions, accessibility tools, subtitles or captions.

## How the planned route meets these clauses
- Our content script is code running inside the Netflix page, and our box is placed over the player:
  on a plain reading that is "insert any code or product" into the service (1.8(vi)).
- Hiding Netflix's subtitle text while our box shows it is "manipulate the content … in any way"
  (1.8(vi)) and "obscure … elements of the Netflix service, including the graphical user interface"
  (1.8(iii)).
- Reading the subtitle lines out of the page and keeping them (to re-show after a seek back, and in a
  saved word's example sentence) is an "extraction method" (1.8(vii)) and "archive, reproduce, …
  display … content" (1.8(ii)), subtitle text being part of the content.
- Personal, non-commercial use by the user in their own tab fits 1.4, but 1.8 applies regardless.

YouTube's terms (ADR-0010) forbid automated access, bypassing security and downloading, but have no
clause like 1.8(vi); that is why the same route was judged clear there and is not clear here.
Other extensions that work on Netflix exist; that does not tell what the terms allow, and it was not
used as an argument.

## Decision
**Real doubt, so not built.** The route cannot be narrowed to avoid these clauses: any adapter that
runs on netflix.com is inserted code, and any useful one reads and re-shows the subtitle text. Not
hiding Netflix's own text would still leave 1.8(vi) (insert code) and 1.8(vii) (extraction).

Nothing for Netflix was added to the code: no adapter, no host pattern, no fixture.

## What would unblock it (maintainer's choice)
1. Written permission from Netflix ("unless otherwise explicitly authorized"), or legal advice that
   these clauses do not reach a user's own reading aid; then build T3 as planned.
2. Drop T3. Netflix users can still use the PWA's second-screen route (audio sync on the phone,
   subtitles from providers), which does not run on netflix.com.
3. Revisit if Netflix's terms change (check the "Last Updated" date above).

## Maintainer's decision (2026-12-24)
Option 2: T3 is dropped. The generic `<video>` adapter (M8-T2b) would have had the same problem if a
user turned it on there, so the extension refuses netflix.com and its subdomains in one place
(`siteOrigin` in `apps/extension/src/shared/sites.ts`); the popup says why and points to the phone.
