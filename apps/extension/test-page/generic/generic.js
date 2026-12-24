// Behaviour of the plain-video fixture: query options, click/key counters, container full screen.
const params = new URLSearchParams(location.search);
const video = document.getElementById("video");
if (params.has("notracks")) for (const track of video.querySelectorAll("track")) track.remove();
if (params.has("showing")) video.textTracks[0].mode = "showing";
const count = (id) => {
  const el = document.getElementById(id);
  el.textContent = String(Number(el.textContent) + 1);
};
document.getElementById("player").addEventListener("click", () => count("clicks"));
document.addEventListener("keydown", () => count("keys"));
document.getElementById("fullscreen").addEventListener("click", (event) => {
  event.stopPropagation();
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.getElementById("player").requestFullscreen();
});
