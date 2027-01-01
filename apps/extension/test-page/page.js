// Behaviour of the test page: a fake control bar, counters for clicks and keys that reach the player,
// and optional hostile styles (?hostile) and a bright or dark picture (?scene=bright|dark).
const video = document.getElementById("video");
const params = new URLSearchParams(location.search);
// ?lang=fr, ?lang=it, ?lang=es: the same film in French, Italian or Spanish.
if (params.get("lang") === "fr") {
  document.documentElement.lang = "fr";
  document.getElementById("lumiglot-vtt").textContent =
    "WEBVTT\n\n00:00:00.000 --> 00:00:40.000\nJ'en ai marre de cette lanterne.\n";
}
if (params.get("lang") === "it") {
  document.documentElement.lang = "it";
  document.getElementById("lumiglot-vtt").textContent =
    "WEBVTT\n\n00:00:00.000 --> 00:00:40.000\nNon ce la faccio più con questa scimmia.\n";
}
if (params.get("lang") === "es") {
  document.documentElement.lang = "es";
  document.getElementById("lumiglot-vtt").textContent =
    "WEBVTT\n\n00:00:00.000 --> 00:00:40.000\nYa no aguanto más a este mono, me voy.\n";
}
const scene = params.get("scene");
// ?nonative: a film with no second-language track.
if (params.has("nonative")) document.getElementById("lumiglot-vtt-native")?.remove();
if (scene === "bright") video.style.background = "#f5f5f0";
if (scene === "dark") video.style.background = "#000";
if (scene) {
  video.removeAttribute("src");
  video.load();
}

const count = (id) => {
  const el = document.getElementById(id);
  el.textContent = String(Number(el.textContent) + 1);
};
document.getElementById("player").addEventListener("click", () => count("clicks"));
document.addEventListener("keydown", () => count("keys"));
document.getElementById("playpause").addEventListener("click", (event) => {
  event.stopPropagation();
  if (video.paused) void video.play();
  else video.pause();
});

if (params.has("hostile")) {
  document.getElementById("hostile").textContent = `
    body * { all: unset !important; display: none !important; }
    lumiglot-overlay, [popover], :popover-open { display: none !important; opacity: 0 !important; visibility: hidden !important;
      position: static !important; width: 0 !important; height: 0 !important; transform: scale(0) !important; z-index: -1 !important; }
    body { display: block !important; } video { display: block !important; width: 800px !important; height: 450px !important; }
    .player { display: block !important; width: 800px !important; position: relative !important; }
  `;
}

document.getElementById("fullscreen").addEventListener("click", (event) => {
  event.stopPropagation();
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.getElementById("player").requestFullscreen();
});

// A bare <video> in full screen has no place for children: the box cannot show there.
document.getElementById("fullscreen-video").addEventListener("click", (event) => {
  event.stopPropagation();
  void video.requestFullscreen();
});
