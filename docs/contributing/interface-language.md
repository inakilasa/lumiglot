# Translate the app (interface language)

This is the easiest way in: no programming, only careful writing. It changes the language of buttons and messages in the app. It is not the language you *learn* (for that, see [language-pack.md](language-pack.md)).

## What you need
- You write the language well, and you can use the app in it for a few minutes to check.
- A GitHub account. If you cannot use git, open an issue and attach your file; a maintainer will add it.
- The set-up in [the guides index](README.md) if you want to see the result.

## Steps (the PWA)
The texts live in `apps/pwa/src/i18n/`: `en.json` (the source) and `es.json`. Every key must exist in every file; the build fails otherwise.
1. **Copy English:** `cp apps/pwa/src/i18n/en.json apps/pwa/src/i18n/<code>.json` (`fr`, `de`, … two letters).
2. **Translate every value**, never the keys. Keep `{n}`, `{time}`, `{code}` and similar placeholders exactly as they are; you may move them inside the sentence. Keep sentences short and plain. Do not leave an empty value (a test fails).
3. **Add the language's own name** under a new key in all catalogs, written in that language: `"language.<code>": "Français"` next to `"language.es"` in `en.json`, `es.json` and your file. The switcher shows each name in its own language.
4. **Register it** in `apps/pwa/src/i18n/i18n.ts`: import the file, add the code to `LOCALES`, and add it to `catalogs`: `const catalogs = { en, es, fr }`. Then the app picks it automatically when the browser's language is `fr` (see `pickLocale`).
5. **Fix the test** if it used your language as an example of an "unsupported" one: `pickLocale` cases in `i18n.test.ts` use `ja` and `ko` for that on purpose.
6. **Regional Spanish and other variants:** use the plain code (`es`) for the common form. Say in the PR which region you wrote for.

The browser extension has its own, smaller texts in `apps/extension/src/shared/i18n*.ts` (English and Spanish, written as TypeScript). Translating those needs a few code changes (`pickLanguage` returns only `en` or `es`). Do the PWA first and open an issue for the extension; it is tracked in the [roadmap](../ROADMAP.md).

## Test it
```bash
pnpm vitest run apps/pwa/src/i18n
pnpm typecheck
pnpm verify
```
The tests check: same keys in every file, no empty value, and the language picker.

## Check it by hand
```bash
pnpm dev:pwa
```
Open the address it prints. Under **Settings** (or Home) choose your language with the switcher and walk through Home, Watch, Saved, Review and Settings. Look for text that does not fit a button, sentences that sound like a machine, and placeholders that show as `{n}`. Run the app at a narrow phone width (360 px) as well.

## Common mistakes
- Translating a key (`"nav.home"`) instead of its value.
- Deleting or adding a placeholder: `"Show all ({n})"` must keep `{n}`.
- Machine translation pasted without reading it. Say in the PR if you used any, and read it all.
- Forgetting `"language.<code>"` in `en.json` and `es.json`: `pnpm typecheck` fails.
- Changing `en.json` wording in the same PR. Keep translation and editing apart.

## PR checklist
- [ ] New file has all keys, placeholders kept, nothing empty
- [ ] `language.<code>` added to every catalog, language registered in `i18n.ts`
- [ ] `pnpm verify` green
- [ ] You tried the app in your language at phone width; screenshot in the PR
- [ ] You wrote it yourself or checked every line (say which)
