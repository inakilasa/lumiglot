# ADR-0021: A Jellyfin plugin, with the phone as its remote
- Status: accepted
- Date: 2026-12-31

## Context
The maintainer wants the app's features on the film itself, in their own Jellyfin, and the phone as
the controller. ADR-0017 (the app follows a Jellyfin session) needs an https server, because an https
page may not call an http address; most home servers are http. TV apps differ: some load the web
client from the server, others (Android TV, Roku, Swiftfin…) are native and run no script of ours.

Read on 2026-12-31 in the server's own assemblies (10.11.11 and 12.4, decompiled) and checked in both
servers with two browsers: what follows. **Not tried: a real TV, an iPhone, a real film.**

## Decision
1. **One plugin, two builds** (`net9.0` for 10.11, `net10.0` for 12): plugins built for one do not load
   in the other. Versions end in `.11` and `.12`, so the catalog offers the right one.
2. **The word logic is not rewritten in C#.** `src/engine` bundles `@lumiglot/nlp` and
   `@lumiglot/subtitles` and runs in Jint (BSD-2, no native code), without access to files, network
   or .NET. `Intl.Segmenter` is missing there: a small one is tested against the real one. A
   1 400-line film took 4.9 s the first time (2026-12-31, cloud machine); the result is kept on disk.
3. **Three ways onto the screen, one choice on the phone** (nothing, original, hard words, two languages):
   - *Layer*: a middleware adds one script tag to the web client's start page as it is served. No
     Jellyfin file changes. It draws over the picture and shows a word looked up on the phone.
   - *Tracks*: elsewhere, `.srt` files in Jellyfin's **own metadata folder** of the film, which it
     searches for subtitles besides the media folder. The media folder is never written.
   - A player learns of new tracks only when it starts, and adding them renumbers all of a film's
     streams. So the phone asks first, then opens the film again at the same second with the same
     audio (kept by its place, not its number).
4. **Tracks for the whole library are off by default.** Jellyfin's "Default" subtitle mode turns on
   any external track, for everyone in the house. When on, a nightly task adds them; when turned off,
   the next run removes them all.
5. **The phone page is served by the server itself** (`/Lumiglot/`): same origin, so http works. It
   uses the web client's session in that browser, else Quick Connect. No password field. On http there
   is no service worker, wake lock or microphone, so it is a remote, not the app.
6. **Time**: the plugin keeps the last position each *player* reported (the server's own estimates are
   ignored) and adds the time since. The phone asks once a second and runs its own clock in between.
7. **Orders** go through Jellyfin's remote-control API with the user's token: Jellyfin decides.
8. **Words** are stored per user on the server and leave as the app's own words file, with the same ids.

9. **The film's subtitles are chosen from the phone** (2027-01-01, maintainer request): most files do
   not say their language, so guessing by tag is only the start. For the line to study and for the
   translation, separately: any text track of the film (with a few lines to recognise it), a file
   from the phone, or one found on the internet. The choice belongs to the film, for the whole house,
   and lives in the plugin's data folder; the film and its folder are not touched.
10. **Search**: OpenSubtitles, called by the server with the key *each user* types in, and whatever
   subtitle plugins the server already has. No shared key. The title and the film's IMDb/TMDB number
   go out only when someone taps Search; the other plugins send what each of them needs.
11. **Timing**: a file from outside is compared with the film's own track and moved when at least half
   of its lines then start together; otherwise it stays as it came. Half-second steps and "tap the
   line you hear" do the rest. Every change gives the film a new edition number, which the phone and
   the layer notice; a native app must open the film again, and the phone offers that.

12. **Hard words in any app** (2027-01-01, maintainer request; he watches on a Fire TV). Colour in
   plain subtitles is not dependable, so the plain track needs none: the word goes in CAPITALS and its
   meaning on a line of its own below. A meaning stays ten seconds at most, also in silences and under
   other lines; two at once; a third takes the oldest away; a word said again starts again. Players
   show one subtitle at a time, so the file is cut wherever a line or a meaning changes. In two
   languages the capitals mark the word and the translation is the whole line's.
