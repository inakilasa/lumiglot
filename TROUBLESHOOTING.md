# Troubleshooting

Use this guide when the lumiglot extension does not load, translation or speech recognition fails, or saved words and progress do not appear where you expect. Start with the smallest page and shortest text that still show the problem.

## Record your setup first

Note your browser and version, operating system, lumiglot version or commit, target and native languages, and whether you used the extension, the web app, or a local development build. Keep the exact error message, but remove private page content and account details before sharing it.

## The extension does not load

1. Reload the extension from the browser extensions page, then reload the tab you are testing.
2. Confirm that the extension is enabled for the site and that site access permissions allow it to run there.
3. Try a simple public page. Some browser internal pages and restricted sites do not allow extensions to run.
4. If you built lumiglot yourself, rebuild the extension and load the new build rather than an older unpacked folder.

## Translation fails or looks wrong

- Check the selected target and native languages before changing other settings.
- Try a short sentence with no formatting. If that works, add links, code, or mixed language text back in small parts.
- Confirm whether the page content changed after translation started, for example through infinite scrolling or a live update.
- Note the source sentence, expected meaning, and actual translation when you report a language problem.

## Speech recognition problems

- Confirm that the browser has microphone permission for the site and that the correct input device is selected.
- Test in a quiet room with a short phrase before testing longer speech.
- Check whether the problem affects one language only or every language you try.
- Record the browser, language, and whether recognition produced no text, partial text, or the wrong text.

## Saved words or progress are missing

- Confirm that you are using the same browser profile and the same lumiglot surface as before.
- Check whether private browsing, cleared site data, or a different extension build could explain the difference.
- Export or back up learning data before clearing storage or reinstalling, where the app offers that option.

## Reporting a problem

Open an issue with the setup details above, the steps to reproduce the problem, the expected result, and the actual result. Do not include private messages, account details, or copyrighted page text beyond the short example needed to show the problem.
