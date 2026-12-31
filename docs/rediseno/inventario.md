# Inventario de la interfaz antes del rediseño

Hecho sobre `antes-del-rediseno` (31b8e3c) antes de cambiar nada. Primero, las funciones por pantalla con su archivo; después, cada texto que la app muestra, por archivo (controles, ajustes y mensajes), generado de `apps/pwa/src`. Al final del rediseño es la lista de comprobación: «Dónde queda ahora» se rellena en el PR.

## Rutas (pantallas) — `src/App.tsx`
| Pantalla | Archivo | Cómo se llega hoy |
|---|---|---|
| Inicio (`home`): aviso de versión nueva, lema, historial (3), progreso | `App.tsx`, `update/UpdateNotice.tsx`, `history/HistoryList.tsx`, `stats/ProgressSection.tsx` | nav «Home» (por defecto) |
| Ver (`watch`): Jellyfin, historial (5), buscar título, temporada/episodio, subtítulos, línea nativa, listo | `watch/*`, `jellyfin/JellyfinWatchPanel.tsx` | nav «Watch» |
| Reproductor (`player`) | `player/PlayerScreen.tsx` | nav «Player» (solo con película abierta) |
| Guardadas (`saved`): importar palabras, exportar .apkg / texto Anki, practicar en voz alta, quitar | `saved/SavedScreen.tsx`, `saved/ImportWords.tsx`, `shadow/*` | nav «Saved» |
| Repaso (`review`) FSRS | `review/ReviewScreen.tsx` | nav «Review» |
| Test de nivel (`placement`) | `placement/PlacementScreen.tsx` | nav «Level test» |
| Ajustes (`settings`): dispositivos, Jellyfin, TMDB, OpenSubtitles (+ sesión), borrar todo, atribuciones | `settings/*`, `jellyfin/JellyfinSettings.tsx` | nav «Settings» |
| Dispositivos vinculados (`devices`) | `link/LinkedDevicesScreen.tsx` | Ajustes → Dispositivos; enlace `#pair=` lo abre directo |
| Pantalla de subtítulos (`screen`, tablet/tele) | `link/ScreenModeScreen.tsx` | desde Dispositivos o la barra `FilmBanner` |
| Selector de idioma de la interfaz | `LanguageSwitcher.tsx` | pie de todas las pantallas |
| Pantalla que falla al cargar (chunk perdido) | `lazy/ScreenBoundary.tsx` | automática |

## Reproductor — `src/player/PlayerScreen.tsx` (todo en una columna)
- Título, reloj, dificultad del título (`DifficultyBadge`).
- Subtítulo actual (`SubtitleView`, `CueLine`), línea anterior opcional, línea en mi idioma (`NativeLine`: auto/siempre/borrosa/oculta/no), palabras difíciles resaltadas.
- Tocar palabra → `WordPanel` + `DictionaryEntries`: significado, Guardar palabra/frase.
- Tira de glosario (`GlossaryStrip`) y glosario en escucha a ciegas (`BlindGlossary`).
- «Subtítulos elegidos: … Cambiar subtítulos».
- Últimas líneas (`RecentLines`) con guardar y revelar (a ciegas).
- Vista negra (`FocusControls`, `useFocusControls`): entrar/salir, mostrar/ocultar controles, Escape.
- Modo de subtítulos (`ModePicker`: original / + mi idioma / + palabras difíciles) con aviso y reintento del diccionario.
- Escuchar sin subtítulos (`BlindControls`), contadores, aviso si hay pantalla vinculada.
- Nivel (`LevelPicker`), Preferencias de visualización (`DisplayPrefs`: resaltado, línea anterior, línea nativa, tamaño de letra).
- Línea de origen Jellyfin (`jellyfin/JellyfinLine.tsx`), estado de vinculación (`link/LinkStatusLine.tsx`).
- Reloj manual (`ClockButtons`: −0,5 s / Pausa / +0,5 s).
- Escuchar la película (`mic/ListenPanel.tsx`): empezar/parar, privacidad, errores del micro, «Identificar de nuevo», buscar (`search/SearchView`), modelo de voz (`AsrModelPanel`, `AsrOffer`, `AsrDownload`, `AsrOtherModels`, `AsrManualChoice`, `GpuUpgrade`, `CrashNote`), ahorro de batería, diagnóstico (`DiagnosticsPanel`, copiar informe).
- Archivo para la tele (`export/TvExportPanel.tsx`, `TvExportForm`, `TvPreview`).
- Sincronizar a mano (`SyncControls`): línea anterior/siguiente, «Oigo esta línea ahora», saltar a un minuto (`JumpToTime`).
- Pantalla siempre encendida (`useWakeLock`), estadísticas de minutos (`useWatchStats`).

## Otras piezas
- Historial (`history/*`): retomar, posición (desde donde iba / desde el principio), siguiente episodio, quitar, borrar lista con confirmación.
- Progreso (`stats/*`): minutos, gráfico semanal, tabla, rachas, escucha a ciegas.
- Dispositivos (`link/*`): QR, código, pegar enlace, escanear, comparar código, confirmar, renombrar, usar aquí, mando a distancia, modo pantalla, avisos.
- Jellyfin (`jellyfin/*`): conectar (dirección, Quick Connect, clave), desconectar, sesiones, seguir la película.
- Claves (`settings/KeyField.tsx`, `OpenSubtitlesLogin.tsx`): guardar, probar, quitar, iniciar/cerrar sesión.
- Actualización (`update/*`): «Actualizar ahora» sin recargar sola.


Claves totales: 687; usadas por archivo: 685; sin localizar por nombre literal: 2


### App.tsx

- [ ] `app.status` — Early preview: subtitles and sync work, but details may still fail or change.
- [ ] `app.tagline` — Learn a language with any film or series, on any screen.
- [ ] `app.title` — Lumiglot
- [ ] `nav.label` — Main
- [ ] `nav.home` — Home
- [ ] `nav.settings` — Settings
- [ ] `nav.watch` — Watch
- [ ] `nav.player` — Player
- [ ] `nav.saved` — Saved
- [ ] `nav.placement` — Level test
- [ ] `nav.review` — Review
- [ ] `nav.devices` — Linked devices

### LanguageSwitcher.tsx

- [ ] `language.label` — Interface language
- [ ] `language.en` — English
- [ ] `language.es` — Español

### asr/fit/fit-facts.ts

- [ ] `asr.fit.estimate` — This is an estimate, not a guarantee.

### export/TvExportForm.tsx

- [ ] `tv.intro` — Save a subtitle file made from your own subtitles, prepared for your level, and put it next to the film so the
- [ ] `tv.kind` — What the file shows
- [ ] `tv.prepare` — Show a preview
- [ ] `tv.shift` — Move the file in time (seconds)
- [ ] `tv.shift.hint` — Leave it at 0 unless the film file on your TV starts earlier or later than these subtitles. Positive = subtitl
- [ ] `tv.title` — Subtitle file for a TV
- [ ] `tv.kind.dual` — Original + my language
- [ ] `tv.kind.originalPlusWords` — Original + hard words with their meaning
- [ ] `tv.kind.wordsOnly` — Only the hard words with their meaning
- [ ] `tv.needNative` — Add subtitles in your language first (Watch screen).
- [ ] `tv.needSpanish` — Hard words are translated into Spanish only for now.
- [ ] `tv.needWords` — The word list and the offline dictionary are not ready (or not available for this language).
- [ ] `tv.refused.provider` — Saving a file is only offered for subtitle files you uploaded yourself: the terms of the site these subtitles 
- [ ] `tv.refused.nativeProvider` — The lines in your language came from a site whose terms could not be read yet, so this file is only offered fo
- [ ] `tv.preview` — Preview of the file
- [ ] `tv.empty` — Nothing to show with this choice and your level.
- [ ] `tv.save` — Save file
- [ ] `tv.outcome.shared` — Shared. Choose where to keep the file.
- [ ] `tv.outcome.downloaded` — Download started. If nothing appears, check your downloads.
- [ ] `tv.outcome.cancelled` — Cancelled.
- [ ] `tv.outcome.error` — The file could not be saved on this device.
- [ ] `tv.howto` — Copy the file next to the film (a USB stick, or the Jellyfin or Kodi folder). Rename it so its name starts lik
- [ ] `tv.count` — Subtitles in the file:

