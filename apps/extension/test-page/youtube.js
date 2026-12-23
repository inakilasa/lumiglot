// Behaviour of the YouTube-shaped test page: our own films and invented captions, a router that moves
// like YouTube's single-page app (events, pushState, same <video> element), ads, theatre, full screen.
const FILMS = {
  aaaaaaaaaaa: {
    title: "Our first film",
    lines: [
      [0, 8, "I think we should talk about it tomorrow."],
      [8, 16, "She said that she would be late,\nbut she is never punctual."],
      [16, 24, "We were reluctant to leave."],
    ],
  },
  bbbbbbbbbbb: {
    title: "Our second film",
    lines: [
      [0, 10, "This is the second film, with other words."],
      [10, 20, "Nobody remembers the first one."],
    ],
  },
  rrrrrrrrrrr: {
    title: "Our film with auto captions",
    rolling: true,
    lines: [
      [0, 6, "so today we are going to learn about cats and dogs"],
      [6, 12, "because they are friends and they play every day"],
    ],
  },
  nnnnnnnnnnn: { title: "Our film without captions", none: true, lines: [] },
  lllllllllll: { title: "Our live stream", live: true, lines: [] },
};
const $ = (selector) => document.querySelector(selector);
const player = $("#movie_player");
const video = $("video");
const container = $(".ytp-caption-window-container");
const button = $(".ytp-subtitles-button");
let loaded = null;

const pathKind = () =>
  location.pathname === "/watch"
    ? "watch"
    : location.pathname.startsWith("/shorts")
      ? "shorts"
      : "other";

function render() {
  const id = new URLSearchParams(location.search).get("v");
  const film = pathKind() === "watch" ? FILMS[id] : undefined;
  player.classList.toggle("gone", pathKind() === "shorts");
  player.classList.toggle("mini", pathKind() === "other" && loaded !== null);
  if (!film) return;
  $("#title").textContent = film.title;
  document.title = `(3) ${film.title} - YouTube`;
  button.style.display = film.none ? "none" : "";
  $(".ytp-time-display").classList.toggle("ytp-live", Boolean(film.live));
  if (loaded !== id) {
    loaded = id;
    container.replaceChildren();
    video.src = `/clip.webm?v=${id}`;
    void video.play().catch(() => undefined);
  }
}

function navigate(url) {
  document.dispatchEvent(new CustomEvent("yt-navigate-start"));
  setTimeout(() => {
    history.pushState({}, "", url);
    render();
    document.dispatchEvent(new CustomEvent("yt-navigate-finish"));
  }, 150);
}
const go = (id, url) => $(id).addEventListener("click", () => navigate(url));
go("#go-a", "/watch?v=aaaaaaaaaaa");
go("#go-b", "/watch?v=bbbbbbbbbbb");
go("#go-rolling", "/watch?v=rrrrrrrrrrr");
go("#go-nocc", "/watch?v=nnnnnnnnnnn");
go("#go-live", "/watch?v=lllllllllll");
go("#go-home", "/feed");
go("#go-shorts", "/shorts/abcdefghijk");
addEventListener("popstate", () => {
  render();
  document.dispatchEvent(new CustomEvent("yt-navigate-finish"));
});

button.addEventListener("click", () =>
  button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true")),
);
$("#ad-toggle").addEventListener("click", () => player.classList.toggle("ad-showing"));
$("#theater").addEventListener("click", () => $("#flexy").toggleAttribute("theater"));
$(".ytp-fullscreen-button").addEventListener("click", () => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void player.requestFullscreen();
});
$(".ytp-play-button").addEventListener("click", () =>
  video.paused ? video.play() : video.pause(),
);
// YouTube's own shortcuts live on the document: pressing k or space toggles play.
document.addEventListener("keydown", (event) => {
  $("#keys").textContent = String(Number($("#keys").textContent) + 1);
  $("#last-key").textContent = event.key;
  if (event.key === "k" || event.key === " ") video.paused ? void video.play() : video.pause();
});
document.addEventListener("click", () => {
  window.__pageClicks = (window.__pageClicks ?? 0) + 1;
});

function windowFor(film, time) {
  const cue = film.lines.find(([from, to]) => time >= from && time < to);
  if (!cue) return null;
  const [from, to, text] = cue;
  if (!film.rolling) return { lines: text.split("\n"), rollup: false };
  const words = text.split(" ");
  const shown = Math.max(1, Math.ceil(((time - from) / (to - from)) * words.length));
  const rows = [];
  for (let i = 0; i < shown; i += 4) rows.push(words.slice(i, Math.min(i + 4, shown)).join(" "));
  return { lines: rows.slice(-2), rollup: true };
}

function drawCaptions() {
  const id = new URLSearchParams(location.search).get("v");
  const film = pathKind() === "watch" ? FILMS[id] : undefined;
  const on =
    button.getAttribute("aria-pressed") === "true" && !player.classList.contains("ad-showing");
  const current = film && on && loaded === id ? windowFor(film, video.currentTime) : null;
  const signature = current ? `${current.rollup}|${current.lines.join("|")}` : "";
  if (container.dataset.sig === signature) return;
  container.dataset.sig = signature;
  container.replaceChildren();
  if (!current) return;
  const win = document.createElement("div");
  win.className = `caption-window ${current.rollup ? "ytp-caption-window-rollup" : "ytp-caption-window-bottom"}`;
  const text = document.createElement("span");
  text.className = "captions-text";
  for (const line of current.lines) {
    const row = document.createElement("span");
    row.className = "caption-visual-line";
    const segment = document.createElement("span");
    segment.className = "ytp-caption-segment";
    segment.textContent = line;
    row.append(segment);
    text.append(row);
  }
  win.append(text);
  container.append(win);
}
setInterval(drawCaptions, 40);
setInterval(() => {
  $("#clock").textContent = video.currentTime.toFixed(1);
}, 250);
render();
