// Styles of the box, inside its shadow root: the page's CSS cannot reach them. Colours come from the
// app's tokens (look.ts). Sizes are in px or em, never rem: rem would follow the page's own text size.
const FONT = `"Lumiglot", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

export const BOX_CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.box {
  position: absolute;
  pointer-events: auto;
  font-family: ${FONT};
  font-size: var(--font-size, 24px);
  line-height: 1.25;
  font-weight: 650;
  letter-spacing: -0.01em;
  color: var(--c-ink);
  text-align: center;
  padding: 0.3em 0.7em;
  border-radius: 0.6em;
  background: rgba(0, 0, 0, var(--bg, 0));
  /* Readable over a white sky and over a black night scene: a dark outline all round plus a soft shade. */
  text-shadow: 0 0 3px #000, 0 0 3px #000, 1px 1px 2px #000, -1px -1px 2px #000,
    1px -1px 2px #000, -1px 1px 2px #000, 0 2px 6px rgba(0, 0, 0, 0.8);
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  outline: 2px solid transparent;
  outline-offset: 2px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.box[data-empty="true"] { visibility: hidden; pointer-events: none; }
.box[data-dragging="true"] { cursor: grabbing; }
.box:hover, .box:focus-within, .box[data-adjusting="true"] { outline-color: var(--c-ink); }
.box:focus-visible { outline: var(--focus); }
.line { margin: 0; }
.line.native { font-size: 0.85em; font-weight: 500; color: var(--c-tint); margin-top: 0.15em; }
.line.gloss { font-size: 0.75em; font-weight: 600; color: var(--c-yellow); margin-top: 0.2em; }
.notice { margin: 0.2em 0 0; font-size: 0.7em; font-weight: 500; }
.w { cursor: pointer; border-radius: 0.2em; }
.w:hover { background: var(--c-yellow); color: var(--c-black); text-shadow: none; }
.w:focus-visible { outline: var(--focus); outline-offset: 1px; }
button {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding: 6px 16px;
  border-radius: 18px;
  cursor: pointer;
  font: 600 14px/1.2 ${FONT};
  color: var(--c-ink);
  background: var(--c-raised);
  text-shadow: none;
}
button:focus-visible { outline: var(--focus); outline-offset: 2px; }
.tools { position: absolute; top: -44px; right: 0; display: none; }
/* The way from the text to the button must not leave the box, or the button would go. */
.tools::after { content: ""; position: absolute; inset: 100% 0 auto; height: 10px; }
.box:hover .tools, .box:focus-within .tools, .box[data-adjusting="true"] .tools { display: flex; }
.edge { position: absolute; top: 0; bottom: 0; width: 12px; cursor: ew-resize; display: none; touch-action: none; }
.edge::after { content: ""; position: absolute; top: 25%; bottom: 25%; left: 4px; width: 4px; border-radius: 2px; background: var(--c-ink); box-shadow: 0 0 3px #000; }
.edge[data-side="left"] { left: -8px; }
.edge[data-side="right"] { right: -8px; }
.box:hover .edge, .box:focus-within .edge, .box[data-adjusting="true"] .edge { display: block; }
.banner {
  display: flex; align-items: center; justify-content: center; gap: 12px; flex-wrap: wrap;
  margin: 0 auto 8px; padding: 6px 16px; width: fit-content; max-width: 100%;
  border-radius: 24px; background: var(--c-raised); color: var(--c-ink); text-shadow: none;
  font-size: max(14px, 0.55em); font-weight: 600; line-height: 1.3; letter-spacing: 0;
}
.banner[hidden], .banner .stop[hidden] { display: none; }
.banner .stop { margin-right: -10px; background: var(--c-tint); color: var(--c-black); }
@media (forced-colors: active) { button, .banner { border: 1px solid; } }
`;

/** The word card: the app's, on the film's colour (.on-field, packages/ui/styles/film.css). */
export const PANEL_CSS = `
.panel {
  position: absolute;
  pointer-events: auto;
  box-sizing: border-box;
  max-height: 60%; overscroll-behavior: contain;
  overflow: auto;
  padding: 18px 20px;
  border-radius: 28px;
  font: 400 16px/1.4 ${FONT};
  text-align: left;
  overflow-wrap: anywhere;
  user-select: text;
  -webkit-user-select: text;
}
.panel[hidden] { display: none; }
.panel-head { display: flex; align-items: flex-start; gap: 12px; }
.panel-title {
  flex: 1; min-width: 0; margin: 0;
  font-size: 40px; font-weight: 700; line-height: 1.05; letter-spacing: -0.04em;
}
.panel button { min-height: 44px; border-radius: 22px; font-size: 16px; }
.panel .round { flex: none; width: 44px; padding: 0; }
.panel .round svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; }
.panel-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0 14px; }
.panel-actions button[hidden] { display: none; }
.panel-actions button { padding: 6px 24px; background: var(--c-accent); color: var(--c-ground); }
.panel-actions button:disabled { opacity: 0.75; cursor: default; }
.panel h3 { margin: 12px 0 2px; font-size: 18px; line-height: 1.2; letter-spacing: -0.02em; }
.panel ul { margin: 0; padding: 0; list-style: none; }
.panel li { margin-top: 4px; }
.panel .pos { font-size: 14px; }
.panel .hint { margin: 4px 0; }
.panel .attribution { margin: 14px 0 0; font-size: 12px; }
@media (forced-colors: active) { .panel { border: 1px solid; } }
`;