### export/TvExportPanel.tsx

- [ ] `tv.title` — Subtitle file for a TV

### export/TvPreview.tsx

- [ ] `tv.count` — Subtitles in the file:
- [ ] `tv.empty` — Nothing to show with this choice and your level.
- [ ] `tv.howto` — Copy the file next to the film (a USB stick, or the Jellyfin or Kodi folder). Rename it so its name starts lik
- [ ] `tv.preview` — Preview of the file
- [ ] `tv.save` — Save file

### history/ClearConfirm.tsx

- [ ] `history.clear` — Clear the list
- [ ] `history.clearAsk` — Clear the whole list? Only the list is cleared: saved subtitles, words and cards stay on this device.
- [ ] `history.clearNo` — Cancel
- [ ] `history.clearYes` — Yes, clear it

### history/HistoryFooter.tsx

- [ ] `history.clear` — Clear the list
- [ ] `history.less` — Show fewer
- [ ] `history.more` — Show all ({n})
- [ ] `history.seeAll` — See all

### history/HistoryItem.tsx

- [ ] `history.continue` — Continue
- [ ] `history.file` — Own subtitle file
- [ ] `history.next` — Next: {code}
- [ ] `history.nextMissing` — That episode was not found.
- [ ] `history.remove` — Remove
- [ ] `history.removeLabel` — Remove {title} from the list

### history/HistoryList.tsx

- [ ] `history.empty` — Nothing here yet. The films and series you open will appear here.
- [ ] `history.listLabel` — Recently watched titles
- [ ] `history.title` — Recently watched

### history/HistoryStatus.tsx

- [ ] `history.removed` — Removed {title} from the list. Its saved subtitles stay on this device.
- [ ] `history.undo` — Undo

### history/PositionChoice.tsx

- [ ] `history.fromStart` — From the beginning
- [ ] `history.resumeFrom` — Continue from {time}

### i18n/useI18n.ts

- [ ] `app.title` — Lumiglot

### jellyfin/JellyfinConnect.tsx

- [ ] `jellyfin.address` — Your Jellyfin server address
- [ ] `jellyfin.cancel` — Cancel
- [ ] `jellyfin.check` — Check
- [ ] `jellyfin.checking` — Checking the server…
- [ ] `jellyfin.codeHelp` — On another device where Jellyfin is open with your user, go to Settings > Quick Connect and type this code. It
- [ ] `jellyfin.codeLabel` — Quick Connect code
- [ ] `jellyfin.confirm` — Is this your server?
- [ ] `jellyfin.connect` — Yes, connect
- [ ] `jellyfin.httpsHelp` — Lumiglot follows the time of what plays on your own Jellyfin server, without the microphone. It only works wit
- [ ] `jellyfin.problem.credentials` — Remove the user name and password from the address.
- [ ] `jellyfin.problem.empty` — Type your server's address.
- [ ] `jellyfin.problem.expired` — The code expired. Start again.
- [ ] `jellyfin.problem.extra` — Remove what follows "?" or "#" in the address.
- [ ] `jellyfin.problem.invalid` — That address is not valid.
- [ ] `jellyfin.problem.notHttps` — It must start with https://. The browser blocks http addresses.
- [ ] `jellyfin.problem.other` — The server answered something unexpected. Is it a Jellyfin server?
- [ ] `jellyfin.problem.qcOff` — Quick Connect is off on your server. An administrator can turn it on in Dashboard > General > "Enable Quick Co
- [ ] `jellyfin.problem.refused` — The server refused the connection.
- [ ] `jellyfin.problem.unreachable` — The server cannot be reached. Check that the address is https with a valid certificate, that the server is on,
- [ ] `jellyfin.unnamed` — (no name)
- [ ] `jellyfin.waiting` — Waiting for you to approve the code…

### jellyfin/JellyfinLine.tsx

- [ ] `jellyfin.command.failed` — The command could not be sent to your server.
- [ ] `jellyfin.command.pending` — Sending the command to your TV…
- [ ] `jellyfin.command.refused` — Your TV does not accept this command. Use its remote.
- [ ] `jellyfin.command.unconfirmed` — Your TV has not confirmed the command. If nothing happened, try again or use its remote.
- [ ] `jellyfin.findSubtitles` — Find its subtitles
- [ ] `jellyfin.lookAgain` — Look again
- [ ] `jellyfin.noCommands` — Your TV does not take commands from here: use its remote. The subtitles still follow it.
- [ ] `jellyfin.nowPlaying` — Now playing:
- [ ] `jellyfin.paused` — paused
- [ ] `jellyfin.status.ended` — Nothing plays on Jellyfin any more
- [ ] `jellyfin.status.following` — The time comes from Jellyfin
- [ ] `jellyfin.status.signedOut` — Jellyfin ended the session. Connect again in Settings
- [ ] `jellyfin.status.starting` — Connecting to Jellyfin…
- [ ] `jellyfin.status.trouble` — Cannot reach your Jellyfin server; retrying
- [ ] `jellyfin.stop` — Stop following Jellyfin

### jellyfin/JellyfinSettings.tsx

- [ ] `jellyfin.connectedTo` — Connected to
- [ ] `jellyfin.disconnect` — Disconnect
- [ ] `jellyfin.disconnected` — Disconnected. The session was ended on your server and deleted here.
- [ ] `jellyfin.disconnectedLocal` — Deleted from this device, but the server could not be told. If you like, remove "Lumiglot" in Jellyfin's Dashb
- [ ] `jellyfin.framed` — Jellyfin only works with Lumiglot opened directly, not inside another page.
- [ ] `jellyfin.tokenHelp` — The Jellyfin session is kept only on this device and never goes into backups. "Disconnect" also ends it on you
- [ ] `jellyfin.unnamed` — (no name)

### jellyfin/JellyfinWatchPanel.tsx

- [ ] `jellyfin.chooseOne` — Several things are playing: pick the one you are watching.
- [ ] `jellyfin.follow` — Follow
- [ ] `jellyfin.look` — See what is playing
- [ ] `jellyfin.lookAgain` — Look again
- [ ] `jellyfin.looking` — Asking your server…
- [ ] `jellyfin.nothingPlaying` — No video is playing with your user right now.
- [ ] `jellyfin.paused` — paused
- [ ] `jellyfin.problem.unreachable` — The server cannot be reached. Check that the address is https with a valid certificate, that the server is on,
- [ ] `jellyfin.watchTitle` — On my Jellyfin

### lazy/ScreenBoundary.tsx

- [ ] `chunk.error` — Something went wrong on this screen. Reloading the app usually fixes it. Your saved data is safe.
- [ ] `chunk.failed` — This part of the app could not load. A new version may have been published while this page was open. Your save
- [ ] `chunk.reload` — Reload the app
- [ ] `link.loading` — Loading…

### link/CodeCompare.tsx

- [ ] `link.code.compareHelp` — Compare it with the other screen before you answer. If it is different, tap “No”: nothing will be shared.
- [ ] `link.code.compareTitle` — Do you see the same number on the other device?
- [ ] `link.code.digitsLabel` — Confirmation number
- [ ] `link.code.no` — No, it is different
- [ ] `link.code.otherSaidYes` — The other device said yes.
- [ ] `link.code.waitingOther` — Waiting for the other device to answer…
- [ ] `link.code.yes` — Yes, it is the same
- [ ] `link.confirm.replaces` — This device is already linked to other devices. It will leave them and join these instead.

