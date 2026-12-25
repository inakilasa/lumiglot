# Store material (M8-T6)

| File | What |
|---|---|
| `listing-es.md`, `listing-en.md` | name, short and full description, single purpose, permission justifications, data-use answers |
| `privacy-es.md`, `privacy-en.md` | privacy policy pages (Markdown; the stores want a public URL) |
| `PUBLICAR.md` | checklist in Spanish for the maintainer (M8-T7). Nothing was published, no account created |
| `images/` | pictures made from our own test page (own clip, invented lines; no real service) |

## Pictures: what the stores need (read 2026-12-25 in developer.chrome.com/docs/webstore/images and /cws-dashboard-listing)
| Picture | Chrome Web Store | Firefox AMO | Made here |
|---|---|---|---|
| Icon | 128×128 PNG (96×96 artwork + 16 px transparent margin) | 32×32 and 64×64, PNG or JPEG | `images/icon-128.png`; the package has 16/32/48/128 (`apps/extension/public/icons`). The 128 px one has no extra margin: the mark fills the square — check in the dashboard preview; 64×64 for AMO is not made (the 128 px one can be scaled down) |
| Screenshots | 1–5, 1280×800 (or 640×400), square corners, no padding. Required: at least one | no count limit; 1280×800 recommended (1.6:1) | 3 per language, 1280×800 (the Spanish and English sets differ only in the word panel's button labels; the page and the subtitle lines are the same test material): `{es,en}-1-two-lines`, `-2-hard-words`, `-3-word-panel` |
| Small promo tile | optional, 440×280 PNG/JPEG (not localised) | — | not made |
| Marquee | optional, 1400×560 PNG/JPEG | — | not made |
| Video | optional (YouTube) | — | not made |

Limits of the pictures: they show our test page (its title "Lumiglot test page" is visible) with invented subtitle
lines, a generated clip and the box. They show no real service. The popup is not in them (it is a small window).
Make them again with `e2e-ext/store-shots.spec.ts` (needs the Docker image, see the file's header); the icons with
`scripts/make-extension-icons.mjs`.

## Store rules found (and not found)
Found: only the icon and one screenshot are required (Chrome); a single narrow purpose; a justification for each
permission; broad host patterns "may take longer" to review; no more than five brands listed in a description and
keep keyword repeats low (spam policy); "don't represent that your product is authorized by, endorsed by, or produced
by another company"; Firefox: summary up to 250 characters, privacy policy needed "If your add-on makes use of
personal data", source-code submission needed for minified or generated code, `data_collection_permissions` with
`required: ["none"]`.
NOT found in the pages read (check in the dashboards): the Chrome registration fee amount, the 132-character summary
limit and the name length limits (the 132 limit comes from the task's brief), Firefox's accepted format of
`gecko.id` and whether `.invalid` is accepted.
