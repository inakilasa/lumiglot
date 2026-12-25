# Lumiglot browser extension — Privacy policy

Last updated: 2026-12-25 · Applies to the Lumiglot extension for Chrome and Firefox.

**Short version: Lumiglot has no accounts, no analytics and no tracking. Nothing leaves your device unless you
link your own phone, and then only encrypted.**

## What the extension handles, and where it stays
- **Your settings and saved words** (storage in your browser). They never leave the device. You can export your saved
  words to a file or delete them all from the options page.
- **The key shared with your phone** (only if you link one) is kept in the extension's own database until you unlink.
- **Subtitle text read from the page you turned Lumiglot on for.** It is shown in the box and used for word lookup,
  in memory while the page is open. It is not sent anywhere. A word you save keeps its example sentence and the film's
  title as written on the page, on your device.
- **Your own subtitle file** is read on your device and kept in the browser's session storage for that tab only; it
  is only available again on that same page, and is deleted when you press "Remove my file", close the tab or close the browser.
- **Tab audio (Chrome, optional).** Only after you press "Find the offset by listening", the audio of that tab is
  analysed on your device to tell speech from silence and so time your subtitle file. It is not recorded, stored or sent.
  It stops by itself after a few minutes, and when you close the tab.
- **The dictionary** is packaged with the extension; word lookups need no network.

## What is sent, and when
Nothing, except if you **link your phone** (Chrome only, optional). Then, while a tab is shared:
the subtitle lines of that tab (and the film title field), the playback position and state, and the commands your
phone sends (play, pause, seek) travel between your browser and your phone through the project's relay, a Cloudflare
Worker. They are **end-to-end encrypted** (AES-256-GCM) with a key made only of secrets held by your two devices; the
relay forwards the encrypted bytes and cannot read them, and it stores nothing. Like any server, it can see the
network address of the connection, a one-way derived room id, and the size and timing of messages. Sharing ends when
you stop sharing or unlink. Details: `docs/SECURITY-MODEL.md` in the project repository.

## What we do not do
No telemetry, no analytics, no advertising, no third-party code, no sale or transfer of data, no use of data for credit
or advertising purposes, no remote code. The use of data complies with the Chrome Web Store Limited Use requirements.
Lumiglot never touches copy protection (DRM) and never downloads video or subtitles from a site.

## Permissions
Explained one by one in `docs/store/listing-en.md` and `docs/adr/0015`. Access to a website is optional, asked one site
at a time when you turn Lumiglot on there, and given back when you turn it off.

## Children, changes, contact
The extension collects nothing from anyone, children included. If this policy changes, the date above changes and the
new text is published in the project repository. Questions: open an issue at https://github.com/inakilasa/lumiglot/issues
(security problems: privately, see `SECURITY.md`). Lumiglot is open source (MIT): you can read exactly what it does.
