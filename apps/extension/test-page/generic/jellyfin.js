// Draws invented subtitles the way the Jellyfin-shaped page needs: text in plain elements, updated
// from the video clock. Built with DOM calls only.
const params = new URLSearchParams(location.search);
const video = document.getElementById("video");
const container = document.getElementById("container");
const LINES = [
  {
    from: 0,
    to: 20,
    main: ["I think we should", "talk about it tomorrow."],
    second: "Creo que deberíamos hablarlo mañana.",
  },
  {
    from: 20,
    to: 40,
    main: ["She said that she would be late,", "but she is never punctual."],
    second: "Dijo que llegaría tarde, pero nunca es puntual.",
  },
];

function setLines(element, lines) {
  element.replaceChildren();
  lines.forEach((line, index) => {
    if (index > 0) element.append(document.createElement("br"));
    element.append(document.createTextNode(`\u200E${line}`));
  });
}

if (params.has("drawn")) {
  const canvas = document.createElement("canvas");
  canvas.className = "drawn";
  container.append(canvas);
} else {
  const box = document.createElement("div");
  box.className = "videoSubtitles";
  const main = document.createElement("div");
  main.className = "videoSubtitlesInner";
  const second = document.createElement("div");
  second.className = "videoSecondarySubtitlesInner";
  box.append(main, second);
  container.append(box);
  const draw = () => {
    const now = LINES.find((line) => video.currentTime >= line.from && video.currentTime < line.to);
    setLines(main, now ? now.main : []);
    setLines(second, now && !params.has("nosecond") ? [now.second] : []);
  };
  video.addEventListener("timeupdate", draw);
  video.addEventListener("seeked", draw);
  draw();
}

document.getElementById("fullscreen").addEventListener("click", () => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen();
});
