# Store listing — English (Chrome Web Store and Firefox AMO)

Every sentence here is checked against the code (see `docs/adr/0010`–`0015`, `apps/extension/README.md`).
No streaming service is named as supported: nobody has tested the extension on a real service, and the
service list in ADR-0015 is refused on purpose.

## Name (both stores)
`Lumiglot - subtitles to learn languages` (39 characters; no other brand in it).

## Short description
Chrome Web Store "summary" (limit 132): **117 characters**
> Learn languages with films: movable subtitle box, tap a word for its meaning, save words, use your own subtitle file.

AMO "summary" (limit 250): the same text.

## Full description
Lumiglot puts a subtitle box over the video you are watching, so you can learn from films and series in the language you are learning.

What it does
• A transparent subtitle box that you can drag and resize. It stays where you put it, per site.
• Three modes: original subtitles, original + your language, or original + only the hard words for your level.
• Click a word: an offline dictionary (English, French or Italian to Spanish, and Spanish to English) shows its meaning and the expression it is part of. Save it for later.
• Your saved words stay on your device. Export them to a file and add them to the Lumiglot phone app to review them.
• Your own subtitle file (.srt or .vtt): load it, and fix the timing with ±0.5 s buttons or "this line is being said now". In Chrome you can also let Lumiglot listen to the tab for a minute or two to find the offset by itself.
• Optional: link your phone (Chrome): the phone shows the same subtitles and looks up words, end to end encrypted.

Your privacy
• No accounts, no ads, no analytics, no tracking.
• The sound of a tab is never recorded, stored or sent anywhere: it is analysed on your device, only to time your own subtitle file, and only after you press the button.
• Nothing is sent anywhere unless you link your phone; then only encrypted messages go through a relay that cannot read them.

You choose the sites
Lumiglot does nothing on a site until you turn it on there with the toolbar button, and the browser asks you for that one site. Turning it off gives the access back. If a video is inside another site's frame, you allow that frame's site inside that one page only.

Good to know (honest limits)
• It works where the page has a standard HTML5 video with subtitle tracks, or draws its subtitle text as page text it can read. Pictures of subtitles (PGS/VobSub) cannot be read. It may not work on some sites.
• Some services are blocked on purpose because their terms do not clearly allow add-ons over their player; the popup says so.
• It never touches copy protection (DRM) and never downloads video or subtitles from a site.
• Listening to a tab and linking a phone are Chrome only for now. The dictionaries today are English to Spanish, French to Spanish, Italian to Spanish and Spanish to English.
• Free and open source (MIT): https://github.com/inakilasa/lumiglot

## Single purpose statement (Chrome "Single purpose description")
Show subtitles of the video the user is watching in a movable box on the page, with word lookup and saving, to help them learn a language.

## Permission justifications (Chrome "Permissions justification"; same text for AMO's notes to the reviewer)
- **activeTab** — The popup reads the address of the tab the user clicked the toolbar button on, to know which site to turn on. It also makes that tab a valid target for tab listening, which the user starts by a button.
- **scripting** — After the user allows one site, the extension registers its subtitle-box script for that site only, and removes it when the user turns the site off. It also lists the frames of a page to check there is no protected video before listening.
- **storage** — Saves the user's settings, saved words and (for one tab, in session storage) their own subtitle file. All stay on the device.
- **tabCapture (optional, Chrome)** — Only when the user presses "Find the offset by listening": hears the audio of that one tab to match it with the user's own subtitle file. The sound is analysed on the device (speech / no speech), never recorded, stored or sent. Ends by itself after at most 3 minutes.
- **offscreen (optional, Chrome)** — Needed to analyse the tab's sound (an extension page cannot do it in the background). Used only while listening, and closed at the end.
- **Optional host access `https://*/*` and `http://*/*`** — The extension needs to run on whichever video site the user chooses, which cannot be known in advance, so it declares these as OPTIONAL and asks for ONE site at a time, when the user turns it on there; it gives the access back when they turn it off. `http` is for home media servers on a local network address. Nothing is requested at install.
- **Remote code** — None. All code is in the package. Extension pages run with `script-src 'self'`.

## Data-use answers
- **Do you collect or sell user data?** No. No analytics, no telemetry, no advertising, no third-party code, no data sold or shared for creditworthiness or ads.
- **Stays on the device:** settings, saved words, the user's own subtitle file (session only), the dictionary (packaged), the subtitle text read from the page (kept in memory while the page is open; the last lines are kept only so that the user can go back).
- **Tab audio:** analysed locally to time the user's file; never recorded, stored or transmitted.
- **Linked phone (optional, Chrome):** when the user pairs their own phone, the subtitle lines of the shared tab (and their film title field), the playback position and the phone's commands are sent to the phone through the project's relay (a Cloudflare Worker). They are end-to-end encrypted with a key that only the two devices hold; the relay forwards bytes and cannot read them. The relay can technically see the room id (derived, one-way), message sizes, timing and the network address of the connection, as any server does. Nothing is stored by the relay. Sharing exists only while the user shares a tab and stops when they stop it or unlink.
- **Chrome dashboard data types:** Website content (subtitle text read from the page) is processed on the device and, only if the user links a phone, sent encrypted to their own device. If the dashboard counts that as "collection", declare "Website content" with the purposes "app functionality" and no sale or other use. Certify Limited Use.
- **AMO built-in consent:** manifest says `data_collection_permissions: required: ["none"]`.
- **Privacy policy:** `docs/store/privacy-en.md` (publish it at a public URL, see PUBLICAR.md).

## Firefox AMO notes
Categories: "Language Support" and "Photos, Music & Video" (up to two). The Firefox build has no tab listening and no phone linking, and says so in its popup; remove those bullets from the AMO description (see "Firefox version" below).

### Firefox version of the "What it does" list
Same as above without the sentence about listening to the tab and without "Optional: link your phone". In the privacy part, delete "Nothing is sent anywhere unless you link your phone; …" and write "Nothing is sent anywhere."
