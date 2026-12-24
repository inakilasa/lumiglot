// Adds the film late, and window.swapFilm() replaces it with another <video> elsewhere on the page.
function film(name) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.src = "./clip.webm";
  const track = document.createElement("track");
  track.kind = "subtitles";
  track.srclang = "en";
  track.src = `./generic/${name}.vtt`;
  video.append(track);
  return video;
}
setTimeout(() => document.getElementById("first").append(film("first")), 300);
window.swapFilm = () => {
  document.getElementById("first").replaceChildren();
  document.getElementById("second").append(film("second"));
};
