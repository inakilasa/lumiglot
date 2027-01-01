// Sizes follow the screen, not the page: the same share of the picture on a laptop and on a TV.
export const LAYER_CSS = `
.lumiglot-layer{position:fixed;z-index:1000;left:6vw;right:6vw;bottom:7vh;pointer-events:none;
  text-align:center;color:#fff;font-family:inherit;line-height:1.25;
  text-shadow:0 0 .12em #000,0 .04em .16em #000,0 0 .5em rgba(0,0,0,.7)}
.lumiglot-layer.lumiglot-raised{bottom:20vh}
.lumiglot-layer p{margin:0;white-space:pre-line}
.lumiglot-original{font-size:4.6vh;font-weight:600}
.lumiglot-original mark{background:none;color:#ffd35c}
.lumiglot-native{font-size:3.9vh;margin-top:.6vh!important;opacity:.92}
.lumiglot-original+.lumiglot-native{margin-top:3vh!important}
.lumiglot-side{position:fixed;z-index:1000;left:6vw;bottom:32vh;pointer-events:none;color:#fff;
  font-family:inherit;font-size:4.2vh;line-height:1.25;text-shadow:0 0 .12em #000,0 .04em .16em #000,0 0 .5em rgba(0,0,0,.7)}
.lumiglot-side.lumiglot-raised{bottom:45vh}
.lumiglot-side p{position:absolute;left:0;margin:0;max-width:60vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lumiglot-side strong{color:#ffd35c;margin-right:.4em}
.lumiglot-card{display:inline-block;margin:0 0 3vh!important;padding:2vh 3vw;border-radius:3vh;
  background:#0f1012;text-shadow:none;font-size:4vh}
.lumiglot-card strong{display:block;font-size:7vh;line-height:1.1;color:#ffd35c}
.lumiglot-on .videoSubtitles,.lumiglot-on .libassjs-canvas-parent{display:none!important}
.lumiglot-on video::cue{color:transparent!important;background:transparent!important;text-shadow:none!important}
.lumiglot-panel{position:fixed;z-index:2000;right:4vw;bottom:16vh;width:min(24rem,88vw);max-height:76vh;overflow:auto;
  box-sizing:border-box;padding:1.5rem;border-radius:2rem;background:#0f1012;color:#fff;font-size:1rem;line-height:1.4}
.lumiglot-panel h2{margin:0 0 .75rem;font-size:1.375rem;line-height:1.2}
.lumiglot-panel p{margin:.5rem 0 0;color:#b2b7c1}
.lumiglot-panel button{display:block;width:100%;min-height:3rem;margin:.35rem 0;padding:0 1.25rem;border:0;border-radius:1.5rem;
  background:#2a2d33;color:#fff;font:inherit;font-weight:600;text-align:left;cursor:pointer}
.lumiglot-panel button[aria-pressed=true]{background:#fff;color:#0f1012}
.lumiglot-panel button:focus{outline:3px solid #ffd35c;outline-offset:2px}
.lumiglot-panel h2+button{margin-top:0}
.lumiglot-panel svg{display:block;width:11rem;height:11rem;margin:1rem auto;border-radius:1rem}
.lumiglot-button{font-weight:700}
`;