13. **Colour is a setting, off by default.** The same tracks as ASS (colour, words at the side).
   Jellyfin never turns ASS into plain text: an app that cannot draw it gets the subtitles painted on
   the picture, which means converting the whole video (seen in both servers). Android TV / Fire TV
   draws ASS itself only from version 0.20, with an experimental setting. The phone says when the
   server is painting. The layer in the web client keeps its colour and follows the same times.
14. Opening the film again must name its media source: without it Jellyfin ignores the subtitles asked
   for.
15. **The TV obeys the chosen mode** (2027-01-01, seen by the maintainer on his TV). Jellyfin's app for
   Android TV / Fire TV ignores the subtitles asked for when a film is opened and takes the first ones in
   the language used last: of ours, "2 idiomas". So the server remembers the mode per person and screen
   (`screens.json`), and after each start tells the TV (`SetSubtitleStreamIndex`, four times at most, one
   minute at most) until it reports the right track. From then on the TV's own remote has the last word,
   and another track of ours chosen there is what is remembered ("nothing" is never carried to the next film). `smoke-tv.ts` imitates that app.
   The Lumiglot app following a session (ADR-0017) sends its mode too, marked `follow`: that only
   changes one track of ours for another, and never turns subtitles on.
16. **Two languages** (2027-01-01, maintainer request): the line, an empty row, and the translation, which
   stays four seconds after its line; two at once, a third takes the oldest away. Columns were dropped:
   plain text is centred and its letters differ in width. The empty row holds a no-break space, because a
   truly empty one ends a subtitle; both servers and the parser of Android TV keep it.

## Downloaded files (relation to ADR-0016)
ADR-0016 does not offer *saving* a downloaded track from the app, because the current OpenSubtitles
terms could not be read. Here the server keeps the file and writes `.srt` tracks from it in its own
folders. The maintainer was told so and approved it on 2027-01-01 for this plugin. The terms are
still unread; ADR-0016 stays as it is for the app.

## Security
- Everything but the page and its files needs a signed-in user. API keys are refused (no user). A user
  sees only their own screens and words, and only films Jellyfin lets them see (tested with a second user).
- Page CSP: `default-src 'none'`, own scripts only, no framing. Subtitle text is only ever text.
- Adding tracks to a film changes it for the whole house: it needs Jellyfin's "manage subtitles" permission.
- Choosing, downloading, uploading and moving subtitles need that permission too. Uploads are limited
  in size and must contain subtitle lines; names shown to people are never used as file names.
- An OpenSubtitles key is stored per user in the plugin's data folder (on Linux and macOS only
  the server's account can open it; on Windows it has the permissions of Jellyfin's own data), as plain
  text (the server must be able to use it), is never sent back to any browser and can be deleted from
  the phone. Deleting a Jellyfin user does not delete their key. A password is used once to log in and not stored.
- The QR code holds the address and nothing secret.

## Consequences
- Good: works on http; same hints as the app; no telemetry; nothing leaves the server unless the user searches.
- Bad: C# and a second release line; level and languages are one setting for the whole server; the
  layer depends on names in Jellyfin's web client (`.htmlvideoplayer`, `.btnVideoOsdSettings`).
- Hard words only for English explained in Spanish; two languages for any pair. Picture subtitles
  (PGS, VobSub) cannot be read.
- Removing the plugin leaves tracks already added: turn the library option off and run the task first.

## Licence
Source: MIT. The package ships Jint and Acornima (BSD) and word data (CC BY-SA 4.0), named in
`NOTICE.txt`. It runs inside GPL software and links to its libraries without shipping them; the
built package is therefore offered under GPL-3.0 (`PACKAGE-LICENSE.txt` travels in the zip), the
cautious reading. The maintainer agreed on 2026-12-31.

## Alternatives rejected
- *File Transformation* or *JavaScript Injector* plugins for the script tag: another thing to install.
- Serving the whole app from the server: on http it loses offline, microphone and hashing.
- Writing next to the film: many servers mount media read-only, and it is the user's folder.
