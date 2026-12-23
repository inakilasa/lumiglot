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
