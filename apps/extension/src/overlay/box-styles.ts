// Styles of the box, inside its shadow root: the page's CSS cannot reach them.
export const BOX_CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.box {
  position: absolute;
  pointer-events: auto;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  font-size: var(--font-size, 24px);
  line-height: 1.3;
  font-weight: 600;
  color: #fff;
  text-align: center;
  padding: 0.25em 0.6em;
  border-radius: 0.3em;
  background: rgba(0, 0, 0, var(--bg, 0));
  /* Readable over a white sky and over a black night scene: a dark outline all round plus a soft glow. */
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
.box:hover, .box:focus-within, .box[data-adjusting="true"] { outline-color: rgba(255, 255, 255, 0.85); }
.box:focus-visible { outline: 3px solid #4da3ff; }
.line { margin: 0; }
.line.native { font-size: 0.85em; font-weight: 500; color: #ffe9a8; margin-top: 0.15em; }
.line.gloss { font-size: 0.75em; font-weight: 500; color: #bfe3ff; margin-top: 0.15em; }
.notice { margin: 0.2em 0 0; font-size: 0.7em; font-weight: 500; color: #eee; }
.w { cursor: pointer; border-radius: 0.15em; }
.w:hover { background: rgba(255, 255, 255, 0.28); }
.w:focus-visible { outline: 2px solid #4da3ff; outline-offset: 1px; }
.tools { position: absolute; top: -2.2em; right: 0; display: none; gap: 4px; }
.box:hover .tools, .box:focus-within .tools, .box[data-adjusting="true"] .tools { display: flex; }
button {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  font: 600 14px/1 system-ui, sans-serif;
  color: #fff;
  background: rgba(20, 20, 20, 0.9);
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 6px;
  padding: 6px 9px;
  text-shadow: none;
}
button:focus-visible { outline: 3px solid #4da3ff; }
.edge { position: absolute; top: 0; bottom: 0; width: 12px; cursor: ew-resize; display: none; touch-action: none; }
.edge::after { content: ""; position: absolute; top: 25%; bottom: 25%; left: 4px; width: 4px; border-radius: 2px; background: #fff; box-shadow: 0 0 3px #000; }
.edge[data-side="left"] { left: -8px; }
.edge[data-side="right"] { right: -8px; }
.box:hover .edge, .box:focus-within .edge, .box[data-adjusting="true"] .edge { display: block; }
`;

export const PANEL_CSS = `
.panel {
  position: absolute;
  pointer-events: auto;
  box-sizing: border-box;
  max-height: 60%; overscroll-behavior: contain;
  overflow: auto;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(18, 18, 22, 0.96);
  color: #f4f4f4;
  border: 1px solid rgba(255, 255, 255, 0.35);
  font: 400 14px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  text-align: left;
  user-select: text;
  -webkit-user-select: text;
}
.panel[hidden] { display: none; }
.panel-title { margin: 0 0 6px; font-size: 18px; font-weight: 700; }
.panel h3 { margin: 8px 0 2px; font-size: 14px; }
.panel ul { margin: 0; padding-left: 18px; }
.panel .pos { opacity: 0.7; font-style: italic; }
.panel .hint { margin: 4px 0; opacity: 0.8; }
.panel-actions { display: flex; gap: 8px; margin-top: 10px; }
.panel-actions button:disabled { opacity: 0.7; cursor: default; }
.panel .attribution { margin: 8px 0 0; font-size: 11px; opacity: 0.6; }
.banner {
  display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap;
  margin: 0 auto 4px; padding: 3px 8px; width: fit-content; max-width: 100%;
  border-radius: 6px; background: rgba(0, 0, 0, 0.82); color: #fff;
  font-size: max(13px, 0.55em); font-weight: 600; line-height: 1.3;
}
.banner[hidden], .banner .stop[hidden] { display: none; }
.banner .stop {
  font: inherit; color: #fff; background: #b3261e; border: 1px solid #fff;
  border-radius: 4px; padding: 2px 8px; cursor: pointer;
}
.banner .stop:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;
