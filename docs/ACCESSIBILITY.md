# Accessibility (M9-T4)

Goal: someone using a screen reader, only a keyboard, large text or low vision can use every screen of the PWA and the extension. **This is not a claim of WCAG 2.2 AA conformance**; it records what was checked and what was not.

## Checked automatically (every PR)
- `apps/pwa/src/a11y/contrast.test.ts`: contrast of the colour tokens in `packages/ui/styles/tokens.css` and the six film palettes in `packages/ui/styles/film.css` (text 4.5:1, controls and rings 3:1, on the app background and on pure black), status colours, dimmed text.
- `e2e/a11y.spec.ts` at **320 px** (WCAG 1.4.10 reflow), over Watch, My words (saved, practise aloud, review, progress), level test (+ a question), Settings, linked devices, player and each of its panels (Sync, Subtitles, More), word panel, black view, blind listening; a second walk runs as a **newcomer** (first use: languages, level, choose a film, simple mode); `e2e/screen-mode.spec.ts` for screen mode. Per screen (`e2e/a11y-checks.ts`): no control without an accessible name (Playwright's ARIA snapshot), one h1, no skipped heading level, no duplicate id, one `main`, valid `aria-labelledby/describedby`, targets ≥ 24 px, text contrast measured on the painted page (opacity and alpha composited), every control reachable by Tab with a visible focus ring, no sideways scroll. Also: 200 % text with reduced motion (player and its panels included), `html lang` and the language switcher's own `lang`.
- No axe-core (MPL-2.0 is outside the allowed licences).

## Decisions
- **Black (focus) view stays pure black with only subtitles.** Its blind-listening dots (`.player.focus .blind-placeholder`, white at 14 % alpha) are **deliberately below 3:1**: a design exception that follows the maintainer's rule for this view (pure black, only subtitles). Kept dim; instead the button has a name ("Show the line"), a visible keyboard ring (accent, 2 px) and a twin in the controls ("Show the line now (same as the dots)"). `contrast.test.ts` pins the exception.
- **Redesign (2026-12, branch `rediseno-nuevo`).** Each film has a colour, but its title is always written. Colour code of the subtitle: white = original, the film's light colour = my language, yellow = hard word **and** the focus ring; a hard word in the line is also underlined (bold in the word list), so colour is never the only sign. Panels of the player (Sync, Subtitles, More) are disclosure regions: the button says `aria-expanded`, opening moves focus to the panel title, Escape or «Close» gives focus back to the button. On upright phones they rise over the controls; on wide or landscape screens they open at the side. The line stays in sight. «Sync» opens by itself when listening fails (errors are never folded away) and folds itself away when the film is found; the head line then says what the phone is doing (`aria-live="polite"`).
- Body text uses `overflow-wrap: anywhere` and inputs `min-width: 0`, so 200 % text and extra letter spacing wrap instead of scrolling sideways.
- The current page in the bottom bar is a filled shape, not only another text colour. The bar is not on the player, which has its own way back to Watch. Disabled controls keep 50 % opacity (75 % on a film's bright colour) (WCAG exempts inactive controls); in forced colours they use `GrayText`.
- The clock and each subtitle line are not live regions (`aria-live="off"`); status and errors use `role="status"/"alert"` once.

## Fixed in M9-T4
Heading jump h1→h3 on the old Home (the screen no longer exists); 44 px targets (display summary, link report); page overflow at 200 % text (search field, key fields, hints with long addresses); Jellyfin address and key fields tie their error to the field; nav current page not by colour alone; placeholder colour from the token; forced-colours rules; `lang` on the interface-language buttons; extension popup/options set `lang`; popup error colour and link-page focus ring pass 4.5:1 / 3:1 in dark and light.

## Not checked (see `docs/prueba-m9-t4-accesibilidad.md`)
- Real screen readers (VoiceOver on iPhone, NVDA, TalkBack): reading order, announcements, rotor.
- Real forced-colours / high-contrast mode, Safari text size and Dynamic Type.
- The extension's popup, options, side panel and page overlay in a browser: read in code (names, keyboard, focus rings, live regions) and `lang`/colour fixed, but not run through the walker above.
- Speech features by voice (mic, shadowing), Jellyfin with a real server, pointer-only gestures in screen mode beyond the keyboard equivalents.
- Cognitive aspects (plain language, timing); the film itself.
