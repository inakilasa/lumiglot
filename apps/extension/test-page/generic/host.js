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
  frame.allow = "fullscreen";
  frame.src = src;
  holder.append(frame);
}
