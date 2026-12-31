# Lumiglot PWA · design system «Un color por película»

The interface is read on a phone in the hand, in a dark room, next to a TV, in one-second glances.
Product context: [`docs/PRODUCT.md`](../../docs/PRODUCT.md); why this direction and what it learned
from recent award winners: [`docs/rediseno/direccion-color.md`](../../docs/rediseno/direccion-color.md).

## Idea

**Every film has its own colour, and one thing is on screen at a time.** A film's colour comes from
its title, so it is always the same one. On Watch the last film is a big cover in that colour. When
it opens, a deep version of the colour fills the whole screen and nothing is left but the line, very
big, and three controls: Sync, pause, Subtitles. The rest of the app is a quiet dark that lets those
colours speak. The only pictures are the catalog's posters and frames; no gradients, glow, frosted glass, emoji or celebrations.

## Tokens

The shared look lives in `packages/ui/styles/`, used by the app and by the browser extension:
`tokens.css` holds the app's own colours, type and space; `film.css` holds the
six film palettes. They are the only files with colour literals.

| Token | Value | Use |
| --- | --- | --- |
| `--c-ground` / `--c-raised` / `--c-raised-2` | `#0f1012` / `#1b1d21` / `#2a2d33` | Page, blocks, controls on a block |
| `--c-ink` / `--c-ink-dim` | `#ffffff` / `#b2b7c1` | Text / secondary text |
| `--c-tint` | per film, white without one | My language; the main action |
| `--c-yellow` | `#ffd35c` | Hard words; the focus ring |
| `--c-edge` / `--c-rule` | `#80858f` / `#32353c` | Inputs and switches (≥ 3:1) / hairlines |
| `--c-ok` / `--c-error` / `--c-rec` | `#8fe0a6` / `#ffa69c` / `#ff6b62` | States; the recording dot |
| `--c-black` | `#000` | The black view |

Film palettes (`amber`, `blue`, `green`, `red`, `teal`, `pink`):

- `[data-film="…"]` gives an element the film's bright colour: `--c-field`, `--c-field-2`, `--c-on`
  (text on it) and `--c-tint`.
- `.on-field` paints a surface with it (cover, word card, review card, film bar, first use) and
  redefines ink, edge and focus for everything inside.
- `:root[data-film="…"]` (set by `app/useFilmColour.ts` while a film is on screen) gives the whole
  page the deep version.

`src/a11y/contrast.test.ts` checks the app and the six palettes (AA) and that no other CSS file has
a colour literal.

Type: **Figtree** (variable, 300–900), self-hosted, subset to Latin, OFL 1.1 (`packages/ui/styles/fonts/`,
with `SOURCE.md`; licence in `public/licenses/`). One family, big jumps: line
`clamp(1.75rem, min(10.5vw, 11vh), 4rem)` × the learner's scale, covers `min(13vw, 4.25rem)`, titles
`min(10vw, 2.75rem)`, sections 1.375rem, body 1.0625rem, small 0.9375rem. Large sizes are bold and
tight (−0.03 to −0.045em). Space is 4-based. Radius: 2rem for blocks, full for buttons. Touch
targets ≥ 44 px, the main ones 52–84 px.

## Components

- **Cover** (`.cover`): a film in its colour, its title huge, one tap to go on. The first of the
  history, and the example for a newcomer. Older films are rows with a tile (`.film-tile`).
  «From the beginning» and «Remove» wait behind the dots.
- **Dock** (`player/Dock.tsx`): Sync · pause · Subtitles, always at the thumb.
- **Sheet** (`player/Sheet.tsx`): the four panels (Sync, Subtitles, More, linking). Rises from the bottom, or
  opens at the side on wide or low screens; the line stays in sight. Title takes the focus; Escape
  and Close give it back.
- **Link icon** (`link/LinkButton.tsx`): a screen with waves, at the end of the title line on Watch and next
  to More over a film, where it opens a panel (`player/LinkSheet.tsx`) and the film goes on. Its screen is
  filled while a device is connected.
- **Word card** (`WordPanel`): the word huge on the film's colour, Save, then the meanings.
- **Poster** (`catalog/Poster.tsx`): 2:3, its name always written below; without a picture, the name on
  the film's colour. In rows that slide (`PosterRow`) or a grid that goes on (`PosterGrid`).
- **Title page** (`catalog/TitlePage.tsx`): one film or series on its deep colour, one way on:
  «Find subtitles», or an episode.
- **Tab bar** (`TabBar`): three plain words; the current one is filled. It is not on the player: the
  film has the screen, with its own way back at the top.
- **Film bar** (`FilmBar`): the open film on the other screens. Not on Watch, where its cover is the
  way back.
- **Buttons**: filled shapes, no outlines. `primary` once per screen; `quiet` is text; `round` is an
  icon with a name.
- **Segments** and **switches**: a choice of three, and on/off; the state is told by place and fill.
- **Section** (`.section`): one block per subject in Settings.
- **Errors**: one plain sentence that says what to do next; the service and code behind it only in
  the advanced mode (`errorDetail`).

## Motion

Two gestures: the page turns to the film's colour (0.5 s) and panels slide in (0.45 s, ease-out).
Reduced motion turns both off.

## Modes

`src/ui-mode/features.ts` alone decides what belongs to the simple and the advanced mode (tested).
Something advanced that is switched on is shown in the simple mode too, so it can be switched off.

## Rules

- The black view is `#000` with the subtitle only (and the hard words translated, in that mode),
  whatever the film's colour; nothing else until a tap.
- What reaches the edge of the screen uses `--edge-l` / `--edge-r`: they clear the notch on a phone on
  its side.
- Text sizes in `rem`, capped by the screen only for display sizes; nothing scrolls sideways at
  200 % text.
- Colour is never the only sign: hard words are underlined, the film's name is always written.
- Every string through `t()`; subtitle text only as text nodes.
- Reduced motion and forced colours are handled in `src/a11y.css`.

## The browser extension

`apps/extension` uses the same tokens, controls and film palettes. Its pages (menu, options, link a
phone, own file) share `src/ui/page.css`; what it draws over a video is in `src/overlay/box-styles.ts`.

- **Menu**: one block on top says what is happening, with the switch. While a film is on it takes the
  film's colour and name. Below, only mode and level; how the box looks waits behind «Look of the box».
- **Box over the video**: no background of its own unless the learner asks for one. My language in the
  film's light colour, hard words in yellow, always with a dark outline.
- **Word card**: the app's, on the film's colour. Sizes are in px: `rem` would follow the page's own.
- **Font**: handed over as bytes (`src/overlay/font.ts`), because a page can forbid loading fonts.
