// Test page script (M8-T4): a black picture for an audio-only file, and optional Clear Key media keys.
const video = document.getElementById("video");
video.style.background = "#000";
if (
  new URLSearchParams(location.search).has("protected") &&
  navigator.requestMediaKeySystemAccess
) {
  navigator
    .requestMediaKeySystemAccess("org.w3.clearkey", [
      {
        initDataTypes: ["keyids"],
        audioCapabilities: [{ contentType: 'audio/mp4; codecs="mp4a.40.2"' }],
      },
    ])
    .then((access) => access.createMediaKeys())
    .then((keys) => video.setMediaKeys(keys))
    .then(() => document.body.setAttribute("data-keys", "set"))
    .catch(() => document.body.setAttribute("data-keys", "failed"));
}
