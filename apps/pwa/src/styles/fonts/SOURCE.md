# Fonts

| File | Font | Source (official repository) | Commit | Licence |
|---|---|---|---|---|
| `lumiglot-text-Regular.woff2`, `lumiglot-text-Bold.woff2` | Atkinson Hyperlegible Next, Regular and Bold (`fonts/ttf/`) | https://github.com/googlefonts/atkinson-hyperlegible-next | `7925f50` | SIL OFL 1.1, `apps/pwa/public/licenses/OFL-AtkinsonHyperlegibleNext.txt` |
| `lumiglot-time-Medium.woff2` | Atkinson Hyperlegible Mono, Medium (`fonts/ttf/`) | https://github.com/googlefonts/atkinson-hyperlegible-next-mono | `154d503` | SIL OFL 1.1, `apps/pwa/public/licenses/OFL-AtkinsonHyperlegibleMono.txt` |

Downloaded 2026-12-26 from the repositories above only. The licences live in `public/` so that they are published next to the fonts, as the OFL asks.

**Reserved Font Name:** neither licence declares one (checked: the copyright line has no "with Reserved Font Name"), so the subsets may keep the original names. The files (`lumiglot-text`, `lumiglot-time`) and the CSS families (`Lumiglot Text`, `Lumiglot Time`) carry our own names anyway, so nobody mistakes the subsets for the complete fonts; the name table inside the files is left as the authors wrote it (copyright and licence lines included).

**What was changed (subset with fontTools `pyftsubset`, WOFF2):**
- Text: Basic Latin, Latin-1 Supplement, Latin Extended-A, Romanian comma letters, general punctuation (dashes, quotes, ellipsis, bullets), €, ™, arrows, minus, musical notes ♪ ♫ (used in subtitles). Layout features kept: kern, liga, calt, ccmp, locl, mark, mkmk, tnum, case. Covers Spanish, English, French, German, Italian and Portuguese.
- Time: Basic Latin, no-break space, thin space, minus (timecodes and seconds).
- Any other character falls back to the system font (`system-ui`).

Command (fonttools 4.x):
```
pyftsubset AtkinsonHyperlegibleNext-<Weight>.ttf --flavor=woff2 \
  --unicodes="U+0020-007E,U+00A0-00FF,U+0100-017F,U+0218-021B,U+02BC,U+02C6,U+02DC,U+2010-2027,U+2030-203A,U+2044,U+20AC,U+2122,U+2190-2193,U+2212,U+266A-266B" \
  --layout-features='kern,liga,calt,ccmp,locl,mark,mkmk,tnum,case'
pyftsubset AtkinsonHyperlegibleMono-Medium.ttf --flavor=woff2 --unicodes="U+0020-007E,U+00A0,U+2212,U+2009"
```