### link/CodeEntryForm.tsx

- [ ] `link.cancel` — Cancel
- [ ] `link.code.enterHelp` — On the other device tap “Show a code”. Spaces and dashes do not matter.
- [ ] `link.code.enterLabel` — Code (10 digits)
- [ ] `link.code.enterSubmit` — Continue
- [ ] `link.code.enterTitle` — Type the code from your other device
- [ ] `link.code.error.empty` — Type the code first.
- [ ] `link.code.error.not-digits` — The code has digits only.
- [ ] `link.code.error.too-short` — The code is too short: it has 10 digits.
- [ ] `link.code.error.too-long` — The code is too long: it has 10 digits.
- [ ] `link.code.error.typo` — This code has a typo. Check it on the other device.

### link/CodePanel.tsx

- [ ] `link.action.enterCode` — Type a code
- [ ] `link.action.showCode` — Show a code
- [ ] `link.cancel` — Cancel
- [ ] `link.code.close` — Close
- [ ] `link.code.codeLabel` — Linking code
- [ ] `link.code.connecting` — Connecting…
- [ ] `link.code.enterTitle` — Type the code from your other device
- [ ] `link.code.expiresIn` — Expires in
- [ ] `link.code.retryEnter` — Type a code again
- [ ] `link.code.retryShow` — Show a new code
- [ ] `link.code.showHelp` — On the other device: Settings → Linked devices → “Type a code”. It works for one linking only.
- [ ] `link.code.showTitle` — Type this code on your other device
- [ ] `link.code.waitingEnter` — Looking for the device that shows this code…
- [ ] `link.code.waitingShow` — Waiting for the other device…
- [ ] `link.code.failed.expired` — The code expired. Start again with a new code.
- [ ] `link.code.failed.no-answer` — No device is showing this code. Check it, or show a new code on the other device.
- [ ] `link.code.failed.said-no` — Not linked: you said the numbers are different. Nothing was shared.
- [ ] `link.code.failed.cancelled` — Linking cancelled. Nothing was shared.
- [ ] `link.code.failed.other-said-no` — The other device said the numbers are different. Nothing was shared.
- [ ] `link.code.failed.other-cancelled` — The other device cancelled. Nothing was shared.
- [ ] `link.code.failed.other-expired` — Time ran out on the other device. Nothing was shared.
- [ ] `link.code.failed.crowded` — Another device used this code, so linking stopped. Nothing was shared. Start again with a new code.
- [ ] `link.code.failed.tampered` — The messages were changed on the way, so linking stopped. Nothing was shared. Try again; if it happens again, 
- [ ] `link.code.failed.network` — Could not reach the link server. Try again later, or use the QR or the link.
- [ ] `link.code.failed.internal` — Something went wrong on this device. Try again, or use the QR.
- [ ] `link.code.failed.unconfirmed-after-share` — Your other device may have received the link key but did not confirm it. If you are not sure it was your own d

### link/ConfirmPanel.tsx

- [ ] `link.cancel` — Cancel
- [ ] `link.confirm.body` — It will follow the same film as your other devices. Do this only with your own devices.
- [ ] `link.confirm.replaces` — This device is already linked to other devices. It will leave them and join these instead.
- [ ] `link.confirm.title` — Link this device?
- [ ] `link.confirm.yes` — Link
- [ ] `link.confirm.yesSafari` — Link Safari here
- [ ] `link.safari.body` — If you added Lumiglot to your home screen, that app keeps its own data, apart from Safari. Open Lumiglot from 
- [ ] `link.safari.title` — This opened in Safari

### link/DevicePanel.tsx

- [ ] `link.devices.connected` — Connected
- [ ] `link.devices.lastSeen` — Not connected · last seen
- [ ] `link.devices.none` — No other device has joined yet.
- [ ] `link.devices.otherNames` — Each device's name is changed on that device.
- [ ] `link.devices.title` — Your devices
- [ ] `link.replace` — Unlink all and start again
- [ ] `link.replaceHelp` — Use this if you lost a device or shared the link by mistake: this device gets a new key, and you must link you
- [ ] `link.status.linked` — Linked and working.
- [ ] `link.status.waiting` — Waiting for your other devices. Meanwhile this one works on its own.
- [ ] `link.unlink` — Unlink this device
- [ ] `link.status.full` — There are already 4 devices linked. Unlink one of them first (from that device).
- [ ] `link.status.offline` — No internet. This device works on its own and will rejoin by itself.
- [ ] `link.status.network` — Cannot reach the link server right now. This device works on its own and will keep trying.
- [ ] `link.status.other-tab` — Another tab of Lumiglot on this device is already linked. Use that one, or close it and this one links by itse

### link/FilmBanner.tsx

- [ ] `link.screen.bannerOpen` — is open on another of your devices.
- [ ] `link.screen.open` — Use this device as subtitle screen
- [ ] `link.screen.title` — Subtitle screen

### link/IdlePanel.tsx

- [ ] `link.action.enterCode` — Type a code
- [ ] `link.action.paste` — Paste a link
- [ ] `link.action.scan` — Scan a QR
- [ ] `link.action.show` — Show QR
- [ ] `link.action.showCode` — Show a code
- [ ] `link.actions.help` — On one device tap “Show QR” and scan it with the other, or tap “Show a code” and type it on the other.
- [ ] `link.actions.label` — Link a device
- [ ] `link.camera.retry` — Try again
- [ ] `link.code.unsupported` — This browser cannot link with a short code. Use the QR or paste the link.
- [ ] `link.opened.bad` — The link you opened cannot link this device.
- [ ] `link.camera.denied` — The camera is blocked for Lumiglot. Allow it in your browser's settings and try again, or use “Paste a link”.
- [ ] `link.camera.missing` — No camera could be opened. Use “Paste a link” instead.
- [ ] `link.camera.unsupported` — This browser cannot use the camera here. Use “Paste a link” instead.
- [ ] `link.error.empty` — Paste the link first.
- [ ] `link.error.not-a-link` — This is not a Lumiglot link.
- [ ] `link.error.bad-secret` — This link is incomplete. Copy it again, whole.
- [ ] `link.error.altered` — This link has been changed or cut. Show the QR again on the other device.

### link/LinkFactsPanel.tsx

- [ ] `link.facts.copied` — Copied.
- [ ] `link.facts.copy` — Copy link report
- [ ] `link.facts.failed` — Could not copy. Select the text below and copy it.
- [ ] `link.facts.hint` — Only the link's state and numbers: no key, no room, no subtitle text.
- [ ] `link.facts.none` — Not connected yet.
- [ ] `link.facts.title` — Link report

### link/LinkStatusLine.tsx

- [ ] `link.remote.alone` — Linked, waiting for your other devices. This phone works on its own meanwhile.
- [ ] `link.remote.following` — Linked: a screen follows this film. We cannot control the TV from here, only the subtitles.
- [ ] `link.remote.held` — Looking for the film again. The linked screen waits too.
- [ ] `link.remote.lost` — Link lost. Everything keeps working here; it will reconnect by itself.
- [ ] `link.remote.tooLarge` — The subtitles of this film are too large to send to the screen. Everything else works here.

### link/LinkedDevicesScreen.tsx

- [ ] `link.back` — Back to settings
- [ ] `link.intro` — Link your own devices so they follow the same film: for example, the tablet shows the subtitles and the phone 
- [ ] `link.privacy` — Only link your own devices. They send each other the film's time, its subtitles and your taps, locked with a k
- [ ] `link.screen.help` — This device shows the subtitles of the film open on your phone, big and in sync. The phone stays the remote: y
- [ ] `link.screen.open` — Use this device as subtitle screen
- [ ] `link.screen.title` — Subtitle screen
- [ ] `link.title` — Linked devices

