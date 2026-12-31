# Fonts

| File | Font | Source (official repository) | Commit | Licence |
|---|---|---|---|---|
| `lumiglot.woff2` | Figtree, variable (`wght` 300–900), `ofl/figtree/Figtree[wght].ttf` | https://github.com/google/fonts | `979fa3c` | SIL OFL 1.1, `apps/pwa/public/licenses/OFL-Figtree.txt` |

Downloaded 2026-12-31 from the repository above only. The licence lives in the app's `public/` so that it is published next to the font, as the OFL asks; the extension's build copies it too (`wxt.config.ts`).

**Reserved Font Name:** the licence declares none (its copyright line has no "with Reserved Font Name"), so the subset may keep the original name. The file and the CSS family (`Lumiglot`) carry our own name anyway, so nobody mistakes the subset for the complete font; the name table inside the file is left as the authors wrote it (copyright and licence lines included).

**What was changed (subset with fontTools `pyftsubset`, WOFF2):** Basic Latin, Latin-1 Supplement, Latin Extended-A, Romanian comma letters, general punctuation (dashes, quotes, ellipsis, bullets), €, ™, arrows, minus. Layout features kept: kern, liga, calt, ccmp, locl, mark, mkmk, tnum, case. Covers Spanish, English, French, German, Italian and Portuguese. Any other character (Figtree has no ♪) falls back to the system font (`system-ui`).

Command (fonttools 4.x):
```
pyftsubset 'Figtree[wght].ttf' --flavor=woff2 \
  --unicodes="U+0020-007E,U+00A0-00FF,U+0100-017F,U+0218-021B,U+02BC,U+02C6,U+02DC,U+2010-2027,U+2030-203A,U+2044,U+20AC,U+2122,U+2190-2193,U+2212,U+266A-266B" \
  --layout-features='kern,liga,calt,ccmp,locl,mark,mkmk,tnum,case'
```
