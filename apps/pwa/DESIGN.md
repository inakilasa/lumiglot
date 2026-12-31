# Lumiglot PWA · design system «Emisión»

The interface is read on a phone in the hand, in a dark room, next to a TV, in one-second glances.
The subtitle is the protagonist. Everything here serves that scene. Product context:
[`docs/PRODUCT.md`](../../docs/PRODUCT.md); why this direction: [`docs/rediseno/direcciones.md`](../../docs/rediseno/direcciones.md).

## Idea

A broadcast subtitle. White bold type on a black caption box, set low and centred, with the colour
code that TV subtitling has used for decades: **white** is the film's line, **cyan** is my language,
**yellow** is a hard word. Timecodes in a monospaced face. No film-strip, clapperboard or popcorn
imagery; no gradients, glow, glass, emoji or celebrations.

## Tokens (`src/styles/tokens.css`, the only place with colour literals)

| Token | Value | Use |
| --- | --- | --- |
| `--c-ground` | `#0b0b0c` | Page ground (pure black in the black view) |
| `--c-black` | `#000` | Black view, linked subtitle screen, the caption box |
| `--c-raised` / `--c-raised-2` | `#16161a` / `#1f1f24` | Controls, sheets / pressed and chosen |
| `--c-rule` | `#2c2c32` | Hairlines between rows |
| `--c-edge` | `#74747d` | Outline of controls and inputs (≥ 3:1) |
| `--c-ink` / `--c-ink-dim` | `#f2f2ef` / `#a6a6ae` | Text / secondary text (≥ 4.5:1 on every surface) |
| `--c-cyan` | `#79e2e8` | My language |
| `--c-yellow` | `#ffd60a` | Hard words; the focus ring |
| `--c-ok` / `--c-error` / `--c-rec` | `#7fdc8f` / `#ff9089` / `#ff5c55` | States; the recording dot |

`src/a11y/contrast.test.ts` checks every text token against every surface (AA) and that no other
CSS file carries a colour literal.

Type: **Atkinson Hyperlegible Next** (Regular, Bold) for text and **Atkinson Hyperlegible Mono**
(Medium) for timecodes, self-hosted, subset to Latin, OFL 1.1 (`src/styles/fonts/`, with
`SOURCE.md`; licences in `public/licenses/`). Sizes: caption `clamp(1.625rem, 7.2vw, 2.25rem)` × the learner's
scale; title 1.5rem; section 1.0625rem; body 1rem; small 0.875rem; label 0.8125rem. Space is
4-based (`--s-1` … `--s-7`). Radius 10 px (controls) and 16 px (sheets). Touch targets ≥ 44 px.

## Components

- **Caption box** (`.current-line`): bold, centred, black box; words are inline buttons without
  padding so the line reads as text; hard words yellow and underlined.
- **Tab bar** (`TabBar`): three destinations at the thumb — Watch, My words, Settings — with own
  SVG icons (`ui/Icon.tsx`, 24 px, 1.75 stroke, `currentColor`).
- **Film bar** (`FilmBar`): the open film, above the tab bar, on every other screen.
- **Rows** (`.rows`, `.start-ways`, `.choices` in first use): lists divided by hairlines, never
  cards; the chosen row is filled `--c-raised-2`, underlined and ticked.
- **Primary action** (`button.primary`): one per screen, dark field with a 2 px ink edge — never a
  bright block at night.
- **Segments** (`ModePicker`): Original / + My language / + Hard words, each with its colour swatch.
- **Quick row**: a five-cell toolbar (Pause, Timing, Black view, Text size, More); icon over word.
- **Sheet** (`player/Sheet.tsx`): rises at the thumb over the controls on tall screens and follows
  them on short or wide ones, scrolled clear of the tab bar; title takes the focus, Escape and
  Close give it back to the opener.
- **Word panel** (`.word-panel`): the word, then Save and Back to live, then the meanings — the
  two actions never move, however long the entry is.
- **Errors**: one plain sentence that says what to do next; the service and code behind it only in
  the advanced mode (`errorDetail`).
- **Notice** (`.notice`): a ruled block for updates, warnings and the one-time mode notice.

## Modes

`src/ui-mode/features.ts` alone decides what belongs to the simple and the advanced mode (tested).
Something advanced that is switched on is shown in the simple mode too, so it can be switched off.

## Rules

- The black view is `#000` with the subtitle only; nothing else until a tap.
- Text sizes in `rem`, never `px`, so the system text size applies; nothing scrolls sideways at
  200 % text.
- Every string through `t()`; subtitle text only as text nodes.
- Reduced motion and forced colours are handled in `src/a11y.css`.