### link/PastePanel.tsx

- [ ] `link.cancel` — Cancel
- [ ] `link.paste.help` — On the other device tap “Show QR”, then “Copy link”, and paste it here.
- [ ] `link.paste.label` — Link from your other device
- [ ] `link.paste.submit` — Link
- [ ] `link.error.empty` — Paste the link first.
- [ ] `link.error.not-a-link` — This is not a Lumiglot link.
- [ ] `link.error.bad-secret` — This link is incomplete. Copy it again, whole.
- [ ] `link.error.altered` — This link has been changed or cut. Show the QR again on the other device.

### link/QrPanel.tsx

- [ ] `link.done` — Done
- [ ] `link.loading` — Loading…
- [ ] `link.qr.alt` — QR code to link another of your devices
- [ ] `link.qr.asText` — Show the link as text
- [ ] `link.qr.copied` — Copied. Paste it on your other device, in “Paste a link”, then copy something else so the key does not stay on
- [ ] `link.qr.copy` — Copy link
- [ ] `link.qr.copyFailed` — Could not copy. Select the link below and copy it.
- [ ] `link.qr.help` — Open Lumiglot on the other device, go to Settings → Linked devices → Scan a QR.
- [ ] `link.qr.keyWarning` — This link is the key to your devices: do not share it with anyone else.
- [ ] `link.qr.linkLabel` — Link for your other device
- [ ] `link.qr.title` — Scan this with your other device

### link/RemoteControls.tsx

- [ ] `link.remote.back` — Back 10 s
- [ ] `link.remote.forward` — Forward 10 s
- [ ] `link.remote.label` — Control the film
- [ ] `link.remote.pause` — Pause
- [ ] `link.remote.play` — Play
- [ ] `link.remote.blocked.not-linked` — Not connected to the other device right now.
- [ ] `link.remote.blocked.no-source` — No device is playing the film right now.
- [ ] `link.remote.blocked.not-supported` — That player does not take this command.
- [ ] `link.remote.blocked.clock-unknown` — Still measuring the time to the other device. Try again in a moment.

### link/RenameField.tsx

- [ ] `link.failed` — Could not save the link on this device (storage blocked?).
- [ ] `link.name.label` — Name of this device
- [ ] `link.name.save` — Save name
- [ ] `link.name.saved` — Name saved.

### link/ScanPanel.tsx

- [ ] `link.scan.privacy` — The image stays on this device; it is only used to read the code.
- [ ] `link.scan.starting` — Opening the camera…
- [ ] `link.scan.stop` — Stop the camera
- [ ] `link.scan.title` — Point the camera at the QR
- [ ] `link.scan.video` — Camera view
- [ ] `link.error.empty` — Paste the link first.
- [ ] `link.error.not-a-link` — This is not a Lumiglot link.
- [ ] `link.error.bad-secret` — This link is incomplete. Copy it again, whole.
- [ ] `link.error.altered` — This link has been changed or cut. Show the QR again on the other device.

### link/ScreenHints.tsx

- [ ] `link.screen.keepOpen` — Keep this screen on and in front: if the system sends the app to the background, the subtitles stop until you 
- [ ] `link.screen.lookupOnly` — Tap a word to look it up. To save it, use your phone.
- [ ] `link.screen.memory` — The subtitles stay only in this screen's memory. They are not saved or exported.
- [ ] `link.screen.saveHere` — Tap a word to look it up and save it on this device.

### link/ScreenModeScreen.tsx

- [ ] `link.screen.leave` — Stop being a subtitle screen
- [ ] `link.screen.title` — Subtitle screen
- [ ] `player.focusEnter` — Black view (hide the controls)
- [ ] `player.focusLeave` — Leave black view
- [ ] `player.hideControls` — Hide controls
- [ ] `player.time` — Film time

### link/ScreenNotice.tsx

