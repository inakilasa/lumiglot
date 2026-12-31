// Loaded by Jellyfin's web client (browser, and TV apps that load the server's own web client).
// While a film plays it draws the learner's lines over the picture and follows the phone.
import { t } from "../shared/i18n";
import { connect, tokenHeader, webClientToken } from "../shared/server";
import { OsdButton } from "./button";
import { FilmFollower } from "./follower";
import { Layer } from "./layer";
import { Panel } from "./panel";

const LOOK_MS = 250;

declare global {
  interface Window {
    /** Jellyfin's own web client. */
    ApiClient?: { accessToken?: () => string | null | undefined };
  }
}

/** Also works when the person signed in without "remember me", which stores nothing. */
const currentToken = () => window.ApiClient?.accessToken?.() ?? webClientToken() ?? "";

function start(): void {
  const server = connect(() => tokenHeader(currentToken()));
  const layer = new Layer();
  const follower = new FilmFollower(server, layer);
  const panel = new Panel(server, follower);
  const button = new OsdButton(t.remote, () => panel.toggle());
  let playing: HTMLVideoElement | null = null;
  window.setInterval(() => {
    const video = document.querySelector<HTMLVideoElement>("video.htmlvideoplayer");
    if (video !== playing) {
      playing = video;
      panel.close();
      if (video) follower.start(video);
      else follower.stop();
    }
    if (video) button.keep();
  }, LOOK_MS);
}

// The plugin may be loaded twice by a page that Jellyfin rebuilt.
if (!document.documentElement.dataset.lumiglotLayer) {
  document.documentElement.dataset.lumiglotLayer = "on";
  start();
}
