// Test page script (M8-T2c): frames from the query, and optionally the page's own video.
const params = new URLSearchParams(location.search);
const holder = document.getElementById("frames");
if (params.has("own")) {
  const player = document.createElement("div");
  player.className = "player";
  player.id = "player";
  const video = document.createElement("video");
  video.id = "video";
  video.muted = true;
  video.src = "./generated/speech.wav";
  video.style.background = "#000";
  player.append(video);
  holder.append(player);
}
for (const src of params.getAll("src")) {
  const frame = document.createElement("iframe");
  frame.title = "player";
  frame.allow = "fullscreen; encrypted-media";
  frame.src = globalThis.localFrameUrl(src);
  holder.append(frame);
}
// ?shadow=: a frame inside a CLOSED shadow root (the page's script alone can reach it).
for (const src of params.getAll("shadow")) {
  const holderOfRoot = document.createElement("div");
  const root = holderOfRoot.attachShadow({ mode: "closed" });
  const frame = document.createElement("iframe");
  frame.title = "hidden player";
  frame.style.cssText = "display:block;width:820px;height:300px;border:0";
  frame.src = globalThis.localFrameUrl(src);
  root.append(frame);
  holder.append(holderOfRoot);
}