- [ ] `link.screen.held` — Your phone is looking for the film again. The subtitles are on hold until it finds it.
- [ ] `link.screen.isSource` — This device is the one with the film open, so it is the remote. Open the screen mode on your other device.
- [ ] `link.screen.lost` — Your phone went quiet. The subtitles go on from the last time they had; they may be off if the film was paused
- [ ] `link.screen.lostTab` — The shared browser tab stopped sending the film (closed, or no longer shared). The subtitles go on from the la
- [ ] `link.screen.noSource` — The device that was following the film has left. Open the film again on your phone.
- [ ] `link.screen.noSourceTab` — The browser tab is no longer shared. Share it again from the Lumiglot button in the browser.
- [ ] `link.screen.noTrack` — The phone could not send the subtitles of this film (they may be too large).
- [ ] `link.screen.noTrackTab` — The browser tab could not send the subtitles of this film (they may be too large).
- [ ] `link.screen.offline` — No connection. The subtitles go on by themselves and fix themselves when the connection comes back.
- [ ] `link.screen.waitingCues` — Getting the subtitles from your phone…
- [ ] `link.screen.waitingCuesTab` — Getting the subtitles from the browser tab…
- [ ] `link.screen.waitingPhone` — Waiting for a linked device with a film open. Open a film on your phone and tell it where the film is (listen,

### link/UseHereButton.tsx

- [ ] `link.useHere` — Use it here

### link/usePairing.ts

- [ ] `link.already` — This device is already linked with that one.
- [ ] `link.code.linked` — Linked. The other device is now in the list.
- [ ] `link.failed` — Could not save the link on this device (storage blocked?).

### link/usePairingActions.ts

- [ ] `link.failed` — Could not save the link on this device (storage blocked?).
- [ ] `link.replaceConfirm` — Unlink all? Every other device stops following this one until you link it again with the new QR.
- [ ] `link.unlinkConfirm` — Unlink this device? It will stop following your other devices and forget the link.
- [ ] `link.unlinked` — This device is no longer linked.

### mic/AsrDownload.tsx

- [ ] `asr.cancel` — Cancel download
- [ ] `asr.download` — Download speech model
- [ ] `asr.progress` — Downloading the speech model
- [ ] `asr.error.network` — The download failed or was corrupted. Check your connection and try again.
- [ ] `asr.error.storage` — There is not enough free space on this device to store the model.
- [ ] `asr.error.unavailable` — Speech recognition is not available in this browser.

### mic/AsrManualChoice.tsx

- [ ] `asr.manual.auto` — Let the app choose again
- [ ] `asr.manual.cancel` — Cancel
- [ ] `asr.manual.confirm` — Choose it anyway
- [ ] `asr.manual.none` — Use no speech model (sound pattern only)
- [ ] `asr.manual.risk` — It may close the page or fall behind the film. You can change this here at any time.
- [ ] `asr.manual.title` — Choose another model
- [ ] `asr.manual.use` — Use
- [ ] `asr.manual.warning` — Warning:
- [ ] `asr.skip.crashed` — the page seems to have closed with it last time.
- [ ] `asr.skip.slow-here` — it could not keep up on this device.
- [ ] `asr.skip.apple-whisper` — on iPhone and iPad it closed the page before.
- [ ] `asr.skip.too-big` — it probably needs more memory than this device gives a web page.
- [ ] `asr.skip.too-slow` — this device is probably too slow for it.
- [ ] `asr.skip.no-space` — there is not enough free storage for it.

### mic/AsrModelPanel.tsx

- [ ] `asr.delete` — Delete speech model
- [ ] `asr.help` — Helps find the film position in quiet or repetitive scenes by understanding the words. Without it, the phone f
- [ ] `asr.inUse` — In use:
- [ ] `asr.ready` — Speech model ready on this device. Once the app has loaded it, it works offline.
- [ ] `asr.title` — Speech recognition (optional)

### mic/AsrOffer.tsx

- [ ] `asr.none.body` — Listening uses the sound pattern only. It still finds the film, just less surely in quiet or repetitive scenes
- [ ] `asr.none.language` — None of the models for this language runs safely on this device yet.
- [ ] `asr.none.manual` — You chose the sound pattern only.
- [ ] `asr.none.title` — No speech model for now.
- [ ] `asr.offer.better` — A better fit for this device:
- [ ] `asr.offer.manual` — Your choice for films in this language:
- [ ] `asr.offer.size` — Download:
- [ ] `asr.offer.title` — Recommended for this film on this device:
- [ ] `asr.offer.wifi` — Use Wi-Fi if you can. It is stored on this device only, and the audio never leaves it.
- [ ] `asr.why.best.moonshine` — Why: it is the fastest and most accurate model for English films.
- [ ] `asr.why.best.whisper` — Why: it is the model that understands this language.

### mic/AsrOtherModels.tsx

- [ ] `asr.other.delete` — Delete it
- [ ] `asr.other.free` — Delete it to free space if you do not need it.
- [ ] `asr.other.title` — Also on this device:
- [ ] `asr.other.unused` — (not used for this film).
- [ ] `asr.name.whisper` — Whisper tiny
- [ ] `asr.name.moonshine` — Moonshine tiny

### mic/CrashNote.tsx

- [ ] `asr.delete` — Delete speech model
- [ ] `asr.slow.note` — could not keep up on this device. It needed about
- [ ] `asr.slow.ok` — OK
- [ ] `asr.slow.unit` — seconds of work per second of audio. The app no longer picks it by itself.
- [ ] `asr.slow.unitManual` — seconds of work per second of audio. It stays in use because you chose it; you can change it below.
- [ ] `listen.crash.model` — Last time, the page seems to have closed while this speech model was in use (the phone may have run short of m
- [ ] `listen.crash.retry` — Try the speech model again

### mic/DiagnosticsPanel.tsx

- [ ] `diag.asr` — Speech recognition
- [ ] `diag.asrRuns` — transcriptions
- [ ] `diag.copied` — Report copied. Paste it wherever you like.
- [ ] `diag.copy` — Copy report
- [ ] `diag.copyFailed` — Could not copy. Select the text below and copy it.
- [ ] `diag.empty` — Start listening to see what the phone hears.
- [ ] `diag.heard` — Last words recognised
- [ ] `diag.level` — Microphone level
- [ ] `diag.margin` — Sound pattern margin
- [ ] `diag.model.absent` — model not downloaded
- [ ] `diag.model.failed` — model could not start
- [ ] `diag.model.ready` — model ready
- [ ] `diag.private` — What the phone hears, as numbers, on this phone only. No audio is recorded or sent. The report has no audio: i
- [ ] `diag.report` — Diagnostics report
- [ ] `diag.speech` — Speech heard
- [ ] `diag.title` — Sync diagnostics
- [ ] `diag.finding.locked` — Found the film position.
- [ ] `diag.finding.no-audio` — No sound has reached the app yet.
- [ ] `diag.finding.too-early` — Still listening: the first decision comes after 30 s.
- [ ] `diag.finding.quiet` — The microphone hears very little. Turn the TV up or move the phone closer.
- [ ] `diag.finding.clipping` — The sound is too loud and distorts. Move the phone a bit away from the speaker.
- [ ] `diag.finding.little-speech` — Little dialogue heard (music, noise or a quiet scene).
- [ ] `diag.finding.no-envelope` — The dialogue pattern could not be compared with the subtitles.
- [ ] `diag.finding.ambiguous` — Several film positions fit the dialogue pattern equally well.
- [ ] `diag.finding.no-model` — Speech recognition is not downloaded, so it cannot choose between those positions.
- [ ] `diag.finding.asr-errors` — Speech recognition failed on this device.
- [ ] `diag.finding.asr-abstained` — Speech recognition did not decide:
- [ ] `diag.reason.chosen` — it matched the subtitles.
- [ ] `diag.reason.few-words` — too few words recognised.
- [ ] `diag.reason.low-score` — the words do not match the subtitles.
- [ ] `diag.reason.low-margin` — two positions matched alike.
- [ ] `diag.reason.more-windows` — the words of one more stretch must agree first: listening on.
- [ ] `diag.decision.lock` — found
- [ ] `diag.decision.listen` — keep listening
- [ ] `diag.decision.confirm` — ambiguous, keep listening

### mic/GpuUpgrade.tsx

- [ ] `asr.gpu.done` — Graphics acceleration installed. The phone measures it once while idle and keeps whichever is faster.
- [ ] `asr.gpu.download` — Try graphics acceleration
- [ ] `asr.gpu.failed` — The download failed. Speech recognition keeps working as before.
- [ ] `asr.gpu.offer` — This device may run speech recognition faster on its graphics chip. It needs an extra download; the phone then
- [ ] `asr.gpu.progress` — Downloading graphics acceleration

### mic/ListenPanel.tsx

- [ ] `listen.help` — The phone listens to the TV and keeps the subtitles in sync. You can still sync by hand below.
- [ ] `listen.identifyAgain` — Identify again
- [ ] `listen.noModelOffer` — Without the speech model, finding the film is slower and less reliable. You can download it before the first s
- [ ] `listen.notice.accept` — Understood, start
- [ ] `listen.notice.body` — Lumiglot uses the microphone to hear the film's dialogue and match it with the subtitles. The audio is process
- [ ] `listen.notice.cancel` — Not now
- [ ] `listen.notice.title` — Before the microphone turns on
- [ ] `listen.onDevice` — Audio is processed on this phone and never sent anywhere.
- [ ] `listen.saver` — Battery saver
- [ ] `listen.saverHint` — Checks the position every 90 s instead of every 30 s. Uses less battery; corrections come later.
- [ ] `listen.start` — Start listening
- [ ] `listen.stop` — Stop listening
- [ ] `listen.title` — Listen to the film
- [ ] `listen.phase.locating` — Listening… looking for the film position
- [ ] `listen.phase.following` — Listening… subtitles follow the film
- [ ] `listen.phase.film-paused` — Listening… the film seems paused
- [ ] `listen.phase.searching` — Identifying again… subtitles are on hold until the film is found
- [ ] `listen.note.denied` — Microphone access was denied. Allow it in the browser's site settings, or sync by hand below.
- [ ] `listen.note.unavailable` — No microphone could be used on this device. Sync by hand below.
- [ ] `listen.note.not-found` — Could not find the film position. Turn the TV up or move closer, then try again, or sync by hand below.
- [ ] `listen.note.idle` — Stopped listening: the film stayed paused for 10 minutes.
- [ ] `listen.note.hidden` — Stopped listening because the screen was locked or the page was hidden.
- [ ] `listen.note.audio-ended` — The microphone stopped. Start listening again, or sync by hand below.
- [ ] `listen.note.lost` — Lost the film position; searching for it. You can also sync by hand below.
- [ ] `listen.note.asr-failed` — The speech model could not start or stopped working; following by the sound pattern only.
- [ ] `listen.note.search-not-found` — Could not find the film position again. Subtitles stay on hold: tap Identify again, or sync by hand below.
- [ ] `listen.note.search-stopped` — Search stopped. Subtitles stay on hold: tap Identify again, or sync by hand below.
- [ ] `listen.note.manual-won` — You synced by hand, so the search stopped and your position is kept. Start listening again to follow the film.

### mic/asr-words.tsx

- [ ] `asr.fit.estimate` — This is an estimate, not a guarantee.
- [ ] `asr.fit.noMemoryInfo` — This browser does not say how much memory a page may use, so the app assumes little.
- [ ] `asr.why.notChosen` — is not chosen:
- [ ] `asr.name.whisper` — Whisper tiny
- [ ] `asr.name.moonshine` — Moonshine tiny
- [ ] `asr.fit.memory.fits` — Memory: should fit.
- [ ] `asr.fit.memory.tight` — Memory: may be tight.
- [ ] `asr.fit.memory.too-big` — Memory: probably too much for this device.
- [ ] `asr.fit.speed.fast` — Speed: should keep up easily.
- [ ] `asr.fit.speed.keeps-up` — Speed: should keep up.
- [ ] `asr.fit.speed.too-slow` — Speed: probably too slow to keep up.
- [ ] `asr.skip.crashed` — the page seems to have closed with it last time.
- [ ] `asr.skip.slow-here` — it could not keep up on this device.
- [ ] `asr.skip.apple-whisper` — on iPhone and iPad it closed the page before.
- [ ] `asr.skip.too-big` — it probably needs more memory than this device gives a web page.
- [ ] `asr.skip.too-slow` — this device is probably too slow for it.
- [ ] `asr.skip.no-space` — there is not enough free storage for it.

### placement/PlacementScreen.tsx

- [ ] `placement.again` — Take the test again
- [ ] `placement.current` — Your current level:
- [ ] `placement.dontKnow` — I don't know it
- [ ] `placement.falseClaims` — You said you knew several made-up words, so the estimate was lowered. Try again, answering only for words you 
- [ ] `placement.intro` — About 40 English words, three minutes. Say whether you know each one; a few are made up to keep the result hon
- [ ] `placement.know` — I know it
- [ ] `placement.privacy` — Words you mark here seed which words are highlighted for you.
- [ ] `placement.result` — Estimated level:
- [ ] `placement.saveFailed` — Could not save your answers on this device.
- [ ] `placement.start` — Start
- [ ] `placement.title` — Level test
- [ ] `placement.useLevel` — Use level

### player/BlindControls.tsx

- [ ] `blind.controlHide` — Cover the line again
- [ ] `blind.controlShow` — Show the line now (same as the dots)
- [ ] `blind.count` — You asked for {asked} of {passed} lines
- [ ] `blind.hide` — Hide the line
- [ ] `blind.hint` — The lines stay hidden. Tap the dots to see the line you just heard.
- [ ] `blind.linked` — A linked screen still shows the subtitles.
- [ ] `blind.show` — Show the line
- [ ] `blind.switch` — Listen without subtitles

### player/ClockButtons.tsx

- [ ] `player.earlier` — −0.5 s
- [ ] `player.later` — +0.5 s
- [ ] `player.pause` — Pause
- [ ] `player.play` — Start
- [ ] `player.subsEarlier` — Subtitles 0.5 s earlier
- [ ] `player.subsLater` — Subtitles 0.5 s later

### player/DictionaryEntries.tsx

- [ ] `dictionary.attribution` — Dictionary: FreeDict English–Spanish, from Wiktionary via WikDict/DBnary, CC BY-SA 4.0 (changes: filtered and 
- [ ] `dictionary.expression` — expression
- [ ] `dictionary.failed` — Could not load the dictionary on this device.
- [ ] `dictionary.loading` — Looking up…
- [ ] `dictionary.noNative` — The dictionary has Spanish glosses only; there is no data for your native language yet. Showing what exists.
- [ ] `dictionary.notFound` — No entry for this word in the offline dictionary.
- [ ] `dictionary.pos.adj` — adj.
- [ ] `dictionary.pos.adv` — adv.
- [ ] `dictionary.pos.conj` — conj.
- [ ] `dictionary.pos.det` — det.
- [ ] `dictionary.pos.intj` — interj.
- [ ] `dictionary.pos.n` — noun
- [ ] `dictionary.pos.prep` — prep.
- [ ] `dictionary.pos.pron` — pron.
- [ ] `dictionary.pos.v` — verb
- [ ] `dictionary.unavailable` — There is no dictionary for this subtitle language yet.

### player/DifficultyBadge.tsx

- [ ] `difficulty.easy` — Easy
- [ ] `difficulty.hard` — Hard
- [ ] `difficulty.medium` — Medium
- [ ] `difficulty.title` — Difficulty
- [ ] `difficulty.unknown` — unknown words
- [ ] `difficulty.veryHard` — Very hard
- [ ] `difficulty.wpm` — words/min

### player/DisplayPrefs.tsx

- [ ] `display.highlight` — Highlight words above my level
- [ ] `display.native.autoWhy` — Automatic: the translation is always shown at A1–A2, blurred at B1–B2 and hidden from C1. A line with no word 
- [ ] `display.nativeMode` — Native-language line
- [ ] `display.previousLine` — Show the previous line
- [ ] `display.size` — Subtitle size
- [ ] `display.title` — Display
- [ ] `display.native.auto` — Automatic (by your level)
- [ ] `display.native.always` — Always shown
- [ ] `display.native.blur` — Blurred until tapped
- [ ] `display.native.hidden` — Hidden until tapped
- [ ] `display.native.off` — Off

### player/GlossaryStrip.tsx

- [ ] `glossary.empty` — Highlighted words will appear here with their meaning.
- [ ] `glossary.title` — Highlighted words
- [ ] `mode.notice.noNativeTrack` — This film has no subtitles in your language yet, so only the original is shown. Add them in the Watch screen.
- [ ] `mode.notice.noDictionary` — There is no offline dictionary for this subtitle language yet, so no words can be translated. Only the origina
- [ ] `mode.notice.dictionaryFailed` — The offline dictionary could not be loaded, so no words are translated. Only the original is shown.
- [ ] `mode.notice.dictionaryLoading` — Loading the offline dictionary… The original is shown meanwhile.
- [ ] `mode.notice.glossLangDiffers` — The dictionary only translates into Spanish; there is no data for your language yet. Showing what exists.

### player/JumpToTime.tsx

- [ ] `player.hours` — h
- [ ] `player.jump` — Go
- [ ] `player.jumpHelp` — As shown on the TV, e.g. 1 h 5 min 30 s, or just 65 min.
- [ ] `player.jumpInvalid` — Check the time: minutes and seconds go up to 59 (minutes can be more if hours are empty).
- [ ] `player.jumpLabel` — Jump to time
- [ ] `player.minutes` — min
- [ ] `player.seconds` — s

### player/LevelPicker.tsx

- [ ] `player.highlightHint` — words are rarer than your level (interim estimate from film word frequency).
- [ ] `player.highlightSample` — Highlighted
- [ ] `player.level` — Your level

### player/ModePicker.tsx

- [ ] `mode.retry` — Try again
- [ ] `mode.title` — Subtitles
- [ ] `mode.original` — Original only
- [ ] `mode.original.hint` — Just the film's own line.
- [ ] `mode.native` — Original + my language
- [ ] `mode.native.hint` — The line in your language under it, at the same time.
- [ ] `mode.hardWords` — Original + hard words
- [ ] `mode.hardWords.hint` — Only the words you probably do not know yet, translated.
- [ ] `mode.notice.noNativeTrack` — This film has no subtitles in your language yet, so only the original is shown. Add them in the Watch screen.
- [ ] `mode.notice.noDictionary` — There is no offline dictionary for this subtitle language yet, so no words can be translated. Only the origina
- [ ] `mode.notice.dictionaryFailed` — The offline dictionary could not be loaded, so no words are translated. Only the original is shown.
- [ ] `mode.notice.dictionaryLoading` — Loading the offline dictionary… The original is shown meanwhile.
- [ ] `mode.notice.glossLangDiffers` — The dictionary only translates into Spanish; there is no data for your language yet. Showing what exists.

### player/NativeLine.tsx

- [ ] `native.hide` — Hide translation
- [ ] `native.reveal` — Show translation

### player/PlayerScreen.tsx

- [ ] `player.focusEnter` — Black view (hide the controls)
- [ ] `player.focusLeave` — Leave black view
- [ ] `player.hideControls` — Hide controls
- [ ] `player.time` — Film time
- [ ] `player.title` — Player
- [ ] `watch.auto.change` — Change subtitles
- [ ] `watch.auto.chosen` — Subtitles chosen:

### player/RecentLines.tsx

- [ ] `blind.recentHidden` — Lines you have not asked for stay hidden here.
- [ ] `player.recent.empty` — No lines yet. They appear as the film goes on.
- [ ] `player.recent.title` — Last lines

### player/SyncControls.tsx

- [ ] `blind.syncHide` — Hide the lines
- [ ] `blind.syncShow` — Show the lines to sync
- [ ] `blind.syncWhy` — Showing these lines uncovers subtitle text.
- [ ] `player.hearNow` — I hear this line now
- [ ] `player.nextLine` — Next line
- [ ] `player.prevLine` — Previous line
- [ ] `player.syncHelp` — Press Start when the film starts, or wait for this line and tap the button when you hear it.

### player/WordPanel.tsx

- [ ] `player.backToLive` — Back to live subtitles
- [ ] `player.phraseHint` — Tap another word in the line to select a phrase.
- [ ] `player.saveFailed` — Could not save on this device.
- [ ] `player.saved` — Saved ✓
- [ ] `player.wordPanel` — Selected word
- [ ] `player.save.word` — Save word
- [ ] `player.save.phrase` — Save phrase

### review/ReviewScreen.tsx

- [ ] `review.done` — Done for now. Come back later for the next cards.
- [ ] `review.empty` — Nothing to review right now. Save words in the player and come back.
- [ ] `review.progress` — Card
- [ ] `review.show` — Show answer
- [ ] `review.storageError` — Could not read or save your cards on this device.
- [ ] `review.title` — Review
- [ ] `review.again` — Again
- [ ] `review.hard` — Hard
- [ ] `review.good` — Good
- [ ] `review.easy` — Easy

### saved/ImportWords.tsx

- [ ] `saved.add.already` — Already saved, left as they are: {n}
- [ ] `saved.add.bad` — Not readable, left out: {n}
- [ ] `saved.add.cancel` — Cancel
- [ ] `saved.add.choose` — Choose a words file
- [ ] `saved.add.close` — Close
- [ ] `saved.add.completed` — Missing details completed in {n} saved words.
- [ ] `saved.add.confirm` — Add these words
- [ ] `saved.add.done` — Done. Added {n} new words.
- [ ] `saved.add.errNotFile` — This is not a Lumiglot words file. Nothing was added.
- [ ] `saved.add.errRead` — Could not read or save the file. Nothing was added.
- [ ] `saved.add.errTooBig` — This file is too big (limit 50 MB). Nothing was added.
- [ ] `saved.add.errTooMany` — That would be too many saved words (limit 50,000). Nothing was added.
- [ ] `saved.add.fullBackup` — This is a full backup. Only its saved words are added; everything else in it is ignored.
- [ ] `saved.add.help` — Choose the words file saved by the Lumiglot extension. Its words are added to yours; nothing you have is delet
- [ ] `saved.add.new` — New words to add: {n}
- [ ] `saved.add.nothing` — There is nothing new to add.
- [ ] `saved.add.title` — Add words from a file

### saved/SavedScreen.tsx

- [ ] `saved.empty` — Nothing saved yet. In the player, tap a word and choose “Save word”.
- [ ] `saved.exportAnki` — Export to Anki
- [ ] `saved.exportAnkiHelp` — Easiest: open the .apkg with Anki (File → Import) and it adds a “Lumiglot” deck. The text file option below is
- [ ] `saved.exportApkg` — Export to Anki package (.apkg)
- [ ] `saved.removeShort` — Remove
- [ ] `saved.storageError` — Could not read saved words on this device.
- [ ] `saved.title` — Saved words
- [ ] `shadow.open` — Practise aloud

### search/HeardWords.tsx

- [ ] `search.heard` — Words heard

### search/SearchView.tsx

- [ ] `search.failing` — The speech model stopped working; using the sound pattern only.
- [ ] `search.level` — Microphone level
- [ ] `search.listening` — Hearing the film…
- [ ] `search.locked` — Found it
- [ ] `search.noModel` — Without the speech model, finding the film is slower and less reliable: it only listens to the sound pattern.
- [ ] `search.notFound` — Could not find the film position.
- [ ] `search.notFoundHint` — Try again, or sync by hand: tap the screen to show the controls.
- [ ] `search.retry` — Try again
- [ ] `search.searching` — Searching the film…
- [ ] `search.sr.leader` — Likeliest moment so far:

### search/Timeline.tsx

- [ ] `search.timeline` — The film from start to end, with the likeliest moments marked

### settings/KeyField.tsx

- [ ] `settings.keyNotSet` — Not set.
- [ ] `settings.keySet` — Saved on this device.
- [ ] `settings.remove` — Remove
- [ ] `settings.removed` — Removed.
- [ ] `settings.save` — Save
- [ ] `settings.saved` — Saved.
- [ ] `settings.test` — Test
- [ ] `settings.testOk` — The key works.

### settings/OpenSubtitlesLogin.tsx

- [ ] `settings.error.sessionExpired` — Your OpenSubtitles session expired. Log in again in Settings.
- [ ] `settings.os.loggedIn` — Logged in to OpenSubtitles.
- [ ] `settings.os.login` — Log in
- [ ] `settings.os.loginHelp` — Optional: log in so downloads use your own daily quota. Your password is sent once and not stored.
- [ ] `settings.os.logout` — Log out
- [ ] `settings.os.password` — Password
- [ ] `settings.os.username` — Username
- [ ] `settings.os.validUntil` — Valid until

### settings/SettingsScreen.tsx

- [ ] `jellyfin.disconnectedLocal` — Deleted from this device, but the server could not be told. If you like, remove "Lumiglot" in Jellyfin's Dashb
- [ ] `jellyfin.title` — Jellyfin
- [ ] `settings.clearAll` — Delete all keys from this device
- [ ] `settings.clearAllConfirm` — Delete all saved keys from this device?
- [ ] `settings.devices` — Linked devices
- [ ] `settings.devicesHelp` — Use your phone as a remote or your tablet as a subtitle screen.
- [ ] `settings.error.storage` — This browser does not allow local storage here (private mode?). Keys cannot be saved.
- [ ] `settings.frequencyAttribution` — English word frequencies, adapted from
- [ ] `settings.os.help` — Create a consumer at opensubtitles.com → API consumers.
- [ ] `settings.os.label` — OpenSubtitles API key
- [ ] `settings.os.testOk` — Connected to OpenSubtitles. Your key is fully checked when you log in or download.
- [ ] `settings.privacy` — Your keys stay on this device (browser storage). They are never in backups, logs or our servers; the relay onl
- [ ] `settings.title` — Settings
- [ ] `settings.tmdb.help` — Create a free token at themoviedb.org → Settings → API.
- [ ] `settings.tmdb.label` — TMDB API read access token
- [ ] `settings.tmdbAttribution` — This product uses the TMDB API but is not endorsed or certified by TMDB.

### settings/access.ts

- [ ] `settings.error.generic` — Something went wrong.
- [ ] `settings.error.invalidKey` — Keys must be 1-4096 characters without spaces.
- [ ] `settings.error.missingKey` — Save the key first.
- [ ] `settings.error.network` — Could not reach the service. Check your connection.
- [ ] `settings.error.rateLimited` — Too many requests. Try again later.
- [ ] `settings.error.sessionExpired` — Your OpenSubtitles session expired. Log in again in Settings.
- [ ] `settings.error.unauthorized` — The service rejected the key or login.

### shadow/ShadowExtras.tsx

- [ ] `shadow.model.none` — No speech model works for this language on this device yet, so there is no comparison. You can still record an
- [ ] `shadow.model.offer` — To compare what you said, download the speech model. Nothing downloads until you tap.
- [ ] `shadow.voice.label` — A synthetic system voice, not the film's audio.
- [ ] `shadow.voice.none` — No system voice speaks this language on this device. You can practise without an example voice.
- [ ] `shadow.voice.play` — Listen to a synthetic voice
- [ ] `shadow.voice.remote` — This device only has an online voice for this language. It is not used, because the line's text would leave th
- [ ] `shadow.voice.stop` — Stop the voice

### shadow/ShadowLine.tsx

- [ ] `shadow.compare` — Compare again
- [ ] `shadow.comparing` — Comparing with the speech model…
- [ ] `shadow.note.failed` — The comparison could not finish. Your recording is still here.
- [ ] `shadow.play` — Listen to yourself
- [ ] `shadow.playStop` — Stop listening
- [ ] `shadow.record` — Record (up to 15 s)
- [ ] `shadow.recordAgain` — Record again
- [ ] `shadow.recording` — Recording… {s} s of 15
- [ ] `shadow.recordingStarted` — Recording, up to 15 seconds.
- [ ] `shadow.stop` — Stop recording
- [ ] `shadow.note.denied` — Microphone access was refused. Allow it in the browser settings to record.
- [ ] `shadow.note.unavailable` — The microphone could not be opened.
- [ ] `shadow.note.hidden` — Recording stopped because the page was hidden. Nothing was kept.
- [ ] `shadow.note.limit` — Stopped at 15 seconds.
- [ ] `shadow.note.silent` — No voice was heard. Try again a bit closer to the phone.

### shadow/ShadowPractice.tsx

- [ ] `shadow.back` — Back to saved words
- [ ] `shadow.count` — Line {n} of {total}
- [ ] `shadow.next` — Next line
- [ ] `shadow.privacy` — Your recording stays in this phone's memory only: it is never saved or sent, and it is deleted when you change
- [ ] `shadow.title` — Say it aloud

### shadow/ShadowResult.tsx

- [ ] `shadow.result.caution` — The speech model on this phone makes mistakes too: this shows which words it understood, not a pronunciation s
- [ ] `shadow.result.count` — Words understood: {heard} of {total}
- [ ] `shadow.result.heard` — It understood:
- [ ] `shadow.result.nothing` — (nothing)
- [ ] `shadow.word.missed` — not understood
- [ ] `shadow.word.unchecked` — number, not checked

### stats/MinutesChart.tsx

- [ ] `progress.chart` — Minutes watched per day, last {n} days
- [ ] `progress.chartList` — Show the days as a list

### stats/ProgressSection.tsx

- [ ] `history.clearNo` — Cancel
- [ ] `progress.empty` — Nothing here yet. Minutes watched, words saved, reviews and listening practice will appear here as you use the
- [ ] `progress.erase` — Erase my statistics
- [ ] `progress.eraseAsk` — Erase only the statistics? Your words, reviews, history and subtitles stay on this device.
- [ ] `progress.eraseYes` — Yes, erase them
- [ ] `progress.erased` — Statistics erased.
- [ ] `progress.error` — The statistics could not be read on this device.
- [ ] `progress.lang` — Language: {lang}
- [ ] `progress.local` — Kept only on this device. Not shared, not compared with anyone.
- [ ] `progress.streak` — Days in a row: {n}.
- [ ] `progress.streakHelp` — A day counts with {minutes} minutes of film or {reviews} reviews. One missed day does not break it.
- [ ] `progress.title` — Your progress

### stats/ProgressTable.tsx

- [ ] `progress.blindAsked` — Lines you asked to see
- [ ] `progress.blindPassed` — Lines passed without subtitles
- [ ] `progress.reviews` — Reviews
- [ ] `progress.spoken` — Lines practised aloud
- [ ] `progress.total` — Total
- [ ] `progress.watched` — Time watched
- [ ] `progress.week` — Last 7 days
- [ ] `progress.words` — Words saved

### stats/format.ts

- [ ] `progress.hourMin` — {h} h {m} min
- [ ] `progress.min` — {n} min

### update/UpdateNotice.tsx

- [ ] `update.apply` — Update now
- [ ] `update.ready` — A new version of Lumiglot is ready. Updating reloads the app and closes the open film; it stays in your recent
- [ ] `update.title` — New version

### watch/EpisodePicker.tsx

- [ ] `watch.noEpisodes` — This series has no episode list. Search subtitles for the series instead.
- [ ] `watch.season` — Season

### watch/NativeStep.tsx

- [ ] `watch.native.add` — Add the best match
- [ ] `watch.native.hint` — Want a translation next to the lines? Add subtitles in
- [ ] `watch.native.lines` — lines aligned.
- [ ] `watch.native.ready` — Native-language subtitles added:
- [ ] `watch.native.upload` — Or upload a native-language .srt / .vtt file

### watch/ReadyStep.tsx

- [ ] `watch.auto.change` — Change subtitles
- [ ] `watch.auto.chosen` — Subtitles chosen:
- [ ] `watch.auto.nativeMissing` — No subtitles found in your language. You can add them below.
- [ ] `watch.auto.nativeSearching` — Also looking for subtitles in your language…
- [ ] `watch.auto.own` — your own file
- [ ] `watch.lines` — lines.
- [ ] `watch.openPlayer` — Start watching
- [ ] `watch.ready` — Subtitles ready:
- [ ] `watch.track.noName` — Untitled

### watch/TaskStatus.tsx

- [ ] `watch.loading` — Loading…

### watch/TitleSearch.tsx

- [ ] `watch.kind.movie` — film
- [ ] `watch.kind.series` — series
- [ ] `watch.search.label` — Film or series title
- [ ] `watch.search.none` — Nothing found. Try another title.
- [ ] `watch.search.submit` — Search

### watch/TrackPicker.tsx

- [ ] `watch.auto.cancel` — Cancel
- [ ] `watch.auto.cancelled` — Search cancelled. Pick from the list or upload your own file.
- [ ] `watch.auto.current` — In use:
- [ ] `watch.auto.downloading` — Downloading
- [ ] `watch.auto.pickHint` — Pick one:
- [ ] `watch.auto.reason.failed` — The subtitles could not be downloaded. Pick another one or upload your own file.
- [ ] `watch.auto.reason.length` — The subtitles we tried do not fit the length of the film. Pick another one.
- [ ] `watch.auto.reason.missing` — There is not enough data to choose safely, so you choose.
- [ ] `watch.auto.reason.weak` — No option is clearly good, so you choose.
- [ ] `watch.auto.reason.wrongLang` — The best match is not in that language, so you choose.
- [ ] `watch.auto.searching` — Looking for subtitles in
- [ ] `watch.track.best` — Best match:
- [ ] `watch.track.downloads` — downloads
- [ ] `watch.track.lang` — Subtitle language
- [ ] `watch.track.noName` — Untitled
- [ ] `watch.track.none` — No subtitles found. You can upload your own file.
- [ ] `watch.track.sdh` — SDH
- [ ] `watch.track.upload` — Or upload a .srt / .vtt file from this device

### watch/WatchScreen.tsx

- [ ] `watch.auto.backToPlayer` — Back to the player
- [ ] `watch.auto.keep` — Keep the current ones
- [ ] `watch.change` — Change
- [ ] `watch.title` — What are you watching?

### watch/flow.ts

- [ ] `watch.error.badFile` — That file has no readable subtitles.
- [ ] `watch.error.fileType` — Only .srt and .vtt files are supported.
- [ ] `watch.error.needKeys` — Add your TMDB and OpenSubtitles keys in Settings first.
- [ ] `watch.error.quota` — Daily download limit reached on OpenSubtitles. Log in (Settings) or try again tomorrow.
- [ ] `watch.error.tooLarge` — That file is too large.
- [ ] `watch.track.none` — No subtitles found. You can upload your own file.

### Claves construidas dinámicamente (no literales)

- [ ] `watch.track.find` — Find subtitles
- [ ] `history.cleared` — The list is empty.
