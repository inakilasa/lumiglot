# Lumiglot — Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Vision
Learn a language with any film or series, on any screen. Your phone listens, syncs the subtitles by itself and teaches you only what *you* need to follow the story.

## Who it is for
- Intermediate learners (A2–C1) who want to watch real content but get lost.
- People who watch on a TV, cinema or laptop and want help on the phone without covering the screen.
- Anki / spaced-repetition users who want context-rich cards.

## Differentiators (what nobody does together)
1. **Any screen**: second-screen mode synced by listening (no streaming integration needed).
2. **Level-aware**: highlights only what you probably don't know + what is critical for the plot.
3. **Recap modes**: plot recaps and language recaps at the right moments.
4. **Targeted grammar**: prioritise phrasal verbs, irregular verbs, idioms, slang, false friends, tenses.
5. **Local-first & open**: no account, no telemetry, audio stays on device, bring your own LLM (API key or Ollama).

## Learn from the best (benchmark)
| Tool | Take this | Avoid this |
|---|---|---|
| Language Reactor | Dual subtitles, frequency-coloured words, Anki export | Desktop only, word saving behind paywall, aging UI |
| Trancy | AI grammar explanations, shadowing + pronunciation, mobile apps | Weak vocabulary keeping |
| Migaku | Cards with sentence + audio + screenshot; comprehension estimate from known words | No free tier, heavy setup |
| LingQ | Per-word status (new / learning / known) that colours the text | Closed ecosystem |
| asbplayer (OSS) | Any subtitle file over any video; sentence mining to Anki | Desktop/browser focused |
| ffsubsync / alass (OSS) | Audio-based subtitle sync via speech/silence alignment | CLI only |
| Anki / FSRS | Open, proven scheduler | — |

Sources checked Dec 2026: comparisons at lingokeep.com, linglass.app, trancy.org (vendor blogs, may be biased). Re-check before claiming in README.

## Feature catalogue
### Catalog & subtitles
- Search titles via TMDB (keep IMDb id for cross-reference). Seasons/episodes, original language, runtime.
- Subtitle sources as plugins: OpenSubtitles (user key), Subdl, Podnapisi, manual .srt/.vtt upload.
- Best-track picker (runtime match, fps, rating). Difficulty index per title (vocab, words/min, slang).

### Sync
- Manual: ±0.5 s, "tap when you hear this line", jump to minute.
- Auto (listening): cheap speech/silence alignment first, Whisper (on device) to confirm; periodic re-checks; pause detection.
- Initial locate: find the current minute from a 10 s sample.

### Display
- Dual subtitles (target + native), sentence-aligned. Progressive mode: native line hidden/blurred/tap-to-reveal as level rises.
- Highlight levels: unknown only / priorities only / all. Fonts, size, colours, position.

### Understanding
- Tap word/phrase → freeze (phone) or pause (extension) + LLM explanation at your level: meaning in context, register, why it is said so, pronunciation, examples.
- "What just happened?": plain-language summary of the last 2 minutes.
- Slow replay / TTS of the line.

### Vocabulary & review
- Known-word model per user (placement test + frequency + explicit marks + review results).
- Save word/phrase with sentence, title and timestamp. FSRS review. Anki export (.apkg/CSV).
- Pre-watch: 10 key words for the next episode. Post-watch: 5-minute quiz.

### Modes
| Mode | Behaviour |
|---|---|
| Simultaneous | Live subtitles + highlights, no stops |
| Plot recap | Stops at key plot moments with a short recap |
| Language recap | Stops to explain key structures/words for your level and priorities |
| Shadowing | Repeat the line, compare pronunciation |
| Blind listening | No subtitles unless you ask or fail |
| Post-watch | Quiz on the episode's saved items |

Plot/language stop markers are computed once per subtitle track by the LLM and cached (shareable as a JSON file).

### Extension
- Detects service and title (YouTube, Jellyfin web, and ordinary web video on sites the user turns on; not Netflix, see ADR-0012). Reads on-screen captions when available; otherwise tab-audio sync.
- Overlay in shadow DOM, pause control. Optional pairing with phone (extension plays, phone explains).

### Later
- Stats (minutes, words learned, estimated comprehension), streaks, "your next series" by level, accent notes, community word lists, kids mode.

## Operating Context
(From the maintainer's redesign brief, Dec 2026.) The phone is in the hand or on the sofa, in the dark, next to the TV. The person watches the film, not the app: one-second glances and a thumb tap. The subtitle is the protagonist. A newcomer must be following a film in under a minute; an expert keeps all the power (two interface modes: simple by default, advanced by a switch in Settings). Target device to respect: iPhone 13 with little memory (nothing heavy starts by itself).

## Capabilities and Constraints
- English, French, Italian and Spanish have a full language pack (word frequency, hard words, expressions); the offline dictionaries are English→Spanish, French→Spanish, Italian→Spanish and Spanish→English. Only languages with a full pack are offered to learn; the others stay as "my language", with their limits stated.
- Local-first: no accounts, no telemetry, keys typed by the user and kept on the device. Works offline after the first load; initial JS ≤ 250 KB gzip; strict CSP.
- The black view is pure #000 with subtitles only, opened by hand.

## Brand Commitments
- Name: Lumiglot. Voice: plain, exact, no marketing phrases, no celebrations; buttons say exactly what they do. Interface in English and Spanish (Spain, tú).
- Not to imitate: Netflix or Language Reactor interfaces.

## Product Principles
1. The subtitle first: everything else waits behind it.
2. Glanceable in the dark: legible in one second, reachable with a thumb.
3. Simple by default, nothing removed: advanced power is one switch away.
4. Honest: say what works, what does not yet, and what leaves the device.

## Accessibility & Inclusion
Contrast AA, keyboard, visible focus, 44 px touch targets, 200 % text without sideways scroll. See `docs/ACCESSIBILITY.md`.

## Non-goals
- Hosting or streaming video. Bypassing DRM. Selling subtitles. User accounts in v1.
