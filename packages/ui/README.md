# @lumiglot/ui

The look shared by the app (`apps/pwa`) and the browser extension (`apps/extension`), so both are the same design. The design system is described in [apps/pwa/DESIGN.md](../../apps/pwa/DESIGN.md).

- `styles/tokens.css`: colours, type, space, and the font (`styles/fonts/`).
- `styles/film.css`: the six film palettes.
- `styles/base.css`, `styles/segments.css`: text, buttons, inputs, switches, a choice of three.
- `filmColour(title)`: the colour of a film, always the same one.

Import a stylesheet as `@lumiglot/ui/styles/tokens.css`. No component lives here yet.
