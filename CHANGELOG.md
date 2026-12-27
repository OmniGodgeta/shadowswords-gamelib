# Changelog























## App 1.8.9 (2026-12-26)
- RV-51: in-game dialogs themed (RvGame/RvDialog/RvButton: opaque dark panel, gold title, gold pill buttons). RV-52: loading screen with cover, blurred backdrop, console, title, gold progress bar. RV-56: Oric tapes at 6x while loading (keys.lua tape flag), normal after. Phone-checked on the S24 Ultra (Harrier Attack, Crash Bandicoot).

## 3.223 (2026-12-26)
- RV-57: Watch & listen shows "Recently added movies" and "TV shows" shelves under the three cards (not on kids' profiles).
- Movie tiles clean scraped release names ("www.Site.org - Title 2026 1080P DSNP…" → "Title"); real titles with years in them ("Blade Runner 2049") are kept.
- RV-58: build.py folds genre spellings into families ("Role-playing (RPG)" + "Role Playing Game" → Role-playing; "Racing, Driving" + "Racing" → Racing; also Fighting, Board games, Casino, Sports…). Collections now have one tile per genre, freeing room for Beat'em Up and Educational. Data rebuilt offline (`--no-net --no-photos`).

## 3.222 (2026-12-26)
- RV-53: game pages show the whole cover over a blurred copy of itself (phones: centred, 70vw tall; desktop: right-aligned) instead of cropping its top, and end with a "More like this" shelf (same console; scored by shared genre words, year distance, developer/publisher, same series; covers only, no duplicate titles).
- RV-54: console page filters are gold-edged pill chips (search with icon, custom select arrows, checkboxes as toggle chips that fill gold when on) in a bar that sticks under the header while the grid scrolls.
- RV-55: the phone footer leaves room for the floating Chat button.

## App 1.8.8 (2026-12-26)
- RV-49 app side: Save slots › From the browser. Phone-checked on the S24: Super Mario World's browser save (RASTATE → 823,407-byte MEM chunk) loaded mid-level (`browser slot auto loaded ok=true`). /states/list returns the account's and the shared copy of the same slot, so the list keeps the newest per slot name.

## 3.221 (2026-12-26)
- RV-49: the browser's "Load a save" lists the app's saves ("Saved in the app (quick resume)", "Saved in the app · slot N") and loads them: the app keeps the core's raw state, so the site wraps it as RetroArch's RASTATE (header, "MEM " chunk padded to 8, "END "). The wrapper rebuilds real browser saves byte for byte (SNES, GBA, NES). The app (next release) lists the browser's saves under Save slots › From the browser and unwraps them. Cross-check on the PC: browser saves auto-load in the same buildbot cores the app uses (snes9x, mgba, fceumm: "succeeded"; Emerald resumed mid-intro).

## App 1.8.7 (2026-12-26)
- RV-45: Oric, CoCo, V.Smile, CreatiVision, Game Master and Adventure Vision play in the app through MAME (libretro `mame`, fetched from the buildbot on first use, ~110 MB, with a percentage; not bundled). The app writes `cache/mame/game.cmd` (`<machine> -rompath system/mame -autoboot_script boot.lua <media> "<game>"`; the core takes the game as the LAST argument) and `boot.lua` = `assets/native/mame/keys.lua` with `RV_TYPE` prepended.
- keys.lua: types `RV_TYPE` after 150 frames and presses play on every cassette (MAME leaves tapes stopped; Oric needs `\r`, not `\n`); maps RetroPad (libretro MAME: B=JOYCODE_1_BUTTON1, A=BUTTON2, Y=3, X=4, L=5, R=6, D-pad=HAT1*) to computer keys by matching each ioport field's default KEYCODE token, using set_value/clear_value.
- Phone-checked on the S24: Oric Harrier Attack loads (50 fps), skill pick with "1", gameplay; CoCo, V.Smile at 60; CreatiVision 50; Game Master "PRESS START"; Adventure Vision Defender. Game.com left on Big Screen (its home menu ignores the pad; the real one is touch). Casio Loopy (MAME: not working) and Electron (folder has no games) skipped.
- Server (live, 0 players): BIOS_OK + orica/coco3/vsmile/crvision/gmaster/advision zips; NATIVE_ONLY + oric, coco, vsmile, crvision, gmaster, advision.
- RV-48: the stream player asks Selkies for `h265enc` when the site's config says `codec: "h265"` and the phone has a hardware HEVC decoder (60 % bitrate on metered networks). Off until a stream test (GPUs were busy with Ollama).

## App 1.8.6 (2026-12-26)
- RV-47: **N-Gage** and **Neo Geo CD** play in the app, both checked on the S24 at 60 fps (Ashen menus, story and 3D intro; 3 Count Bout and Aero Fighters 2 boot by themselves).
- LibretroDroid patch 5 (`tool/libretrodroid-tap`): reset GL state before the frontend's blit, hardware cores only. EKA2L1's framebuffer held the picture (read back with glReadPixels) but the screen stayed black until this. N64, PSP and DS re-checked after it.
- N-Gage first start: EKA2L1 installs the NEM-4 firmware but can't install the game card in that same session (same on PC RetroArch, "error 5"); the app restarts once by itself when `system/eka2l1/devices.yml` didn't exist before the start. Not re-run on the phone (would need wiping the app's data).
- Neo Geo CD: fixed-time Start (frame 300) was too early for 3 Count Bout. Now the app copies a 32x18 thumbnail every 2 s: the first bright one is the CD player; it presses Start while the screen still matches it and stops when it changes. One press each in both tests.
- Vita: Vita3K libretro has an Android build with a GLES renderer, but every Vita game here is a folder: it needs a server route that zips a folder on the fly first. Not started.
- Test note: adb `input tap` is too short for EKA2L1 (Symbian reads keys per frame); hold it (`input swipe x y x y 300`).

## 3.220+ app (unreleased, after 1.8.5) — 2026-12-26
- RV-47 Neo Geo CD in the app: the NeoCD core is back. Cause of the old "CD player" stop: not a bug. NeoCD's Front Loader BIOS always opens on its CD player and "PUSH START BUTTON" boots the disc (MAME neocdz boots the same CHD on the PC; the CHDs are fine: track 1 MODE1_RAW, standard cdlz/cdzl/cdfl codecs). The app presses Start once at 5 s (skipped after a quick resume). Speed hack + load skip on. S24: Aero Fighters 2 boots to the game at 60 fps. A second game (3 Count Bout) was cut off when the phone was unplugged.
- RV-47 N-Gage in the app: EKA2L1 libretro core (GLES, so it fits LibretroDroid). The NEM-4 firmware (`~/Games/bios/eka2l1/data/roms/NEM-4/SYM.ROM`) is fetched to `system/eka2l1/firmware/SYM.ROM` (new "src=>dest" BIOS entry); the core installs it on first start and boots the No-Intro card zip as is. Phone-key pad (OK 5 7 0, soft keys, * #, CALL, C). Server (live, restarted with 0 players): `eka2l1` BIOS folder, `ngage` native-only. Not yet run on the phone (it left Wi-Fi; wireless debugging needs Wi-Fi). Vita3K also has an Android libretro build with a GL renderer: to try next, needs firmware + installed games.
- Test gotcha: RetroArch under xvfb-run still opens on the real desktop unless WAYLAND_DISPLAY is unset (`env -u WAYLAND_DISPLAY`); `--config` a private cfg with `global_core_options`/`game_specific_options` set, or it writes ~/.config/retroarch/config/<core>/.

## App 1.8.5 — 2026-12-26
- Released (github v1.8.5): RV-44 RetroAchievements in the app's own emulator. rcheevos 12.5.0 `rc_client` compiled into liblibretrodroid (LibretroDroid patch 4, `tool/libretrodroid-tap`): memory map capture, `rc_client_do_frame` after every `retro_run`, requests through Kotlin `Cheevos`. Settings › RetroAchievements signs in with the player's own username and password (only the returned token is kept, prefs "rv-ra"); softcore. Unlock / mastery banners, "N of M" toast, 🏆 menu line. Phone: NES, GBA and Genesis still 60 fps with the hook; the sign-in dialog shows. Not tested: an actual sign-in and unlock (needs the owner's password).

## App 1.8.4 — 2026-12-26
- Released (github v1.8.4): RV-41 save slots and RV-50 rewind (opt-in per game, snapshot ring in memory, hold ◀◀). S24: SMW 60 fps with rewind on; a 2.5 s hold went back 11 s. Test game left with rewind off.

## 3.220 — 2026-12-26
- RV-41 save slots in the app: "Save slots…" in the native game menu, four slots (`app1`..`app4`, same server routes as quick resume: `?s=appN`, `&shot=1` picture, `&meta=1` when/device). Phone-tested on the S24 (save with picture, load ok=true). The app's API calls now send the UA "RetroVerseApp native (Android)", so saves read "RetroVerse app (Android)" instead of "Browser on Android".
- The browser's "Load a save" list hides the app's slots ("app", "app1".."app4"; different cores, they can't load in EmulatorJS) and says how many were hidden and why.

## App 1.8.3 — 2026-12-26
- Released (github v1.8.3): RV-43 games on this phone, RV-42 controls, RV-46 TV mode, screen filters, pad auto-hide. Phone-tested on the S24 over USB: kept SMW, airplane mode + Wi-Fi off → the offline screen now appears after 8 s (it used to stay blank forever because the site's service worker hung the first load with no error; fixed in the app), played from "Games on this phone" at 60 fps from the local resume point, "⟳ save to upload" shown, back online the progress uploaded and the marker cleared. Controls dialog (130 % / 60 % applied live, reset to 100 %), remap A↔B via injected gamepad keys (2 changed, reset), CRT filter scanlines. Not tested: a real TV box, pad auto-hide with a physical controller, stream screenshot (GPU busy).

## 3.219 — 2026-12-26
- RV-46 TV mode: when the app runs on Android TV / Google TV it adds " RetroVerseTV" to its user agent and the site turns on `html.tv`: the remote's arrows move focus across the whole page by position (not just game tiles; in a text box only up/down leave it), focus starts inside the page, a thick gold focus ring, 112% text and overscan margins. Try it anywhere with `?tv=1` or `localStorage["ssw-tv"]="1"`. Checked headless at 1920×1080 (buttons, shelves, tiles reachable).
- Native play hand-off now also sends `sysName` and `art` (box art URL), used by the app's "Games on this phone" screen (RV-43).

## 3.218 — 2026-12-26
- In the app, BBC Micro tapes (.uef/.adl, about 135 games) no longer show a Play button: the b2 core only reads discs (.ssd/.dsd, or zips holding them). `NATIVE_FORMATS` in app.js lists such limits per app-only console.
- Gallery: pictures taken in the app's native players say "· app" (server tags uploads with `x-ssw-client: native`; live server restarted, no one playing).
- App (next release): "Screen filter" in the native player's menu (Smooth, Sharp pixels, CRT TV, Handheld LCD, Smart upscale), remembered per console. Not yet checked on the phone.

## 3.217 — 2026-12-26
- `#/list` with no list name now goes to Collections instead of a blank page with a 404. Found by a full route sweep in headless Chrome (39 routes, desktop and 412 px phone size): no script errors and no sideways overflow anywhere; the only other 404s are music tracks without cover art (handled by the page).

## 3.216 — 2026-12-26 (app 1.8.2 released the same day)
- Streamed game pages: the main button now says "▶ Play" (it said "Play on this PC", which was confusing on the phone). The placeholder "No description is available…" line is gone.
- App 1.8.2: Screenshot in the native player's menu and in the native stream player's menu. The picture goes to your gallery (#/shots), with the black side bars cut off. Checked on the S24 with Super Mario World (1440×1080 saved). The stream screenshot isn't checked on the phone yet: the AI model was using the graphics memory.
- App 1.8.2: the native player's menu now really pauses the game (before, the game kept running behind the menu: 0 fps and a frozen picture checked on the S24). New "Fast forward (2×)" / "Normal speed" item, off while you host a room. "Save and exit" moved to second place so it isn't hidden below the fold in landscape.
- App 1.8.2: TIC-80 is back (230 carts): the TIC-80 core needed a frame time callback that LibretroDroid lacked (patch 3 in `tool/libretrodroid-tap`); 3 carts at 60 fps, alternating with NES without a crash. New in the app: BBC Micro (b2, 4,258 games: .ssd/.dsd, zips with them inside; .uef/.adl tapes won't load), Apple II (AppleWin, 2,204) and Arcadia 2001 (AmiArcadia, 50). Phone: Chuckie Egg 50 fps, Karateka 60 fps, Crazy Climber 50 fps.
- Server (live, restarted with no one playing): `bbcmicro`, `apple2` and `arcadia` added to `NATIVE_ONLY` so the app can fetch their games.
- Gotcha for every native core: LibretroDroid only speaks `SET_VARIABLES`, so a core that declares v2 options gets the FIRST value of each list as its default, not the core's real default (AppleWin booted an original Apple II into the monitor). Set the real defaults in `NativeSystems.kt` when a console misbehaves.

## App 1.8.1 — 20 app-only consoles, quick resume, cheats (2026-12-25)
- The native player runs ZX Spectrum, Amstrad CPC/GX4000, Atari 800/ST, MSX/MSX1/MSX2, X68000, Intellivision, Odyssey²/Videopac, Vectrex, Channel F, Supervision, Mega Duck, Pokémon Mini, Thomson MO/TO, CDTV and Mega Drive JP. All were phone-tested at 60 fps, or 50 fps on PAL machines. 47 cores are bundled.
- Left out: TIC-80 (the Android core answers "Cannot load game" for every cart) and Neo Geo CD (the CHDs boot to the BIOS CD player). The server's NATIVE_ONLY still lists them, which is harmless.
- LibretroDroid patch 2: single-sample audio (FreeIntv, O2EM, VecX, FreeChaF were silent and flooded logcat, which slowed the phone to a crawl). The full diff is in the app repo at `tool/libretrodroid-tap/libretrodroid.patch`.
- Quick resume: the state goes to `/states/<sys>/<file>?s=app` on exit; on start, "Continue where you left off?" (phone-verified: a 604 KB Intellivision state, loaded ok). Cheats come from `/cheats`, remembered per game and applied via `LibretroDroid.setCheat`. Change disc appears when a game has more than one disc.
- The intro sound now plays on vibrate; only Silent mutes it. The owner had never heard it because the phone stays on vibrate.

## 3.215 — app-only consoles (2026-12-25)
- App 1.8.1+ lists consoles with no browser emulator as `n:<system>` in `window.__sswNative`. `applyNativeOnly()` marks them playable (core `n:<id>`, `appOnly`) in the app, so their game pages get Play and the native player runs them. This covers ZX Spectrum, Amstrad CPC/GX4000, Atari 800/ST, MSX/MSX1/MSX2, X68000, Intellivision, Odyssey²/Videopac, Vectrex, Channel F, Supervision, Mega Duck, Pokémon Mini, TIC-80, Neo Geo CD, Thomson MO/TO, CDTV and Mega Drive JP: about 31k games. Browsers are unchanged. The "browser player instead" button is hidden for these consoles.
- Server (live + repo): the BIOS allow-list gains those consoles' files. `GET /roms/bios-list?dir=` lists the folders Machines, Databases, keropi and neocd, and their files are served under `/roms/bios/<dir>/…` (contained, no `..`).
- Server: `playableSys()` (PLAYABLE plus NATIVE_ONLY) gates ROM serving, saves, screenshots, game nights and play counts, so app-only consoles can download their games. Without it every one of them answered 404.

## App 1.8.0 — native stream player (2026-12-25)
- PC streams play in `NativeStreamActivity` (see 3.214). On the S24 Ultra (Dreamcast, 4 Wheel Thunder): native 60 fps at 2340×1080 using 48% CPU, versus the WebView iframe at 60 fps, 1496×720, using 123% CPU (app 100% plus renderer 23%). On-screen pad input, Leave, Rejoin (native) and Stop the game were all verified on the phone.

## 3.214 — native stream player hand-off (2026-12-25)
- In the app (1.8+, which announces `@stream` in `window.__sswNative`), PC streams (Big Screen, PS2, GC/Wii, Xbox, Wii U, 3DS, Switch, Dreamcast, Xbox 360, PS3) open in the native stream player instead of the in-page iframe: `openStreamFrame(url, opts)` posts `{kind:"stream", url, sys, job, title, owner, slot, pad, auth}` to `SSNative`. Launch, Rejoin and party Watch/Play pass their context. "Stop the game" in the player calls `/stream/stop`; a player that never gets a picture returns `failed` and the iframe opens instead. Older apps are unchanged.
- Verified the protocol from the PC (Dreamcast, secure token): first frame 0.36 s, 60.6 fps steady, single H.264 stream at the phone's 2340×1080, Opus audio.

## App 1.7.1 — 2026-12-25
- Released: the native multiplayer host sends the game sound (patched LibretroDroid with an output tap, `tool/libretrodroid-tap` in the app repo; WebRTC mic buffer overwritten, mic never sent). Phone-verified: a PC web guest received audio (level 0.52) + video (506 frames in 8 s).
- Verified: the native player uploads game saves (.srm) to the signed-in account (SM64, Zelda II FDS, VB Wario Land, WonderSwan, PC-FX, PC Engine CD during the console run).

## 3.213 — 2026-12-25
- A multiplayer guest no longer gets the "Resume where you left off?" card (it plays on the host's game, so its own save did nothing). The card is skipped while joining and dismissed without resuming if the link comes up while it is showing.

## App 1.7.0 — 2026-12-25
- Released (github.com/OmniGodgeta/shadowswords/releases/tag/v1.7.0): native player for all 34 browser consoles with every core built in, native multiplayer host + guest. Phone-verified: every console at 50/60 fps; native host -> web guest (video ramps to 646x478 in ~10 s, 5-13 ms on the LAN); PC web host -> native guest (video + touch inputs). Not yet verified: signed-in save round trip from the native player.

## 3.212 — 2026-12-25
- In the app, the home page says games play "here in the app" and the shelf is "Play in the app" (was "in your browser" / "In the browser"); the app runs them in its native player now.

## 3.211 — 2026-12-25
- In the app, opening a game waits (up to 3 s) for the app's list of native emulators. A quick tap or deep link used to check before the app had answered, so PSP/DOS showed "run in Chrome" and other consoles fell back to the browser player. In the app that message now says to update the app instead of naming Chrome.

## 3.210 — 2026-12-25
- Invites open in the app's native player as a guest (`join` in the SSNative config): the app shows the host's video and sends the phone's buttons. Needs app 1.7.0. Web guests on a PC browser still join the same rooms.

## 3.209 — 2026-12-25
- PSP and DOS no longer stop at "this browser can't isolate the player page" in the app: that check is for the browser player only, and the app's native player now runs both.

## 3.208 + server — 2026-12-25
- Native hand-off matches the emulator core alias too (so every browser console, incl. arcade per-game cores) and sends the console's BIOS name.
- Server (live): `GET /rom/unpack?sys=&file=&list=1` lists a ROM archive (zip/7z/rar) and `&entry=<name>` streams one file, via 7z. Used by the app's native player for archives Android cores can't open (3DO .7z, Genesis/PCE zips…).

## 3.207 — 2026-12-25
- Native player hand-off: in the app (1.7+, which sets `window.__sswNative` and the `SSNative` channel), Play on a console the app runs natively posts the game to the app instead of booting EmulatorJS. The loading screen offers "Use the browser player instead" (one-time skip). Room joins (`?join=`) stay in the browser. `prefs().nativePlayer === false` turns it off. Older apps don't announce anything, so nothing changes for them.
- Measured on the S24: Mario Kart 64 native 60 fps in a race (WebView 34–37).

## App 1.6.28 + Mario Kart 64 phone findings — 2026-12-25 (no site change)
- App 1.6.28: Flutter's own deep linking stacked a second WebShell/WebView on every shadowswords:// link (both live, both running the game). Off via `flutter_deeplinking_enabled=false`; `shadowswords://home` opens #/.
- MK64 race fps on the S24 (measured via a `RV_WEBDEBUG` build + CDP, `~/.cache/rv-n64/phone.mjs`): phone Chrome 59.8; app WebView 34–37 (one WebView). Not CPU (main thread 74% idle), not GPU load (Adreno ~45%), not canvas size (dpr 1 = same), not composition (hybrid composition 36 vs texture 34, reverted). The app's in-process GPU thread (Chrome_InProcGpu) is ~68% busy, ~18 ms/frame: WebView uses native GLES ("Adreno (TM) 750") where Chrome uses ANGLE. Follow-up tests, all 35–38 fps: WebView on ANGLE/Vulkan (owner OK'd; developer setting restored after), FBEmulation off, legacy blending + standard bilinear + no HW lighting, WebGL1, timer-driven main loop. An idle page in the app reaches 60.2 fps rAF. Conclusion: the in-app WebView's GPU path caps this core near 37 fps; the remaining fix is running browser games in Chrome (Custom Tab).

## 3.206 — 2026-12-25
- Play page: the "Player 1 · waiting for players" badge now sits under the game's top bar instead of covering the Menu button (seen on the phone).
- Mario Kart 64 lag check on the S24: in phone Chrome the race runs at 59.9 fps (emulator and screen both ~60), so the phone is fast enough; the lag is specific to the app's WebView. Measuring inside the app with a debug build next. Core option tests on a 6× throttled PC (CountPerOp, FB emulation, cpucore, VI refresh, Framerate) changed little (≤4 fps), so no option change shipped.

## PS4 games tested (2026-12-25, no site change)

- shadPS4 0.21.0 on the 5070 next to a running game, one game at a time, guard at 900 MB free (never reached; peak 5-7 GB): **Kingdom Hearts III** plays; **Bloodborne** reaches New Game; **Shadow of the Colossus** boots with no menu text; **Kingdom Hearts 2.8** can't start a chapter; **The Last Guardian** quits at boot. Details in FEATURE-BACKLOG (RV-31).
- shadPS4's `gpu_id` setting didn't move it to the 3070 (it still picked the 5070).

## Data — 2026-12-24 (MAME art)

- MAME box art 1,135 → 1,194 of 1,214. libretro names MAME games with their alternate title after " / " ("Windjammers / Flying Power Disc", mostly Neo Geo); `build.py` now also matches the first title, and a "Main - Subtitle" name on its main title. Arcade only: on other systems the main-title rule picked wrong games (CPC "Batman - The Movie" → "Batman").

## 3.205 — 2026-12-24

- Netplay page now lists the rooms open right now ("Games you can join now", Join as P2, refreshes every 5 s). Found in the first real phone test: the page only explained how to play, and open rooms were hidden in the Chat panel.
- Chat panel no longer focuses the party-code box on touch screens, so the phone keyboard doesn't cover the friends list.
- Phone test (RV-39): S24 on outside Wi-Fi joined a PC-hosted Super Bomberman 2 room as P2 from the app; route "via Tailscale" (direct, after UDP 41641 was opened), app ping median 33 ms / p90 43 ms, one 223 ms spike that adaptive video handled (2.5 → 1.5 → 2.5 Mbps); phone inputs applied on the host.

## 3.204: dead channel logos; Documentary as TV shows; full crawl clean (2026-12-24)
- Live TV list: a playlist logo from a dead outside site showed as a
  broken image (desktop crawl: 4kurd.svg); it now falls back to the TV icon.
- Jellyfin (live): Documentary was a movies library too, so 55 episodes of
  Cosmos, How the Universe Works and When We Left Earth were listed as movies
  with file names. Recreated as TV shows like Shows (delete with scan, then
  re-add): 6 series, 5 with posters (Cosmos: Possible Worlds has none in
  Jellyfin's sources; the IMAX Deep Field film shows as a one-episode show).
  Movies: 812 -> 757 real films. Backup: ~/.cache/rv-jf/virtualfolders-backup-20261224-doc.json.
- New crawler (~/.cache/rv-crawl/crawl.mjs, survives reboots): 23 routes x
  phone + desktop, no script errors, no overflow, no broken images.

## MAME box art (build, 2026-12-24)
- MAME tiles had no art (RV-16 leftover): the libretro MAME thumbnail repo
  is too big for one recursive tree listing, so the cached index was empty,
  and MAME files are set names (88games.zip) while thumbnails are named by
  title. libretro_index now lists each Named_* folder on its own when the
  recursive listing is empty (12,746 MAME images), and MAME also matches on
  the game's title. MAME: 0 -> 1,135 of 1,214 with art (flyers).

## 3.203: Neo Geo CD plays on Big Screen; RV-39 stream seats verified (2026-12-24)
- Neo Geo CD (93 games, all .chd) was "library only: discs stop at the CD
  player". ES-DE's default core for it, NeoCD, was not installed at all
  (FBNeo, which was, can't read CHD), and NeoCD's zoom ROM 000-lo.lo was
  missing from ~/Games/bios/neocd/. Installed neocd_libretro.so from
  buildbot.libretro.com (owner OK) into ~/.local/lib/libretro (SOURCES.txt
  sha256), copied 000-lo.lo from the owner's emulator drive. Checked
  headless: Metal Slug boots to gameplay after Start at the BIOS's
  CD-player screen (that screen is the real console's behaviour). Game pages
  now offer Play on Big Screen with that tip (`BIGSCREEN_TIP`).
- RV-39: the stream seat handoff test also passes on Big Screen (owner +
  2 friends, seats 2/3, take back, 403s); PS2 and GameCube passed earlier.

## RV-39 part 3: a new stream launch could be cancelled by the idle stopper (server, 2026-12-24)
- After the PC restarted, the first PS2 launch failed: "stream idle:
  stopping selkies-ps2 (no viewers)" one second after the launch was
  accepted, then "stream launch failed: ps2 ... process gone". A launch
  becomes the console's latest job before its checks (secure token table,
  ROM readable, ~1-2 s) and armed the idle grace only after them; an idle
  stop in that window (the fresh container's own idle emulator) cancelled
  the new job. The grace is now armed the moment the job is registered.
- tools/stream-handoff-e2e.mjs on PS2 (Ratchet & Clank) then passed in full:
  emulator up in 5 s, owner + 2 friends, seats 2 and 3, take back, leave,
  security refusals (403s), streams still live. Server live.

## 3.202: RV-39 part 2: seats free faster, netplay shows its route (2026-12-24)
- A guest who closed their tab held the seat for the whole 15 s stale
  window (a newcomer waited ~16 s). The "bye" beacon now also marks a
  guest's seat to expire after a 3 s grace (a reload, which sends the same
  beacon, still gets its seat back: 1.2 s), and it is now also sent on
  `pagehide` (phones often skip beforeunload). Newcomer took the seat in
  4.5 s. Server live. e2e `four` now closes the tab normally.
- Netplay badge and log show how the link travels, from the selected ICE
  pair: "same network", "direct", "via Tailscale" or "relayed"
  ("● Playing as P2 · 11 ms · same network").
- Findings (owner's 50-1000 ms SNES lag): the PC's own Wi-Fi to the router
  is steady (median 2.7 ms, max 27 ms over 60 pings; power save already
  off). The phone, away from home at the time, reached the PC only through
  Tailscale's New York relay (311-643 ms): the router has no UPnP/NAT-PMP
  and UDP 41641 is not open in ufw, so direct paths depend on hole punching.
  Owner step (already on the list): `sudo ufw allow 41641/udp`.

## 3.201: RV-39 multiplayer audit, part 1: voice party rejoin (2026-12-24)
- tools/netplay-e2e.mjs party failed on a check reading PARTY right after a
  reload (script not loaded yet); with that fixed, a real bug showed: about
  1 run in 5, a reloaded tab never got back on the voice call. Cause: a
  stray pre-reload signalling message (ICE) made an empty connection; the
  offering side then never offered (a link "existed") and the stale check
  ignored never-negotiated links. Fixes: ICE/answers for a link we don't
  have are dropped; the offerer also offers on a never-negotiated link; such
  a link counts as stale after 5 s.
- Rejoin was slow (~4.8 s): the other side kept its old link until it timed
  out. Each page load now sends a party session id (`sess`, server live)
  with its join and every signal; a new session replaces the old link at
  once. Rejoin now 0.9-1.9 s (8/8 + full suite passing).
- A failed restore after reload is now logged (netplay log) and visible as
  `window.__partyRestore` for tests.

## 3.200: Big Screen says whether PS4 games can start (2026-12-24)
- Big Screen page shows "PS4 games: ready (x GB free)" or "busy right now"
  with what is needed and free. Server (live): `GET /stream/ps4-ready` reads
  the desktop card's free memory; need = rv-ps4's 6000 MB, plus Big Screen's
  ~1.2 GB when it isn't running yet. Checked with Savage Wind on the card:
  "need about 7.0 GB, 5.7 GB is free".
- Big Screen text no longer says "21 consoles" with an old list: it opens
  every console ES-DE shows on the PC, PS4 included.
- build.py art matching: names with the article last ("Addams Fanz, The",
  "Alte Haus, Das") or a leading "A"/"An" now match libretro box art; the
  cached index recomputes its loose names. Small gain (+22 Amstrad, +12
  Spectrum, +9 Atari 800): most art-less games there are compilations,
  public-domain disks and utilities that have no box art anywhere.
- App 1.6.26 (separate repo): logo impact sound, opening sound also when the
  intro video is slow to start.

## 3.199: famous games first in previews; preview sound waits for the intro (2026-12-24)
- Home/Play preview: owner wants the first ~200 previews to be the most
  popular games of all time. New `popular_games.py` (hand-written list of
  ~350 famous titles per console, in order of fame); build.py matches them
  whole-title against every console's ES-DE clips (8,791 files; only 14 per
  console were used before) and writes those first, marked `pop`: 203 clips
  (Super Mario World, Ocarina of Time, GoldenEye, Melee, Breath of the
  Wild, San Andreas, Halo...). The site shuffles the popular ones, plays
  them first, then everything else shuffled.
- Preview sound waited for nothing and could play under the boot intro.
  `introOver()` resolves when the site's own intro (#intro) is gone, and in
  the app when the opening video sends `ssw-intro-done` (app 1.6.25; older
  apps: 7 s fallback). Until then the clip plays silently. Checked headless:
  browser unmutes at 3.1 s as the intro leaves; app-UA stays silent until
  the signal. (The owner account has "Game sound on home previews" off.)
- Roadmap: RV-39 multiplayer audit added (owner's request via the
  Gen1Recomp session).

## 3.198: TV shows as shows (2026-12-24)
- Jellyfin (live, not in git): the "Shows" library was a *movies* library,
  so 1,732 episodes were listed as movies with file names and video-frame
  pictures. Removed it (with a scan, so the cached items went too) and added
  it back as TV shows: 14 series, 1,438+ episodes. Six folders had messy
  names (or matched the wrong show, "DBS" -> "DBS Sparks") and were
  identified by hand: Dragon Ball Super, Digimon, Beyblade Metal Fight, Game
  of Thrones, My Hero Academia, Pokémon, Super Dragon Ball Heroes, Tulsa
  King. Every show has its poster. Folders on disk untouched; watched state
  for shows reset. Backup of the old library settings:
  ~/.cache/rv-jf/virtualfolders-backup-20261224.json. Movies: 812 left, 14
  without a poster (Atari ad clips and an installer's .bin files in Movies/).
- Movies page is now "Movies & TV": Continue watching includes episodes,
  "Next up" and a "TV shows" row. A show opens with its overview, season
  chips and episode list (watched / stopped-at progress), "Play S1 · E1" or
  the next one to watch; an episode plays in the movie player and the next
  episode starts by itself, across seasons.
- Episodes everywhere show the show's poster and read "Show" / "S1 · E3 ·
  Title". Home gets a "TV shows" shelf; search finds shows too.
- Server (live): the Jellyfin proxy also allows read-only `Shows/NextUp`
  and `Shows/<id>/Seasons|Episodes`.

## 3.197: covers, counts, transitions, faster repeat loads (2026-12-24)
Owner feedback from testing the app:
- Recently streamed showed placeholders: entries only kept a name. Art now
  comes from the console's stream list and is remembered on the entry.
- Live TV featured channels show their logos (assets/live-tv.json `logo`;
  falls back to the number if the image fails).
- Play page: the title "Roll a join, pass a beer" is now "Every console,
  one controller". The text counts everything ("65,855 games across 113
  consoles. 21,283 of them play right here in your browser on 45 consoles;
  the rest stream from shadow or open on Big Screen"), and on phones the
  collage is a strip above the text instead of sitting behind it. Home's
  line matches.
- Catalogue: the ZX Spectrum set sits four folders deep and the scan
  stopped at three, so 12 games were listed out of ~30,000 files. build.py
  `SCAN_DEPTH` lets that system go deeper: 11,422 Spectrum games, catalogue
  54,436 -> 65,855 (variants and regions of a game count once).
- Adult games: no filter existed, and random previews could show one (the
  owner's daughter uses the site). build.py marks 142 by title or genre
  (`adult: 1`); they stay on their console's page but are left out of
  preview clips, Recently added, collections, spotlight, the box-art
  gallery, collages and Surprise me. Title and genre only: a game with an
  innocent title is not caught.
- Page transitions: content fades and slides in when you move to another
  page (one MutationObserver on #view; not for re-renders of the same page,
  lite mode or reduced motion).
- Faster repeat loads (server, live): ETag + 304 for game lists, box art and
  covers, so after the 5-minute window a phone gets "unchanged" (0 bytes)
  instead of the whole list again (nes.json is ~240 KB). Stream covers
  (hashed names) and the logo are cached for a day; the logo was downloaded
  twice on every page load.

## 3.196: black save pictures cleared, PS4 memory guard (2026-12-24)
- Owner asked to delete stuck saves: 14 save-state folders (16 files: Mario
  Kart 64 on four accounts, Donkey Kong Country, Sonic, TMNT, Super Smash
  Bros. and a few test games) whose pictures were solid black were moved out
  of `states/` to `~/.local/share/ssw-arcade/removed-states-20261224/`
  (recoverable). All black pictures were from September, before 3.160's
  core-screenshot capture. 87 save states remain.
- Save pictures: the canvas fallback (always black for the WebGL cores) is
  gone. With no core screenshot, no picture is stored and the save list
  shows box art.
- `tools/rv-ps4` (installed in ~/.local/bin; ES-DE's PS4 command for the
  desktop and Big Screen): shadPS4 runs on the 5070, and a Shadow of the
  Colossus boot test took it from 7.3 GB used to 68 MB free in seconds
  while the owner's daughter was playing (the test watchdog stopped it; no
  driver error). The stream guard only checks when Big Screen starts, not
  per game inside it. rv-ps4 now refuses with under 5.8 GB free
  (RV_PS4_MIN_FREE_MB) with a message, and stops shadPS4 if free memory
  falls under 700 MB while it runs. PS4 tests wait for the 5070 to be free.

## 3.195: stream console pages and page margins (2026-12-24)
- Stream console pages (#/stream/ps2 and the rest) opened directly (refresh,
  a shared link, the app) showed an empty box where the console photo goes:
  the hero was built before systems.json had loaded (only Home loads it).
  routeStream now fetches it alongside the game list.
- Their search box and test-status menu were stacked with no gap and
  started further left than the grid; they now use the same `grid-tools`
  row as the console pages.
- A grid or filter row inside `.wrap` kept its own page margin on top of
  the wrap's, so it sat twice as far in as the page title (stream console
  pages, Saves and other pages using that wrapper). One margin now.
- (3.194 was a short-lived bump while testing; it never got a separate
  entry.)

## 3.193: menu controller navigation fixes (2026-12-24)
- Found while sweeping pages with a headless browser on shadow: the owner's
  daughter was playing on the PC with a DualSense, and her presses reached
  the test pages (Chrome shares a pad with every visible page), which
  focused Search, clicked it, pressed Back and started games. The site's
  menu pad code (`pollPad`) had three weaknesses behind that:
  - it followed the pad in any visible window, focused or not: a RetroVerse
    window beside a game (second monitor) acted on the player's presses.
    Now only the focused window reacts;
  - a button already held when the pad appeared (or when focus came back)
    fired at once. Now every button must be let go once first;
  - holding A clicked again every 320 ms (B went Back repeatedly). A and B
    now act once per press; the d-pad still repeats.
- Streams and in-game play are unchanged (their pad paths run before this).
- New `tools/menu-pad.test.mjs` (3 tests).

## 3.192: bug sweep and visual polish (2026-12-24)
- Checked every page (41 routes) signed in as the owner on a phone and a
  desktop window: no script errors, no page wider than the screen, no broken
  images (missing music covers, Jellyfin posters and libretro box art fall
  back to placeholder art). The only failing test was a test fixture missing
  the auth helpers the graphics chooser now calls; fixed.
- Box art wider than its card (N64, SNES and Mega Drive boxes, movie stills)
  is shown whole over a blurred, dimmed copy of itself instead of losing its
  sides to the crop ("NTENDO64"). Portrait art is unchanged. `fitWideArt()`
  in app.js, `.tile-art.fit` in style.css; also applied to covers swapped in
  later by hydrateCovers.
- Home hero: soft right and bottom edges, so the clip blends into the page
  instead of ending in a hard line, and emulator borders some clips carry
  (the TRS-80 Downland clip has a white bar) no longer show.
- Game pages on desktop: the panes below the hero (Your progress, carry
  saves) line up with the hero's left-aligned title instead of floating in a
  centered column, with less empty space above them.
- Headline: "Come in, grab a controller." (stray capital G).
- Wii U streams stay on the 5070: pinning Cemu to the 3070 was tried and
  Cemu falls back ("selected GPU could not be found or is not suitable"),
  since Vulkan only presents on the card driving display :20. Noted in
  arcade-server.mjs. Last night's blank Bayonetta check was during heavy
  5070 use (owner's game + NeuroGame agents).

## PS2 streams: widescreen patches (RV-09) (2026-12-24, server side)
- The PS2 stream's own PCSX2.ini (copied from the desktop's at each launch)
  now turns on PCSX2's bundled widescreen and no-interlacing patches. Phones
  are 16:9: a patched game draws true 16:9 instead of a stretched 4:3. The
  picture stays on Stretch, so games without a patch look as before (tried
  "Auto 4:3/3:2" first: the owner's French Burnout 3 has no patch and got
  black bars). The desktop PCSX2 is unchanged.
- 162 of the owner's 185 PS2 games (by serial) have a patch file, and 54 of
  the first 60 checked have a 16:9 one (the CRC must match the copy).
  Checked: Dark Cloud 2 (`Enabled patch: Widescreen 16:9`, full-width title).

## Stream stats: the game's own frame rate and real PC load (RV-22) (2026-12-24, server + stream overlay)
- New `GET /stream/hoststats?sys=&job=` (same access rules as
  `POST /stream/stats`): the server captures one second of the stream
  display at 60 fps and counts the frames that changed (an idle screen
  counts 1, glxgears 61), plus host CPU (`/proc/stat`) and the busier
  NVIDIA card's load. Measured at most every 8 s per container and shared.
- Stats bar: `60 fps · game 40 fps · 1 ms · PC 24% CPU 21% GPU` (live on
  Big Screen's menu). CPU/GPU used to show `–` (Selkies reports 0 here).
- Cause: when the stream is short but the game runs at full speed, it now
  says network; a still screen's low count alone is never blamed.
  `stream-sessions.jsonl` lines gain `gameFpsAvg`/`gameFpsMin`.
- Overlay installed in all 10 containers (`server/stream-client/install.py`),
  server deployed (live backup in the session scratchpad). Tests:
  `tools/stream-stats.test.mjs` (5 pass), other stream-controls tests pass.

## 3.191 — Mega Drive JP (MD+ / 32X+) on Big Screen (2026-12-24)
- The 147 MD+ and 32X+ games are 7z archives holding the ROM, a .cue and
  the CD-quality soundtrack; RetroArch can't start them from inside the
  archive, so they exited at once. New `tools/rv-mdplus` (→ `~/.local/bin`)
  extracts a game once to `~/.cache/rv-mdplus` (newest 3 kept, ~550 MB) and
  starts the ROM: Genesis Plus GX for MD+, PicoDrive for 32X+; the core
  finds the .cue beside it. ES-DE: a custom `megadrivejp` system (bundled
  definition plus this command first; backup `.bak-mdplus-20261224`).
- Checked in Big Screen: MD+ After Burner II (attract mode), MD+ Streets of
  Rage (intro), 32X+ Golden Axe (in game). Starting a game takes a few
  seconds more the first time while it unpacks.
- Site: the console now says **▶ Play on Big Screen** (its library-only
  reason is removed from build.py).

## PC games: Factorio, Valheim and KSP stream on the GPU (RV-17) (2026-12-24, server side)
- OpenGL on the stream display already runs on the RTX 5070 with
  `__GLX_VENDOR_LIBRARY_NAME=nvidia` (glxinfo on :20), so no VirtualGL is
  needed. `server/selkies-pc/session.py` gains native Linux games
  (`"native": true` in games.json).
- New PC games, each streamed and looked at: **Factorio** (native; the
  owner's own autosave under Continue), **Valheim** (native, full screen via
  Unity's `-screen-*` options), **Kerbal Space Program** (Proton; the owner's
  modded install loads). Heavy Proton games (Monster Hunter, Palworld, No
  Man's Sky) are left for the owner to pick.
- **Desktop settings are kept:** the first tests saved the stream's small
  window into Valheim's Unity prefs and KSP's `settings.cfg`. Both were set
  back to full screen at 3440×1440 (the pre-test KSP values weren't backed
  up; copies of the changed files: `*.after-stream-test-20261224`). The
  session now copies each game's settings files (`"keep"`) before launch
  and writes them back after the game exits; checked with Valheim (file
  identical after a stream).
- `setup.py` finds covers in Steam's newer hashed cache folders (Valheim).

## 3.190 — Jaguar CD on Big Screen (RV-31) (2026-12-24)
- BigPEmu was only a desktop Flatpak, which Big Screen's sandbox can't run.
  Its build is an ordinary Linux program whose libraries all resolve on the
  host, so a plain copy now lives in `~/.local/opt/bigpemu` (from the
  Flatpak, v1.221). New `tools/rv-bigpemu` (→ `~/.local/bin`): Flatpak on the
  desktop, the copy inside Big Screen. ES-DE's BIGPEMU rule points at it and
  Jaguar CD defaults to BigPEmu (the Virtual Jaguar core isn't installed).
- Checked in Big Screen: Blue Lightning and Baldies (intro playing).

## 3.189 — 9 more consoles on Big Screen with new cores (RV-30) (2026-12-24)
- Owner OK'd the download: 9 libretro cores from the libretro buildbot
  (nightly, linux x86_64, 2026-12-24) in `~/.local/opt/libretro-cores`
  (`SHA256SUMS.txt`, `DOWNLOADED.txt`): vecx, freeintv, o2em, freechaf,
  pokemini, fuse, tic80, theodore, neocd. ES-DE finds them through
  `~/.config/retroarch/libretro` (a link, desktop and Big Screen profile);
  BIOS files come from the pack via RetroArch's system folder.
- Booted in Big Screen and now **▶ Play on Big Screen**: Vectrex (Armor
  Attack), Intellivision (4-TRIS), Odyssey² and Videopac, Channel F,
  Pokémon Mini (Lunchtime), ZX Spectrum (Manic Miner), TIC-80 (12 Paces
  Joe), Thomson MO/TO (TO8 start menu).
- Still library only: Neo Geo CD (CHDs stop at the CD-player screen in
  NeoCD and FinalBurn Neo wants .cue), Electron (folder is ElectrEm's files,
  no tape/disk images).

## 3.188 — 20 more consoles play on Big Screen (RV-30/31) (2026-12-24)
- Booted one game per console inside the Big Screen sandbox and looked at the
  frame. Now **▶ Play on Big Screen**: Arcadia 2001, Mega Duck, Casio Loopy,
  Game Master, CreatiVision, PV-1000, Supervision, My Vision, Adventure
  Vision, V.Smile, Game.com, Oric, BBC Micro, Atari ST, Sufami Turbo, 64DD,
  Sega Model 3, PS Vita, PS4, N-Gage.
- Why they failed before (fixed on the PC, so the desktop ES-DE gains too):
  - 19 RetroArch cores ES-DE picks by default aren't installed. ES-DE now
    uses a working emulator per console (`<alternativeEmulator>` in
    `~/ES-DE/gamelists/<sys>/gamelist.xml`, backups `.bak-altemu-20261224`):
    MAME standalone for 8, Supermodel for Model 3, Hatari for Atari ST.
  - ES-DE passes MAME a `-rompath` with only the game's folder, so BIOS
    machines failed. New `tools/rv-mame` (→ `~/.local/bin`) adds the BIOS
    pack, and copies read-only tape/disk images (Big Screen's library is
    read-only) to a temp folder. ES-DE's MAME rule points at it
    (`custom_systems/es_find_rules.xml`, backup `.before-rvmame-20261224`).
  - MAME `skip_warnings 1` (desktop and Big Screen `~/.mame/ui.ini`); Big
    Screen's MAME rompath also reads `~/.mame/roms`, where BIOS copies for
    Pokémon Mini/Channel F/Intellivision/Odyssey² now live.
  - Hatari had no TOS: `~/.config/hatari/hatari.cfg` (desktop and Big
    Screen) points at the BIOS pack's `tos.img`, full screen.
- Still library only, each with its reason on the console page: Vectrex,
  Intellivision, Odyssey²/Videopac, Channel F, Pokémon Mini, ZX Spectrum,
  TIC-80, Thomson MO/TO (cores not installed), SCV, Super A'Can, CoCo,
  Leapster, Studio II, Archimedes, SAM Coupé (BIOS missing), Neo Geo CD (CHD
  needs NeoCD), Jaguar CD (BigPEmu is a desktop Flatpak), Electron, Model 2.
- MAME's "known problems" notice still shows the first time a console starts;
  any key or pad button clears it and it isn't shown again.

## Tools: library gap report (2026-12-24)
- `tools/library-gaps.py` compares every ROM folder (consoles before PS3/Xbox, plus home computers) with RetroArch's No-Intro/Redump databases and writes one missing-games list per system; `tools/library-gaps-readme.py` writes the summary. Output for the owner: `~/Documents/RetroVerse-library-gaps/`. Ignores betas, protos, demos, hacks, pirate copies, multicarts, translations and modern re-releases; matches any region/revision and free-form file names.
- Bloodborne verified on the Big Screen stream with a pad: Cross at the title, then network notice, New Game, brightness setup.

## Big Screen: PS4 and N-Gage (2026-12-24, PC + Big Screen; no site version change)
- Downloads (owner OK): EKA2L1 continuous AppImage (2026-12-23 build,
  sha256 7c183d2f…) in `~/.local/opt/eka2l1`; LibOrbisPkg PkgTool.Core
  linux-x64 0.2.231 (MIT, zip sha256 ac897d06…) in `~/.local/opt/pkgtool`,
  with OpenSSL 1.1 copied from the Steam runtime (`tools/rv-pkgtool`).
- **PS4:** `tools/ps4-unpack.sh` unpacks a game (+ update) into
  `Playstation 4/Installed/<ID>` (`<ID>-UPDATE`), adds `param.sfo`, icons and
  trophies from the package header, and writes `~/Games/roms/ps4/<Title>.ps4`.
  `tools/rv-ps4` is the default ES-DE PS4 command (custom es_systems, backup
  `.bak-ps4-20261224`). Bloodborne reaches "Press the X button" in the Big
  Screen sandbox. Shadow of the Colossus, The Last Guardian, KH 2.8 and KH III
  are unpacking.
- shadPS4 asked a "Save Migration" question on a profile's first start;
  `session.py` now creates `home/1000` first and copies `.local/share/shadPS4`.
- **N-Gage:** firmware NEM-4 (`SYM.ROM` from the BIOS pack) installed through
  EKA2L1's device dialog; pad bindings added to its default profile
  (`tools/eka2l1/bindings-default.yml`: A=5, B=7, X=OK, Y=0, Start/Back =
  softkeys, LB/RB = * #, LT/RT = 1 3, D-pad/stick = arrows). `tools/rv-ngage`
  mounts the card zip; ES-DE `ngage` system added (backup
  `.bak-ngage-20261224`); `session.py` copies EKA2L1's folders. Ashen boots to
  its title at 61 fps.

## Server: a slow emulator exit no longer locks the console (2026-12-24, live copy deployed)
- After an idle stop the server probed once, right after the kill. Dolphin was
  still writing its quick-resume state, so the stop was marked "could not be
  confirmed", nothing checked again, and every later GameCube launch got "A
  game is already running" until a server restart. It now re-checks up to 4
  more times, 5 s apart (force-quitting again each time). Seen and verified
  with Super Mario Sunshine: the next stop was confirmed and the console
  launched again.
- Sunshine 60 FPS code: the virtual pad reached the title, created the memory
  card file and turned Mario on the file screen, but no file could be picked,
  so gameplay frame rate is still unmeasured.

## Big Screen: Sega Model 3 playable (2026-12-24, PC + Big Screen; no site version change)
- The packaged `/usr/bin/supermodel` launcher drops its arguments, so ES-DE
  (desktop and Big Screen) could never start a Model 3 game. New
  `tools/rv-supermodel` (installed to `~/.local/bin`) keeps them and runs
  fullscreen at the real screen size. `~/ES-DE/custom_systems/es_find_rules.xml`
  has a `SUPERMODEL` rule for it (backup `.before-supermodel-20261224`).
- `tools/supermodel/Supermodel.ini` (installed to `~/.config/supermodel/Config/`):
  Xbox-style pad for 2 players: Back = coin, Start = start, stick/D-pad, RT gas,
  LT brake, LB/RB gears, right stick aims guns; keyboard defaults kept.
- `session.py`: Big Screen profiles copy `.config/supermodel` and
  `.local/share/supermodel` like the other emulators (deployed).
- Checked in the Big Screen sandbox on the stream with a virtual pad: Sega
  Rally 2 on the NVIDIA card, coin → Select Game → car → transmission → name
  entry, full picture.
- Model 2 (Model2Emu under Wine) not added: fullscreen Direct3D 9 fails
  (`D3DFMT 22 DEPTH 75`) with both wined3d and DXVK, and Daytona froze at its
  self-test in a window.

## Tools, 2026-12-24 (no site version change)
- `tools/stream-handoff-e2e.mjs`: `FOURTH=1` adds a third friend who takes
  seat 4. Power Stone 2 (NAOMI): players 2, 3 and 4 each joined from their own
  stream. Metal Slug 6 (Atomiswave): Start, A and the D-pad work in game.
  Flycast forces free play, so streamed arcade games never need coins.
  RV-12 done.

## GameCube/Wii: Dolphin's 60 FPS codes enabled (2026-12-24, container; unverified)
- Dolphin ships 60 FPS / 60 Hz codes for 35 games (Super Mario Sunshine,
  Pokémon Colosseum and XD, Pikmin 1/2, …). `tools/dolphin-60fps.py` writes
  them as enabled per-game settings into selkies-dolphin
  `~/.local/share/dolphin-emu/GameSettings`, and Dolphin.ini has
  `[Core] EnableCheats = True` (Gecko/AR codes need it; backup
  `.bak-cheats-20261224`). Aspect-ratio and slow-motion variants skipped.
- **Not proven:** Sunshine boots and plays its intro, but the title flyover
  still counted ~30 unique fps and Dolphin's log/FPS overlay showed nothing
  about the code. Needs a check in real gameplay.

## Fix: owner's desktop PCSX2 back on Vulkan; stream GPU found with the screen asleep (2026-12-24, server)
- selkies-ps2's `~/.config/PCSX2` is the owner's real `~/.config/PCSX2`
  (bind mount), so the earlier `Renderer = 12` also switched the desktop
  PCSX2 to OpenGL. Restored to Vulkan (14). The stream now sets OpenGL only
  in its own ini, rewritten at each launch, when VirtualGL and the stream
  card are there.
- The same share means the 60 FPS game settings (and no unsafe-settings
  warning) also apply to the desktop PCSX2 and Big Screen: the 60 fps goal
  covers this PC too.
- `STREAM_GPU` used "has a connected monitor" to find the desktop card; with
  the screen asleep neither card counted and streams fell back to the 5070
  ("default (one NVIDIA card)" after a restart). It now reads `boot_vga`
  first. Checked: PS2 stream ini 12, desktop ini 14, 3070 at 42 %.

## PS2: 60 FPS patches for 344 games (2026-12-24, container)
- PCSX2 ships community patches, among them a "60 FPS" patch for 344
  games that run at 30 (or lower) on the console. `tools/ps2-60fps.py`
  writes a per-game settings file for each into selkies-ps2
  `~/.config/PCSX2/gamesettings` (shared by the stream's PCSX2 home),
  enabling that patch; where the patch notes say it "might need EE
  Overclock", that game alone gets it (238 at 130 %, 54 at 180 %).
- The shared PCSX2.ini now has `WarnAboutUnsafeSettings = false` (backup
  `.bak-warn-20261224`), so the overclock doesn't print a warning over the
  stream.
- Checked: Kingdom Hearts (SLUS-20370) logs "Enabled patch: 60 FPS" with
  the 130 % overclock and reaches its title screen. About 19 of the
  owner's 199 PS2 games are in the list (Kingdom Hearts, Burnout 3, MGS3,
  Prince of Persia WW, Hitman 2, …).

## Music: Halo soundtracks (2026-12-24, server + music drive)
- The Halo collection's `.rar` (3.4 GB) was extracted beside itself on the
  Game SSD (436 MP3s, archive kept): 19 Halo albums now show in Music. Their
  tags name the uploader as artist, so `ARTIST_FIX` maps it to "Halo".
- The Metal Gear Solid folder is empty (no archive left in it), so there is
  nothing to show.

## PS Vita playable: 309 games on the PC and in Big Screen (2026-12-24, host + Big Screen)
- The owner's 324 NoNpDrm dumps (502 GB on the Programs drive) were never
  installed in the Linux Vita3K, and ES-DE listed no Vita games. Vita3K
  only runs decrypted installs, and installing everything would copy
  ~500 GB onto a drive with 717 GB free.
- `tools/rv-vita` installs a game the first time it is played (~30 s for
  2.6 GB; app + update + DLC from the dump folder), then boots it; later
  launches start at once. RetroVerse installs are marked `.rv-installed`
  and the least recently played are removed when /home would drop under
  60 GB free or installs pass 200 GB (saves in ux0/user stay). The dumps
  are only read.
- `tools/vita-setup.py`: Vita3K firmware installed from the owner's PUPs
  (`vita3k --firmware`, 3.73 + fonts), `~/.local/bin/rv-vita`, one
  `~/Games/vita-launch/<folder name>.psvita` per dump with an app (309), and
  a `psvita` system in `~/ES-DE/custom_systems/es_systems.xml` (backup
  `.bak-vita-20261224`).
- Big Screen (`session.py`): the launch files read-only, Vita firmware
  read-only, installs shared read-write (installed once for everyone),
  saves per profile.
- Checked: Akiba's Trip (US and EU), Arcana Heart 3 (app + 1.02 update),
  Batman Blackgate (app + update) install and boot on the PC; the EU
  Akiba's Trip installed and played inside the Big Screen sandbox.

## Wii U streams at 1080p: graphic packs (2026-12-24, container)
- The owner's Cemu graphic pack collection (v901, 151 packs, from the
  Programs drive's `Emulators/Nintendo WiiU/graphicPacks`) is copied into
  selkies-cemu `~/.local/share/Cemu/graphicPacks` (container layer,
  live-only), and settings.xml enables **1920x1080** (the stream's size) in
  all 72 resolution packs (`tools/wiiu-graphic-packs.py` builds the block;
  backup `settings.xml.bak-gpacks-20261224`). Cemu only applies a pack to
  its own title.
- Checked: Mario Kart 8 at 1080p (GPU 11 %); Super Mario 3D World 1080p at
  59.8-60.0 fps.
- No pack can apply to five loose-file dumps without `meta/meta.xml`
  (Xenoblade Chronicles X, Smash, Paper Mario Color Splash, Pokkén,
  Majora's Mask): Cemu gives them a placeholder title ID. Adding a
  meta.xml made Xenoblade X fail to mount, so it was removed again; those
  stay at the original 720p. BotW is a repack ISO not in the stream list.
- This finishes RV-09 (Wii U was the remaining piece).

## 3.187 — RV-38: don't start a stream the PC can't run (2026-12-24, site + server)
- Before a new stream starts, the server checks the card that console draws
  on (the 3070 for the OpenGL consoles moved there, the 5070 for the rest)
  against an estimate from the RV-09 measurements plus a margin (1 GB on
  the desktop card, which deadlocked when full on 2026-12-15), whether a
  local AI model is loaded (Ollama on :11436/:11434), how many games are
  already streaming (PS3/360/Switch/Wii U/PC count double, limit 6,
  `SSW_MAX_STREAM_WEIGHT`), and processor load (over 90 %).
- A refusal says why ("The PC is busy: the graphics card has 1.2 GB free
  and this console needs about 3.5 GB; the AI model … is loaded"). The
  owner gets **Start anyway** and, when a model is loaded, **Unload the AI
  model and start** (keep_alive 0 through the Ollama API).
- Room for the game but not for its graphics level: it starts at the
  original resolution (`default`) instead of refusing.
- Replacing a game on a running console and the nightly boot test skip the
  check (the old 2 GB floor still applies to the boot test).
- Checked live: normal PS2 launch passes; with the limit set to 0 a guest
  gets the reason with no buttons and the owner gets `canForce`.

## 3.186 — N64 lighter on phones (2026-12-24)
- "Mario Kart 64 lags in picture and sound" on Android: on phones (the app
  or an Android/iOS browser) N64 now starts with mupen64plus's colour and
  depth buffer copies to RDRAM off and no multisampling. Those copies run
  every frame and only matter for a few effects (e.g. Pokémon Snap's
  camera); slowdown also starved the audio. Phones never get the 4×
  internal resolution (2× is kept if chosen). PCs keep the accurate
  defaults. Option names and the `Off` value checked in the cached core.

## PS2 at full speed: OpenGL on the idle RTX 3070; emulators on performance cores (2026-12-24, server + containers)
- **PS2 lag was the graphics card, not the CPU.** Every stream emulator
  drew on the RTX 5070 (Vulkan's first device), the card the desktop and
  its games use, while the RTX 3070 that Selkies encodes on sat idle (0 %).
  With a desktop game running, Shadow of the Colossus at 4x sampled 20
  times: Vulkan on the 5070 66-89 % speed much of the time; OpenGL through
  VirtualGL on the 3070 **100 % in 20 of 20**.
- Moving Vulkan doesn't work: on the 3070 NVIDIA finds no present queue for
  the containers' X display ("Failed to create GS device", tried with Mesa's
  device_select layer; rolled back). VirtualGL renders off-screen on any
  card, so GL apps can move.
- `STREAM_GPU`: the server picks the NVIDIA card with no monitor attached
  (logged as `stream GPU: 10de:2484 at 0000:05:00.0`; none in the
  5070-only GPU mode) and exports `RV_STREAM_GL_CARD`. `streamVgl()` wraps a
  launch in `vglrun -d <that card>` when the emulator's own config picks
  OpenGL. xemu (already VirtualGL) now uses that card instead of `egl`
  (= 5070): Halo 2 renders on the 3070.
- PS2: `Renderer = 12` (OpenGL) in selkies-ps2's shared PCSX2.ini (backup
  `.bak-renderer-20261224`). VirtualGL (`/opt/VirtualGL` + `/usr/lib/lib*faker*.so`)
  copied from selkies-xemu into selkies-ps2 and selkies-dolphin (container
  layer, live-only).
- Dreamcast / Naomi / Naomi 2 / Atomiswave (Flycast): the launch forced
  Vulkan (`pvr.rend = 4`); with VirtualGL in selkies-flycast it now picks
  OpenGL (`pvr.rend = 0`) under `vglrun` on the stream card, else Vulkan.
  Crazy Taxi 2 and Club Kart 2003 checked on the 3070.
- GameCube/Wii stay on Vulkan: Rogue Squadron III at 4x counted 24-46
  unique fps on Vulkan vs 23-30 on OpenGL/3070. The wrapper is idle unless
  Dolphin.ini says `GFXBackend = OGL`.
- `STREAM_CPU_PIN`: stream emulators start under `taskset -c 0-15` (the
  12900K's performance cores, read from /sys/devices/cpu_core/cpus);
  efficiency cores run at 3.9 vs 5.1 GHz.

## Stream launches 8 s → 3 s (2026-12-24, server)
- Every launch waited a fixed 3 s + 1.2 s for "the previous game" to close,
  even with nothing running. It now polls (every 0.25 s, same maximum) and
  moves on as soon as the old emulator is gone. The job monitor checks
  every 0.5 s until the emulator appears (was a first check at 1 s, then
  every 2 s); before "running" it needs 5 missed probes (~2 s, as before)
  to call a launch failed. Measured GameCube and PS2: "running" at 8.1 s →
  3.1-3.6 s.
- `tools/stream-launch-ui.test.mjs` was broken since 3.160 (`launchStream`
  became async; the test sliced off `async`). The slice is fixed and the
  fake page gained the timers, classList, LS and IN_APP it now needs:
  2/2 pass.

## Streams were stuck at 30 fps — now 60 (2026-12-24, stream client + containers)
- **Root cause of "GameCube felt like neither 30 nor 60"**: the GameCube
  stream encoded at **30 fps** (NVENC, 1280x720) for every viewer, and so
  did Big Screen. The old auto-step (before 3.183) had picked 30 fps on the
  owner's phone. The Selkies page saved it as `<prefix>_framerate` in that
  browser and sent it on every connect, and Selkies made it the **session
  default for every later viewer** (log: "Session default framerate updated
  to 30" ×13 in selkies-dolphin; brand-new browsers got 30 too).
- Fix: the RetroVerse overlay (a classic script that runs before Selkies'
  module code) raises any saved framerate under 60 to 60, and the Selkies
  service was restarted in all 10 containers to clear the stuck default
  (`s6-svc -r /etc/service/selkies`, while nobody was playing). Checked:
  GameCube Melee and Big Screen both log `FPS: 60.0 | Encoder: NVENC`.
- Streams already encode on NVENC (the RTX 3070's, `Encode Node: 1`).

## Stream page full-screen button; boot test `--pin` (2026-12-24, stream client)
- "Big Screen is not full screen": every stream page (Big Screen and the
  consoles) now has **⛶ Full screen** in its top bar wherever the browser
  allows it (Esc or the same button leaves). Installed in all containers.
- Big Screen mouse: guests are Selkies viewers (controller seat only, by
  design); the host has mouse/keyboard and can hand over control. ES-DE
  itself is driven by controller/keyboard.
- `tools/boot-test.mjs --pin=<sys>:<file part>` tries one specific game.

## 3.185 — arcade games that can't start are hidden (2026-12-24)
- **Naomi 2 launches died at once ("process gone")**: 7 of its 14 games
  (Virtua Fighter 4 / Evo / Final Tuned, Initial D Export 1-3, Beach
  Spikers) are GD-ROM games whose zip holds only boot files, and their .chd
  discs aren't in the collection. Stream catalogs for naomi, naomi2,
  naomigd, naomi_extra and atomiswave now hide a zip with no member over
  2 MiB when no .chd sits beside it or in a folder named after the set
  (`arcadeDiscMissing`, reads only the zip's central directory). The hidden
  count says so. Naomi 2: 7 playable (Club Kart 2003 checked); naomigd
  hides 1.
- Live server: `~/stream-support.mjs` updated (server restart).

## 3.184 — streams show on Home; Watch & listen lists players; Ask to stream; streams on the GPU (2026-12-24)
- **A game streamed from the PC never showed on Home**: the stream page
  reports no presence. `/play/stats` now adds every running stream (who,
  game, console, party code) to `nowPlaying`. Its card says "streamed from
  the PC" and **Watch** joins the streamer's party as a watcher, then opens
  the stream.
- **Watch & listen** now lists everyone playing. Players who aren't sharing
  get **Ask to stream**: they see "Someone wants to watch" with "Let them
  watch", which turns on their watch party (invite `kind: "stream"`).
- **Xbox Fable asked for a disc**: `Fable.iso` was a full Redump image
  (video partition first; the game's XDVDFS starts at 0x18300000) that xemu
  can't read. The game partition was copied out to `Fable.iso` and the
  original kept as `Fable.redump.iso.bak`. It now boots to the intro, full
  screen. The other 98 Xbox ISOs were already XISO.
- **Every stream launch sets `__GLX_VENDOR_LIBRARY_NAME=nvidia`**: in all
  ten stream containers plain OpenGL resolved to Mesa llvmpipe (CPU).
  Vulkan and VirtualGL paths were already on the GPU; GL ones now are too.

## Big Screen is your own ES-DE, on the GPU; Switch speed fix (2026-12-24, server side)
- **Big Screen drew everything on the CPU** (Mesa llvmpipe): the sandbox
  bound no GPU device nodes and its cleared environment lost
  `__GLX_VENDOR_LIBRARY_NAME=nvidia`, so glvnd picked Mesa. Both are now
  set; ES-DE and every game launched from it render on the RTX 5070.
- **Big Screen is now the owner's ES-DE**: 107 consoles (was a 28-console
  copy that hid e.g. ~190 PlayStation .bin/.img/.iso games). session.py
  refreshes es_systems/es_find_rules/es_settings/gamelists/collections from
  ~/ES-DE on every start and binds ~/.local/bin, ~/.local/opt and
  ~/Work/tools/lichii read-only. Emulator settings are copied once into the
  Big Screen profile (saves stay separate from the owner's); Dolphin and
  Lichii are seeded from the stream containers (four virtual pads, full
  screen, no prompts). Switch uses Lichii (the owner's Eden has keys but no
  firmware). Every emulator window is kept full screen. Checked in the
  sandbox: PS2 Burnout 3, GameCube Melee, Switch Mario Kart 8 Deluxe.
  `session.py --run CMD` runs one command in the same sandbox.
- **Switch ran uncapped** ("Speed unlocked", Mario Kart 8 at 187 FPS) in
  the Switch stream container: `use_speed_limit` turned back on in
  selkies-citron's qt-config.ini (backup `.bak-speedlimit-20261224`;
  live-only, container) and in Big Screen's Lichii.
- Stream "Lower bandwidth" preset now keeps 60 fps (4 Mbps); auto-step no
  longer drops shaky links to 30 fps. Installed in all stream containers.

## 3.183 — smoother browser games, one game menu, lighter multiplayer video (2026-12-23)
- **Rewind off by default** on every console. It snapshotted the whole game
  every frame and made N64 (and other heavy cores) stutter in picture and
  sound, worst on Android. A one-time cleanup also turns it off in each
  game's saved EmulatorJS settings. The emulator menu can still enable it.
- **One game menu** replaces the three top-bar dropdowns, which opened in
  different places, sat under the touch pad and stayed open when the game
  was tapped (EmulatorJS swallows those taps). ☰ Menu (or the ▾ tab in the
  app, now one tap) opens a panel with Saves / Play together / More above
  everything; it closes on tapping outside, Esc, ✕, or choosing an item.
  Exit is in the panel too. The bar is now Exit · title · Menu. All the old
  buttons, ids and handlers are kept. 16/16 browser checks (app + desktop).
- **Multiplayer video** (host screen to guests) was sent at the host's
  canvas size (1000-2000 px wide on a phone) at 4 Mbps; home links queued
  it and the ping swung 50 -> 500+ ms. Now at most 480 lines at 2.5 Mbps,
  stepping down to 1.5 and 1 Mbps while the ping is over 200 ms and back up
  after ~20 s calm. Two-player test: 60/60 FPS at 480 lines.
- `tools/netplay-e2e.mjs fps`: host core FPS vs. what the guest receives.
- Found while checking lag: the PC's wired port has no cable (since at
  least 2026-12-22), so every stream goes out over Wi-Fi (-64 dBm), and
  after a Wi-Fi reconnect Tailscale relayed every device through Toronto.

## 3.182 — highest graphics on every streamed console (RV-09) (2026-12-23)
- Each console now runs every game at its **Maximum** level by default; the
  owner can still pick Enhanced or Original per game on its page. Maximum is
  the highest setting the console's most demanding game held at full speed
  on this PC, measured with another game running:
  PS2 4× (Shadow of the Colossus: slow at every scale, 6× slower still),
  GameCube/Wii 4× (Rogue Squadron III dropped to 26–37 FPS at 6×; Galaxy 2
  59.9), PS3 2× + 16× AF (God of War III, processor-bound: 2× = native),
  Xbox 4× (Halo 2 30/30), Xbox 360 3× (Gears of War 3, same as native),
  3DS 6×, Switch 3× (Breath of the Wild), Dreamcast/NAOMI/Atomiswave 6×
  (Shenmue II 30/30). Labels show each console's real multiplier.
- The settings are written into each stream container's emulator config
  just before launch (RPCS3 config.yml, xemu.toml, Xenia toml, Azahar and
  Lichii qt-config.ini, flycast emu.cfg).
- Owner-only test launches (`gfxTest`) and FPS overlays for RPCS3, flycast,
  Xenia and xemu, switched off again on the next normal launch.
- Earlier per-game Maximum choices were cleared (they're the default now).
- 3DS library: the one corrupt dump (`Pokemon Ultra Sun Decrypted.3ds`,
  unreadable header; two good copies remain) deleted at the owner's request.

## 3.180 — best graphics per game: PS2, GameCube, Wii (RV-09) (2026-12-23)
- Streamed PS2, GameCube and Wii game pages have **Graphics: Default /
  Enhanced / Maximum** (owner picks; others see the choice). Default is the
  console's own resolution, Enhanced 2× with 16× texture filtering, Maximum
  3× with 16× filtering. Kept per game in `DATA/graphics.json`; applied at
  the next launch.
- PCSX2: the launch already copies the desktop `PCSX2.ini` into the stream's
  own folder each time, so `graphicsLaunch` adds a `sed` after that copy
  (upscale_multiplier, MaxAnisotropy). Nothing on the desktop changes.
  Dolphin: `-C Graphics.Settings.InternalResolution=N -C
  Graphics.Settings.MaxAnisotropy=4`, nothing stored.
- Owner launches can pass `fps: true` to show the emulator's frame-rate
  overlay (used for these checks).
- **Checked live on this PC, with Savage Wind running at the same time:**
  - PS2 Burnout 3 (PAL): Maximum renders 1920×1536 instead of 640×512 at
    100% speed (25 FPS, full PAL rate), intro and attract race; +~300 MB VRAM.
  - GameCube Mario Kart: Double Dash: Maximum 59.9 FPS in the attract race;
    +~150 MB VRAM.
  - Wii Donkey Kong Country Returns: Maximum 59.94 FPS, title and gameplay
    demo; +~170 MB VRAM.
  These three are now set to Maximum. Other games stay on Default until
  chosen. Page UI checked in a phone-sized browser (choices save; signed-out
  changes refused).
- Server: `GET/POST /stream/graphics` (POST owner only).

## Stream keyboard for computer games (2026-12-23, stream overlay)
- Big Screen and PC streams get **⌨ Keyboard** (host and seated players). It
  shows a key strip: **Type** (opens the phone keyboard through Selkies' own
  `#keyboard-input-assist` box, as its dashboard does), sticky **Shift** and
  **Ctrl**, Esc, Tab, Enter, Space, ⌫, arrows and F1-F5. CPC, MSX, Apple II,
  X68000 and PC games ask for these keys.
- Keys are sent as KeyboardEvents on `window`; Selkies reads keys there
  (capture) and only checks `isTrusted` for Mac/Windows shortcut swaps.
- `mountKeyStrip` / `sendStreamKey` / `STRIP_KEYS` in `stream-controls.mjs`.
  Browser-tested (keys and Shift hold reach `window` in order; Type focuses
  the box); the 20 stream-client tests still pass.
- Installed in all 10 containers. **Live check on Big Screen passed**
  (owner account, headless browser): → moved Amstrad CPC → GX4000 → Apple
  II and Enter opened the game list.
- **Stream clips (RV-26) passed live** in the same session: 🎬 Clips → Save
  last 30 s stored a 14 s clip (VP9 1280×720 + Opus, sound at −4 dB peak)
  in the owner's gallery; the test clip was deleted.
- Testing gotcha: a headless browser on the PC sees the PC's real
  controllers. With the owner playing on a DualSense, its presses reached
  Big Screen through the test browser and launched random games. Selkies
  replaces `navigator.getGamepads`, so hide pads with a writable
  getter/setter that filters out non-"Touch" pads (a read-only override
  crashes Selkies' client).

## 3.179 — your year: longest session and who you played with (RV-34) (2026-12-23)
- Play history now records, per year and on this device only, the longest
  single session (browser games from the 15 s heartbeat, streams from the
  server's timed job) and time played with each netplay partner.
- Server: `/play/ping` replies with `with`: the names of others pinging from
  the same netplay room in the last 2 minutes. Only people in that room see
  them.
- The year page shows "Longest session: … of …" and a "Played with" top 5.
  Clear history, export and import include both. Counting starts now (old
  history has no sessions or partners).
- Tested on the sandbox: a browser game in a room with a second account
  pinging → session (45 s) and partner recorded, both on the year page.

## 3.178 — game saves follow you between devices (2026-12-23)
- **Bug found while checking RV-05 on more consoles:** browser game saves
  were backed up to the PC, but another device never loaded them unless you
  restored by hand. Now, when a browser game starts (signed in):
  - no save on this device → the PC's newest loads by itself ("Game save
    from … loaded from the PC");
  - a different save here and the PC got a newer one since this device last
    synced → "There's a newer game save on the PC… Use it?" The save being
    replaced is uploaded first, so ⟲ Restore game save can bring it back.
  This device remembers the newest version it has seen per game (LS
  `srmSeen`). Kept offline games (RV-36) keep their own path.
- Backups wait while that check runs: on N64, PS1 and DS a fresh save is a
  formatted memory card, not blank, and would otherwise become "the newest".
- **Server:** uploads carry `x-srm-base` (the newest version the device saw).
  If another device saved since, the upload is kept as a backup just below
  the newest instead of burying it. Seen in testing: a game left running in
  a background tab uploaded its old save when the page reloaded.
- An unanswered question closes when you leave the game (asked again next
  time).
- Tested on the sandbox with two devices (A saves → new device B gets it →
  B saves → A is asked and gets B's → not asked again): GBA, N64, PS1 and
  Genesis all pass; take-with-you 14/14 still passes. DS not proven (a new
  DS game has no save file until the game writes one, so the test's made-up
  save wasn't loaded).

## 3.177 — every console says how it plays (RV-32) (2026-12-23)
- All 8 Big Screen-only consoles (Amstrad CPC, GX4000, Atari 800, X68000,
  Apple II, MSX/MSX1/MSX2) now say "playable on Big Screen" and have a
  **▶ Play on Big Screen** button on the console page and on each game page.
  Before, only Amstrad CPC did.
- Every other console that can't be played says "library only" with a reason
  (51 had no label at all). Specific reasons for BBC Micro/Electron/Oric,
  Vita, PS4, Jaguar CD, N-Gage, Model 2/3, 64DD, NAOMI Champion Collection
  (`SYSTEM_WHY` in app.js); the rest say no emulator is set up here yet.
  build.py's `why` still wins. Game pages show the same note.
- Checked on the live site in a phone-sized browser: MSX, Vita, Vectrex,
  PS5, NES console pages and MSX/Vectrex game pages.

## 3.176 — clips (RV-26) (2026-12-23)
- **Browser games:** ⋯ → **🎬 Clips** starts keeping the last ~30 s; tap
  again (**Save last 30 s**) to save it to the gallery. Two MediaRecorders 15 s
  apart, each restarted every 30 s, run only while clips are on (battery);
  saving finishes the older one, so a clip is 15-30 s of WebM (VP9 + Opus).
  Sound comes from a Web Audio tap installed before EmulatorJS loads
  (`rvTapAudio`: anything connected to the speakers also feeds a
  MediaStreamDestination). Stopped on Exit.
- **Streams:** the overlay has **🎬 Clips** for the host (same recorder,
  `clipRecorder`/`streamClipSource` in `stream-controls.mjs`, audio tap at
  the top of `overlay.js`), posted to `/stream/shot` with the session token.
  Installed in all 10 containers (`install.py`, live-only).
- Server: the gallery takes WebM clips (`content-type: video/webm`, 40 MB
  max, same 300 MB quota, same share/delete), served as `video/webm`;
  `/shot/<token>?info=1` returns `type`. Gallery and shared view play clips.
- Tested: browser clip on the sandbox (11 s, VP9 900×628 + Opus at −17 dB
  peak, game picture checked, shown as a video in the gallery). Stream clip:
  the button appears on a live PS2 stream, but switching it on did not take
  in the first run and the retry could not launch (Ollama held 16 GB of
  VRAM for another agent). Passed live later the same day (see "Stream
  keyboard" entry).
- Known: MediaRecorder WebM has no duration in its header, so players show
  no total time and seeking is limited.

## 3.175 — take a game with you (RV-36) (2026-12-23)
- Game pages of browser-playable games have **📥 Take with you**: the ROM
  (pinned in the ROM cache: never evicted, kept by "Clear ROM cache"), the
  emulator files for its core, its BIOS (new SW cache `ssw-carry`, served for
  `/roms/bios/` when the network fails), the console's browse data and the
  newest game save from the server. Stored in IndexedDB store `carry`
  (`ssw-arcade` DB v3), keyed `sys/file`.
- Offline, the game starts with the kept save when this device has none of
  its own (`carrySeed` on game start). Every game save EmulatorJS writes is
  kept with the game too (`carryNote`), marked "waiting to sync".
- Back online (`online` event, page visible, 6 s after load, or "Sync saves
  now"), waiting saves are uploaded. If the server's copy changed meanwhile
  you choose: keep this device's (server's stays as a backup) or keep the
  server's (this device's is uploaded first as a backup, then the server's
  is re-uploaded so it stays newest, and replaces the local save on the next
  start). Not dirty but played elsewhere: the newer server save is pulled.
- Offline & cache page: "Taken with you" list (status, Remove, Sync saves
  now); console names instead of ids there.
- SW: EmulatorJS files match with `ignoreSearch`.
- Fix (older behaviour): an all-zero/all-0xFF game save (what a core writes
  before the game ever saved) is no longer backed up. Leaving a game on a
  new device used to make that blank file the server's newest backup.
- Tested in a browser against the sandbox server (14/14): take with you,
  ROM pinned, boot offline, kept save loaded, offline save kept, upload when
  back online, conflict → keep device's, conflict → keep server's (device
  copy kept as a backup), next start applies the server's copy, offline page.

## 3.174 — streams start their stopped container; no stale take-over question (2026-12-23)
- A launch on a console whose container was stopped (RetroVerse started
  before its containers were up, or a container stopped by hand) failed with
  "This stream is locked until the previous secure session can be cleared".
  `ensureStreamSecurityReady` now `docker start`s a stopped `selkies-*`
  container and waits up to 45 s for its token API. Verified live on Big
  Screen ("stream security: starting stopped selkies-esde", session ran).
- The "<who> is currently playing … take over?" question used the page's
  list data, which could be minutes old (it asked after the session had
  ended). New `GET /stream/nowplaying?sys=` and the page checks it first.
- RV-02 on the owner's S24 Ultra in the app: Big Screen → game (ZX Spectrum
  007) → Library (back in ES-DE ~8 s) → ✕ → page offers Rejoin / Start over;
  idle stop 45 s later. One earlier "Open game stream" tap showed no frame
  and could not be reproduced.

## 3.173 — no second invite box after joining (2026-12-23)
- Tapping an invite notification in the app joins the room, but the page then
  showed the same invite again ("You're invited / Join room"). Invites for
  the room you are in or joining (`?join=`) are now acknowledged silently.
- Phone two-account test (owner on the S24 Ultra app, the "test" account in
  a PC browser): invite notification in the background, tap joins as P2 on
  Wi-Fi (33-40 ms), phone input reaches the host; game night reminder
  arrives (test night cancelled). Needed app 1.6.23 (Samsung froze the app's
  background check; it now runs as a foreground service).

## 3.172 — start RetroVerse from the phone, game night reminders (2026-12-23)
- **Start/stop from the phone (RV-28, owner OK):** new always-on
  `server/retroverse-starter.mjs` (user unit `retroverse-starter.service`,
  enabled) on 127.0.0.1:8719, published with `tailscale serve --bg
  --https=8719` (tailnet only). Port 8712 is netplay, don't reuse it.
  `GET /status`; `POST /start|/stop` need the owner token (`x-ssw-auth`,
  checked against the accounts secret) and run
  `~/.local/bin/retroverse-menu-control`. Stop answers 409 while someone plays
  unless `{force:true}`. RetroVerse itself stays off at boot.
- The site now passes the account token and whether it is the owner to the
  app (`SSNotify` → `auth`, `owner`), so app 1.6.22 can use the starter and
  ask for reminders.
- **Game night reminders (RV-24):** `/play/invites` also returns
  `reminders`: nights the signed-in account hosts or was invited to (not
  declined) starting within 15 minutes. Live server deployed.
- **RV-29 verified** live: old stream links get 409 after stop and the old
  session token is refused by the stream.
- Nightly boot test timer enabled (owner OK), next run 04:09.
- arcade-netplay was found stopped and started again.

## 3.171 — kids accounts (RV-37) (2026-12-23)
- The owner can make any non-owner account a **kids account** (admin page →
  🧸 Kids accounts): whole consoles to allow, plus single games added from any
  game page (🧸 Kids library, owner only). Stored as `kid` on the account.
- Signed in as a kids account: a kids home ("Hi <name>!" with its games and
  consoles); console pages, search (including streamed games) and search
  suggestions show only the library; movies are left out of search; every
  other page (movies, TV, music, collections, Big Screen lists, admin…) goes
  back to the kids home; games outside the library show "Ask a grown-up to
  add it". Uploading ROMs is blocked.
- Server: `POST /admin/kid {name, kid|null}` (not for owner accounts;
  up to 120 consoles and 1000 games). `/stream/launch` refuses games outside
  the library and deleting save states is refused for kids accounts. Stream save
  restores were already owner-only.
- **Device lock**: on a kids account's Profile, a grown-up can lock the device
  with a 4–8 digit PIN (hashed, kept on that device only). Signing out then
  needs the PIN; a locked device signed out or on another account shows a
  lock screen ("Sign in as <kid>" or "Unlock (PIN)"). An expired sign-in shows
  the lock screen without asking for the PIN.
- "Guest" is the existing signed-out view; no separate guest profile.
- Not covered: ROM and save downloads by URL are not limited per account
  (the site never had per-account access to ROM files); the lock is per
  device and stops casual switching, not someone who clears the browser data.
- Tested on a sandbox server: 9 API checks, plus a phone-sized browser run as
  a kids account (home, console/game/play blocks, search, redirect, lock,
  wrong PIN, sign-out guard, expired sign-in) and as the owner (admin card,
  game-page add).
- Test tooling note: the PC's real DualSense reached headless test browsers
  and clicked around; test helpers now hide gamepads.

## 3.170 — how to start an arcade game (RV-35) (2026-12-23)
- Arcade game pages (MAME, FBNeo, CPS1/CPS2 in the browser) show **🪙 How to
  start**: Coin (the Select button; V on a keyboard by default), then Start.
- The first 3 arcade launches on a device show the same as a toast, with
  your actual Coin and Start keys on a computer.
- The Controls panel says "Coin" instead of "Select" on arcade cores.
- Not done: manuals. They need permission to republish; nothing added.

## 3.169 — cheats (RV-33) (2026-12-23)
- Browser games now open with the game's cheat list from the libretro cheat
  database, all off. **⋯ → 🎯 Cheats (n)** opens EmulatorJS's own Cheats list
  (also on its bottom bar); a switched-on cheat stays on for that game until
  switched off. Add Cheat still takes your own codes.
- Server: `GET /cheats?sys&file&name` (120/min) reads
  `DATA/cheats/<libretro system>/<name>.cht`. It matches the exact file name,
  then the title without tags (same region first, GoodTools tags like (U)
  understood), then a longer title starting with the name. About 7,200 of the
  16,800 browser games have a list (SNES 921, NES 794, Genesis 625, GB 896…).
- `tools/fetch-cheats.py` downloads the pack (codes only, ~39 MB zip) into
  RetroVerse's data and into desktop RetroArch's empty `cheats` folder, so
  RetroArch on this PC gets them too. Big Screen (`selkies-esde`) keeps its
  own emulator setup inside the container and doesn't see that folder; not
  done there yet. Restart arcade-server after a refresh.
- The page waits at most 2.5 s for the list, so games never start later
  because of it.
- Achievements: the browser doesn't award RetroAchievements (the site only
  lists them), so there's nothing to switch to "hardcore off".
- Tested: Super Mario World loads 329 cheats; switching one on and off keeps
  the game running; the ⋯ entry opens the list on a phone-sized screen.

## 3.168 — your progress, your notes, your year (RV-34) (2026-12-23)
- Every game page has **Your progress**: Playing / Beaten / 100% / Dropped,
  a 1–5 star rating and a private note (saved as you type). Signed-in only,
  kept per account on the PC: `GET/POST /progress`, `DATA/progress/<uid>.json`,
  up to 5000 games, notes up to 2000 characters, 120 saves a minute.
- **Your games** (`#/mygames`, Profile hub): shelves for Playing, Beaten, 100%,
  Dropped, and games you only rated or noted.
- **Your year** (`#/year`, Profile hub): hours played, games, days played,
  games finished, biggest day, top consoles, most played, finished this year.
  Play time comes from the device's own play history; nothing new leaves the PC.
- Not done: "longest session" and "most played with friends". Play history
  keeps daily totals only, not single sessions or who you played with.
- Tested: 10 API checks on a sandbox server (privacy between accounts,
  limits, clearing). Browser test on a phone-sized screen: status, stars,
  note survive a reload; both pages render.

## Tools — boot test check runs (RV-32) (2026-12-23)
- `tools/boot-test.mjs --streams-only --only=<sys> --games=all --report=<name>`
  boots every game of one stream console. It writes `<name>.json` plus the
  captured frames in `<name>-frames/`, so a person can confirm each frame is
  the game. The nightly report and history are untouched. `--only=` also
  accepts any stream console (e.g. `switch2`, `wii`).
- Switch 2: all 8 games boot (see FEATURE-BACKLOG RV-32).

## 3.167 — library tidy-up (RV-32) and a steadier boot test (2026-12-23)
- Hidden from the library (`HIDDEN_SYSTEMS` in build.py): `naomi-files` (the
  real folder behind "naomi", so its 203 games were listed twice) and
  `windows` (one launcher script). The 70-game NAOMI extra set is now named
  "Sega NAOMI (Champion Collection)".
- PS5 says why it can't be played: no emulator runs commercial PS5 games yet.
- Data rebuilt (`build.py --no-photos --no-net`): 113 systems, 45 playable in
  the browser, no other changes.
- Boot test: a failed browser console gets one retry ("passed on retry" shows
  on the report). PC Engine CD's test game sometimes shows a long blank
  loading screen. The script also always exits now; one run hung on closing
  the browser.
- Full run before these changes: 54 OK, 1 flaky (PC Engine CD), all 10 streams OK.

## 3.166 — Game Gear, Sega CD and PC Engine CD boot again; Mega Drive JP library-only (2026-12-23)
- Found by the new boot test (RV-27). The ROM reaches EmulatorJS as a blob
  URL, so it named the core's file after `EJS_gameName`, which has no
  extension. Game Gear carts then ran as Mega Drive carts (black screen), and
  Sega CD and PC Engine CD / TurboGrafx-CD discs never loaded (RetroArch menu,
  white screen). `patchEjsFileName()` adds the extension to that one file name
  for those consoles only. Other consoles are unchanged on purpose: RetroArch
  names the browser save after this file, so changing it would hide existing
  saves of games with a dot in the name.
- Mega Drive JP is library-only: all 116 entries are MD+ builds (about 130 MB,
  up to 900 MB) that the browser can't unpack. New optional `why` on a
  system (`LIBRARY_ONLY_WHY` in build.py) is shown on its page. Live
  `systems.json` patched by hand; build.py reproduces it.
- Boot test pins Sega CD to Sonic CD (`tools/boot-test-games.json`); Championship
  Soccer '94 just has a long black intro.
- Browser boot test after the fix: 45 / 45 OK.

## 3.165 + server — nightly console boot test (RV-27) (2026-12-23)
- `tools/boot-test.mjs`: boots one game per console and checks a real
  (non-blank) picture appears. The 46 browser consoles run headless. The 10
  stream containers each get a real launch, one at a time, after checking free
  VRAM. The script then quits the game and confirms cleanup, and stops any
  container it started. It never stops a container while the server is still
  handling its saves. It exits if RetroVerse is off and stops early (rest
  skipped) when someone starts playing. Flags: `--only=`, `--browser-only`,
  `--streams-only`, and `--break-core=` / `--break-stream=` as self-checks.
  Optional pins in `tools/boot-test-games.json`.
- Report on `#/status` and the admin page (failures first); data in
  `boot-test.json`, one line per run in `boot-test-history.jsonl`.
- Server (live copy updated): stream launches carrying the key from
  `boot-test.key` (created at start, mode 600) are marked test runs. They keep
  no resume snapshot, play history, session log or save snapshot (only 10 are
  kept per console, so nightly snapshots would push out real ones).
  `GET /status/boot-test`; `/stream/job` now also returns `savesBusy` and
  `playing`.
- Opt-in nightly timer (not enabled): `server/systemd/retroverse-boot-test.*`.
- First full run: 51 OK, 5 failed (Sega CD, PC Engine CD, TurboGrafx-CD, Game
  Gear, Mega Drive JP; details under RV-27 in FEATURE-BACKLOG). All 10 stream
  consoles OK.
- Admin → **PC health** (RV-28): GPU temperature, load and VRAM, saves disk,
  ROM drive mount and space, server uptime, and every stream container with a
  **Stop** button (`GET /admin/health`, `POST /admin/streamstop`, owner only).
- Note: like any guest launch, a stream test leaves that console on the
  guests' save set until the owner's next launch switches back.

## 3.164 + server + stream overlay — screenshots (RV-26) (2026-12-23)
- Browser games: ⋯ → **📷 Screenshot** saves a full-size picture to your
  private gallery (signed in).
- Streams: **📷 Screenshot** in the stream toolbar (host only) saves the
  current frame to the account that started the game. Guest launches get
  "Sign in to RetroVerse before starting the game to keep screenshots."
- **Screenshots** page (`#/shots`, linked from Profile): download, share link
  (tailnet only, can be stopped), delete for good. 300 MB per account.
- Server (live copy updated): `/shots*`, `/shot/<token>`, `/stream/shot`;
  files in `shots/<uid>/`. Overlay reinstalled in all 10 containers (wait
  ~20 s after starting a container before running `install.py`).
- Home's game nights and the Screenshots page now wait for the saved sign-in
  check before deciding you are signed out (`authSettled`).

## 3.163 + server — game nights (RV-25) (2026-12-23)
- Game page → **Plan a game night**: pick a time, 2–8 seats, which accounts
  to invite, and an optional note.
- Home → **Game nights** (signed in, only when you host or are invited):
  countdown, who's in, I'm in / Can't make it, Cancel night for the host, and
  Join. Join opens the stream page for streamed consoles, or the host's netplay
  room when they're playing a browser game. Past nights fold into a "Past game
  nights" list.
- Server (live copy updated): `GET/POST /nights`, `POST /nights/rsvp`,
  `POST /nights/cancel`; data in `game-nights.json`. A night is shown only to
  its host and invited accounts; the people list exposes id, name and avatar
  only. Rate limit 30 writes a minute.

## Server + stream overlay — stream stats and Auto quality (RV-22) (2026-12-23)
- Stream dialog → **Show stats on screen**: a small top-left bar with stream
  fps, round trip, PC CPU/GPU load when reported, the preset and the likely
  cause (`streamCause`: network over 120 ms, or short frames with 70+ ms;
  host when CPU ≥ 90 % or GPU ≥ 95 %; otherwise the game itself).
- **Adjust picture automatically** (host only, `autoDecision`): one preset
  down after 8 s of network trouble, one up after 45 s of calm, 20 s
  between changes; emulator/host slowness never lowers it. Checked on a
  live PS2 stream by feeding slow-network readings through the page's
  stats messages: Sharper → Balanced after ~8 s, sent as a real settings
  change. (Chrome's network throttling does not reach an open WebSocket.)
- Server: `POST /stream/stats` takes up to 20 samples from a page in the
  running session (secure sessions need that session's token); when the
  session ends, one JSON line goes to `DATA/stream-sessions.jsonl`. Live
  `~/arcade-server.mjs` updated and restarted with nobody playing. Test
  lines removed.
- Selkies' CPU/GPU fields are `cpu.serverCPUUsage` / `gpu.gpuLoad`; both are
  0 with zero memory totals here (not collected), shown as –.
- Tests: `tools/stream-stats.test.mjs`; the existing stream-controls tests
  still pass. Overlay reinstalled in all 10 containers.

## Checks — stream tests that waited for the GPU (2026-12-23)
- The GPU was free (Ollama's runner had exited), so the held stream checks
  ran as the guest test client. PS2, Wii and Big Screen Quick resume all
  came back to the exact screen left; Big Screen per-account states kept
  the guest's separate; the owner's PS2 cards and Big Screen saves/states
  are byte-identical afterwards. Details in FEATURE-BACKLOG.
- The new stream overlay (Arrange touch) is installed in all 10 containers
  (`install.py`, each started only for the install where it was stopped)
  and was checked on a live PS2 stream at phone size.
- Note: a stream launch fails with "Could not secure the stream session"
  when its container is stopped (the token table is posted to the
  container's Selkies); start the container first.

## 3.162 — PS1: a PlayStation pad's buttons match (2026-12-23)
- Owner decision: PlayStation games use matching positions on a controller.
  EmulatorJS binds by name (the core's B, which is PS1 ✕, came from the
  pad's "B", which is ○ on a PS5 pad), so ✕/○ and □/△ were crossed.
  `psxPositionalPad()` rebinds, at each PS1 boot, every player whose four
  face buttons are still EmulatorJS's defaults (custom bindings untouched),
  saves it, and changes the defaults so "Reset to defaults" stays
  positional. Checked with a simulated DualSense: ✕ ○ □ △ each reached the
  core as the same button. Other consoles are unchanged.

## 3.161 — Arrange the touch pad, button cards, fixed touch pads (RV-23) (2026-12-23)
- Browser games: Input settings → Pad layout… → **Arrange buttons…** opens
  an edit layer over the game. Drag any button, the D-pad or a whole area;
  tap one to make it bigger or smaller (50–250 %) or hide it. Saved per
  console and per orientation on this device (`ssw:padArrange`), applied
  at boot and on rotation, on top of the existing size/opacity/height.
- Streams (`server/stream-client/`): **Arrange touch** next to Touch
  controls does the same for Selkies' pad (`rv:touchArrange` on the stream
  page). Selkies hit-tests each button by its live position, but only
  touches inside its group reach it, so groups move as one (with their
  buttons), as do sticks, triggers and loose shoulder buttons. Checked on
  a local page with the real `universalTouchGamepad.js` from a container:
  after moving and enlarging the face group, a tap on Y pressed button 3.
  Unit test: `tools/touch-arrange.test.mjs`. Not yet installed into the
  containers (they are stopped; the installer needs them running).
- **Button card**: Input settings → Button card… lists each console button
  with the controller button, keyboard key and touch button that press it,
  from EmulatorJS's own pad table and the live bindings. Streamed console
  pages get a "buttons on a PS5 pad" pane, read from the emulator configs
  (Dolphin GC/Wii, PCSX2, Flycast, Cemu, the Switch and 3DS configs).
- Fix: Genesis, Sega CD, 32X and Game Gear got EmulatorJS's Master System
  touch pad (buttons 1 and 2 only, no A), because EmulatorJS guesses the
  pad from the libretro core and lists genesis_plus_gx under Master System
  first. RetroVerse now names the console (`EJS_controlScheme`). The A-B-C
  consoles get their own touch layout (A B C slanted, X Y Z above); the
  SNES diamond CSS no longer applies to them.
- Fix: PS1's touch pad was EmulatorJS's generic Y/X/B/A, which the diamond
  CSS rearranged so that △ sat left, □ top, ○ bottom and ✕ right, and it
  had no shoulders. It now has ✕ ○ □ △ in PlayStation places plus L1, R1,
  L2 and R2 (`PSX_VPAD`); each touch button was tapped and checked against
  what EmulatorJS sends to the core.
- Fix: the Input settings diagram's face labels now come from the same
  table; Genesis, N64, Neo Geo Pocket, ColecoVision, Jaguar and 3DO were
  mislabelled.
- Test hygiene: headless test runs had uploaded automatic resume states
  into the shared guest/owner folder (SMW, Crash, Sonic & Knuckles, a Game
  Gear game), all deleted. Sonic & Knuckles' folder already existed (Dec
  16) and has no backup, so an older automatic state there may have been
  replaced. Test scripts now block save uploads.

## Server — Streamed PS2 gets its own PCSX2 settings folder + Quick resume (RV-21) (2026-12-23)
- Streamed PCSX2 now runs with `XDG_CONFIG_HOME=/home/ubuntu/.local/share/pcsx2-stream`
  (the container's `~/.config` is root-owned). Its `PCSX2/` folder links
  every shared folder (memory cards, BIOS, cheats, patches, textures,
  per-game settings, …) and has only `inis/` and `sstates/` of its own.
  The settings are copied from the desktop's `PCSX2.ini` at every launch,
  with `SaveStateOnShutdown = true` and `ConfirmShutdown = false`, so
  desktop changes still apply and the desktop PCSX2 is never changed
  (checked: desktop `PCSX2.ini` hash unchanged).
- Quick resume on PS2: PCSX2 writes `<serial>.resume.p2s` when the server
  stops it. The server keeps it per account (`stream-resume/`) and clears
  the stream's `sstates/`. Resume loads it with `-statefile` (the file must
  end in `.p2s`; a `.state` name was silently ignored).
- `STREAM_RESUME` "auto" emulators now describe their file (`find`/`clean`/
  `load`) instead of assuming Flycast's `<game>.state`.
- Checked live: the state was kept on stop (12.7 MB) and the stream's
  states folder was emptied. The load was checked by hand in the PS2
  container while Ollama held ~16 GB VRAM: PCSX2 with the software
  renderer, a test settings folder with its own blank memory cards (the
  shared cards were not linked). After an idle-watcher stop, PCSX2 wrote
  `SLES-52585 (CE49B0DE).resume.p2s`; `-statefile` on it put Burnout 3
  back on its 50/60 Hz screen 5 s after launch (a fresh boot shows
  "CHARGEMENT" at 15 s and reaches that screen at about 45 s). The shared
  memory cards are byte-identical to before. The desktop `PCSX2.ini` is not:
  its window geometry/state and game-list column layout lines were
  rewritten at 11:02:43. That was the container's own autostarted PCSX2
  GUI (`/etc/xdg/autostart/pcsx2.desktop`, which uses the shared settings)
  saving its window layout when it was closed on container start. It
  happens on every PS2 container start and predates this change; no
  emulation, input or folder setting changed. The stream's PCSX2 never
  writes the desktop file.

## 3.160 — Quick resume (RV-21) (2026-12-23)
- **Browser games:** Exit now writes the resume state (with a thumbnail)
  before leaving, so nothing since the last 15-second autosave is lost. The
  next launch shows "Resume where you left off?" with the thumbnail, when
  and on which device it was saved. Resume is picked by itself after 10 s,
  gamepad A = Resume, B = Start fresh. Start fresh keeps the old spot as a
  "before-fresh" slot under Load. "Continue playing" still resumes at once.
  States now carry a label (`<slot>.json`: time + device).
  - Fix: the core's own screenshot is used for the thumbnail; reading the
    WebGL canvas gave a black image.
  - Fix: a signed-in friend with no state of their own fell back to the
    `_shared` pool (guests and pre-accounts saves). Now only guests and the
    owner fall back to it (state load and the saves list).
- **Big Screen:** RetroArch's resume state is on (`savestate_auto_save` /
  `auto_load` + thumbnail). Return to ES-DE (SIGINT) and RetroVerse Exit
  (SIGTERM) both write it. The states folder is swapped per account with
  the saves, but kept out of the save backups. Start fresh = Restart in
  RetroArch's menu.
- **Streamed GameCube/Wii (Dolphin) and Dreamcast (Flycast):** when a game
  stops, its spot is kept on this PC per account and game
  (`stream-resume/<account|guest>/<sys>/`). For Dolphin, the server presses
  Save State Slot 1 just before stopping and loads it with `-s`. Flycast
  writes its auto state on exit, and the server moves it out after every
  session, so nobody auto-loads another account's spot. The stream page
  asks "Resume where you left off? / Start fresh / Cancel" before launching
  (`GET /stream/resume`, launch body `resume`).
- Checked:
  - Browser (Dr. Mario): Exit in game, card with thumbnail, resumed into
    the same round; Start fresh kept `before-fresh`.
  - Big Screen: RetroArch in a sandbox on the Big Screen display wrote and
    loaded the state on SIGINT and SIGTERM; the account swap of states was
    checked in a sandbox copy.
  - GameCube (MKDD, back on "How many players?") and Dreamcast (Crazy Taxi,
    back in the ARCADE menu), live.
  - The stream-page dialog on a phone-size screen.
- Not yet: PS2 (PCSX2's settings are shared with the desktop and have no
  save-state hotkey; left alone), the other streamed emulators, and a live
  Big Screen run.

## Server — Separate saves per account on the remaining streamed consoles (RV-20) (2026-12-23)
- Wii U, 3DS, PS3, Xbox 360, Switch and Big Screen now give each account
  its own saves (guests share one set). With GameCube, Dreamcast and PS2,
  that's every streamed console except the original Xbox: its saves are
  inside one hard-drive image, and there is no clean image for new
  accounts. Switch, like PS2, puts the owner's saves back after each
  session (the desktop emulator uses the same folder).
- Switching now also removes the empty game folders it leaves behind.
- Fix: the desktop-emulator guard matched helper processes and container
  processes, and refused the first Switch launch. It now matches only real
  desktop programs.
- Checks: `server/SAVE-STORAGE.md`.

## Server — Separate saves per account on Dreamcast and PS2 (RV-20) (2026-12-23)
- Dreamcast (per-game VMU files) and PS2 (both memory cards) now give each
  account its own saves, like GameCube. Guests share one set. Live-checked
  as a guest with Crazy Taxi and Burnout 3. Your saves came back
  byte-identical both times.
- PS2's cards are also the desktop PCSX2's, so after each streamed session
  the server puts the owner's cards back.
- Fix: `arcade-server.service` could not write the PS2 and Switch save
  folders (`ProtectHome=read-only`). Restore from the site would have failed
  for those two consoles. They are now `ReadWritePaths` (repo + live unit).
- Failed-swap log lines now keep the end of the error (the cause).

## 3.159 — Separate saves per account on streamed GameCube (RV-20) (2026-12-23)
- Each account now plays streamed GameCube games on its own memory card
  saves. The launch swaps them in before Dolphin starts. A new account
  starts on a blank card, and signed-out players share a guest set. If the
  swap fails, the game doesn't start. Every switch is snapshotted first.
  Details and checks: `server/SAVE-STORAGE.md`.
- The stream page's Save backups panel says saves are per account and whose
  are loaded right now. On those consoles, the owner's Restore hint says it
  goes into the loaded saves.
- Server: `STREAM_PROFILE_OK`, `ownerAccountId()`, `/stream/saves` returns
  `perAccount` and `live`. Tool: `stream-saves.py profile`.

## Big Screen wave 1, and emulator fixes on this PC (2026-12-23, server + PC)
- **Big Screen: 28 systems.** Added Amstrad GX4000 (cap32), Atari 800, MSX
  (all three folders: msx, msx1, msx2, blueMSX), Sharp X68000 (px68k) and
  Apple II (AppleWin). Each booted one game headless: Burnin' Rubber, Boulder
  Dash, 10 Yard Fight, Knightmare, Aleste, 177, Karateka. They were not
  played live through Big Screen before the owner stopped this work.
- Missing cores came from the libretro buildbot (not packaged for Arch) into
  `~/.local/lib/libretro`, with checksums in `SOURCES.txt` there.
  `session.py` binds that folder read-only and `setup.py` looks there too.
- GX4000 cartridges need cap32's Plus model plus 24-bit colour. Without it
  they sit at CPC BASIC. A folder option file `config/cap32/gx4000.opt` sets
  it for that folder only.
- BBC Micro, Electron and Oric through standalone MAME boot headless
  (Chuckie Egg on both Acorns, Harrier Attack). From Big Screen's ES-DE,
  MAME returned at once, so they are left off the shelf. `return.py` also
  ends `mame` now, which is harmless.
- **Fixed on this PC too (desktop ES-DE, outside git, backups `*.before-rv30-20261223`):**
  - desktop ES-DE could not find the new cores: added a custom
    `CORE_RETROARCH` find rule (defaults + `~/.local/lib/libretro`) in
    `~/ES-DE/custom_systems/es_find_rules.xml`;
  - desktop MAME looked only in the empty `~/.mame/roms`, so BBC, Electron and
    Oric could not start: `~/.mame/mame.ini` rompath now includes
    `~/Games/bios`;
  - GX4000 booted to BASIC on the desktop as well:
    `~/.config/retroarch/config/cap32/gx4000.opt`;
  - Oric had no MAME BIOS: built `oric1.zip` / `orica.zip` in `~/Games/bios`
    from the owner's own Oric BASIC ROMs (CRC/SHA1 match MAME 0.289).
    Only alternate-language ROMs are missing.

## 3.158 — Amstrad CPC on Big Screen (RV-30 first slice) (2026-12-23)
- Big Screen (ES-DE + RetroArch) now has **Amstrad CPC** (cap32 core, already
  installed): 21 systems. `server/selkies-esde/setup.py` lists it; the live
  profile was regenerated (`es_systems.xml` + copied gamelist).
- Headless boots: 14 disks; every one reached its title or menu given time
  (disk games take up to ~2 minutes to load; early black screens were just
  loading). Two Renegade dumps stop at "Ready" (autorun picks a bad filename).
- Live Big Screen test: Amstrad CPC is first in the carousel (11,231 disks in
  letter folders); B.A.T. and 007 The Living Daylights launched from ES-DE.
  007 needs F3 for joystick: Select+Start opened cap32's on-screen keyboard,
  the D-pad moves its pointer, the east face button presses the key →
  "Joystick Selected"; the same button started the game and the D-pad moved
  Bond. One first launch after the setup returned to ES-DE at once; the
  retry worked.
- The Amstrad CPC console page says "playable on Big Screen" with a
  **Play on Big Screen** button (`BIGSCREEN_ONLY` in app.js; keep it in step
  with setup.py).
- **Fix:** `el()` turned `target: null` into `target="null"`, so every hero
  button (Play via live stream, Play these…) opened a new tab named "null"
  in a desktop browser. Unset props are now skipped.

## Roadmap v2 (2026-12-23, docs only)
- Old roadmap (RV-01..19) archived to `archive/FEATURE-BACKLOG-v1-2026-12-23.md`.
- New `FEATURE-BACKLOG.md`: owner's themes (saves per player, phone polish,
  social, reliability/admin), every owned console (52 systems with games have
  no play path yet; RV-30 Big Screen waves, RV-31 Vita/PS4/Model 2-3, RV-32
  honest library-only labels) and agent-proposed features (RV-33..37).

## Xbox 360 saves work; restore on all ten streamed consoles (2026-12-23)
- Xbox 360 games could not save at all: Xenia had no profile. Created one
  (ShadowSwords) and set it to sign in on boot (live Xenia config, outside
  git). Sonic Generations now saves and offers Continue after Exit.
- Xbox 360 passed the save → quit → load check, so every streamed console
  now has the owner's Restore a backup. RV-05 is done; see
  `server/SAVE-STORAGE.md` and FEATURE-BACKLOG.

## PS3 save restore (2026-12-23, server only)
- PS3 passed the save → quit → load check with Kingdom Hearts HD 1.5 ReMIX
  (system data created, reloaded after Exit; LittleBigPlanet left alone).
  Restore on its stream page; nine consoles now.

## PS2 save restore (2026-12-23, server only)
- PS2 passed the save → quit → load check: Burnout 3 formatted the blank
  memory card 1, saved a profile, and a relaunch after Exit loaded it. Its
  stream page offers the owner Restore (eight consoles now).

## Big Screen save restore + battery-save autosave (2026-12-23, server/live)
- Big Screen passed the save → quit → load check with RetroVerse Exit (Zelda:
  A Link to the Past), so its page offers the owner Restore too (seven).
- Its RetroArch now writes changed battery saves every 10 s
  (`autosave_interval`), so Exit can no longer lose the last save.
- See `server/SAVE-STORAGE.md`.

## Save restore on Xbox, Wii U, 3DS and Switch (2026-12-23, server only)
- Each passed the save → quit → load check after a reboot (Halo profile,
  Mario Kart 8 coins, Super Mario 3D Land file, Mario Kart 8 Deluxe Mii), so
  their stream pages offer the owner Restore a backup. Six consoles now.
- Switch saves live on the host: online restore checks the emulator in its
  container and fixes root-owned files there first.
- Switch streams opened on Lichii's "Update Available" dialog; its update
  check is off in the container (live config, outside git).
- See `server/SAVE-STORAGE.md`.

## 3.157 — save backups say whose game changed them (RV-05) (2026-12-23)
- Server (live): the snapshot after a streamed game is labelled with the
  game and the account that launched it (`after Halo · Eric`, or `guest`).
  The stream page shows that on the last backup and on each Restore row;
  manual backups say "backed up by hand".
- Restore list now redraws when the owner's sign-in finishes after the list
  loaded (before, the owner could see no Restore list until a reload).
- SAVE-STORAGE.md: the rule (no anonymous or unrecoverable save change) and
  the per-user native profile design, kept unbuilt while the owner is the
  only launcher.

## 3.156 — Home logo animates once per visit (RV-19, site half) (2026-12-22)
- The first time Home shows in a visit, the header logo pops slightly with a
  warm glow and a light sheen sweeps across the letters (masked to the
  logo's own shape, positioned over the image). About one second. The logo is
  painted first and never hidden, so first paint is unchanged. Skipped with
  reduced motion or Lite mode, and not replayed on later Home visits.

## Dreamcast save restore (2026-12-18, server only)
- Dreamcast passed the save → quit → load check (Crazy Taxi loads its VMU
  file on a fresh launch), so its stream page offers the owner Restore a
  backup too. Restore guard matches the emulator command line (`pgrep -f`).
  PS2 has no save on either memory card yet (both blank). See
  `server/SAVE-STORAGE.md`.
- 3DS save backups had silently missed every save since the container
  switched to Azahar (they only copied the old Panda3DS folder). Azahar's SD
  card saves are now included; a backup was taken.

## 3.155 — GameCube save restore from the site (2026-12-18)
- GameCube passed the in-game save → quit → load check (Mario Kart DD
  memory-card data written once, read by every later launch), so its stream
  page now offers the owner **Restore a backup**: a list of the save
  snapshots with Restore + confirm. Server `POST /stream/saves/restore`
  (live): owner only, GameCube only, refused while a game runs or starts;
  launches wait while saves are being backed up/restored. `stream-saves.py
  --online` restores into the running container while Dolphin itself is not
  running, after snapshotting the current saves. Details in
  `server/SAVE-STORAGE.md`.

## 3.154 — RetroAchievements double-check: matching fixed, My achievements page (2026-12-18)
- **Found broken:** the ROM → game lookup (`dorequest.php?r=gameid`) now
  answers `403 unsupported_client` to anything but registered emulators, so
  the in-game achievement list never matched a game. Matching now uses
  `API_GetGameList?i=<console>&h=1&f=1` with the user's own key; the
  hash → game id map is cached per console for a week (refetched once for an
  unknown hash after a day).
- **Found wrong for many ROMs:** `/rom/md5` hashed the whole file. New
  `/rom/md5?ra=1` (server, live) hashes the RetroAchievements way: iNES/FDS,
  SNES copier, PC Engine, Lynx and 7800 headers stripped, N64 byte order
  normalised, zipped ROMs hashed from the largest file inside; disc systems
  answer 422 (not supported). Checked against known hashes: SMB
  `8e3630186e35…` (header stripped), SMW `cdd3c8c37322…`, SM64
  `20b854b23920…`, Sonic 1 from its zip `1bc674be034e…`.
- **New: My achievements** (`#/achievements`, profile hub link 🏆): the
  owner's RetroAchievements section inside RetroVerse (their site sends
  `X-Frame-Options: SAMEORIGIN`, so it cannot be framed): avatar, hardcore
  and softcore points, rank, mastered/beaten count, 20 most recent unlocks,
  and progress for up to 200 games, with links out to retroachievements.org.
  Read on the device with the user's key. Verified headless with mocked API
  responses at 390 px (no overflow); real-account check pending.

## Console streams fill the whole phone screen (2026-12-18, no site bump)
- Owner's choice: stretch to fill. The overlay pins console streams to 720
  lines in the screen's own shape (phone 2238x1080 -> 1496x720) and scales
  them up, following rotation/resizes. Emulators set to stretch to their
  window (live configs, backups `*.bak-stretch-20261218`): Dolphin
  `GFX.ini AspectRatio = 3`, xemu `[display.ui] fit = 'stretch'`, PCSX2
  `AspectRatio = Stretch`, Cemu `FullscreenScaling 1`, Flycast
  `rend.ScreenStretching = 155`, RPCS3 `Stretch To Display Area: true`,
  Xenia `present_letterbox = false`, Citron `aspect_ratio=4`. 3DS (two
  screens) unchanged. Repo configs updated for Dolphin and xemu. Verified
  at a 2238x1080 viewport: GameCube and Xbox edge to edge, 60 fps.

## Stream overlay: consoles pinned to 720p (2026-12-17, no site bump)
- Console streams followed the viewer's window, so the phone (2238x1080)
  made emulators draw and copy 2.6x the pixels of 720p. Measured with
  Dolphin's FPS overlay: ~38 fps at phone size (dual core made no
  difference), a steady 60 at 1280x720 with 7x headroom. The overlay now
  sends Selkies `setManualResolution 1280x720` + `setScaleLocally` for every
  console (not Big Screen/PC, which their container already fixes at 720p).
  Verified at a 2238x1080 viewport: display 1280x720, Mario Kart DD 59.94 fps;
  Xbox also 1280x720.
- The GameCube stream was capped at 30 fps / 4 Mbps because Selkies keeps the
  last host's settings as the session default for later viewers (a "Lower
  bandwidth" preset from an earlier test). Reset to 60 fps / 8 Mbps.

## 3.153 — Controllers reach app streams; GameCube on the GPU (2026-12-17)
- **Root cause of "controller does nothing" in app streams:** the stream
  frame opens `/stream/open` on the site and is redirected to the stream's
  own port (another origin). `allow="gamepad"` only covers the first
  origin, so the stream page was refused the Gamepad API by permissions
  policy (Selkies only ever saw the touch pad). The frame now allows
  `gamepad *` (and autoplay/fullscreen/clipboard) wherever it lands.
- Controller relay as a backup: the site sends its pad state to the frame
  (`rv-pad`, to the origin the overlay announces with `rv-pad-ready`); the
  overlay feeds it to Selkies through `navigator.getGamepads` (kept in front
  of Selkies' touch-pad wrapper via an accessor, re-entry safe) and
  announces it until Selkies polls. Verified headless: a frame with no
  native pad, relayed presses drove Mario Kart DD from the title to Grand
  Prix 50cc. Overlay reinstalled in all 10 containers (no restart).
- **GameCube/Wii ran at ~1 fps:** Dolphin used OpenGL, which on the
  containers' Xvfb is Mesa llvmpipe (software). Live `Dolphin.ini` now has
  `GFXBackend = Vulkan` (NVIDIA ICD; repo config updated) and
  `BackgroundInput = True` again (lost when the file was rewritten on
  12-16). Intro now plays at full speed.
- PS2: PCSX2 `Renderer = 14` (Vulkan) pinned in the live container (was
  auto). Renderer audit: Cemu, Flycast, RPCS3, Xenia, Citron, Azahar were
  already Vulkan. **xemu (Xbox) is still llvmpipe**: its Vulkan renderer
  needs a hardware GL context too (asserts in `create_display_image`), and
  NVIDIA EGL cannot initialise on Xvfb; needs VirtualGL.
- **Server (live):** xemu now runs through VirtualGL 3.1.5 (`vglrun -d egl`,
  installed in `selkies-xemu` with the owner's OK and added to its
  Dockerfile); falls back to a plain launch if vglrun is missing. Verified:
  `GL_RENDERER: NVIDIA GeForce RTX 5070`, Halo driven by the relayed pad
  from the main menu into the first level. Every streamed console now
  renders on the NVIDIA card.

## 3.152 — Controller no longer closes app streams (2026-12-17)
- In the Android app a stream plays in a frame over the site. The site's
  menu controller handler kept running underneath it: B went Back (closing
  the stream), the D-pad moved focus out of the frame (so the game got no
  input), and A could press the ✕. `pollPad` now leaves the pad alone while
  `#stream-frame` is open, and puts focus back on the frame if the page
  still sees a press. Found in the owner's phone retest with app 1.6.21
  (the app's fallback-key block was not the cause).

## 3.151 — Streamed play time, speed steps, PC stream bar (2026-12-17)
- Play history counts streamed games: the server records each stream job's
  start and the last 10-second tick with a viewer on the stream
  (`streamPlays`, `~/.local/share/ssw-arcade/stream-plays.json`, 14 days),
  and `GET /stream/played?ids=` answers only for job ids the caller holds.
  The site keeps the jobs it launched (`stream-plays-pending`) and adds
  finished ones to Play history on the history and profile pages. Idle time
  with nobody watching is not counted. Verified: real Big Screen session,
  54 s counted, listed once. Profile's total now reads "played".
- Speed ladder stops at ×10 (×20/×50 lagged on the phone).
- Stream overlay: `pc` added to its systems, so PC game streams get the
  RetroVerse bar (Exit, Stream panel, Touch controls). Installed in
  selkies-esde; Exit verified on Geometry Wars: Retro Evolved.
- Server deployed (`~/arcade-server.mjs`).

## 3.150 — Play history (2026-12-17)
- RV-05: new `#/history` page (Profile → Play history): browser play time
  for the last 7 days, 30 days and all time, a per-game list sorted by time
  (sessions, last played, a bar), Streamed games by last opened, Remove per
  game, Clear all, and a "Record play history on this device" switch
  (`keepHistory` setting). Off stops play time, Continue playing and
  Recently streamed from updating. Everything stays in this browser's
  storage (`playtime` unchanged, new `playmeta` and `playlog` daily totals,
  ~13 months); Export/Import carries them. Streamed time is not measured.
- Verified headless at 390 px: seeded stats and rows, Remove, switch, Clear
  all; a real SNES session recorded 30 s and 1 session, and nothing with the
  switch off. The test's own shared Super Mario World state was removed.

## 3.149 — Browser saves no longer wiped on Exit; multi-disc games share a save (2026-12-17)
- **Data-loss fix:** every RetroVerse Exit, reload or page change while a
  browser game ran deleted *all* browser games' in-game saves (IndexedDB
  `/data/saves`). Cause: EmulatorJS's exit unmounts `/data/saves` before
  its own queued IDBFS sync runs, so the sync sees an empty folder and
  deletes everything. The site now keeps that mount (the page is unloading
  anyway); the final save is stored. Reproduced and verified fixed on PSX
  and SNES. Details: `server/SAVE-STORAGE.md`.
- Multi-disc PSX/3DO/Sega CD games (9 PSX + 8 3DO linked today) share one
  memory card across discs; an older per-disc save is adopted on first
  launch. In-game ⋯ menu: "Change to disc N" (writes the save first).
  Verified with Metal Gear Solid disc 1 → disc 2.
- Test saves created on the server during checks were removed.

## 3.148 — RV-07: your lists and "Because you played" on Home (2026-12-17)
- Home shows your Play next and Couch co-op lists as shelves when they have
  games (unavailable entries are left out; See all opens the list).
- "Because you played <last browser game>": up to 12 games on the same
  console with the same main catalog genre (catalog genres are fine-grained,
  e.g. "Platform / Run & Jump", so "Platform" is matched), excluding recent
  plays and Finished. Only shown when the last game has a genre and at
  least four match; games with covers first, the order changes daily.
- Verified headless with Super Mario World as the last game: Play next
  shelf, 12 Super Nintendo platform games, same order after a reload.

## 3.147 — RV-05: snapshots of streamed consoles' saves (2026-12-17)
- New `server/stream-saves.py`: snapshots of each streamed console's own
  saves (PS2 cards, Dolphin, Cemu, Panda3DS, Flycast, Xenia, RPCS3, xemu
  HDD, Switch, Big Screen) in `~/.local/share/ssw-arcade/stream-saves/`,
  with per-file SHA-256. Key material and BIOS are filtered out. Details and
  the host-side restore command: `server/SAVE-STORAGE.md`.
- Server (live copy synced): a snapshot after every stream game stops
  (skipped when unchanged); `GET /stream/saves?sys=`,
  `POST /stream/saves/backup?sys=` (refused while a game runs).
- Stream pages: "Save backups" panel with the last backup time and Back up
  now (not on PC games).
- Why: six consoles kept saves only in container writable layers (lost if
  a container is recreated); they now have copies on the host.
- Fixed `tools/play-next.test.mjs` for the 3.144 lists (it no longer found
  the code) and added a Finished/Couch co-op test: 5/5 pass.
- Verified: first snapshot of all 10, unchanged re-run skipped, GameCube
  restore round trip, Big Screen idle stop → automatic snapshot 3 s later,
  panel at 390 px.

## 3.146 — RV-07: read-only share links for lists (2026-12-17)
- A signed-in list page has "Share a read-only link": it stores a random
  128-bit id in the account's `settings.listShares[<list>]` and shows
  `#/list/<id>` with Copy link and Stop sharing (removes the id; the old
  link then says "List not available"). The link always shows the list's
  current contents, owner's display name, read-only.
- Server (live copy synced): `GET /lists/<id>` (rate-limited) returns only
  a Play next / Finished / Couch co-op list that the id is attached to;
  an id attached to any other setting is refused.
- Also checked: the 3.145 game-save backup on N64 (Mupen64Plus-Next),
  PlayStation (PCSX-ReARMed) and GBA (mGBA): automatic backup at 30 s,
  manual backup without stalling the core, normal Exit. Test files removed.
- Verified: headless share → viewer → stop → dead link with a simulated
  account (no test account added to accounts.json); `sharedList` checked
  against fake accounts.

## 3.145 — RV-05: backup and restore of the game's own save (2026-12-17)
- Browser games back up the save the game makes itself (battery RAM /
  memory card, EmulatorJS `getSaveFilePath()`): on EJS's 30 s
  `saveSaveFiles` event when the bytes changed (at most once a minute), and
  on Exit from the file already written (Exit never calls into the core).
  Netplay guests don't upload.
- Saves menu in a game: "💾 Back up game save" and "⟲ Restore game save"
  (pick a dated copy; the current save is backed up first, then the file is
  written, `loadSaveFiles()` and the game restarts).
- Saves page: new "Game save backups" list with time, copies and Download.
- Server (live copy synced): `/states/srm-list` and `?kind=srm` on
  `/states/<sys>/<file>` (GET newest or `&v=`, PUT). Stored next to save
  states as `game-<ms>.srm`, newest 5 kept, identical upload not stored,
  16 MB cap, same per-account namespaces as save states. `/states/list`
  is unchanged, so save-state behaviour is untouched.
- Verified headless with A Link to the Past (Snes9x): automatic backup at
  30 s, a marked copy restored into the running core (read back after a
  core flush), Exit uploaded a final copy; Saves page list + download.
  Test files removed afterwards.

## 3.144 — RV-07: more lists and Surprise me with filters (2026-12-17)
- Three personal lists: Play next, Finished and Couch co-op (tabs on
  `#/play-next`, `#/play-next/done`, `#/play-next/coop`; each renamable,
  24 games). Play next keeps its old storage; each list is its own account
  setting (`playNext`, `shelfDone`, `shelfCoop`) so a save stays under the
  server's 8 KB body cap. Signed-out lists stay on the device.
- Every game page has "+ Add to list": a dialog toggles the game on each list.
- New `#/surprise` (Play → "Surprise options"): 2+ players (games with a
  listed player count only), Not played yet (not in recent browser/stream
  plays or on Finished) and a console choice, remembered on the device.
  The plain Surprise me is unchanged.
- Verified headless at 390px: add/remove from the dialog, the Couch co-op
  tab lists the game, three filtered rolls all had 2+ players.

## 3.143 — RV-17: PC games preview (Geometry Wars ×2) (2026-12-17)
- New stream system `pc` (Play → "PC games · Preview", `#/stream/pc`):
  Geometry Wars: Retro Evolved and Geometry Wars 3: Dimensions Evolved run
  through Proton on Big Screen's Selkies display. See
  `server/selkies-pc/README.md` (session unit, env, why Steam must run on
  the host desktop, audio/input routing).
- Server (live copy synced): host sessions are per system (`unit`,
  `script`); `pc` lists `DATA/pc/games.json` (only games whose exe exists);
  starting either host session stops the other.
- Fixed while testing: one `systemctl stop` naming an unloaded unit failed
  as a whole and left the PC game running; the idle watcher probed only Big
  Screen's unit on the shared container. Both now check every host unit.
- Verified: launch from the site, 1280×720 picture on the GPU, audio in the
  stream, stream gamepad moves the menu, game-to-game replace, idle stop,
  Big Screen launch/idle stop unchanged.

## Arcade import — 272 replacement sets (2026-12-17, no site version change)
- Hermes collected replacement sets with `tools/arcade-find-prompt.md`
  (checked with the new `tools/arcade-verify.py`, which runs arcade-meta's
  own rules); Claude Code re-verified the drop folder (273/273 OK) and
  imported 272 (264 MAME, 4 CPS1, 4 CPS2: hsf2, mvsc, ssf2t, xmcota). Skipped
  superman: the `cchip.zip` BIOS Hermes added to ~/Games/bios already makes
  the library copy complete. Every replaced zip is backed up in
  `~/.local/share/ssw-backups/arcade-2026-12-17/` (list in `imported.txt`).
- Playable: MAME 1664 → 2013 (games shown 980 → 1214), CPS1 110 → 116
  (30 → 33), CPS2 210 → 218 (40 → 41). Still to replace: 288 / 20 / 22
  (mostly clones; see ARCADE-ROMSET-AUDIT.md). Hermes's checklist:
  ~/Downloads/arcade-find/checklist.md.
- Boot-checked headless: Wonder Boy, Zing Zing Zip (mame2003_plus), Marvel
  vs. Capcom, Hyper Street Fighter II (fbalpha2012_cps2), with audio.

## 3.142 — RV-10: play speed ladder on the triggers (2026-12-16)
- In browser games, R2 (or the "Faster" key) is one step faster per press:
  ×2, ×4, ×10, ×20, ×50; L2 (or "Slower") one step slower: 1/2, 1/4, 1/10,
  1/20, 1/50. The opposite trigger walks back to ×1. Holding doesn't keep
  climbing and releasing doesn't reset. A badge shows the step.
- Slow motion = RetroArch slow-motion ratio (measured exact: 30/15/6/3/1 fps).
  RetroArch's fixed fast-forward ratios stop at ~×2 in the browser, so ×4+
  runs "unlimited" fast-forward switched on/off per frame to hold the target
  (`speedGovern`). Measured headless (NES, fceumm): ×4 244 fps, ×10 587,
  ×20 1134; ×50 reached ~×35 and the badge says so. Gotcha: a new ff ratio
  applies ~100 ms after `setFastForwardRatio`; toggling on sooner keeps the
  old ratio.
- Games still receive L2/R2 (not swallowed); rebind the speed buttons in
  Input settings for games that use them. Speed stays ×1 while a netplay
  link is open, and resets when a game starts. Streamed consoles unchanged.

## 3.141 — RV-18 fixed: saved EmulatorJS mute silenced every game (2026-12-16)
- Root cause (from the 3.139 device audio check in the owner's reports):
  `EJS_emulator.muted === true` on the S24 app. EmulatorJS stores its speaker
  button in localStorage `ejs-settings` {volume, muted} and applies it to all
  games; the app's WebView storage had it muted, the phone browser didn't.
  Owner confirmed sound on everything after unmuting.
- `unmuteEjsSettings()` runs before loader.js: clears a saved mute (and a
  ~0 volume → 0.5) with a toast, so one tap can't silence every console
  again. Muting during a game still works.
- 3.140's app audio route is now opt-in (`appAudio: "media"`), its Settings
  switch removed: it wasn't the cause.

## 3.140 — RV-18: preview clips stop in games; app sound route; no top-bar profile (2026-12-16)
- Owner (S24 app): the home preview clip kept playing its audio after a game
  launched, and no game sound came through. A `<video>` removed from the DOM
  keeps playing; preview clips are now tracked (`PREVIEW_VIDS`) and paused /
  unloaded on every route change (`stopStrayMedia`) and when a game starts;
  the tap-to-unmute listener can't revive a detached clip.
- In the app only, every AudioContext's `destination` is swapped for a
  MediaStreamDestination played by a hidden `<audio class="ssw-ctx-audio">`,
  so emulator sound uses the same output path as video (which the owner
  hears) instead of the Web Audio output (silent on the S24). Pref
  `appAudio` ("media" default / "direct"); Profile → Settings → "App
  game-sound fix". `soundDiag()` reports the route and the element state.
  Verified headless with the app UA: same signal on both paths.
- Top bar: profile chip removed (owner request); the account stays in the
  side menu (`#drawer-acct`).

## 3.139 — RV-18: "No sound" reports carry an audio check (2026-12-16)
- Owner: no sound in any browser-emulator game in the Android app (S24
  Ultra); the phone's browser has sound. Reproduced the app on the emulator
  with a debuggable build: the WebView's OpenAL context runs at 48 kHz, the
  game signal is present (peak 0.05–0.08 at volume 0.5), Android shows an
  active USAGE_MEDIA AAudio player and normal audio mode. So the site and
  the WebView produce sound; the loss is device-side on the phone.
- "Report → No sound" now attaches `soundDiag()` (engine state, sample
  rate, latencies, master gain, playing sources, measured peak, whether the
  audio clock advances, user agent); the server keeps the last 5 per game
  in stats.json `reports[...].diags`.

## 3.138 — RV-15: console pictures (2026-12-16)
- New `tools/console-cutout.py` re-cuts console photos with an AI background
  remover (rembg, isnet-general-use; installed in `~/.cache/ssw-rembg`, not
  system Python). Every console was compared old vs new on the tile; the AI
  cut is used for 28 where it wins (list `AI_CUT` in the tool):
  - cabinets and machines that were still in their room: Capcom Play
    System, Sega Model 2, NAOMI, Sharp X68000, V.Smile, Adventure Vision;
  - broken cut-outs: PlayStation 4 (white blotches), Nintendo 64 (clear
    orange console eaten away);
  - leftover white blobs: Genesis, Sega CD, PS3, Mega Duck, Atari 5200,
    Atari 7800, C64, Channel F, Odyssey 2, PC Engine, SG-1000, SuperGrafx,
    Super A'Can, Videopac.
  The rest keep build.py's cut, which was as good or better there.
- New photos (Wikimedia Commons, public domain / CC BY-SA, recorded in
  `PHOTO_FORCE`): Mega Drive (European model) and Mega Drive JP, which
  were the same picture; Sega Model 3 (a clean Daytona USA 2 twin, was a
  crowded arcade); and first pictures for Amstrad GX4000, Nintendo
  Switch 2 (docked) and Commodore CDTV. "Switch2" is now "Nintendo Switch 2".
- Tiles: a warm spotlight and floor shadow behind each machine (black
  consoles no longer vanish into the tile), lift-and-glow on hover, press
  feedback; the old soft-edge mask that faded cabinet edges is gone. Grid
  tiles now fill their column (phones showed a wide empty strip).
- Still no picture (logo instead): CPS2, NAOMI 2 (its only photo is a
  board on a workbench), SuFami Turbo, Aleck64, Leapster, My Vision,
  TIC-80, Windows and the NAOMI support folders.
- Tile images (`docs/media/`) and originals (`.console-cache/`) are not in
  git; rerun the tool after `build.py --refresh-photos`.

## 3.137 — RV-14: Music organised by artist and album (2026-12-16)
- Server (`arcade-server.mjs`, live copy synced): the Music index is built
  from each file's own tags (artist, album, year, disc, track), read once in
  the background with ffprobe (8,412 files in 74 s) and cached in
  `~/.local/share/ssw-arcade/music-tags.json`; only new or changed files are
  re-read. Untagged files (Bob Marley, The Doors) use folder/file names.
  Download tags ("FLAC", "[PMEDIA] ⭐️", "vtwin88cube", "Mp3 320kbps",
  "(2CD)"…) are stripped; "CD 1/CD 2" folders join into one album; artist
  names fixed (AC-DC → AC/DC, NIRVANA → Nirvana, composer lists → the
  series). Folders with many artists become Mixes (Classic Rock Hits, Club
  Hits, Greatest Hits Ever, YT Music), with "Artist – Title" per song and
  YouTube junk ("(Official Video)", "(Lyrics)", video ids) removed.
  Result: 26 artists, 539 albums, 5 mixes (was 32 folder "albums").
  New `/music/cover/<track>` serves each album's own cover.
- Music page rebuilt: overview (search across artists/albums/songs, Mixes,
  round artist cards with an A–Z jump bar), artist pages (Albums by year,
  then Singles & EPs; shuffle the artist), album pages (big cover, disc
  headings, ♡ favorites). Index shape and `window.SSMusic` unchanged; the
  player reports the song's own artist.
- Favorites are now saved by file, so they survive library changes; the old
  position-based favorites are dropped.
- Halo and Metal Gear Solid folders hold no audio (a .rar and images), so
  they don't appear.

## 3.136 — RV-13: new header and side menu (2026-12-16)
- Header: frosted-glass bar with a moving brass line; top tabs Home / Play /
  Watch & listen / Library sit in a pill with a highlight that slides to the
  active tab; SVG search icon; burger animates into an X.
- Side menu on every screen (was phones/app only): slides in from the left
  over a dimmed, blurred page, with icons, an account card and four groups:
  Play (Home, Consoles & games, Big Screen, Play together, Surprise me),
  Watch & listen (Movies, Music, Live TV), Library (Browse, Collections,
  Franchises, Favorites, Cloud saves), More (Chat, Install & offline,
  Contact). Closes with ✕, the dimmed area, Esc, or any link; page behind
  doesn't scroll; respects reduced motion and Lite mode.
- Removed the Lounge (its chat is now its own page, `#/chat`) and the
  YouTube Videos page; old `#/lounge`/`#/videos` links go to Watch & listen.
  Keyboard: `g w` Watch & listen, `g t` Chat.
- Verified headless (desktop and app user agent): menu opens, links route
  and close it, redirects work, no new script errors.

## 3.135 — RV-16: arcade games with real names, one entry per game (2026-12-16)
- New `tools/arcade-meta.py` writes `data/arcade-meta.json` and
  `ARCADE-ROMSET-AUDIT.md`. It checks every MAME/CPS1/CPS2/Neo Geo zip by CRC
  against the emulators the site really uses: MAME 2003-Plus and FBNeo
  (official DATs) and FB Alpha 2012 CPS-2 (parsed from its driver source; no
  DAT exists, and FBNeo's/MAME 2003's lists both disagreed with what it
  loads: avsp boots, ssf2t doesn't).
- build.py uses it: proper titles ("1944: The Loop Master", not "1944j" or
  "...(Europe 000620)"), year/maker/players from the DAT, clones folded into
  their best playable set ("Other versions" on the game page, each with its
  own emulator), and sets no emulator can run hidden. Lists: MAME 980 games
  (was 2,309 zips), CPS1 30, CPS2 40, Neo Geo 113.
- Per-game emulator: a game or version may carry `core` (e.g. a CPS1 set
  complete only for MAME 2003-Plus); the player uses it, and systems.json
  lists `extraCores` so the app's offline download includes them.
- MAME 2003 (0.78) is not used: its EmulatorJS build aborts at boot (Galaga,
  Dig Dug, 1944, Alien vs. Predator tested). The earlier audit counted its
  sets as playable; the new report lists them to replace (Galaga, Dig Dug…).
- Verified (headless): 1944, 19XX, Alien vs. Predator, D&D (USA version via
  "Other versions"), SF2, Final Fight, 1941, Mortal Kombat boot.

## 3.134 — RV-12: arcade multiplayer, browser side (2026-12-16)
- **Browser arcade games were not booting at all** (single player too).
  EmulatorJS gets the ROM as a blob URL and names the file after
  `EJS_gameName`, which had no extension, so FBNeo/MAME never found
  `mslug.zip`; and it unpacks the BIOS zip, but FBNeo only accepts
  `neogeo.zip` as an archive. Fixes: arcade cores get the zip name as
  `EJS_gameName`; the server serves `/roms/bios/<zip>?wrap=1` (the BIOS zip
  inside a one-entry stored zip, so unpacking leaves `neogeo.zip`).
- **CPS2 moves to `fbalpha2012_cps2`** (build.py + systems.json): current
  FBNeo needs CPS2 `.key` files and none of the 240 sets has one. Verified:
  Dungeons & Dragons: Tower of Doom, X-Men vs. Street Fighter, Alien vs.
  Predator boot. CPS1 stays on FBNeo (better than fbalpha2012_cps1 here).
- CPS1/CPS2 join the netplay "video" list (guests see the host's screen,
  host state correction every 0.8 s) like Neo Geo.
- Verified with `tools/netplay-e2e.mjs four`: Metal Slug and D&D Tower of
  Doom pass (4 seats, 5th refused, rejoin, freed seat taken). In-game: in
  Metal Slug Player 2's coins raised credits 00→04 and their Start began the
  game; in D&D Players 2–4 each got their own coin slot ("PRESS START",
  CREDITS 1 each) and markers 2/3/4 at character select, host joined as 1.
- ~~Not fixable in code: the MAME folder is a MAME 0.37-era romset~~ —
  **wrong, corrected the same day:** a file-by-file audit
  (`ARCADE-ROMSET-AUDIT.md`) shows 1,781 of 2,309 MAME games complete for a
  browser emulator; Mortal Kombat, The Simpsons, Asteroids, Donkey Kong Jr.
  boot. dkong, pacman, 1942 (tried first) are incomplete sets.
- Server, streamed Naomi/Atomiswave/Dreamcast (live copy deployed): Flycast mapping files for the stream's virtual pads are
  written at every launch. Flycast's default sent Back to its own menu,
  where any seat could choose Exit; arcade games had no coin button. Back is
  now Coin (`btn_d`) on Naomi/Atomiswave and unbound on Dreamcast. A first
  Power Stone 2 seat test (before this change) showed seat 3 joining as
  Player 3, so seats map to players.
- **Follow-up, same day (server only):** the first mapping used SDL
  GameController numbers, but Flycast stores the pad's raw joystick numbers,
  so Back had been bound to Start and Dreamcast Start to nothing. Fixed to raw
  codes (buttons A0..Start7, axes with triggers 2,5, d-pad = hat 0 as
  256–259). Verified live: Power Stone 2 players 2 and 3, Back does nothing
  visible (free play, coin) and opens no menu, Start joins each player;
  Crazy Taxi Back does nothing and Start reaches Mode Selection.
- `tools/stream-handoff-e2e.mjs`: `INPUT_CHECK=1` reopens seats 2 and 3 with
  a virtual gamepad, presses coin and Start, and saves the owner's picture.

## 3.133 — launch progress bar (2026-12-16)
- Streamed-console launches (Big Screen and every console) show a progress
  bar under the phase. It is approximate: each server phase (checking,
  closing previous game, starting) has a band and the bar creeps toward the
  band's top while waiting; it fills only when the emulator is running, and
  turns orange if the launch fails. Verified on a live Big Screen launch.

## 3.132 — Big Screen stays in the app (2026-12-16)
- In the Android app, **Open game stream** opened the phone's browser: the
  app's `window.open` hands URLs to the browser, and the page's fallback then
  also loaded the link in the app (spending the one-time link twice, the
  earlier "ticket expired"). In the app it now plays in the full-screen
  in-app stream frame (`openStreamFrame`, like party Watch and Rejoin), after
  closing the modal launch dialog. Closing the frame refreshes the console
  page, so it offers Rejoin (session still running) or Start (after Exit).
  Verified with the app user agent: frame opens, stream connects, nothing
  sent to the browser, Rejoin shown after ✕.

## 3.131 — Movies and TV stay inside RetroVerse (2026-12-16)
- **Movies play in RetroVerse.** New built-in player (`moviePlay`): Jellyfin
  transcodes to HLS (H.264/AAC) through the arcade-server proxy, so AVI/MPEG-4,
  MKV and HEVC files all play in the app's WebView. Resume / Start over in
  the detail card; the position is saved every 15 s and on close
  (`POST /jellyfin-progress`, shared non-admin user) so Continue watching
  works; closing ends the transcode. "Play in Jellyfin ↗" and "Open
  Jellyfin ›" links removed; when the catalog is unreachable the page offers
  Try again instead of a link out. Verified: 2,544 movies listed, playback
  runs, no external tab opened.
- **Root cause of the browser hand-off:** Jellyfin 12 rejects `X-Emby-Token`
  (401), so the proxy's catalog calls failed and the page fell back to the
  external Jellyfin link. The proxy now sends `Authorization: MediaBrowser
  Token=…`, pipes responses (Range passed through) instead of buffering, and
  only serves the paths the Movies page uses (the key is an admin key).
- **Live TV plays in RetroVerse in the app too** (was handed to VLC). New
  server relay `/iptv/play` for plain-http channels (blocked on an https page)
  and https channels without CORS: serves only catalog URLs and the
  playlist/segment URLs their playlists list, rewritten to come back through
  it; private/tailnet hosts refused. https channels try direct first. The
  player prefers hls.js (Chrome's native HLS failed on channels hls.js
  plays). VLC stays as a "Play in VLC instead" fallback button in the app.
  Sample check: 19 of 22 random channels played; the 3 others are dead
  upstream. Music already played in RetroVerse (unchanged).
- Server changes deployed to the live `~/arcade-server.mjs`.

## 3.130 — Rejoin Big Screen, header fix (2026-12-16)
- Stream links for secure sessions can be opened again while the session
  runs (reload, restored tab, a browser loading the link twice). The bare
  "ticket expired" text is replaced by a page that explains what happened and
  links back to RetroVerse. Plain one-time links stay one-time. (Server,
  `/stream/open`; live copy deployed.)
- Big Screen page: when this device started the running session it shows
  **Rejoin Big Screen** (fresh link from `/stream/reconnect` with the saved
  session token) next to **Start over**. Verified live: same link twice,
  bad link page, Rejoin reconnects with the token.
- Header: on phones and in the app the profile chip moved top left beside
  the menu, with the name shown when there is room; the wordmark is sized to
  the space between, so the avatar no longer sits on "RetroVerse". Desktop
  unchanged. Big Screen page lists its 20 consoles.

## Server (2026-12-16, RV-02: wider Big Screen)
- Big Screen (ES-DE) lists 20 systems instead of 8: N64, PlayStation, PSP,
  DS, PC Engine, PC Engine CD, SuperGrafx, 32X, Sega CD, Famicom Disk System,
  SG-1000 and Neo Geo join the eight classic ones. One game per new system
  booted headlessly first; N64 and PSP were launched from ES-DE over the
  stream. CPS1/CPS2, Mega Drive JP and TurboGrafx-CD stay out (see backlog).
- ES-DE extension lists now include uppercase forms (it matches case
  exactly; uppercase `.ISO` PSP games were missing).
- Big Screen RetroArch uses `/usr/share/libretro/autoconfig` so the streamed
  X360 pad gets its real profile instead of the fallback.
- Backlog: RV-12 (arcade games in multiplayer) added after RV-02 at the
  owner's request.

## 3.129 — Switch and Switch 2 on Lichii (2026-12-16)
- **RV-01 closed by the owner** with Mario Kart 8 Deluxe's Citron boot crash
  as its known issue; it no longer happens on Lichii.
- Switch streaming moved from Citron (Windows build under Wine) to the
  owner's Lichii build 650 in the same container (`selkies-citron`, port
  8731). It reads `.nsz`/`.xcz` itself, so the 33 "Decompressed/…" duplicates
  left the list (116 Switch games). Saves are the owner's desktop Lichii nand.
- New stream system **Nintendo Switch 2** (`switch2`, same container): the
  eight `.nup` games in the `Nintendo Switch 2` folder. Site 3.129 adds it to
  the stream list; `build.py` reads that folder for `switch2` (only `.nup`)
  instead of ES-DE's switch2 folder, which holds Eden NX2 test files.
- Checked end to end in the desktop browser: Mario Kart World (Switch 2) and
  Mario Kart 8 Deluxe reach their menus with the streamed controller; launch,
  Exit and relaunch pass; Celeste boots from its `.nsz`. Audio and saves not
  checked yet.
- `tools/selkies-secure-migrate.py remount` adds/drops mounts on a secure
  container; `server/emulator-config/lichii/apply-config.py` builds the
  stream config; `tools/stream-cycle-e2e.mjs` PRESSES accepts chords (`4+5`).

## Server (2026-12-16, RV-01 follow-up)
- Wii: the seven `.wbfs` files that are only the first half of a split image
  (exactly 4 GiB − 32 KiB, no `.wbf1` on any drive) are hidden from the
  stream list as incomplete dumps instead of opening a Dolphin error.
- 3DS: Azahar's desktop "Mii Selector" / "Software Keyboard" pop-ups, which a
  streamed controller cannot press, are accepted with their defaults by a
  helper started with the launch. Super Mario 3D Land's first run now gets
  through and writes its save.
- `tools/stream-cycle-e2e.mjs` takes `PRESSES` / `PRESS_GAP` to press through
  first-run screens for save checks.
- `tools/stream-cycle-e2e.mjs` also takes `RELAUNCH_PRESSES` and `SHOTS=1`
  (a screenshot after each press). 3DS save read-back confirmed; Big Screen
  session cycle re-passed. RV-01 phone test marked complete by the owner.
- New open issue: Mario Kart 8 Deluxe (Switch) crashes at boot on every
  launch after its first run (cause not found; see stream-checks.json).
  Live `~/arcade-server.mjs` and `~/stream-support.mjs` synced.

## Server (2026-12-15, RV-01 session checks)
- New `tools/stream-cycle-e2e.mjs`: per-console launch → picture → streamed
  gamepad input → Exit → relaunch → old session's Exit refused → Exit, with
  screenshots. Run on 12 systems; results are dated records in
  `stream-checks.json` (PS2, GC, Wii, Xbox, Switch, Dreamcast, Naomi,
  Atomiswave and Xbox 360 boot and quit; GC save survived relaunch).
- Naomi could not launch anything: the container lacked the drive's
  `Arcade Flycast` folder (now mounted, via a new `bind` command in
  `tools/selkies-secure-migrate.py`), Flycast read BIOS files from its data
  home rather than `data/` (so Dreamcast and Atomiswave also ran without
  their real BIOS), and GD-ROM sets need their real folder. All three fixed.
- GameCube, Wii and Wii U had no gamepad mapping (GameCube/Wii were on the
  keyboard; Wii U had no profile). Mappings for players 1–4 are in
  `server/emulator-config/` and installed.
- A launch is only marked failed after two missed process checks in a row
  (one miss stopped a PS3 game that a relaunch then ran) and the reason is
  logged.
- Wii U fixed: every game stalled after "Run title" because Cemu's audio was
  set to DirectSound (Windows only). The launch now sets Cubeb; Mario Kart 8
  and New Super Mario Bros. U boot and take gamepad input.
- 3DS: Azahar replaced Panda3DS (which ignored the gamepad, had no sound and
  rendered on the CPU). Azahar only runs decrypted games, so the library was
  decrypted in place with the new `tools/n3ds-decrypt.py`; mapping/Vulkan
  config in `server/emulator-config/azahar/`. Super Mario 3D Land passes
  the cycle with controller and sound. Live `~/arcade-server.mjs` synced.
- Known issue recorded: seven Wii files are truncated at 4 GiB.

## 3.128
- App stream frame: the app only follows the rotation sensor when the whole
  page is a stream address, so the frame stayed portrait when the phone was
  turned. Opening the frame now asks the app for landscape through
  `window.SSPlay` like a game (which also keeps the screen awake), a 🔄
  button under the ✕ switches landscape/portrait, and closing returns to
  portrait.

## 3.127
- In the Android app, a party's Watch / Play as Player N stream now plays in
  a full-screen frame over the RetroVerse page instead of the phone's
  browser. The page underneath keeps the party heartbeat, voice and notices
  running (leaving it for 3 minutes dropped the member and freed their
  seat). Back, the ✕ and the stream's "Leave stream" button close the frame.
- Stream overlay (installed into containers with `install.py`): the 2.5 s
  role check treated a seated guest (viewer + slot) as "not a player" and
  reloaded the stream page every 2.5 s, so Player 2 kept disconnecting and
  reconnecting. It now uses the same rule as page load. Inside the app's
  frame, "Leave stream" / Exit ask the page to close the frame instead of
  loading the site inside it. Installed in all 10 containers.

## Server (2026-12-15, GPU guard)
- `/stream/launch` refuses to start a console when the card has less than
  2 GB of free video memory ("The graphics card is busy…") or when
  `nvidia-smi` does not answer within 4 s (a wedged driver). Replacing a game
  on an already-running console is not checked. Override with
  `SSW_MIN_FREE_VRAM_MB`. Live: refusal verified, PS2 e2e still 27/27.

## 3.126
- Search: the search box covers the whole top bar and phones have no Escape
  key, so a phone was stuck behind it (results page included). It now has a
  ✕ close button; Enter also closes the keyboard.
- "New version ready" self-repair: if the prompt returns within 2 minutes of
  a Reload tap, the page drops the stuck service worker and the app-shell
  cache and loads from the server (a phone looped on Reload). A simulated
  update in Chromium clears with one tap and does not return.
- `?diag=<room>` now also reports service-worker state (controller, waiting,
  caches, prompt) and the loaded app.js version.

## 3.124-3.125
- Party panel: a Party code box with Join (there was no way to type a code).
- In the Android app the party's Play/Watch button did nothing: the app's
  window.open shim got an empty URL. It now opens the real stream URL.
- Server: text assets compressed (brotli/gzip, cached per file version);
  versioned `/assets/*?v=` cached immutably. app.js 452 KB -> 118 KB.
  Phone on mobile data was reloading ~550 KB uncompressed through a
  Tailscale DERP relay (10-15 s loads). index.html and sw.js stay no-store.
- Removed duplicated party-update lines.
- Open: "New version ready" keeps coming back on the phone; search bar
  stays on top and blocks navigation; phone seat test (Play as Player 2)
  not finished.

## 3.123
- Seats are Selkies viewers holding a gamepad slot, not extra controllers.
  A second controller connection bumped the first off (live PS2: the host
  dropped when Player 2 joined). A viewer may drive exactly its own slot,
  and seat changes now apply live with no reconnect.
- The host gets a tappable "🙋 <name> wants to play" notice that opens the
  party panel; a friend gets "🎮 You're Player N" (and a notice if their seat
  is taken back). Party notices stay 9 s; other toasts unchanged.
- Overlay: a viewer with a seat is a player (`rvrole=player`). Installed in
  selkies-ps2; the other containers get it from
  `python3 server/stream-client/install.py` while running.
- Live test 27/27 on PS2.

## 3.122
Playing together on a streamed console, built for 1-4 remote players with
their own controllers.
- Whoever starts the game is Player 1. A friend taps **Ask to play**; the
  host taps **Let them play** and the friend gets their own gamepad seat
  (Player 2, 3 or 4). Everyone plays at once; nobody gives up Player 1.
- Guests get the gamepad only; keyboard/mouse of the console desktop stays
  with the host.
- The host has **Take back** beside each seated player (back to watching,
  seat freed). A friend who leaves the party, or drops out for 3 minutes,
  loses their seat and stream access.
- Anyone in the party may ask, talking or listening (it used to be listeners
  only). A friend can be let in before opening the stream; their **Play as
  Player N** button opens it with the seat.
- Party updates carry the live stream and its seats (`stream`, `seats`).
- `tools/stream-handoff-e2e.mjs` covers seats 2-3, take back, leave and
  owner-only actions.

## Server (2026-12-15, Phase 3 start)
- Secure (master-token) streams: `tools/selkies-secure-migrate.py`
  migrate/rollback/status. PS2 is the first migrated container (old one kept
  as `selkies-ps2-legacy`, snapshot image `selkies-ps2:pre-secure`).
- A secured console that was still booting when arcade-server started was
  blocked and never retried (launch refused it before the retry). It now
  retries on launch and on watch tickets; a console with no usable master
  token is still refused.
- `tools/stream-handoff-e2e.mjs`: two-browser live check of owner launch,
  viewer watch, outsider refusal, turn request/accept and owner-only stop.
- All 10 stream containers migrated to secure mode (old ones kept as
  `<name>-legacy`). Secure containers: basic auth off (token-gated), Selkies
  shell commands off, ports bound to 127.0.0.1 (PS2, Dolphin, Xemu, Cemu and
  Panda3DS used to listen on all interfaces).
- `/stream/open` also passes the session token as `?token=` (Selkies' client
  reads it there; it ignored the fragment and every secure stream got 401).
- The token file is reloaded when it changes, and a console listed as secure
  without a token is refused instead of starting unsecured.
- Live handoff test passes 15/15 on PS2 and on Big Screen: owner controls,
  party friend watches as viewer, no token = no picture, outsider refused,
  turn request -> owner accept -> friend controls Player 1 while the owner
  keeps the session, only the owner can stop.
- Live deploy: `~/arcade-server.mjs` synced.

## 3.121
Voice party, checked live with a real phone on mobile data (party audio
energy is now measured on both ends, not just bytes).
- Open-mic voice no longer goes silent for good. The noise gate measured the
  level after itself, so the first quiet moment closed it and it only heard
  its own silence after that. The call stayed up and sent empty audio.
- A phone that joined from a link answered the other side's offer before the
  mic prompt finished, on a listen-only connection, and never sent its voice.
  The mic is now added to existing connections and renegotiated.
- If the audio engine is still paused (joined without a tap), the raw mic is
  sent instead of silence.
- Facebook/Messenger's in-app browser keeps sound off until the page is
  tapped while reporting it as playing. A "Tap to turn on party sound" button
  now appears until the page is touched (also when play() is refused).
- `?party=<code>` links open the party and join the call; chat lines that
  carry a party code get a "Join voice" button.
- Netplay: the host only re-offers on a guest's "hello" if that guest was
  already linked (a first join used to get a needless second offer).
- Support tool: `?diag=<netplay room id>` makes the page post its call and
  audio state to that room every 3 s (read with `GET /np/sig`). Off unless the
  link asks for it.
- `tools/netplay-e2e.mjs party` now fails unless every member hears both
  others.

## 3.116
Multiplayer pass. Every item was reproduced with real headless browsers on
this PC (`node tools/netplay-e2e.mjs`, new) and re-checked after the fix.
- A reload or the app closing the WebView no longer ends netplay. EmulatorJS
  fires its "exit" event on page unload, and the site treated that as the
  player pressing Exit: the host's room record was erased, so a reloaded host
  opened a new room and Player 2 could never get back in.
- A reloaded host's offers are numbered from the clock, not from 1. Player 2
  had already answered an "offer 1" and dropped the new one as a repeat.
- A host that pressed Exit is no longer listed as joinable on Home (it was
  for 90 s). Player 2 is told "Player 1 left the game", waits up to 2 minutes
  for them to come back, then is released to play solo. The guest retry loop
  used to stop silently after one failed try.
- A guest whose link is already reconnecting is not torn down by a second
  rejoin (that cost ~18 s per host return).
- Players 3–4: re-offering to Player 2 no longer drops them. A rejoining
  player's "hello" rebuilds their link at once, and their presses are no
  longer discarded after a rejoin (old press counter). A seat whose device has
  been silent for 15 s is freed when someone needs it; a 5th player is told
  the game is full instead of hanging as "Player 2". Labels show the real seat.
- A guest who reloads or reopens the app gets "Rejoin the game?" when Player
  1's room is still live (never automatic — that once trapped solo players).
- Voice party (browser tabs): closing a tab leaves the call at once instead of
  leaving a ghost member for 3 minutes; a reloaded tab rejoins the call. The
  Android app keeps its own background call and is unaffected.
- TURN relay: the coturn config is root-only, so the server never read the
  relay login and handed out STUN only. `tools/setup-turn.sh` now writes a
  user-owned `~/.local/share/ssw-arcade/turn.json` that the server prefers
  (re-run it once with sudo). `ssw-v3.116`.

## 3.115
- Exit lets the emulator write its save again. Marking the emulator stopped
  on the way out had skipped that write. A netplay signal after Exit no
  longer marks the host as back; reopening the room does. `ssw-v3.114`.

## 3.114
- Exit tells the server the player left. It used to clear the playing flag
  first, so the leave notice never went out and a netplay room stayed open.
  Exit still does not call into the core. `ssw-v3.113`.

## 3.113
- Leaving a browser game no longer deletes its battery save. The emulator's
  exit handler was restarting the core and writing that blank memory over
  the save. Exit still does not call into the core. A name registered in
  The Legend of Zelda on NES was still on the file select after Exit and a
  relaunch. `ssw-v3.112`.

## 3.112
- Muting a voice party tells the other people immediately. The member list
  used to wait for the 10-second refresh, so a muted person still looked like
  they were talking. `ssw-v3.111`.

## 3.111
- A rebuilt voice-party offer is answered on a fresh connection when the old
  one rejects it. The offer used to be dropped, so the call stayed down.
  Closing one side of a two-browser listener call linked it again in about
  4 seconds. `ssw-v3.110`.

## 3.110
- A voice-party link that stays disconnected, or never leaves "connecting",
  is rebuilt. An answer for an older offer is ignored, so a reconnect cannot
  apply it to the new offer. Two browsers on this PC connected a listener
  call in about one second. `ssw-v3.109`.

## 3.109
- Netplay: a guest could send a press marked as Player 1 and the host would
  apply it to Player 1. A press from Player 2's connection is now applied as
  Player 2, and a press from a later player's connection is applied as that
  player's seat. An older press for the same button is still dropped.
  `ssw-v3.108`.

## 3.108
- Netplay: after the host's connection dropped, the two players never linked
  again. The guest's reconnect answered the host's previous offer, and the
  host applied that stale answer to its new offer, so the data channel never
  opened. The host now sends one offer and numbers it. The guest ignores an
  offer it has already answered, and the host ignores an answer for an older
  offer. Checked with two browsers on this PC: a fresh link, a guest-side
  drop, and a host-side drop all reconnected. `ssw-v3.107`.

## 3.107
- The server no longer quits a game about a minute after launch just because
  the stream tab is not open yet. The launch dialog’s status check keeps that
  session alive. A check for an older session does not protect the newer game.
  The running server was updated and restarted while every emulator slot
  was stopped and no netplay room was open.

## 3.106
- An old launch dialog no longer offers another quit after the server says a
  newer game replaced that session. The newer game stays running. `ssw-v3.106`.

## 3.105
- The launch dialog no longer quits a game at two minutes. It waits up to
  ten minutes while the emulator is still starting, and it leaves a running
  game alone until you open the stream, quit, or the session stops.
  `ssw-v3.105`.

## 3.104
- Surprise me no longer picks a metadata database or a split-archive part.
  It still opens a real browser game. `ssw-v3.104`.

## 3.103
- The catalog page for a multi-disc game links the other disc. Repeated
  disc numbers, such as two regional copies of the same disc, are not
  linked together. `ssw-v3.103`.

## 3.102
- A streamed game page links the other discs of that same release. Grandia
  III and Devil May Cry 2 now show both discs. A different game with a
  similar name is not included. `ssw-v3.102`.

## 3.101
- A browser game writes its own save about every 30 seconds instead of
  waiting for the emulator's five-minute default. A chosen interval is left
  alone. Exit still does not call into the emulator. `ssw-v3.101`.

## 3.100
- Search uses the same title the console shelf shows. Super Smash Bros. for
  Wii U and Xenoblade Chronicles X can be found by those names. A title that
  was already correct is unchanged. `ssw-v3.100`.

## 3.99
- A metadata file opened directly says it is not a separate game. It does not
  call that file a save. The shelf uses the same wording for every hidden
  extra file. `ssw-v3.99`.

## 3.98
- A catalog file that is an update archive in the same folder as one prepared
  game now offers that game. Xenoblade Chronicles X no longer appears as
  Update v32. Split-archive parts, metadata databases, and a lone tmd file
  stay off the shelf. `ssw-v3.98`.

## 3.97
- A Wii U catalog page for an internal program file now offers the prepared
  game folder when that folder is on the stream list. Super Smash Bros. for
  Wii U opens that folder’s stream page. The game is not started from the
  catalog page. `ssw-v3.97`.

## 3.96
- A Wii U shelf row whose name was only the internal program file now uses
  the game folder name. Super Smash Bros. for Wii U no longer appears as
  cross_f. A row that already has a game title is left as it is. `ssw-v3.96`.

## 3.95
- The search box no longer suggests a save dump when the query is its title
  id or account hash. A real game name still suggests that game. `ssw-v3.95`.

## 3.94
- Search no longer lists a save file once that console’s catalog is loaded.
  The Switch title-id dump stays out of the results. The game itself still
  matches its own name. `ssw-v3.94`.

## 3.93
- The Switch shelf says the hidden save files are not separate games.

## 3.92
- A console shelf hides a file that lives under a save folder. The Switch
  shelf no longer lists those dumps as games. Opening one directly says it
  is a save file. `ssw-v3.92`.

## 3.91
- Opening Play on an unprepared streamed file stays on a short explanation
  and a link to that console’s prepared list. It no longer opens a stream
  page for a copy that cannot launch. A prepared game still opens its stream
  page. `ssw-v3.91`.

## 3.90
- A catalog page offers Play via live stream only when that file is a
  prepared stream. A save or other unprepared copy says so and links to the
  console’s prepared list instead. `ssw-v3.90`.

## 3.89
- A browser game that fails to start shows the reason and returns to the
  library page. A missing file says so. A console with no browser emulator
  says so. The page no longer stays in the playing screen on that failure.
  `ssw-v3.89`.

## 3.88
- Continue Playing says a browser game opens in the browser and that a cloud
  save-state loads only when one exists. Nintendo 64 stays out of that
  automatic load. The game’s own save is named as a separate thing. The
  cloud-saves page says the same: those files are emulator snapshots.
  `ssw-v3.88`.

## 3.87
- Opening Play on a streamed game goes to that game’s stream page. It had
  tried the browser emulator, which has no core for it, and stopped on
  “Couldn't load that ROM.” A browser game still opens in the browser.
  `ssw-v3.87`.

## 3.86
- A browser console’s Play page says the games run in the browser. It had
  called that a stream from the home server. `ssw-v3.86`.

## 3.85
- Library “playable only” keeps a streamed console on this site. PlayStation 3
  and GameCube had disappeared from that filter because they have no browser
  core. A console that cannot be played here still stays out. `ssw-v3.85`.

## 3.84
- The 2+ players filter includes a count of 10 or 1–10. Those titles
  had been left out because the check only looked for a single digit
  from 2 to 9. A count of 1 or 0 still stays out. `ssw-v3.84`.

## 3.83
- Mr. Doo on the Archimedes shelf no longer points at a cover file that
  is not there. The tile uses the console sleeve. A later catalog build
  drops a local cover path when that file was not written.

## 3.82
- Game.com is the handheld on a clear field. The tile had been that
  machine on black cloth, with a game cartridge above it. `ssw-v3.82`.

## 3.81
- The Archimedes tile keeps its keyboard. The pale blue backdrop is the
  same brightness as the keys, and the usual light flood had erased them.
  `ssw-v3.81`.

## 3.80
- Adventure Vision is the tabletop console. The Game Master is the
  handheld. Both shelves had no picture.

## 3.79
- Casio Loopy, the PV-1000, Studio II, and Super A'Can show the
  console and its controller. Those shelves had no picture.

## 3.78
- Watara Supervision is the handheld. The tile had been a game
  cartridge with a price tag. `ssw-v3.78`.

## 3.77
- ColecoVision shows the console and its controller. The tile had been
  the console with an expansion module attached. `ssw-v3.77`.
- Arcadia 2001 is the Emerson console with both controllers. The tile
  had been a clone on a particle-board table.
- Super Cassette Vision keeps its light gray case and controller. The
  white plastic had been erased.

## 3.76
- The Color Computer keeps its whole gray case, and the white studio
  shadow is gone. `ssw-v3.76`.

## 3.75
- The Color Computer studio shadow was removed. `ssw-v3.75`.

## 3.74
- Game Boy Color is the atomic purple handheld. The tile had been a
  Mirinda promotion. `ssw-v3.74`.
- The TRS-80 Color Computer is the gray machine on a clear field. The
  tile had been the computer on a wood table.
- Atari 5200 shows the console with its controller. The storage door
  had been open and empty.
- Channel F shows the console with both controllers attached.

## 3.73
- Xbox shows the closed console and the Duke controller. The tile had
  been the opened chassis. `ssw-v3.73`.
- PlayStation 2 shows the original console and a DualShock. The tile
  had been the back of the slim model.
- Wii U shows the console and the GamePad.

## 3.72
- Neo Geo CD shows the front of the console and its controller. The
  tile had been the rear ports. `ssw-v3.72`.
- Atari ST shows the 1040STf with its monitor, keyboard and mouse. The
  tile had been the rear connectors.
- PC Engine CD is a Duo, and TurboGrafx-CD is a TurboDuo. Both shelves
  had been showing the cartridge console.

## 3.71
- Thomson MO/TO sits with the other computers and shows one MO5.
  `ssw-v3.71`.
- Tiger Game.com shows the handheld. The shelf had no picture. The
  Leapster photos found so far include a child, so that shelf stays empty.

## 3.70
- Amstrad CPC is the CPC 464 with its monitor and keyboard. The old
  file was a console without a keyboard, and the tile had been eaten
  down to scraps. `ssw-v3.70`.
- Oric is one Atmos keyboard on a clear field. The shelf had no picture.
- Thomson MO/TO shows one MO5. The shelf had no picture.

## 3.69
- NES, Nintendo 3DS, SAM Coupé and Mega Duck show the whole machine
  again. The light shell had been removed with the backdrop. `ssw-v3.69`.

## 3.68
- Master System, PlayStation 4, Commodore 64, VIC-20, PC-FX, SG-1000,
  Atari 8-bit, Satellaview and Wii show the whole machine again. The
  light plastic had been removed with the white backdrop. `ssw-v3.68`.

## 3.67
- Nintendo DS is the blue original, open. Switch is the console in the
  dock with the controllers, instead of the back of the tablet.
  `ssw-v3.67`.
- Capcom Play System is one Street Fighter II cabinet. The shelf had no
  picture. Capcom Play System 2 and Naomi 2 still do not: the only public
  files were a sports field, a chip close-up, or a workbench with several
  parts.

## 3.66
- BBC Micro is the computer from the front, and the Electron is the
  keyboard unit. The old shots were a cluttered desk and the rear edge
  connector. `ssw-v3.66`.
- MS-DOS now shows an IBM PC from the front. The catalog had no photo,
  and the file on disk was the rear panel.
- PlayStation and Dreamcast tiles show the console and controller. The
  old files had been eaten down to a few fragments, so the shelf had no
  picture. Xbox 360, Switch, PC Engine, Jaguar and WonderSwan were
  already on disk and are now linked.

## 3.65
- Model 2 is the Sega Rally twin cabinet, and Model 3 is the Daytona USA 2
  cabinet. Both had been a circuit board from a different board set.
  `ssw-v3.65`.

## 3.64
- Naomi’s tile is the F355 Challenge cabinet, and Atomiswave’s tile is the
  orange hardware unit. Naomi had been a circuit board from a different
  board set. `ssw-v3.64`.

## 3.63
- Amiga, Amiga 500, PlayStation 5 and the arcade tile now show the machine.
  The old shots were rear ports, a room behind a PlayStation 5, and people
  at a driving cabinet. `ssw-v3.63`.

## 3.62
- PlayStation 3, Atari 2600 and Apple II tiles now show one machine.
  The old shots were the back of a PS3, a museum kiosk, and three computers
  in one frame. The Apple II paper edge is cleared. `ssw-v3.62`.

## 3.60
- A streamed game page now says picture presets change the video stream’s
  frame rate and bitrate, and do not change the emulator’s internal
  resolution. `ssw-v3.60`.
- Save notes now record two Dreamcast VMU images. Both are formatted and
  empty, so there is no save to reload. Xenia, Dolphin and 3DS still have
  no game save either.
- LittleBigPlanet’s output after the skip keys peaked at 4974 of 32767 over
  two seconds. The game page still says audio listening is not checked,
  because nobody listened on a speaker.
- PS2 memory cards are blank, Wii U has system data only, and Switch has
  seven unopened save directories on the shared desktop NAND. None of those
  was reloaded.
- The running server now keeps a party turn queue. Request and cancel work.
  Accept and decline stay refused, because this host has no stream role
  tokens and a request must not hand over the controls.
- A secure stream reconnect on this host now returns a refusal instead of
  falling through. There are still no role tokens, so it cannot open a
  session.

## 3.59
- GameCube and SNES tiles use a single console and controller. The old shots
  were a purple cube on a broken green mat and an SNES set with extra purple
  shapes. A cut-out source is no longer flooded, which was erasing white
  plastic. `ssw-v3.59`.
- LittleBigPlanet’s game page now records the credits-hill reading: 27.13 FPS
  at scale 150, graphics processor near 5%. Physical controller, audio
  listening and an in-game save stay unchecked.

## 3.58
- Console tiles use one hardware photo instead of the Wikipedia lead image,
  which was often a collage. 72 photos were replaced. PS3 is one console.
  GameCube and SNES still carry a leftover mat from the source file.
  `ssw-v3.58`.
- LittleBigPlanet at scale 150 held about 27 FPS on the credits hill, with
  the GPU near 5%. That scene has more on screen than the empty opening
  path. A made level is still unmeasured. Saves were unchanged.

## 3.57
- LittleBigPlanet now uses a per-game RPCS3 profile (resolution scale 150,
  16x anisotropic filtering) only while that file is present. Other PS3 games
  stay on the shared Vulkan default. A restore boot returned this title to
  scale 100, and the four existing savedata files were unchanged. The other
  stream emulators were inventoried and left on their stored settings.
- A LittleBigPlanet boot on the scale-150 profile reached the studio-card
  sequence, and a two-second capture from its FAudio device was not silent.
  Existing savedata hashes were unchanged. Frame pacing, input and a
  same-scene comparison remain open.
- The Stream dialog follows a standard controller while it is open: D-pad or
  left stick moves, A activates, B closes, and the preset list changes in
  place. The pad is ignored once the dialog closes. Installed into all ten
  stream containers without restarting them. A physical controller press on a
  live stream remains open.
- Console pages hide the genre menu when none is known, and say how many
  titles are missing a genre or player count when that list covers under 80%.
  Titles without a player count stay out of 2+ players. `ssw-v3.57`. Android
  APK remains deferred.
- Big Screen Zelda: Copy Player wrote the existing three-heart profile into
  empty Player 3. A new RetroArch launch showed that slot. Player 1 was
  unchanged. This was not RetroVerse Exit and not a mid-game save. No backup
  control was added.
- LittleBigPlanet scale 150 and scale 100 were compared on the same opening
  shot, Sackboy standing under the circular door. The scale-150 frame keeps a
  clearer zipper and floor edge. Savedata hashes were unchanged, and the
  controller profile was restored to the SDL pad afterward.
- RPCS3's own counter read 29.97 FPS on that scale-150 opening shot, with the
  RSX at 4.6%. The counter was turned back off. This is one quiet shot, not a
  busy level.
- Roadmap only: RV-10 is press-to-step play speed on L2 and R2 (fast ×2, ×4,
  ×10, ×20, ×50; slow by the same steps). RV-11 is one clean console photo
  per tile. Neither is built.

## 3.56
- RV-07 first slice: added a private Play next list with rename, reorder,
  remove, catalog availability labels and add-from-favorites. Signed-in lists
  sync through existing account settings; signed-out lists stay on this device.
- Updated the service-worker and asset cache versions to 3.56. No account API
  changes, APK build, commit, push or public mirror deploy.

## 3.55
- RV-06 first slice: party listeners can request or cancel a turn; the current
  player keeps control while a five-minute request appears in the party panel.
  Requests are idempotent per watcher and disappear when cancelled, expired,
  or when that watcher leaves. Two-client live validation remains open.
- Handoff audit: Selkies player-role fragments are not bound to RetroVerse
  party identities. Server-issued viewer/controller tokens must precede
  Accept or control-transfer UI.
- A disposable network-isolated Selkies probe verified that master tokens can
  provision viewer/controller roles; the running containers still require a
  data-preserving migration before turn handoff can be enabled.
- `ssw-v3.55`, both asset queries 3.55. Android APK remains deferred.

## 3.54
- Big Screen native save check: an SNES Zelda Player 1 profile survived a full
  ES-DE session exit and restart. The virtual Select control did not open the
  game's Save and Quit menu; manual save and mid-game restore remain unverified.
- Stale stream redirects now explain whether a launch is still preparing,
  already stopped, replaced or unavailable. Synced the server modules and
  restarted the live service while all ten emulator slots were stopped;
  health returned OK.
- Added a read-only catalog artwork coverage report that checks local files,
  remote references, broken paths and missing images; supports per-system
  missing-row review. Audit: 56,030 rows, 31,630 image references, one broken
  local path, and 24,399 without an image. Streamed-console gaps are mostly
  support files except 31 Dreamcast rows requiring individual review.
- Stream controls now expose the dialog relationship to assistive technology,
  show visible keyboard focus and place focus on the primary available action;
  closing returns focus to the Stream button. Native Tab/Escape behavior is
  retained. Physical gamepad navigation remains unverified.
- PS3 controller repair: seeded the missing player-one SDL profile and switched managed RPCS3 launches to `--no-gui --fullscreen` after the GUI pad thread stalled on startup. The game pad thread loads the streamed Xbox virtual controller. LittleBigPlanet accepted streamed A/Cross (jump) and Menu (pause/resume). Analog movement through mouse-adapted touch input remains unverified; physical controller and phone checks remain open. Tracked profile, Dockerfile seed and a stopped-emulator installer preserve the fix for future setups.
- Recently streamed appears on Home and Play, with last-opened dates and a Clear streamed history action. It is stored only in this browser. Each entry opens its game page for an explicit launch. The copy explains that in-game saves are loaded inside the emulator or game; no automatic native-save restore is claimed.
- Super + Space Start/Stop Retroverse menu script now covers all ten active stream containers, including Flycast, Xenia, RPCS3 and ES-DE. The installed `selkies-start.service` and its tracked source now include ES-DE. Reloaded user service definitions without interrupting running streams.
- `ssw-v3.54`, both asset queries 3.54. Android APK remains deferred.

## 3.53
- RV-05 first slice: successful streamed launches enter a private local Recently streamed list on Home. Entries open their detail page and require an explicit Play action; in-game saves are console-dependent. No game is recorded when launch fails.
- `ssw-v3.53`, both asset queries 3.53. Android APK deferred.

## 3.52
- Rebuilt regular console catalogs from ES-DE with box covers prioritized over composite miximages. Prepared shelves now have Xbox 98/98, Xbox 360 32/32, PS3 19/19, GameCube 647/647, Wii U 33/33 and Switch 111/111 covers. Regular Xbox is 99/99 and PS3 19/19.
- Exact local and platform cover matches live in `stream-art.json`; 1,929 reviewed mappings. Mac resource sidecars are omitted from stream lists. Regular Xbox 360 catalog now lists 32 prepared games instead of 57 assorted files.
- Remaining obscure arcade/prototype and support-file gaps are tracked for review. `ssw-v3.52`; no APK, commit/push or public mirror deploy.

## 3.50
- Xbox 360 prepared shelf artwork: 3/32 → 32/32 entries, using 28 local,
  hash-versioned WebP images. Reviewed every distinct cover; replaced wrong
  Army of Two and Battlefield 4 expansion artwork. No remote hotlinks.
- Disc execution-info title IDs verified most matches. Corrected the release
  labelled Tomb Raider to Rise of the Tomb Raider (53510823). Different discs
  remain selectable; Metal Gear Solid disc 2 uses Peace Walker HD artwork.
- `stream-art.json` records exact file/legacy descriptor mappings, sources and
  hashes. `catalog_art.py` applies these on future builds; the targeted refresh
  updates existing data/search without a whole-library rebuild. Assets live
  in tracked `docs/assets/stream-covers/`, outside ignored build output.
- Some title-ID images show standard/Deluxe packaging rather than the specific
  physical edition; detail pages disclose that. Compatibility is unchanged.
- Browser: all 32 images loaded; corrected Rise detail title/cover checked.
  Hash/provenance, exact-match/fallback tests, build mapping and smoke checks
  passed. Live support module updated after all stream jobs were confirmed idle.
- `ssw-v3.50`, both asset queries 3.50. No APK, commit/push or mirror deploy.

## 3.49
- Homepage distinguishes total catalog entries from games in browser-supported
  systems, using summed catalog counts instead of calling 46 systems games.
  Current data: 56,078 total, 22,796 across 46 browser-supported systems.
  These describe catalog support, not individually verified compatibility.
- Streamed detail pages include an expandable full description on phones.
- `ssw-v3.49`, both asset queries 3.49; self-hosted only. APK deferred.

## 3.48
- Streamed console shelves and global search now open release detail pages
  with metadata, explicit play method, controller guidance, selected file,
  related discs, dated compatibility evidence and honest unknown values.
- Added canonical `stream-checks.json`: prior observed boot/Quit evidence for
  Crazy Taxi, Halo 3, LittleBigPlanet and Kingdom Hearts HD 1.5. Gameplay,
  physical controller, audio listening and save reload remain unverified.
- Cleaned release names reuse unambiguous existing metadata. Xbox 360 artwork
  improved from 2/32 to 3/32; remaining artwork sourcing is on the roadmap.
- Added exact prepared-file detail/search APIs; long metadata stays out of
  list results. Discovery indexes are reused for five minutes and cold scans
  yield between consoles. Live server and support module were synchronized.
- Report options now have visible labels, include cover/title corrections,
  and handle HTTP failures. QA cancelled the dialog without sending reports.
- Focused catalog/UI/controller/stream tests and live API checks passed;
  browser search-to-detail, compatibility filtering and 390px layout checked.
- No new commit/push, public-mirror deployment or Android APK in this pass.

## 3.47
- Shared stream controls now cover all console containers: PS2, GameCube/Wii,
  Xbox, Wii U, 3DS, Switch, Dreamcast/Flycast boards, Xbox 360 and PS3, plus
  Big Screen. Presets preserve each stream's current resolution. Session
  redirects carry the console ID and launch ID for reconnect/confirmed Exit.
- Watch and Player 2–4 reconnect in their existing role, with host quality
  controls disabled and Leave instead of host Quit. Joined browser windows
  no longer arm the host-game close watcher. Android lifecycle behavior is
  unchanged; the APK remains deferred.
- Shared sources moved to `server/stream-client/`; run its `install.py` after
  rebuilding/recreating containers. Big Screen setup delegates to that installer.
  Source and active web roots are hash-versioned without restarting games.
- Dreamcast, Xbox 360 and PS3 passed preset, same-job reconnect and confirmed
  Exit checks. Watch-mode checks and authenticated asset delivery on all ten
  containers passed. Remaining consoles still need per-game device checks.
- Roadmap RV-09 records the owner's best-visuals/maximum-graphics and compatible
  visual-mod request. No mods were downloaded or installed in this pass.
- `ssw-v3.47`, both `?v=3.47`. Self-hosted only; no new commit/push or APK.

## 3.46
- Big Screen's Stream panel adds Lower bandwidth (30 fps/4 Mbps target),
  Balanced (60 fps/8 Mbps) and Sharper picture (60 fps/16 Mbps). Presets use
  Selkies' supported settings messages and CBR mode; server limits are checked.
  The remote desktop stays at 1280×720. Bitrate targets are not data-use caps.
- Reconnect checks the same launch ID before reopening the stream. Ended or
  replaced sessions show a return path rather than starting another emulator.
  Available stream fps and round-trip latency are shown; missing/stale metrics
  stay hidden. Phone layout and same-session reconnect were browser-tested;
  real-phone network interruption tests remain. No Android APK work in this pass.
- Dedicated client setup now copies/hash-versions `stream-controls.mjs` with
  its overlay. Big Screen only for this first slice; other streams follow later.
- `ssw-v3.46`, both `?v=3.46`. Self-hosted; no commit/push or mirror deploy.

## 3.45
- Big Screen preview in Play streams the installed ES-DE in an isolated
  profile and virtual desktop. Eight classic Nintendo/Sega systems use the
  installed RetroArch cores. Games and media are read-only; preview saves
  stay separate from the owner's desktop profile.
- The dedicated client has Touch controls, Library (quit only its game),
  and Exit (wait for confirmed session shutdown). A fixed 1280×720 desktop
  keeps ES-DE stable through phone rotation. New private stream: :8736 →
  localhost:8102, container `selkies-esde`. Setup and runtime sources are in
  `server/selkies-esde/`; no emulator downloads required.
- Android source recognizes :8736 for rotation and leaving the stream. This
  requires a rebuilt APK; the current published APK has not been updated.
- `ssw-v3.45`, both `?v=3.45`. Self-hosted preview; physical-phone/controller
  and listening checks remain before treating it as a finished release.

## 3.44
- Stream preparation stays in the console page. Open game stream is a direct
  user-gesture navigation tied to the current launch, rather than a blank tab
  waiting for its opener to redirect it. Detached popup handles cannot issue
  a premature quit. Expired or replaced links show a return-to-library page.
- `ssw-v3.44`, both `?v=3.44`.

## 3.43
- Stream shelves use existing metadata and artwork. Prepared PS3 disc dumps
  use their own titles and icons; duplicate serials, packages, unprepared ISOs
  and incomplete dumps stay off the play shelf without deleting files. Xbox
  release directories supply readable names, with separate disc numbers.
- Starting a stream now shows file checks, previous-game shutdown, emulator
  startup and actionable errors. A confirmed process opens the stream; this
  is not advertised as a verified game boot. Cancel and Quit game confirm
  that the emulator process has stopped. Concurrent starts are rejected.
- Controller setup shows locally detected pads, live buttons and axes, with
  standard PlayStation/Xbox labels and a separate emulator-mapping checklist.
  Physical controller input through the emulator still needs an operator test.
- Includes the Dreamcast ROM-symlink mount repair, complete RPCS3 firmware
  reinstall and wrapped-process quit fix from the actual boot tests below.
- `ssw-v3.43`, both `?v=3.43`. The server now imports `stream-support.mjs`:
  copy both server files to the live location before restarting the service.

## 3.40
- **Boot-test corrections (2026-12-10):** Dreamcast's absolute ROM
  symlink targets need an additional read-only container mount. RPCS3's
  incomplete 4.91 firmware install was repaired from the existing PUP;
  its quit matcher now targets `AppRun.wrapped`, which is the actual
  command line used by this AppImage. The server fix is active locally.
- **A three-second open.** The site shows the RetroVerse mark and “Grab a
  beer and play.” once each visit, then gets out of the way. A tap skips it.
  The phone app plays the same sting every time it opens, and the site stays
  quiet inside the app so it does not play twice. A game you open directly
  does not wait on it.
- **Dreamcast, Naomi, Naomi 2, Naomi GD-ROM and Atomiswave stream through
  Flycast.** Xbox 360 streams through Xenia Canary’s Linux build. PlayStation
  3 streams through RPCS3. None of these have a browser core. Vita’s folder
  is an installed Vita3K prefix, not a set of game files the site can launch.
  `ssw-v3.40`, `?v=3.40`. Restart `arcade-server.service`. New containers:
  `selkies-flycast` (:8726), `selkies-xenia` (:8734), `selkies-rpcs3` (:8735).
  Flycast is set to Vulkan, because the streamed desktop's OpenGL is
  software. Xenia needs `libsdl3-0`. PS3 firmware 4.91 is installed in the
  container; RPCS3 knows a 4.93 update exists.

## 3.39
- **Closing a streamed console stops the emulator on this machine.** The
  library page tells the server when its stream tab closes. The phone app
  tells it when the app leaves the foreground or backs out of the stream.
  If neither signal arrives, a stream with no viewer is quit after about
  12 seconds, and a desktop session that relaunches the emulator on its own
  is quit again. `POST /stream/stop`.
- **Amiga 500 plays in the browser** (206 disks) on the A500 kickstart
  `kick34005.A500`. The existing Amiga shelf stays on the A1200 kickstart.
  `ssw-v3.39`, `?v=3.39`. Restart `arcade-server.service`. The Android
  close-the-stream behavior needs app 1.6.18.

## 3.38
- **DOS and PSP play in the browser.** About 2,000 DOS games and the PSP
  library open on a separate player page, because those cores only exist as
  threaded builds. The rest of the site stays as it was, so Lounge videos
  keep loading. Chrome, Edge, and the RetroVerse app can run them. Firefox
  cannot, and the page says so instead of failing on a missing core.
- **The achievement list shows every entry for the game you started**,
  unlocked ones first, with the description. The emulator still cannot
  submit a new unlock. `ssw-v3.38`, `?v=3.38`. Restart `arcade-server.service`.

## 3.37
- **Brass and copper on a dark cabinet.** Links and focus are brass, buttons
  are copper, and the pink/cyan glow is gone. The preview video, the cabinets,
  and the console rows are unchanged. The wordmark matches the new metals.
  `ssw-v3.37`, `?v=3.37`.

## 3.36
- **The floor is grouped into cabinets.** Home, Play, and Library list Nintendo,
  Sega, PlayStation, Xbox, Arcade, Atari, PC Engine, Computers, and everything
  else, instead of one long pile sorted by how many games it has. A cabinet
  opens on its own page. Library can still filter, including playable only.
- **The top bar reads left to right.** Menu, then the four destinations, the
  wordmark, then Sign in and Search. The menu groups Floor, Lounge (including
  Live TV), and Yours. `ssw-v3.36`, `?v=3.36`.

## 3.35
- **Fighting-game netplay shows the host's screen.** In auto mode, the small-state
  systems (SNES, Genesis, NES, arcade, and the rest of that set) use the same
  host-video path as N64, so the guest is no longer rewound twice a second.
  Settings can still force input sync.
- **Stream links no longer carry the Selkies password.** Launch and Watch
  receive a two-minute `/stream/open` ticket. The login stays in
  `~/.local/share/ssw-arcade/stream-auth.json`. 3DS is still software-rendered;
  that container's GLX config is unchanged.
- **Achievements for the game you started.** With RetroAchievements enabled,
  the server hashes the ROM and the panel lists what you have already unlocked.
  This emulator still cannot submit a new unlock.
- **Search forgives a misspelled word** on the tailnet and on the public mirror.
- **Netplay rooms, parties, and lounge chat survive an arcade-server restart**
  (kept for 30 minutes in `live.json`).
- **N64 and PlayStation have a resolution choice** in the Graphics panel
  (native, 2×, and 4× on N64). It applies the next time the game opens.
- Art-less sleeves have a colored spine. `ssw-v3.35`, `?v=3.35`.
  Restart `arcade-server.service`.

## 3.34
- **Up to 4 players.** The host keeps Player 2 on the original link. Players 3
  and 4 each get their own connection and only see offers addressed to them.
- **Spectators no longer share one connection.** Each viewer gets a peer of
  their own. A second person watching no longer blanks the first.
- **Fighting-game systems resync about twice a second** (SNES, Genesis, NES,
  arcade, and the other small-state cores) so a late special move is corrected
  quickly. N64 stays on the slow interval.
- **Invites require the device's notify key.** Seeing someone online is no
  longer enough to read or dismiss their invite.
- **TURN is picked up from the server** (`/np/ice`) when coturn is installed,
  so both devices use the relay without typing the password into Settings.
- **A swiped-away Android app can keep a party call up** by loading
  `?partyEngine=` in the foreground service. `ssw-v3.34`, `?v=3.34`.
  Restart `arcade-server.service`. The phone needs RetroVerse **1.6.17**.

## 3.33
- **Netplay survives a reload and a reconnect.** Closing or reloading the host
  no longer deletes the room (the guest used to get an instant 404 and give
  up). Reclaiming a room keeps the signaling cursor, so Player 2 actually
  receives the new offer. A dropped link no longer re-offers in a loop, and
  Player 2's buttons are not ignored after the link comes back. Releases are
  resent so a dropped packet cannot leave a button stuck. Party calls queue
  ICE, rebuild a failed peer, and rejoin after the app was backgrounded.
  Joining a party code that no longer exists returns an error instead of an
  empty room. `ssw-v3.33`, `?v=3.33`. Restart `arcade-server.service`.

## 3.32
- **Service worker no longer caches `/stream/*` or `/party/*`.** Those live
  APIs (stream game lists + credentialed Selkies URLs, party signaling) were
  falling through to stale-while-revalidate, so a phone could see yesterday's
  now-playing / an empty `/party/sig` after a repeated GET. Added to the
  never-cache list with `report`. `ssw-v3.32`, `?v=3.32`.

## 3.31 (server only — no app.js change, so no version bump)
- **A streamed game now quits when the last viewer leaves.** Closing the
  phone app or the browser tab used to leave Citron, Xemu, Panda3DS and the
  others running (they also autostart with the container and never exited).
  arcade-server watches the Selkies websocket's TCP connection on each
  container's published port and, after 45 s with nobody connected, SIGTERMs
  the emulator and then SIGKILLs it. A launch waits up to 60 s for the
  viewer to connect before that clock starts. Restart `arcade-server.service`
  to pick this up. The phone still needs RetroVerse **1.6.16** before a
  streamed console rotates with the device — that lock lives in the app.

## 3.30 (server + stream containers only)
- **Wii U works end to end.** Mario Kart 8's "hang" was a corrupted shader
  cache ("incomplete file table"), left by force-killing Cemu mid-write.
  Moved aside (kept in `~/.cache/Cemu/shaderCache/corrupt-2026-10-02/` in the
  container), and the game boots. Controls verified: A left the demo, then
  opened the main menu.
- **Wii U sound:** Cemu's settings had audio `<api>0</api>`, which Cemu's own
  log reports as DirectSound ("not supported"), so there was no sound even
  with the right device. Now Cubeb (3) with device `default`. Verified: a
  "Cemu Cubeb" stream plays into Selkies' capture sink.
- **Stream relaunch is gentler:** SIGTERM, 3 s grace, then SIGKILL (was an
  immediate `pkill -9`), so emulators can flush saves and caches before a
  game switch.

## 3.29 (server + stream containers only; no app.js change, so no version bump)
- **Controllers work in every stream.** They never had: arcade-server's
  `docker exec` launches didn't get Selkies' input interposer, so no game
  could see the virtual pads. Fixed with `SESSION_ENV` (absolute preload
  paths, `SHARUN_ALLOW_LD_PRELOAD=1` for sharun AppImages like Dolphin, and
  the PulseAudio socket). Bindings added for each emulator.
  - PS2: Guide opens the pause menu. Verified.
  - GameCube/Wii: 4 GC ports and Wii Remote + Nunchuk, background input on. Verified.
  - Switch: Toad walks. Verified.
  - 3DS: menu navigation. Verified.
  - Xbox: the bindings already matched the pad's GUID; it just needed the env.
  - Wii U: GamePad + Pro profiles written; not button-tested, because Mario
    Kart 8 hangs on its loading spinner in the container (separate open issue).
  Tested by driving a virtual pad over Selkies' websocket, not by guessing.
- Wii U: Cemu had no TV audio ("failed to find selected device"). Device id
  is now empty (= default).
- Switch: the 33 `.nsz` (unreadable by Citron, Canary and Nightly alike)
  are decompressed losslessly onto the Game SSD and listed as
  `Decompressed/…` (new `extraRoots` in arcade-server).
- 3DS: confirmed playable past the boot screen (Kirby's Adventure menu).

## 3.28
- **Nintendo Switch is playable via live stream.** New `server/selkies-citron/`:
  the owner's own Citron (Windows build) under Wine 10, GPU-accelerated on the
  RTX 5070 via Vulkan. Verified: Captain Toad booted into gameplay through
  `/stream/launch`. 77 `.nsp`/`.xci` games listed; the 33 `.nsz` aren't
  readable by this Citron build (see its README). Tailnet port 8731.
  Controller input from the stream still unverified (same as PS2/GC/Wii U).
- **Every stream had been down since 2026-09-25.** At boot, Docker restarted
  the selkies-* containers before the ROM drive was mounted, so the
  `~/Games/roms/*` symlinks dangled and it gave up. New
  `server/selkies-start.service` (user unit, installed + enabled) waits for
  the drive, then starts them. All five restarted; PS2 verified booting a game.
- Launching a game whose filename has an apostrophe (`Pokemon Let's Go Eevee`)
  was refused outright on every system. It's now shell-escaped instead.
  Server-side, live copy updated.
- Host was renamed `shadow-1` → `retroverse` on the tailnet; the code already
  used the new name, but the docs (AGENTS.md, READMEs, setup script, TURN
  placeholder) still pointed at the dead one. Fixed.
- sw.js `ssw-v3.28`, `?v=3.28`.

## 3.27
- **3DS games actually play now.** Root-caused why Azahar refused every
  encrypted ROM even with the owner's own real `aes_keys.txt` in place:
  it's a permanent policy of that entire codebase lineage (Citra → Lime3DS
  → Mandarine → Azahar), present since the very first `azahar-emu/azahar`
  release — not a config gap, not fixable by trying an older/newer version.
  Switched the n3ds backend to **Panda3DS**, a from-scratch (non-Citra)
  reimplementation unaffected by that decision — verified live: the
  owner's real key file + a real encrypted `.3ds` dump reached the genuine
  3DS "AUTOSAVE WARNING" boot screen. Known open issue: renders in software
  (llvmpipe) rather than GPU-accelerated on this build, and sustained
  gameplay (past that boot screen) isn't confirmed yet — see
  `server/selkies-panda3ds/README.md` for the honest state of it.
- Switch: found the owner's own existing emulator (Citron, Windows Canary
  build) — Citron's own official site doesn't currently resolve at all
  (consistent with reported Nintendo DMCA activity against it). Decided:
  run the owner's existing Windows build via Wine rather than source
  anything new. Not built yet this round — a bigger, first-of-its-kind
  pattern for this project, still in progress.

## 3.26
- **Fixed wildly inflated game counts** — Wii U "loadiine"-style folder
  dumps (code/content/meta) weren't recognized by the library scanner, so
  every data file inside `content/` got counted as its own "game" (Wii U
  alone showed 2,070 "games" for a ~30-title library; a misplaced Wii U
  dump sitting in the Switch folder inflated that count too). Site total:
  77,415 → **73,914** games across the same 108 systems — a real accuracy
  fix, home/play page totals now reflect it automatically (they were
  already pulling live from `data/systems.json`, not hardcoded).
- **Likely fix for the Android "update popup won't go away" report** — the
  reload-on-update button fired a fixed 500ms fallback timer regardless of
  whether the new service worker had actually finished taking over; on a
  slower Android WebView that's not always enough time, so the reload
  landed back on the *old* worker and showed the same prompt again. Bumped
  to 6s so the real "worker actually took over" signal has room to win
  first — the 500ms fallback was effectively the primary path, not the
  rare-case backstop it was meant to be.
- Confirmed the Wii console-photo fix is genuinely live (server-side hash
  verified) — a report of it still looking broken was the browser's own
  24h image cache; no further site-side fix needed there, a hard refresh
  clears it.

## 3.25
- **Wii U and 3DS joined the "Streamed consoles" shelf** — real Cemu
  (Wii U, official AppImage, verified Vulkan on the RTX 5070) and real
  Azahar (3DS, Citra's actual maintained successor). Cemu verified
  end-to-end with real gameplay (Bayonetta, Hyrule Warriors — "loadiine"-
  format dumps play immediately; `.wud`/`.wux` disc images need a real
  common/title key the owner doesn't have yet, only Cemu's own placeholder
  example key — a real, documented, unresolved gap, not a bug). Azahar's
  container is fully built and wired in, but every game in the current 3DS
  library is refused by Azahar's own deliberate "no built-in decryption"
  policy (announced by the project itself) — nothing plays there yet until
  the library is decrypted via the owner's own 3DS hardware.
- **Switch deliberately deferred again** — re-researched this round
  (multiple fake "Eden" GitHub orgs with SEO-spam/impersonation-pattern
  descriptions, the seemingly-legit self-hosted Gitea instance still 403s).
  No trustworthy source found; still not downloading from an unverified one.
- **Fixed streamed consoles not re-fullscreening after a phone rotation**:
  the `wmctrl` fullscreen fix now loops every few seconds instead of firing
  once at launch (Selkies resizes its virtual display to match the browser
  live, but the emulator window itself didn't hear about it) — self-stops
  once the game process exits, so it doesn't pile up across relaunches.
- **Watch + Join as Player 2 links** on every streamed console's page while
  a game is running — Selkies has this built in (`#shared` / `#player2`
  URL fragments, server-enforced, on by default), so this is pure frontend
  wiring, no relay/broadcast code needed. Directly answers the "2-player
  netplay on streamed consoles" question left unresolved in earlier
  rounds — Selkies already does it.
- **Fixed a genuinely broken Wii console photo** — the Wikipedia source
  image has real transparency with black RGB under it, and lossy WebP
  alpha compression revealed banding artifacts letting it bleed through.
  Re-encoded losslessly; noted the gotcha in `build.py` for any other
  console this might hit on a future full rebuild.

## 3.24
- **Xbox joined PS2/GameCube/Wii in "Streamed consoles"** — real xemu,
  same architecture, official `xemu-project/xemu` AppImage. 98 games found
  on the owner's existing library. BIOS/MCPX/HDD chain reused from an
  existing working Windows-xemu install (own dumps, never bundled/shared);
  the HDD image is copied once into its own Docker volume rather than
  bind-mounted from the original, so the original file can never be
  corrupted. See `server/selkies-xemu/README.md`. Known limitation:
  software rendering (llvmpipe) instead of GPU-accelerated — investigated,
  not yet resolved; games still boot and run correctly.
- **Fixed PS2/GC/Wii not going fullscreen** — neither PCSX2's own
  `-fullscreen` flag nor Dolphin's default window reliably filled Selkies'
  virtual display (confirmed via screenshot: small window, black borders).
  Fixed at the window-manager level (`wmctrl -r :ACTIVE: -b add,fullscreen`,
  app-agnostic, applies to every streamed console including Xbox) instead
  of relying on each emulator's own fullscreen handling.
- **Streamed console tiles/pages now show real cover photos** instead of a
  faded generated sleeve, matching every other console on the site.
- Documented (not yet fixed) two known gaps found in live testing: PS2/GC/
  Wii controllers aren't detected (root-caused to keyboard-only PCSX2
  config, real SDL bindings still needed) and there are no on-screen touch
  controls on streamed consoles yet — Selkies actually ships a built-in
  "Universal Touch Gamepad" overlay (Ctrl+Shift+G) that isn't surfaced in
  RetroVerse's own UI yet.
- Switch emulation deliberately deferred again this round — couldn't verify
  a trustworthy download source (SEO-spam repos impersonating the "Eden"
  project, the legitimate-looking self-hosted Gitea instance returned
  HTTP 403). WiiU (Cemu, official AppImage confirmed available) and 3DS
  not yet started.

## 3.23
- **GameCube and Wii joined PS2 in "Streamed consoles"** — real Dolphin,
  same architecture as PS2 (server/selkies-dolphin/). 647 GC + 232 Wii games
  found on the owner's existing library.
- **Fixed Authorization Required on the PS2/GC/Wii streams**: the login
  credentials are now embedded directly in the stream URL RetroVerse hands
  out, so every visitor is pre-authorized instead of hitting a blank
  "Authorization Required" screen with nothing to type a password into.
- **Fixed a real process-leak bug found building Dolphin, then confirmed it
  also affected PCSX2**: `--appimage-extract-and-run` re-extracts on every
  launch and can fork a child that outlives the short-lived wrapper process
  a tracked PID pointed at — killing "the old game" before launching a new
  one silently missed the actual running emulator, leaving multiple
  instances piled up (multiple GPU sessions, multiple windows). Fixed by
  extracting each AppImage once at Docker build time (no more wrapper) and
  killing by a stable command-line pattern (`pkill -f`, its own separate
  `docker exec` — never concatenated with the launch command, which is what
  caused an earlier self-kill bug). Verified clean via `ps aux` after
  several launch/relaunch cycles, including cross-system (GC→Wii).
- PS2's redirect-to-stream fix (3.22) generalizes automatically — GC/Wii
  get the same "Play these" → live stream flow with no extra code.
- Server change (arcade-server.mjs) — applied to both the tracked and live
  copies, restarted.

## 3.22
- **PS2 is now playable from the site** — "Streamed consoles" shelf on Play
  → PlayStation 2 → pick a game → boots directly on shadow's real PCSX2
  (GPU-accelerated, native speed) and opens the live stream in a new tab.
  This is a genuinely different system from EJS: no browser core, one game
  runs at a time (picking a new one takes over whatever's running), reads
  straight from shadow's own drive. Server: `serveStreamList`/
  `launchStreamGame` in arcade-server.mjs (`/stream/<sys>/list`,
  `/stream/launch`). Also fixed a self-inflicted bug found while wiring this
  up — the container's kill-old-instance step used `pkill -f pcsx2.appimage`,
  which also matched its own wrapper script's command line (that string is
  right there in the script text) and killed itself before ever launching
  anything; switched to a PID file. `tailscale serve` now exposes the
  stream at a trusted-cert URL (`:8722`) instead of a self-signed one.
- Same container shape (Dockerfile + one emulator + autostart entry)
  documented as the template for GameCube/Xbox/WiiU/Switch in
  `server/selkies-ps2/README.md` — none of those built yet.

## 3.21
- **IPTV channel names were garbled** for any channel whose `#EXTINF` line
  included an `http-user-agent` attribute (very common — a real one reported:
  "1+1 International" showed as "like Gecko) Chrome/130.0.0.0 Saf…").
  `parseM3U()` took the display name as everything after the *first* comma
  in the line, but user-agent strings always contain a comma of their own
  ("KHTML, like Gecko"), so the split landed inside that attribute instead
  of at the real name. Fixed: name is now everything after the *last* comma
  (matches the actual `#EXTINF:duration [attrs],name` format). Verified
  against the real 11k-channel catalog: 0 garbled names remain.

## 3.20
- **In-app `⋯` menu covered the corner FABs** on touch devices — was
  anchored top-right at nearly full screen height, over `fab-exit`/
  `fab-pad`/`fab-ctrl`. Now centered on screen in-app (reported "can we make
  this ... menu in the middle instead").
- **Live TV dead-link filtering**: `arcade-server.mjs` now runs a background
  sweep (20 concurrent, HEAD-then-ranged-GET, once/day) over every channel
  URL in the cached IPTV playlist and persists the results; `/iptv/index.m3u`
  drops only entries a completed check found dead — anything not yet swept
  passes through unchanged, so a slow first pass never hides a channel it
  hasn't reached yet. First sweep runs ~3 min after server start.
- **Netplay sheet gained an "⚙ Audio settings" shortcut** next to Voice
  chat, opening Sound settings directly (mic mode/noise/voice polish were
  reachable but not discoverable from where you'd actually want them).
  Note: open-mic (voice-activated) has been the default mic mode all along
  (`PREF_DEFAULTS.micMode = "open"`) — nothing changed there, just easier
  to find now.
- Android voice chat reported not working — **investigated, not fixed**:
  reviewed the whole capture → WebRTC → playback chain end to end (mic
  permission retry loop, WebView permission grant, remote `<audio>`
  autoplay) and found nothing obviously broken; the remote-audio autoplay
  path should already benefit from 3.18's WebView fix. Need more from the
  owner (does it fail at the permission prompt, or connect silently with no
  sound?) before guessing further — see AGENT-MEMORY.md.

## 3.19
- **Live TV loaded no channels**: the browser fetched iptv-org's ~2.5MB
  playlist directly, cross-origin, from the *viewer's* own network — some
  DNS/ad-block setups blocklist IPTV-aggregator domains, and a blocked fetch
  there silently yielded zero channels with no error shown. Now proxied
  through arcade-server (`/iptv/index.m3u`, disk-cached, 30 min TTL — same
  pattern as the existing EmulatorJS-core proxy), so the browser only ever
  talks to our own origin. `IPTV_SRC` in app.js follows the existing
  SELF_HOSTED/TS fallback pattern (`VIDEO_BASE` etc.) — the public GH Pages
  mirror still has no dynamic backend, unchanged there. Verified end-to-end
  against the live server (200, 2.5MB, parses to 11k+ channels).
- Server change (`serveIptv` + `/iptv/index.m3u` route) — applied to both
  the tracked `server/arcade-server.mjs` and the live `~/arcade-server.mjs`,
  restarted `arcade-server.service`.

## 3.18
- **Android fullscreen button was dead**: EJS's native fullscreen button calls
  the standard Fullscreen API directly, which is a silent no-op in the Android
  WebView (no `onShowCustomView` wired up). Hidden in-app (`EJS_Buttons.
  fullscreen: !IN_APP`); replaced by a working "🔄 Rotate screen" control
  (more-menu, and a FAB next to Hide pad) using the existing native-rotation
  bridge (`setLandscape`/`window.SSPlay`). This reverses a prior deliberate
  "no portrait control" decision (3.13-era comment in `EJS_onGameStart`) at
  the owner's explicit request.
- **In-game toolbar had no close button**: the `.chrome-peek` handle only
  opened the top bar in-app; closing meant waiting out its 5s auto-hide.
  It's now a toggle (tap again to close), and tapping the game area itself
  also closes it (guarded against eating taps meant for the on-screen
  gamepad, `.ejs_virtualGamepad_parent`/`.nipple`).
- **Netplay touch pad could vanish with no way back**: hardened
  `.ejs_virtualGamepad_parent`/`.nipple` with an explicit `z-index:999`
  instead of relying on EmulatorJS's own inline value — matches the
  intended stacking NETPLAY-UI-CONTRACT.md already documents (pad above
  `#np-video`'s z-index:1), just enforced instead of assumed. Reported as:
  Android guest in N64 (video-mode) netplay, on-screen controls disappeared,
  toggling Hide/Show pad had no visible effect — consistent with the pad
  being stacked behind the video rather than actually hidden by the toggle.
  **Unconfirmed without live inspection** — see AGENT-MEMORY.md.
- **NDS touchscreen not fixed — confirmed upstream bug, not this app's code**:
  EmulatorJS/melonDS touch input broke across Android, Mac and Windows
  starting EmulatorJS 4.0.10 / melonds-wasm data v11
  ([EmulatorJS#814](https://github.com/EmulatorJS/EmulatorJS/issues/814),
  [#394](https://github.com/EmulatorJS/EmulatorJS/issues/394),
  [#140](https://github.com/EmulatorJS/EmulatorJS/issues/140)). No app-side
  fix applied — see AGENT-MEMORY.md for the desmume-core workaround option.

## 3.17
- **Watch party showed nothing** (reported: pressed Watch, saw a blank/placeholder
  player). Two compounding bugs: (1) `routeWatch`'s JPEG-fallback trigger
  checked `vid.style.display === "none"`, but `.watch-video`'s hidden state
  comes from a CSS class, not an inline style — that DOM read never actually
  returned `"none"`, so the fallback poster never engaged when the WebRTC
  stream failed to connect. Replaced with a real `videoLive` flag, set only
  once a stream actually arrives, with the same stall-detection pattern
  `npShowHostVideo` already used for netplay video. (2) The host's JPEG
  safety-net loop was skipped whenever the host's own local capture
  succeeded, regardless of whether a given watcher could actually complete
  its WebRTC connection (the common failure is a watcher on a mobile network
  with restrictive NAT) — `wnpStartHost` now watches its connection and
  starts the JPEG loop if a watcher answers but never connects within 6s.
- **Netplay/watch video looked low-res**: `#np-video` had no `image-rendering`
  rule, so the host's native (small) game resolution was smooth-upscaled by
  the `<video>` element instead of crisply scaled like local play. Added the
  same `image-rendering: pixelated` (+ `smooth`/`crt` filter opt-out) rule
  `#game canvas` already had.

## 3.16
- **Netplay input lag fixed for every system, not just N64**: presses now ride
  a second datachannel (`npi`, unordered + `maxRetransmits:0`) instead of
  sharing the reliable `np` channel with savestate-sync chunks. Root cause was
  the same one 3.15 found for N64 (ordered delivery head-of-line-blocks
  anything queued behind a multi-chunk transfer) — it just wasn't fixed for
  everyone else, and NDS states (~6 MB) are large enough to hit it too. A
  per-message sequence number (`s`) discards stale/reordered presses for the
  same (player, input) pair, since the new channel can deliver out of order.
  Ready/ping/mode/savestate traffic is unchanged on `np`. Diagnostics line
  (Netplay sheet) now also shows `dci=` (input channel state).

## 3.15
- **N64 netplay lag fixed**: mirroring the host is now the **default for N64**
  ("Auto" netplay mode → video), because its multi-MB savestates stalled the
  ordered channel (1–4s hitches, and the RTT readout queued behind them). Other
  systems keep lowest-lag input sharing; the Netplay mode selector now offers
  Auto / Lowest lag / Mirror.
- **One call for netplay + watchers**: the netplay room advertises the host's
  party id, so Player 2 joins the same voice party as spectators (and the
  separate netplay mic is skipped when a party mic is already live).
- Added a **TURN relay setup** (`server/turn/`, `tools/setup-turn.sh`) for when
  direct ICE can't connect; point Settings → Netplay relay at it.
- Server change (`/np/room` + `/np/sig` carry `party`) — restart
  `arcade-server.service`.

## 3.14
- **N64 netplay drift fixed**: savestate sync was disabled for N64 (to avoid the
  stalls its large states can cause), so the guest's own core drifted and never
  caught up — the classic "P2 stuck on character select while P1 is in game,
  but P2's inputs still work" symptom. State sync now runs for every system,
  with a longer 10s interval on N64, and the **Sync screens** button is back.
- N64 can also **mirror the host's screen** now (Netplay mode → "Mirror my
  screen (video)") for drift-free play if the savestate sync feels jumpy.

## 3.13
- Watch rooms now live up to **30 minutes** and are refreshed by viewer polls and
  the host's presence ping, plus the host recreates its watch room if the server
  ever drops it. Fixes "This party ended." while the host is still playing.
- Home **Join as P2** no longer takes the "already in this game" shortcut from a
  stale emulator flag (which made Android try to join from Home without loading
  the game); it requires an actual game canvas.

## 3.12
- Fixed watch parties dropping with **"This party ended."** while the host was
  still playing: quiet watch mode doesn't upload frames, so the server pruned
  the room. The server now refreshes a watch room on every viewer poll and on
  the host's presence ping, and keeps it longer between activity.
- **Watch player chrome** (YouTube-like): hover for mute, volume slider,
  picture-in-picture, theater mode, fullscreen and a chat toggle; keys `f`
  full screen, `t` theater, `m` mute.
- **Party chat under the video**; entering fullscreen moves it into a side
  panel with a show/hide button, and it returns under the video when you leave
  fullscreen.
- `~/arcade-server.mjs` (and the tracked copy) changed — restart
  `arcade-server.service`.

## 3.11
- Every host starts a watch party automatically (`npWatch`, on by default), so
  the Home card shows a working **Watch** and friends can spectate with no
  controls. Removed the dead "Watch unavailable" button (it was confusing — a
  friend who isn't streaming simply shows no Watch). If the WebRTC capture
  fails, the JPEG fallback still starts so watching keeps working.

## 3.10
- The auto "watchable" mode no longer runs the 160ms canvas→JPEG capture (that
  readback janked the host). Watchers get the WebRTC stream; the JPEG loop only
  runs for an explicitly started watch party, where it is the fallback.

## 3.9
- **Watch-only for non-players**: a host is now automatically watchable
  ("Let friends watch", on by default), so the Home card shows **Watch** and
  anyone can spectate with no controls (`#/watch…`), alongside **Join as P2**.
- **The emulator's bottom menu bar now shows/hides together with the top in-game
  toolbar** (both visible on desktop; on mobile it appears with the top toolbar)
  instead of the EJS bar auto-hiding on its own.
- Fixed a join-key typo (`joinNp` vs `ssw:joinNp`) in `npJoin`'s refusal path.

## 3.8
- **Fixed invites never connecting / host stuck on "Waiting for P2"**: the
  auto-open-room feature (3.7) could race an in-progress join, making the guest
  open its own room and strand the host. Auto-open now backs off while a join is
  running (`NP.joining`) or a join is pending, and never competes with an
  invite.
- **Fixed being dragged into Player 2 while playing alone**: removed the
  automatic guest re-join from the last session (it pulled a solo player back
  into an old P2 seat). In-session drops still auto-reconnect; fresh joins only
  happen from an invite or Home. 
- Added a **Retry connection** action on the host's Netplay sheet (re-sends the
  offer when P2 is stuck).

## 3.7
- **Joining now works from Home / invites on both platforms**: a game
  auto-opens a room when it starts ("Let friends join my games", on by default),
  so the presence card shows **Join as P2** instead of "Play too" and tapping it
  actually joins. If you are already in that game it joins directly (the hash
  wouldn't change).
- Diagnosed the "Connecting as P2" stall: signaling relays correctly, so it is
  ICE/datachannel. The Netplay diagnostics line now reports ICE candidate types
  (`cands=srflx×2,host×1,…`) so a failure is readable.
- **Optional TURN relay** in Settings (URL/username/password) for when direct
  ICE can't cross a network.
- **Input settings** now covers analog sticks (Left/Right stick X±/Y±) and has a
  **Controller layout** selector (Auto / Xbox / PlayStation) that relabels the
  buttons and shoulders.

## 3.6
- Removed the "paste a room code" join UI everywhere (Netplay sheet, Netplay
  page, party call). Joining is now invite- or presence-driven only: accept the
  invite / notification, or tap Join on the Home page. The host's room-code
  display is gone too since there is nothing to paste.

## 3.5
- **Netplay lag**: input/state sync is now the default (`npMode: "input"`) so
  Player 2's inputs reach Player 1 in ~1 RTT instead of waiting on the host's
  encoded video. Mirroring the host screen is opt-in in the Netplay sheet
  ("Netplay mode"). The video path, when chosen, now uses `contentHint:"motion"`,
  a 4 Mbps cap and `playoutDelayHint=0` to cut encode/playout latency.
- **Presence/join fix**: a waiting host now advertises its room as soon as it is
  created (`window.__npRoom`), not only once P2 connects — friends were seeing
  "Play too" instead of "Join as P2" while the host waited.
- Android `v1.6.9`: invite notifications tapped from a **cold start** now join
  (the launch intent is forwarded), and the join URL URL-encodes the ROM path.

## 3.4
- Playback shortcuts can now be bound to a **keyboard key** as well as a
  controller button (Input settings → Playback): Push-to-talk, Fast-forward and
  Slow motion each have a key chip and a pad chip. Assigned keys are dedicated
  hotkeys during a game.
- **Sound settings** submenu (netplay sheet and party call): microphone mode
  (open mic with voice detection / push-to-talk / muted), noise-cancelling
  level (off / light / strong) and voice polish (none / warm / bright / radio),
  with a live mic-level meter and a "Reconnect microphone" action. The raw mic
  now runs through a Web Audio graph (high-pass, tone shaping, compressor, and a
  voice-activity gate in open-mic mode).
- The **in-game toolbar now reveals itself briefly when a game boots** on mobile
  (it was hidden behind the top nub with no indication).
- The Play page has the same **Continue playing** shelf as Home.

## 3.3
- Push-to-talk is no longer only the on-screen 🎙 button: you can assign a
  **controller button** for it in `Input settings → Playback → Push-to-talk`
  (hold to talk, release to mute). It works for both netplay voice and a party
  call, and the party call panel shows a **🎙 Hold to talk** button when
  push-to-talk is on. One mute state now drives both transports.

## 3.2
- Watch and netplay invites now carry the host's party call: accepting an
  invite, or opening a watch link, joins the voice party as a listener so
  spectators are on the same channel. (`/watch` and `/play/invite` gained a
  `party` field; the server must be restarted after this change.)

## 3.1
- Party chat and the voice-call panel are now reachable **during a game** from
  the `⋯` menu (`💬 Chat & party`) and mount inside the player so they render
  above the fullscreen canvas.
- Listeners can upgrade to talking mid-call (`🎙 Use microphone`), rebuilding
  their peer connections with a mic track.
- RetroAchievements settings gained a **Test connection** button; it verifies
  your username + web API key against retroachievements.org and shows your
  points/rank (in-game unlock popups still need a cheevos-capable emulator).

## 3.0
- **Party calls**: the Chat window can start or join a multi-peer voice party
  (server room + WebRTC mesh). Watchers can join as listeners, members see a
  roster with mute state, and the room lives on `arcade-server.mjs` so it
  survives a client leaving. Server endpoints: `/party`, `/party/ping`,
  `/party/leave`, `/party/sig`.
- **Android party service**: while a party is active the app keeps the call
  alive with a foreground service (`PartyService`, mic type) and shows a
  draggable floating bubble over other apps (long-press to mute). Needs the
  new APK and the "display over other apps" permission.
- **Per-console graphics**: the in-game `⋯` menu has a Graphics panel to pick
  Pixel-perfect / Smooth / CRT per console, stored like pad presets.
- RetroAchievements settings/panel and profile links from chat are in place
  (see 2.98); the server now exposes `uname`.

## 2.99
- Voice chat no longer reports "permission denied" while the phone's permission
  dialog is still open: the app now signals when the dialog is answered and the
  site waits/retries for it. Desktop browsers still prompt once. A clear hint
  points to the app's microphone permission when it is genuinely blocked.
- Companion app change (requires a new APK): the WebView permission handler
  reports the OS result back to the page and requests the OS mic permission for
  any audio-capture request.

## 2.98
- Live TV now loads the full iptv-org catalog (**11,000+ channels**) with search
  and a group filter instead of a handful of curated entries. Browser playback
  uses an in-page player (hls.js for `.m3u8`, native HLS where available) with a
  clear error and an "open stream" fallback; the app still hands off to VLC.
- Added **Surprise me** to the Play page hero.
- In-game toolbar: "Pad layout" moved into the input panel, and the controller
  entry is now labelled **Input settings**.
- Chat: player names link to their profile, and the party panel lists active
  players with a profile link (server now exposes `uname`).
- Added a **RetroAchievements** settings section (enable, username, web API key)
  and an in-game Achievements panel. (Achievement unlocking awaits a cheevos-
  capable emulator path — see AGENT-MEMORY.)
- Android app: larger RetroVerse wordmark nudged higher in the top bar.
- `~/arcade-server.mjs` gained `uname` on chat messages and presence; restart
  `arcade-server.service` to activate the profile links.

## 2.97
- Fixed browser-only flicker/artefacts over the game canvas: the full-screen
  `.scanlines` overlay (`mix-blend-mode: multiply`, above the player) is now
  hidden while a game runs, matching the Android app. The emulator's own
  "CRT / scanlines" filter still provides the retro look.
- Netplay invite polling now backs off while a game is running instead of
  firing every 3 seconds, removing a periodic main-thread fetch that could
  drop frames on heavy cores like N64.

## 2.96
- Removed the rewind/fast-forward buttons from the in-game bar. R2/L2 still
  fast-forward and slow-motion by default, and Controller setup now has a
  **Playback** section to assign fast-forward/slow motion to any controller
  button.
- Desktop browsers now default to EmulatorJS's WebGL1/2D renderer instead of
  WebGL2, avoiding GPU-specific flicker/artefacts; add `?ejs-webgl=enabled` to
  opt back in. The Android app keeps WebGL2.
- Cloud auto-saves no longer capture a canvas thumbnail (that readback stalled
  the GPU every interval); thumbnails are now only taken on an explicit save.
- Play page trimmed: removed the duplicate "Preview the floor" heading, the
  "Choose how to play" block, and the extra Netplay-guide / Browse-all-games
  buttons. Picking or dropping a ROM still works from the hero.

## 2.95
- Player 2 no longer ends up on a frozen/black screen: the guest keeps its
  local canvas visible until the host's stream actually presents frames, and
  if the stream stalls both sides fall back to input sync with a savestate push.
- Reopening the app or reloading a hosted game now asks whether to continue
  hosting the old room, create a new one, or continue single player instead of
  silently re-hosting.
- Reorganized the in-game top bar: Netplay actions live under the Netplay menu,
  all cloud saves (save/load/delete) under one `Saves` submenu, and the
  remaining tools under a `⋯` menu.
- Removed EmulatorJS's non-functional three-bar button on Android play.
- The Netplay sheet and other dialogs now scroll on small screens instead of
  overflowing the viewport.
- Desktop emulator scaling is now pixel-crisp by default (smooth/CRT filters
  opt out) and the boot overlay hides startup artefacts.
- Play page hero now reads "Roll a join, pass a beer".

## 2.94
- Disabled automatic N64 save-state loading and background auto-saving. N64
  state serialization can freeze Chrome and a stale recovery state can restore
  into a black screen; N64 saves now require an explicit user action.
- Renamed the in-game save loader to **Saves** and added a visible trash action
  to delete all cloud saves for the current game.
- Fixed the N64 retry path so it can invalidate the failed ROM cache entry.

## 2.93
- N64 ROM launches now reject incomplete downloads and remove truncated cached
  ROMs before retrying, preventing intermittent black screens from home-screen
  Play now links.
- N64 startup failures now stop showing an indefinite loading screen and offer
  a desktop WebGL2 retry path.
- Netplay role diagnostics now verify the server-authoritative host, identify
  peer roles, and prevent same-role connections.
- Manual sync failures now show their actual reason, and explicit Leave clears
  reconnect timers, recovery hints, and stale P2 badges.

## 2.92
- Normal invited guests are now clearly labeled as **Playing as P2** instead
  of being confused with watch-only spectators.
- Player 2 input forwarding now reports send/apply counters in diagnostics and
  preserves Player 1's original emulator input path.
- Host game streams request detail-preserving delivery up to 8 Mbps at 60 FPS
  without intercepting Player 2 touch controls.

## 2.91
- Normal game launches no longer create a hidden Netplay room or show
  “Waiting for P2”; rooms are created only when Netplay/Invite is explicitly
  used.
- Room recovery now requires an explicitly active host session, preventing
  stale update-era `hostNp` data from re-hosting games.
- Authentication rate limiting now uses the browser's stable client ID when
  available, avoiding one shared Tailnet/proxy address throttling every user.

## 2.90
- Netplay state synchronization now uses identified transfers with
  backpressure, preventing large savestates from overflowing the WebRTC data
  channel or overlapping automatic syncs.
- Sync failures and guest state-application errors now appear in Netplay
  diagnostics instead of being silently swallowed.

## 2.89
- Netplay signaling now tracks the active Player 2 and routes SDP/ICE only
  between the host and that guest instead of replaying one shared history to
  both clients.
- Replacing a disconnected guest clears stale signaling messages while keeping
  sequence numbers monotonic, preventing reconnects from applying old offers
  or answers.

## 2.88
- Auth failures now show the server's actual response, including rate-limit
  timing, instead of falling back to a generic error.
- Network failures now explain whether the public mirror needs a Tailnet
  connection or the self-hosted server is unavailable.

## 2.87
- Hardened invite netplay signaling against stale SDP offers and answers from
  reconnects by enforcing host/guest signaling roles and states.
- Added explicit data-channel ready handshakes and detailed peer/ICE timeout
  diagnostics.
- ICE candidate failures are now logged individually instead of aborting the
  rest of the signaling exchange.

## 2.86
- Fixed Netplay room creation failing with `ping is not defined`: the play
  presence ping is now exposed for controls outside the emulator-start scope.
- Invite room errors now include the server error and are written to the
  Netplay diagnostics instead of being reduced to a generic toast.

## 2.85
- Added a desktop-only WebGL1 fallback for Nintendo 64 to avoid corrupted
  mupen64plus_next rendering and core initialization failures on affected
  desktop GPU/WebGL2 combinations. Android retains its working WebGL2 path.

## 2.84
- Added signaling heartbeats so active rooms remain present while the host or
  guest is polling.
- Closing a playing session now removes rooms owned by that client instead of
  leaving stale room entries behind after Android/WebView restarts.
- Confirmed the isolated browser boot reaches the EmulatorJS core loader; the
  remaining render path is now captured by the diagnostics and no longer
  depends on stale room state.

## 2.83
- Fixed browser N64 boot configuration by translating the `n64` metadata alias
  to the verified `mupen64plus_next` EmulatorJS core.
- Guest netplay retries now tear down failed peer connections and clear stale
  guest session hints instead of reconnecting indefinitely after reloads.
- Signaling message errors are isolated so one stale SDP/ICE message cannot
  abort the entire polling loop.

## 2.82
- Reset emulator speed after the core is actually ready, ensuring the
  fast-forward fix applies to N64 and other cores.

## 2.81
- Fixed Android/WebView update activation requiring repeated reloads by
  allowing one controlled service-worker reload instead of two competing
  reload timers.
- Reset emulator speed when a game starts and require an active R2/L2 trigger
  value before enabling fast-forward or slow motion.
- Home and Play presence cards now label the action “Join as P2” and clearly
  indicate when Watch is unavailable because the player has not started a
  watch party.

## 2.80
- Centered the desktop in-game toolbar while retaining horizontally scrollable
  left-aligned controls on touch devices.

## 2.79
- Disabled host-video negotiation for Nintendo 64 netplay, which is more
  reliable with local input/state synchronization on Android WebView and
  heavier N64 canvas workloads.
- Added signaling send and offer errors to netplay diagnostics.
- Fixed floating-chat presence polling so it stops after the panel closes.

## 2.78
- Improved netplay room creation errors with actionable server/status details.
- Added a visible room code and explicit Join room control to the Netplay
  sheet for phones and browsers.
- Extended Player 2 signaling retries and validates room availability before
  starting WebRTC.

## 2.77
- Reorganized the Play landing page so active players appear immediately
  after the main actions, followed by the preview slider and a compact
  “Choose how to play” area.
- Reduced oversized Play-page hero and preview spacing on desktop and mobile.

## 2.76
- Made the floating Chat button draggable across the site, with persistent
  positioning and an X drop target to hide it until reload.
- Added active friends to the floating chat window with Join as P2 and Watch
  actions using the existing presence and watch-party transports.

## 2.75
- Reorganized the in-game toolbar into transport, saves, and Netplay groups.
- Moved Invite, Watch, Sync, and room controls into a responsive Netplay submenu.
- Added explicit watch-party start controls to the Netplay sheet so viewers can
  join without taking Player 2.
- Improved signaling poll errors, room-expiry messaging, and reconnect diagnostics.

## 2.74
- Added keyboard Escape handling for the drawer and movie dialog.
- Added save-slot warnings when the local recovery timestamp is newer than the server copy.

## 2.73
- Added track-level music search, genre filtering, persistent favorites, volume controls, and a music request action.
- Added retry/backoff and last-success metadata for cloud recovery saves.
- Added IPTV source attribution, catalog diagnostics, and retry UI.
- Added music/IPTV checks to System status and compact themed movie filters.

## 2.72
- Added Live TV channel cards to Home, Lounge, and the dedicated TV view, with Android VLC handoff.
- Added music volume control, track favorites, and music request actions.
- Closed the Android navigation drawer when scrolling and tightened media filter controls.

All notable changes to the RetroVerse website.

## [2.22.35] — 2026-09-12 — Recovery saves and background reconnect

### Added

- Recovery saves now run every 15 seconds during normal play and every 8
  seconds while linked in netplay.
- The save menu labels the automatic slot as **Recovery save**.
- Netplay saves and session role/room information before the app backgrounds,
  then reconnects and re-syncs when the game resumes.
- Standard gamepad **R2** holds fast-forward and **L2** holds slow motion,
  with core fallbacks where EmulatorJS does not expose a slow-motion method.

## [2.22.34] — 2026-09-12 — Room fallback and connection diagnostics

### Added

- **Manual room join:** Play/Netplay accepts a room code when an automatic
  invite or presence card is unavailable.
- **Room lifecycle status:** active-room counts and clearer waiting/connected
  states make Player 1 and Player 2 roles visible.
- **Cloud-save diagnostics:** the status page checks cloud-save access and
  failed uploads explain authentication, size, or server errors.

### Fixed

- Expired netplay rooms are removed from presence results and rejected when
  requested directly, preventing stale Join buttons.

## [2.22.33] — 2026-09-12 — Play lobby and reliable cloud saves

### Added

- **Play lobby:** the Play section now includes the gameplay preview/box-art
  carousel, current players, join actions, and a clearer friends/chat area.
- **Automatic rooms:** normal browser game launches create a Player 1 room by
  default, so players appearing on Home and Play can be joined directly.

### Fixed

- Cloud save uploads no longer use browser `keepalive`, which rejects large
  EmulatorJS state files before they reach the server.

## [2.22.32] — 2026-09-12 — Expose emulator load diagnostics

### Fixed

- Emulator boot failures now log the system, file, and underlying error instead
  of silently collapsing every failure into the same generic message.

## [2.22.31] — 2026-09-12 — Load game metadata before boot

### Fixed

- Direct and deep-linked game routes now load system metadata before resolving
  the emulator core, preventing every ROM from showing the generic load error.

## [2.22.30] — 2026-09-12 — Use active tailnet hostname

### Fixed

- Restored the active `retroverse.tail51f9d6.ts.net` origin for API, login,
  ROM, music, save, and netplay requests.

## [2.22.29] — 2026-09-12 — Restore the original tailnet origin

### Fixed

- Restored the original `https://shadow-1.tail51f9d6.ts.net/` self-hosted origin.

## [2.22.28] — 2026-09-12 — Removed custom DNS hostname

### Changed

- The custom `retroverse.omni.net` origin is no longer used. The GitHub Pages
  browse-only mirror URL is unchanged.

## [2.22.27] — 2026-09-12 — Clearer controls and roomier navigation

### Changed

- **Desktop home navigation cards** are larger and easier to scan.
- **Mobile header:** Search now lives in Play, allowing the RetroVerse logo to
  use the newly available header space.
- **In-game controls:** Exit now uses the same button treatment as every other
  control, and the game title sits in its own smaller line below the toolbar.
- **Top-right game menu:** restored EmulatorJS's native settings menu (audio,
  video, frame-rate, and save-state import/export). The top-centre handle still
  opens RetroVerse's own game controls.

## [2.22.26] — 2026-09-12 — Simplify desktop navigation

### Changed

- Removed the redundant desktop left rail. Favorites and Cloud saves remain in
  Profile, while Netplay remains available from Play and in-game.

## [2.22.25] — 2026-09-12 — Reliable mobile menu

### Fixed

- **Mobile menu** now handles taps on its SVG icon correctly instead of opening
  and immediately closing through the outside-click handler.
- **Mobile header** keeps the RetroVerse logo truly centred while the account,
  menu, and search controls retain their own touch space at either side.

## [2.22.24] — 2026-09-12 — Profile library hub and cleaner console art

### Changed

- **Profile** now groups activity, Favorites, and Cloud saves into one library
  hub, with recent favorites and save states directly below it; settings follow
  the personal library instead of interrupting it.
- **Desktop rail** now contains only secondary destinations: Favorites, Cloud
  saves, and Netplay. Home, Play, Lounge, Library, and Profile remain in their
  appropriate primary navigation.
- **Console art** removes more light edge-connected backgrounds during builds
  and softly fades the few archival photos that retain a rectangular backdrop.

## [2.22.23] — 2026-09-12 — Floating party chat

### Added

- **Floating party chat** — the Lounge chat now opens from a persistent Chat
  button while browsing. It uses the existing `/chat` feed and automatically
  stays out of the way while a game is running.

## [2.22.22] — 2026-09-12 — Popular-games backdrop, shelves, sidebar, lounge chat

### Added

- **Play page backdrop** — a collage of famous titles across generations. New
  `data/spotlight.json` (built from `SPOTLIGHT` keywords in `build.py`); the
  hero text is pulled to the top (`hero-top`) and the lone "Play" kicker is gone.
- **Home shelves** for **Movies** (Jellyfin posters) and **Music** (album wall).
- **Desktop left rail** (`#side-nav`: Lounge / Library / Favorites / Cloud saves /
  Netplay / You), shown ≥1024 px; mobile keeps the hamburger drawer.
- **Lounge chat** — shared in-memory room (`POST/GET /chat`), polled every 2 s.
  Meant to be reused for a floating party-chat window (see FEATURE-BACKLOG).
- **Sports games get a generated sleeve** — a sport hue + a big ghost glyph
  (🏒/🏀/🏈/⚽/⚾/🏎) for art-less NHL/NBA/NFL/FIFA titles.

### Changed

- **All tile badges removed** (pink "Play", cyan "⤓ offline", "Resume", "▶", …).
- Home hero title now reads **"Come in, Grab a controller."**
- Netplay voice: the site asks the app for the mic grant and retries once (fixes
  "mic permission denied" in the Android app; app-side change needed too).

## [2.22.21] — 2026-09-12 — Header polish + console art without white boxes

### Changed

- **Logo is now transparent** (background knocked out of `logo.webp`) and larger
  (52 px), so the neon wordmark floats on the header instead of sitting in a
  black box; the black square is gone.
- **Header icons 2× and consistent.** Menu and Search are now matching inline
  SVGs (the small `⌕` glyph is gone), sized ~2× (`.bar-btn` 56 px / 34 px glyph),
  and the profile avatar is enlarged to match. `--bar-h` 58 → 68 px.
- **Console photos lose their white background** — `build.py` now runs
  `strip_light_bg()` over `media/consoles/*.webp` (border flood-fill over light,
  low-chroma pixels), so hardware floats on the tile. 65/78 existing photos
  cleaned in place.
- **Now-playing chip no longer overlaps the Preview/Box-art toggle on mobile**
  (`inset: auto` on the mobile `.sc-chip`); [View game] is centred with the
  next button at the right, same height.

## [2.22.20] — 2026-09-12 — Native netplay invites (app bridge)

### Added

- The site hands its presence id + origin to the Android app via a new `SSNotify`
  JS channel (`notifyApp()` on load / prefs / auth). The app polls
  `/play/invites` natively while backgrounded and posts a notification that
  deep-links into the join URL. See `../Work/shadowswords` (MainActivity
  `startInviteWatch` + `openInvite`).

## [2.22.19] — 2026-09-11 — Push-to-talk + WebRTC watch party

### Added

- **Push-to-talk / mic mute.** `npPTT` pref (PTT starts muted); a floating
  `#np-ptt` control (left edge) that mutes/unmutes, or is hold-to-talk in PTT
  mode. Mutes via `MediaStreamTrack.enabled` (no renegotiation), plus mute
  controls in the Netplay sheet.
- **Watch party over WebRTC** (replaces still-frames when it connects). The host
  creates a signaling room (`wnpStartHost`) and streams canvas + game audio; the
  watcher (`#/watch/:id`) fetches the room from `/watch/:id` and plays the real
  video/audio (`wnpStartWatch`). The 160 ms JPEG path is kept as a fallback, so
  spectating never regresses.

## [2.22.18] — 2026-09-11 — Role-aware netplay reconnect + ready gate

### Added

- **Role-aware auto-reconnect.** The host remembers its room (`ssw:hostNp`) and,
  after a reload/background, re-hosts the **same** room id so Player 2 can
  reconnect (server `/np/room` now accepts `reuse`). The guest re-joins its room
  automatically on link loss (up to 4 tries); the host re-offers. An explicit
  Exit/"Leave netplay" clears the host session, a reload does not — so a
  reloaded host never comes back as Player 2.
- **"Both ready" gate.** A **I'm ready** button in the Netplay sheet
  (`{t:"ready"}` over the datachannel); the peer's state shows as `✓ ready` in
  the badge, and both-ready toasts "Both ready — go!".

### Server

- `server/arcade-server.mjs` `/np/room` accepts an optional `reuse` room id.
  **Restart `arcade-server.service`** (and sync to `~/arcade-server.mjs`) for the
  same-room reconnect to work.

## [2.22.17] — 2026-09-11 — Netplay voice chat + live ping

### Added

- **Voice chat during netplay.** The mic rides the existing `RTCPeerConnection`
  (`getUserMedia({audio})` → `addTrack`), with a **🎙 Voice chat** toggle in the
  Netplay sheet and pref `npVoice` (auto-starts on link when on). Remote audio
  is played through `#np-remote-audio`; mic add/remove renegotiates via
  `onnegotiationneeded`. The host's game audio and the voices share that audio
  element, so the guest hears both (the `#np-video` element is now video-only).
- **Live RTT** — a 2 s datachannel ping/pong (`{t:"ping"} / {t:"pong"}`) shown in
  the badge (`● P2 connected · 42 ms`) and in the Diagnostics line (`rtt=`).

## [2.22.16] — 2026-09-11 — Offline UI, row notes, keyboard nav, presence, status

### Added

- **Offline UI.** The offline cache page now lists which consoles you've saved
  ("Saved for offline" with per-console cached counts), playable console tiles
  show a cyan "⤓ N offline" badge, and a console's Play page shows how many of
  its games are already cached (button reads "✓ N saved offline").
- **Shelf notes.** Home rows (Continue playing, Play now, Trending, Two-player
  night, On the floor) carry a one-line explanation of why they're there.
- **Keyboard navigation.** Arrow keys rove focus across game tiles (Enter opens
  the focused tile); Arrow-Down from an empty page focuses the first tile. `/`
  focuses search, `?` shows shortcuts (already present).
- **Presence "Join room".** The home "On the floor" row now deep-links into a
  live player's netplay room, not just their game.
- **System status page** (`#/status`, linked from Settings): live checks against
  the arcade server, netplay signalling and the ROM service.

### Changed

- The site music player is ducked to 12% while a home preview with its own audio
  is playing, restored when you switch back to box art.

## [2.22.15] — 2026-09-11 — Home header (per user): bigger logo, left sign-in, Preview

### Changed

- **Mobile logo enlarged:** `.brand .logo` is 46 px at ≤560 px and 40 px at
  ≤420 px (was 30/26 px).
- **Sign-in moved top-left:** `#acct-chip` now mounts in `.bar-left` instead of
  `.bar-right`, so the account/sign-in pill is leftmost.
- **Home starts on Preview:** the hero showcase always begins in **▶ Preview**
  (videos); a clip that errors falls back to box art for that render only.

## [2.22.14] — 2026-09-11 — Touch-pad presets, accessibility, settings, backup

### Added

- **Per-system touch-pad layout.** A new **Pad** button in the in-game bar opens
  a panel to set the on-screen gamepad's size, opacity and height off the bottom,
  with Small/Medium/Large shortcuts, live preview, and "save for this console" /
  "use for all consoles". Stored on-device (`ssw:padPresets`) and applied via
  CSS vars (`--pad-scale`, `--pad-opacity`, `--pad-bottom`).
- **"Game sound on home previews" setting** (Settings → profile) now backs the
  showcase mute button, so preview audio is a persisted preference.
- **Export/Import now carries settings and pad presets** alongside favorites,
  recent games and playtime.

### Changed

- **Accessibility:** `:focus-visible` outlines on links/buttons/inputs, and a
  `prefers-reduced-motion` rule that flattens animations/transitions. Game tiles
  gained `aria-label`s (name + "playable" hint).

## [2.22.13] — 2026-09-11 — Shareable invite links + playable-only filter

### Added

- **Shareable netplay invite links.** "Copy invite link" (netplay sheet and the
  invite picker) produces `…/?join=<room>#/play/<sys>/<file>`. Opening it routes
  into the game and auto-joins the host's room, so invites work without the
  person being online at the moment it's sent.
- **"playable only" filter** on the Library and Browse console lists, so you can
  hide the consoles that can't run in the browser.

### Changed

- `FEATURE-BACKLOG.md` records the split of the roadmap between the netplay agent
  (voice chat, rollback netcode, role-aware reconnect, lobby polish, watch-party
  transport, native push invite) and this session.

## [2.22.12] — 2026-09-11 — Netplay prefs + "P2 connected" badge

### Added

- **Persisted netplay prefs** (`settings` → account + local), toggleable from the
  Netplay sheet: **Auto-unmute P2's video** (`npAutoUnmute`) and **I usually
  host** (`npHostByDefault`, which styles the primary action as primary vs
  ghost).
- **Live "P2 connected" badge** (`#np-live`, top-right): host shows
  `● P2 connected` / `○ Waiting for P2`, guest shows `● Watching P1` /
  `○ Connecting…`. Updates on link open/close and room create/join.

## [2.22.11] — 2026-09-11 — In-game hamburger opens the control bar

### Fixed

- **The top-right hamburger in a game did nothing.** EmulatorJS draws its own
  three-bar menu button there, but it only toggled EJS's bottom menu bar, which
  sits underneath the on-screen touch controls — so taps appeared to do nothing.
  In the app the button now toggles the in-game control bar (the same bar with
  Netplay / Save / Landscape), and it is styled as a proper 38 px button that
  fades while the bar is open. Desktop keeps EmulatorJS's default behaviour.

## [2.22.10] — 2026-09-11 — Netplay sheet polish + emulator-load fallback

### Changed

- **Netplay sheet reorganised:** clear one-line status ("Linked — you are Player
  1 · host…"), a **Leave netplay** button, "Sync screens" only in input-echo
  mode (hidden when host video is streaming), and the raw diag line moved into a
  collapsible **Diagnostics** disclosure. `resyncNetplay` now explains it isn't
  needed in video mode.
- **Emulator load failures are recoverable:** if the self-hosted `/emulatorjs/`
  loader fails, it falls back to `cdn.emulatorjs.org`, and if that fails too it
  shows a **Retry** button instead of the dead "CDN blocked?" label.

## [2.22.9] — 2026-09-11 — Netplay: host-authoritative video (perfect sync)

### Changed

- **Netplay is now host-authoritative.** The host streams its canvas + game
  audio over the existing WebRTC link (`EJS_emulator.collectScreenRecordingMediaTracks`),
  and the guest displays that stream (`#np-video`) instead of relying on its own
  drifting emulation. The guest only forwards button presses to the host; it no
  longer applies inputs locally. This removes the desync entirely — the guest is
  literally watching the host's screen.
- Guest's own core is silenced (`setVolume(0)`) so only the host's audio plays;
  the EJS touch pad still renders above the video, so the guest keeps controls.
- Falls back to the old input-echo + 6 s state sync if capture fails or no video
  track arrives.
- `npStop()` stops the captured tracks and removes the video overlay.

## [2.22.8] — 2026-09-11 — Netplay: restore STUN (fixes "won't connect")

### Fixed

- **Netplay could not establish a link** ("Connecting as Player 2…" 10s+, or no
  sync). Host-only ICE (`NETPLAY_ICE = []`) left no viable candidate pair —
  browsers mDNS-obfuscate private IPs including the tailnet 100.x ones, and
  `.local` candidates don't resolve across the tailnet. `NETPLAY_ICE` is Google
  + Cloudflare STUN again (ICE still prefers a reachable direct pair).
- ICE candidate logging + `npSendState` skip reasons added to the diag log.

## [2.22.7] — 2026-09-11 — In-game chrome layout, working landscape toggle, preview sound

### Changed

- **Reorganised the in-game top bar** into logical groups: exit/title, then
  rewind + fast-forward, then the save buttons, then netplay/invite/sync/watch,
  then controller/note/report, then the view buttons (Hide pad, landscape). The
  in-app bar is now a single scrollable row instead of wrapping into several.
- **The landscape button now works.** It toggles landscape ⇄ portrait and
  relabels itself, instead of re-posting the landscape state the wrapper already
  had (a no-op while a game was running). In the Android app it drives native
  rotation via `window.SSPlay`; in a browser it toggles fullscreen.
- **Netplay moved into the hideable top bar** (the floating gold Netplay button
  is gone, per request). The pull-down handle that reveals the bar is 2× larger
  and shows a chevron.
- **Home showcase previews can play the game's own audio.** The rotating hero
  clip unmutes (a "🔊 Sound / 🔇 Muted" toggle sits with the Preview / Box art
  switch). It starts muted until the first tap so autoplay rules are respected.

## [2.22.6] — 2026-09-11 — Netplay link diagnostics + join retry

### Changed

- Netplay records an in-memory event log (`npLog` → `window.__npLast`,
  `window.__npLog`) and the Netplay sheet shows a one-line diag
  (`role/pc/ice/dc/room/sent/recv`) plus the last event. Failures can now be
  read straight off a phone.
- Link handlers added: `onicecandidateerror`, `oniceconnectionstatechange`
  (toast on `failed`), `onconnectionstatechange` (host re-pushes state on
  `connected`). `npWaitLinked` fails fast on ICE failure and waits 25 s.
- Guest join retries once before giving up.
- Auto-resync interval 8 s → 6 s.

## [2.22.5] — 2026-09-11 — Netplay UI above the game + P2 input + stable link

### Fixed

- **Netplay link died when starting a room.** `npStartPc()` hardcoded Google
  STUN despite `NETPLAY_ICE = []` being the documented design ("host candidates
  only — public STUN made ICE pick a CGNAT path"). It now uses `NETPLAY_ICE`, so
  ICE stays on the tailnet (100.x / LAN) and stops the extra public-STUN UDP
  churn that destabilised the link.
- **Guest drifted out of sync after a few seconds.** The host now
  auto-pushes its state on link-up and every 8s thereafter
  (`NP.syncT`), so the guest is nudged back onto the host's screen. The host
  remains authoritative; the guest only ever applies.
- **Netplay "Sync failed".** `resyncNetplay()` sent the whole savestate in one
  `dc.send`, but a state is far bigger than the WebRTC datachannel's max message
  size (SNES ~0.4 MB, Genesis ~1 MB, NDS ~6 MB), so the send threw. The state is
  now sent as a length header plus 16 KB chunks and reassembled on the guest.
- Netplay sheet, invite picker, incoming-invite prompt, controller setup,
  save-slot picker and toasts now mount inside the player shell instead of
  `document.body`. `goLandscape()` puts `.player` in the Fullscreen API top
  layer, where only that element's descendants render — so those overlays were
  invisible behind the running game (you had to quit to see invites).
- Netplay input hook now retries until `gameManager` exists and is re-applied
  on `EJS_onGameStart`. A guest that joined while the ROM was still booting had
  no hook installed, which left Player 2 with no controls at all.

### Note

- Donkey Kong Country (SNES) has **no simultaneous two-player mode** — in
  single-player it ignores controller 2, and "2 Player Team" is an alternating
  tag-team. It is not a valid P2-control test; use a real 2P game (e.g. Super
  Mario Kart Battle, Bomberman, Street Fighter II).

## [2.22.4] — 2026-09-11 — Host Tailscale harden + `/health`

### Fixed

- Arcade server exposes `GET /health` (`{ok,uptime,timestamp}`) so the Android
  app's 30s recovery probe (shadowswords `4ca0655`) actually hits a live route.
  Restart `arcade-server.service` after syncing `~/arcade-server.mjs`.
- Documented Tailscale flap root cause on `shadow` (broken WAN IPv6 DERP +
  Wi‑Fi powersave) and hardening in `AGENTS.md` §14. Netplay JS was not the
  primary disconnect source.

## [2.22.3] — 2026-09-11 — Netplay health check

### Fixed

- Updated the Netplay page to use the server's `/np/health` endpoint instead
  of the retired EmulatorJS `/list` probe.
- Bumped the service-worker and asset versions to `2.40`.

## [2.22.2] — 2026-09-11 — Netplay controls on browser builds

### Fixed

- Show Netplay, Create room, and Invite controls on browser builds as well as the self-hosted site; API requests still use the tailnet server.
- Added a lightweight `/np/health` check instead of probing the legacy EmulatorJS signaling endpoint.
- Bumped the service-worker and asset versions to `2.39`.


## [2.22.1] — 2026-09-11 — Netplay signaling and in-game controls

### Fixed

- Queue WebRTC ICE candidates received before the remote session description so
  joining a room does not randomly fail during connection setup.
- Moved the in-app Netplay button to the upper-right corner so it no longer
  covers EmulatorJS's Start and Select touch controls.
- Bumped the service-worker and asset versions to `2.38`.

## [2.22.0] — 2026-09-11 — In-app top bar: brand, Sign in, sections

### Fixed
- The Android WebView hid the entire site header (`html.in-app .bar { display:none }`),
  so you could only reach Sign in / Profile / Lounge from the home dock.
  The header is back: RetroVerse logo, ☰ menu (Home, Play, Lounge, Library,
  Movies, Music, Videos, Favorites, Saves…), and a **Sign in** / avatar chip
  top-right. It still hides **while a game is running**.

### Internal
- `html.playing` gates in-app chrome. SW `ssw-v2.37`.

## [2.21.0] — 2026-09-11 — Netplay FAB, Join room actually joins

### Fixed
- **Netplay was invisible in the app** — it lived on the hidden top bar.
  Gold **Netplay** button is now bottom-center in-game: Create room /
  Invite Player 2 / Sync.
- **Join room did nothing** if you were already in that game (same hash,
  `EJS_onGameStart` already fired). Join now calls `npJoin` immediately
  and waits for the datachannel.
- **Invite with no room id** — tapping Invite before Create sent
  `room: null`. Invite now creates the room first.

### Internal
- AGENTS.md §12 is the netplay map for the next agent. SW `ssw-v2.36`.

## [2.20.0] — 2026-09-11 — Real WebRTC netplay (P1/P2), pad spacing, in-app controls

### Changed
- **Netplay is ours now**, not EmulatorJS 4.2.3's broken lockstep. Host and
  guest get a WebRTC datachannel on the tailnet. Host is Player 1, guest is
  Player 2. Inputs go out as they happen — no savestate freeze on every
  menu. Optional **Sync** still ships a one-shot state if you drift.
- Face buttons are 48px in a diamond (X / Y / A / B no longer stacked).
- Home previews autoplay in the app. ROM drop line is just "Load a ROM file".
- In the Android app, **🎮** (bottom-right) opens the same visual controller
  editor as the desktop site — not EmulatorJS's old list.

### Internal
- `POST/GET /np/room` + `/np/sig` signalling. SW `ssw-v2.35`.

## [2.19.1] — 2026-09-11 — Bigger pad, press glow, netplay Start resyncs

### Changed
- On-screen buttons are ~50% larger; they **light up cyan** while held; the
  analog stick knob is cyan and moves with your thumb. Fast/Slow/Rewind
  extras on the pad are hidden.
- **Hide pad** sits in the **bottom-left** so it isn't under EmulatorJS settings.

### Fixed
- Host pressing Start no longer leaves the guest on the title screen: we
  skip cloud auto-load during netplay and the host's Start triggers a
  savestate sync so both land in the game. A **Sync** button is on the
  pull-down bar if you still drift apart (brief freeze is normal).

### Internal
- SW `ssw-v2.34`.

## [2.19.0] — 2026-09-11 — Real-time netplay, invites that land, landscape

### Fixed
- **Netplay delay.** Inputs were going over Socket.IO *polling* on `:8712`
  (WebSocket upgrade often failed across that extra port), so the other
  player saw your move seconds later. Signalling is now same-origin on
  `:443` (`/socket.io` + `/list` proxied to arcade-netplay). ICE is host-
  candidates only (Tailscale 100.x) — public STUN was picking a CGNAT path.
  Watch-party JPEG upload pauses while you're in a room.
- **Invites on mobile.** Poll every 3s (and on tab-focus) via
  `GET /play/invites`, match by account as well as device id, and **Join
  room** actually opens Netplay and sits in the host's room.
- **Fullscreen stays portrait on phones.** Game start / the Landscape
  button / the Fullscreen API now `orientation.lock('landscape')` and tell
  the Android wrapper to lock the activity.

### Added
- Cleaner frosted on-screen pad; **Hide pad** (bar + corner button in the app).
- Rejoin: if you kill the app or refresh mid-game, we put you back in the
  same title and try the netplay room for 15 minutes. Explicit ‹ Exit clears
  that. The Android app restores the last game hash the same way.

### Internal
- SW `ssw-v2.33`. `/socket.io` and `/list` are never cached.

## [2.18.0] — 2026-09-11 — Exit for real, invites, phone chrome

### Fixed
- **Exit actually leaves.** "Exiting…" used to hang because we still called
  EmulatorJS `getState()` / `pause()` on the main thread (N64/PSX freeze it).
  Exit now strips the overlay and does a hard navigation to `#/play` — no WASM
  calls. A second tap force-retries. Same path for hash changes and the
  Android back button.
- **Site "Reload" toast** no longer waits on a stuck service worker; it
  cache-busts the page after 300ms.

### Added
- **Invite anyone online.** Presence ping while browsing; **Invite** on the
  player bar lists everyone on the tailnet (playing or just hanging around)
  and sends them a Join / Watch card. `POST /play/invite`.
- **Android in-game chrome is gone.** The top bar hides; a tiny ‹ exits and a
  nub at the top pulls the controls down for a few seconds. The native app
  locks **landscape** while a game is running (the old "all orientations"
  setting is why EmulatorJS fullscreen came up portrait).

### Internal
- SW `ssw-v2.32`, assets `?v=2.32`.

## [2.17.0] — 2026-09-11 — The floor, not the catalog

Home was a pile of the same shelf eleven times. It's a cabinet floor now.

### Changed
- **Top nav is four items:** Home · Play · Lounge · Library. Movies / music /
  videos live under Lounge; every console, collection and franchise under
  Library. Favorites, saves, contact sit in the drawer and a compact dock
  at the bottom of Home — not a second wall of identical tiles.
- **Home keeps what you liked:** Continue playing, Play now (consoles),
  Trending. Dropped the random collections, franchises, "all consoles" and
  "More" dump that repeated the same games.

### Added
- **On the floor** — live "who's playing" cards with Play too / Join /
  Watch when a watch-party is up.
- **Two-player night** — curated couch & netplay picks (Kart, Smash,
  Bomberman, Streets of Rage, CTR…).
- **Watch party** — 👁 Watch on the player bar copies a tailnet link;
  `#/watch/<id>` spectates the canvas a few times a second. No public
  streaming, signalling stays on the tailnet.
- **Rewind / fast-forward** on the player bar (hold ⏪, toggle ⏩).
- **Per-game notes** — a Note chip when a title or core has a known
  quirk (BIOS, 4-player, romset version).
- **Save-state timeline** — cloud saves store a JPEG snapshot next to
  the state; the load picker and Saves page show the picture.
- **Phone player chrome** — bigger Exit, wrapping bar, scaled on-screen pad.

### Internal
- SW `ssw-v2.31`, assets `?v=2.31`.
- `arcade-server`: `/watch` rooms + frame PUT/GET, session pings carry
  sys/file/watch/netplay, save slots grow a `.jpg` sidecar.

## [2.16.0] — 2026-09-11 — Exit actually exits, netplay actually netplays

### Fixed
- **Exit from a game now works.** The ‹ Exit button awaited the cloud auto-save
  PUT; if that fetch stalled, the click did nothing and you were stuck. Exit
  now leaves immediately (save still fires in the background), shows
  “Exiting…”, and **Escape** does the same. The emulator's own exit button is
  hooked too — EmulatorJS 4.2.3 fired an `exit` event with nobody listening.

### Added
- **Netplay that shows up.** EmulatorJS 4.2.3 hides the globe unless
  `EJS_gameID` is a unique number *and* then still gates it behind debug
  flags. We now set a stable per-game id, STUN servers, force-enable the
  menu, and put a **Netplay** button on the player bar. Host / join a room
  with anyone on the tailnet running the same game.
- **`#/netplay`** — short how-to plus a live check of the signalling server
  (`arcade-netplay` on `:8712`). Linked from the Play page.
- Settings: toggle netplay, and a **Netplay name** (defaults to your account
  display name).

### Internal
- SW `ssw-v2.30`, assets `?v=2.30`.

## [2.15.1] — 2026-09-10 — AGENTS.md

### Added
- **`AGENTS.md`** — operational guide for anyone working on the site: the
  version-bump ritual, the two deploy targets, `arcade-server.mjs` (not in git),
  frozen contracts with the Android app, browser-automation testing gotchas,
  data-file shapes, the cover pipeline. `CLAUDE.md` + `README.md` + top-of-file
  comments in `app.js` / `style.css` / `sw.js` / `build.py` point at it.
- No behaviour change (SW `ssw-v2.29` / `?v=2.29` only because the header
  comments in `app.js` / `style.css` moved).

## [2.15.0] — 2026-09-10 — Hover previews, hardware-photo sleeves, varied "Recently added", trending snapshot

### Added
- **Gameplay-clip preview on hover** in the Play lists (`#/play/<system>`) —
  hover a tile and, where an ES-DE snap exists (`gamevideos.json`), a muted
  looping clip fades in over the cover. Self-hosted only (the mirror has no
  clip server); pointer devices only; off in lite mode.
- **Trending on the public mirror.** `build.py` writes `data/trending.json`
  (a snapshot of the live `/play/stats` list, with resolved cover art); the
  home page falls back to it when there's no stats server.
- Proper **social share image** — `assets/img/og.jpg` (1200×630, the neon
  wordmark on the dark ground), wired into `og:image` / `twitter:image`
  (were pointing at the square 512 icon, wrong for `summary_large_image`).
  Generated from the previously-unused `logo-lg.webp`.

### Changed
- **Art-less sleeves now use the console's hardware photo** as a faint
  luminosity-blended background where we have one (`noart-bg.photo`), falling
  back to the ghosted wordmark — more visual variety across systems.
- **"Recently added" is no longer a wall of one console.** A bulk ROM sync
  leaves near-uniform mtimes, so `build.py` now buckets per system, sorts
  cover-art-first within each, picks the ~10 systems with the most art among
  their recent additions, and round-robins ~6 deep. Result: a varied,
  mostly-covered shelf instead of 120 c64 rows (or one game from all 100
  systems).
- **BIOS / machine-variant dumps dropped library-wide**, not just from the
  shelf — `[BIOS] …` filenames (No-Intro convention) are skipped in the main
  scan (≈42 entries across c64/plus4/vic20/…).
- Reduced-motion users now get the staged reveal as an **opacity-only fade**
  (was: no animation at all).

### Internal
- SW `ssw-v2.28`, assets `?v=2.28`.
- `coverArt()` takes `photo`; new `hoverPreview()` / `gameVideoMap()` /
  `HOVER_OK`; `gameTile` takes `{previews}`; `tileGrid` threads it through.
- `build.py`: `game_index` `(sys,rel)->(gid,img,name)` + `write_trending()`.

## [2.14.0] — 2026-09-10 — Home & Play shelves: real covers, generated sleeves, assemble animation

### Changed
- **Every game tile now shows a cover.** Where we have box art it's used;
  where we don't, the tile draws a generated "sleeve" — console-tinted, with
  the system wordmark ghosted behind the title — instead of an identical dark
  box with just text. Kills the "same empty cases" look on Trending /
  Recently added / Continue playing / Play.
- **Covers are hydrated after render.** The home shelves reference games whose
  per-system data isn't loaded, so Trending / Continue playing / Recently
  added / Cloud saves / Stats used to fall back to placeholders even for games
  that *do* have art. `hydrateCovers()` now loads the referenced systems
  (capped, skips the giant home-computer sets) and swaps the real box art in;
  resolved art for "Continue playing" is written back to local storage.
- **Library "assemble" animation.** Tiles slide onto the shelf in sequence
  (staggered, capped; off in lite mode / reduced-motion).
- **"Show more" appends** instead of rebuilding the grid, so already-shown
  tiles don't re-animate.

### Fixed
- **BIOS / machine-variant dumps no longer swamp "Recently added".** ES-DE
  lists e.g. `[BIOS] Commodore 1541` as a c64 "game"; a fresh sync stamped
  them all recent and they filled the shelf. `build.py` now skips them there
  and caps any one system to 30 entries so the shelf stays varied.
- **Rebuilt browse data lands promptly.** `/data/*.json` was cached for an
  hour (`max-age=3600`); a `build.py` rebuild wasn't visible until it expired.
  Now `max-age=300, must-revalidate`, and the service worker revalidates
  `/data/` on every fetch (cheap 304 when unchanged). Box art (`/media/`)
  still caches hard.

### Internal
- SW `ssw-v2.27`, assets `?v=2.27`.
- New `coverArt()` / `hue()` / `hydrateCovers()` / `backfillRecent()` in
  `app.js`; `gameTile` / `favTile` / `refTile` / the inline shelf builders all
  route through `coverArt()`.

## [2.13.0] — 2026-09-09 — Rebrand: ShadowSwords Arcade → RetroVerse

### Changed
- **The site is now "RetroVerse".** New neon joystick logo in the header
  (`logo.webp`), new favicon + PWA/`apple-touch` icons (`icon-192/512/maskable`,
  `favicon.png`) cropped from the RetroVerse mark. `<title>`, meta/OG/Twitter
  tags, the hero kicker, every per-route `document.title`, the manifest
  `name`/`short_name`/`description`, and the SW banner comment all updated.
- PWA manifest `id` is **unchanged** (`shadowswords-arcade`) so existing
  installs keep their identity and just pick up the new name/icons.
- `IN_APP` UA check now also accepts `RetroVerseApp` (the renamed Android
  wrapper), still accepts `ShadowSwordsApp` for already-installed apps.
- Repo name, package/PWA id, cloud-save namespaces, Discord/socials and the
  tailnet URL are untouched.
- SW `ssw-v2.26`, assets `?v=2.26`.

## [2.12.0] — 2026-09-09 — Update prompt + hero overlay fixes

### Fixed
- **"New version → Reload" now works.** The old prompt reloaded before the new
  version took control, so nothing changed. Now: Reload shows "Updating…" +
  a progress bar, waits for the new version to activate, then reloads (5s
  safety fallback). Re-prompts if an update was left pending; checks on
  tab focus + hourly.
- **Shadow over the home preview.** A decorative gradient overlay sat on top
  of the preview area with no `pointer-events: none` — it dimmed the clip and,
  on phones, blocked taps on the Preview / Box-art toggle. It's now
  click-through everywhere and removed entirely on phones; on desktop it's
  just a faint left-edge fade for title legibility.
- Header no longer casts a pink drop-shadow onto the top of the preview.

## [2.11.0] — 2026-09-09 — Home hero reorg

### Changed
- Home hero: **Play now** and **Surprise me** only, sitting right above the
  preview; the mode toggle is smaller and moved **below** the title/actions,
  and flows under the clip on phones.
- **Browse all** moved off the home page — it's now on the **Play** page
  ("Browse all games") next to "Pick a ROM file".

## [2.10.0] — 2026-09-09 — Mobile polish

### Changed
- **Mobile menu** — "Offline & cache" moved out of the drawer into
  Settings (where it belongs); a divider now separates the nav links from
  the account link.
- **Profile card on phones** — the name / handle / buttons were colliding;
  the card now stacks cleanly (avatar + name on top, full-width buttons
  below) and the name field no longer clips.
- **Home hero on phones** — smaller title, 2-line blurb, and much smaller
  Play / Surprise me / Browse all buttons + SHOWCASE toggle, so the game
  preview clip is visible without scrolling.

## [2.9.0] — 2026-09-09 — Home showcase, neon pass, layout fixes

### Added
- **Home showcase** — the hero now rotates through **gameplay preview clips**
  (from the ES-DE video snaps, streamed and remuxed faststart on the fly by the
  self-hosted server) with the game name + a Play/View button. A **SHOWCASE
  slider** flips it to a **box-art gallery** — an era-ordered filmstrip of
  covers from Atari 2600 through the modern systems, each linking straight to
  the game. Falls back to art-only on the public mirror (no video server).

### Changed
- **Neon-retro colour pass** — deeper blacks, more saturated cyan/magenta,
  stronger glow on interactive elements, a subtle CRT vignette + phosphor tint.
- Opaque panel background token — fixes panels bleeding through on scroll.

### Fixed
- **Music page overlap on phones** — the album column was a sticky overlay that
  the track list scrolled *underneath*; it now scrolls with the page.
- **Contact page** — long social URLs overflowed their cards and collided with
  neighbours; they truncate now, and the grid reflows 3→2→1 columns.

## [2.8.0] — 2026-09-09 — Visual controller setup

### Added
- **Controller setup panel** — a new 🎮 button in the player bar opens a
  redesigned control screen that replaces EmulatorJS's plain list:
  - A **live controller diagram** that lights each button as you press it,
    from the Gamepad API or a held keyboard key — so you can see exactly which
    input you're about to map.
  - **Click any button** (on the diagram or in the list) then press a key *or* a
    gamepad button to rebind it; Esc cancels.
  - Per-console layouts — a SNES pad shows A/B/X/Y + shoulders, an NES pad shows
    just A/B, PlayStation shows ✕○□△, etc. P1–P4 tabs. "Reset to defaults".
  - Bindings save per game (EmulatorJS's own storage) and apply immediately;
    the game pauses while the panel is open.

## [2.7.0] — 2026-09-08 — Metadata, save slots, public profiles, admin

### Added
- **Game metadata for ~35 more systems** — genre, year, player count, developer,
  publisher and franchise pulled from the libretro database for the cartridge
  consoles ES-DE never scraped (NES, SNES, Genesis, Game Boy, PC Engine, Atari,
  WonderSwan, Neo Geo Pocket, ColecoVision, MSX and more). Filters, sorting,
  collections and "2+ players" now work across far more of the library.
  (Home-computer and disc collections still have no free metadata source.)
- **Named save slots** — the ☁ Save button has a "＋" for a named slot ("before
  boss", "co-op run"), and ☁ Load opens a slot picker with delete. Auto-save and
  auto-resume still use the "auto" slot.
- **Public profiles** — turn on "Public profile" in settings and your avatar,
  name and most-played games are visible at `/#/u/<name>`.
- **Admin panel** (`#/admin`, owner only) — review and clear the game-request
  and broken-report queues, open/close registration, and post a **site-wide
  banner** (info / warn / hype).
- **"Playing right now"** on the Stats page — who's in a game (signed-in users).
- **Accent colour** picker in settings — cyan / pink / green / orange / purple /
  gold.
- A proper "page not found" screen for bad links.
- More box art — MAME, DOS, FBNeo, and a looser name-match added a few thousand.

### Changed
- Cloud saves are stored per-game-per-slot; existing saves migrated to "auto".
- Game requests are now stored (and shown in the admin panel), not just relayed
  to Discord.
- The server prunes its emulator / thumbnail / album-art disk caches hourly.
- **RetroAchievements** was investigated and dropped — the stable EmulatorJS
  build has no support for it, and moving to the nightly channel would break the
  offline-play caching. Revisit if EmulatorJS backports it.

## [2.6.0] — 2026-09-08 — Accounts & profile settings

### Added
- **Accounts** — create a username + password, and your **cloud save-states,
  favorites and settings are tied to your account** and follow you to every
  device. Sign in from the account chip in the header or `#/login`.
  - Cloud saves are now stored per-account (`states/<user>/…`). Pre-account
    saves still work — they live in a shared pool everyone can read, and any
    old save you had still resumes until you make a fresh one.
  - Registration is open to anyone on the tailnet; set
    `"registration": "closed"` in the server config to lock it to existing
    accounts.
- **Profile & settings page** (`#/profile`) — avatar (emoji), display name,
  change password, sign out, plus:
  - **Emulator video filter** — pixel-perfect / smooth / CRT-scanlines
  - **Prefer game region** — USA / Europe / Japan (used by "Surprise me")
  - **Auto-resume cloud saves** — load your last save when you open a game
  - **Shuffle albums by default**
  - **Lite mode** (moved here from the footer)
  - **"People playing now" popups** on/off
  - **Confirm before overwriting a cloud save**
  - Settings sync to your account; when signed out they're per-device.
- Account chip in the header showing your avatar + name.

### Security
- Passwords hashed with scrypt; sessions are signed HMAC tokens (45-day),
  stored only in your browser. Auth endpoints are rate-limited.

## [2.5.0] — 2026-09-08 — Music player rework

### Added
- **Proper play queue.** "Play" or "Shuffle" an album builds a real queue you
  can see ("Up next"), reorder into, and jump around. Shuffle keeps the current
  track and reshuffles the rest; turning it off restores album order.
- **Shuffle album** button on every album (next to Play), plus **Shuffle
  everything** across the whole library.
- **Repeat** — off / repeat album / repeat one track, toggled from the player.
- **Seekable progress bar** with elapsed / total time in the mini-player.
- **Artist / album split** — album folders like "AC-DC - Discography…" now show
  the artist separately, in the list, the header, and (importantly) in the
  `mediaSession` metadata — so a **car's Bluetooth display and steering-wheel
  next/previous buttons** show the right artist and work. Also wired
  `seekforward` / `seekbackward` / `setPositionState` for car head-units.
- **Filter box** for the album list.
- Now-playing album is marked in the list.

### Changed
- The music section is reorganised: searchable album column, album header with
  artwork + artist + Play/Shuffle, queue, then track list.

### Added
- **Trending shelf** on the home page — the games people actually played this week.
- **Movies: "Continue watching" + "Just added"** rows at the top of the Movies
  page (Jellyfin resume state + newest-first).
- **Album art** — the music section now shows real cover art (folder image or
  embedded ID3/FLAC), in the album list, the album header, and the mini-player.
- **Lock-screen / notification music controls** — the mini-player drives the
  `mediaSession` API (metadata, artwork, play/pause/prev/next/seek), so the
  installed app and OS media keys control playback and it survives backgrounding.
- **"Save all for offline"** on cartridge consoles (NES, GB/GBC/GBA, Genesis,
  SMS, PCE, Atari, WonderSwan…) — bulk-downloads the whole system into the
  browser ROM cache so it plays with no server. Capped, cancellable.
- **Report a problem** — a ⚑ button in the player logs broken games to the
  server (and pings Discord for the first few reports).
- **Stats page** (`#/stats`) — most played and reported-problem games across
  everyone.
- **Unified search** — the results page now also shows matching movies.
- **Server-unreachable banner** — clear "browse-only mode" notice when off the
  tailnet, instead of features failing silently.
- **Export / import** your favorites, recently-played and playtime as JSON
  (Profile page).
- **Rate limiting** on all write endpoints, and an **optional access token**
  (`writeToken` in the server config + a field on the Offline page) that gates
  save-states, requests and reports — set it before exposing the instance
  publicly with Funnel.

### Fixed
- Service worker never caches the dynamic API paths (added `/music/art`).

## [2.3.0] — 2026-09-08 — In-site movie browser

### Added
- **Movies is now a real in-site browser** — a poster wall of the whole Jellyfin
  library (2,500+ films) with search, genre filter, and sort (A–Z / newest /
  recently added / shuffle / top rated). Click a poster for a detail card
  (backdrop, runtime, rating, synopsis) and "Play in Jellyfin". Falls back to
  the plain link-out when the Jellyfin key isn't set or you're off the tailnet.
- **Request-a-game form is live** — posts straight to the Discord.

### Fixed
- Service worker no longer caches any of the dynamic API paths
  (`/jellyfin`, `/emulatorjs`, `/thumb`, `/play`, `/twitch`, `/discord`,
  `/search`, `/request`) — a stale "not configured" response could stick.

## [2.2.0] — 2026-09-08 — Box art everywhere, collections, discovery, streamer bits

### Added
- **Box art for ~34,000 games** (was ~4,000). `build.py` now hot-links
  box art from the [libretro-thumbnails](https://github.com/libretro-thumbnails)
  repos by name-match when ES-DE has nothing scraped — no extra storage, 44% of
  the whole library now has art (ZX Spectrum, X68000, TIC-80, Amiga, Vic-20,
  Atari 8-bit and dozens more went from nothing to near-complete).
- **Collections** (`#/collections`) — auto-built by decade and genre, plus a
  "Multiplayer" set and hand-curated lists (Couch co-op, Pick-up-and-play,
  Halloween night, Weekend RPGs). Cover mosaics, three rotate onto the home page.
- **Franchises** (`#/franchises`) — Mario, Zelda, Sonic, Final Fantasy, Mega Man
  and ~35 more, grouped across every system, ordered by year.
- **Recently added** shelf on the home page (newest ROM files by mtime).
- **Filters** on every console page — era, genre, "box art only", "2+ players",
  plus the existing sort. Filename year/region parsing fills the gaps where
  there's no gamelist.
- **Search autocomplete** — a live dropdown under the search box; ↑/↓/Enter to
  pick. Self-host uses a server-side search endpoint instead of the 6 MB index.
- **Persistent music mini-player** — a bottom bar that keeps playing as you
  browse, with prev/next, shuffle, "shuffle all", a neon spectrum visualizer on
  the Music page, and OS media-key support.
- **Self-hosted EmulatorJS** — the self-host now proxies and caches
  `cdn.emulatorjs.org` at `/emulatorjs/`, so Play works with no CDN dependency
  and can run offline once cached.
- **Cloud auto-save** — the emulator state is pushed to the server every 3
  minutes and on exit, on top of the manual ☁ Save. `#/resume/…` still
  auto-loads it.
- **Screenshot & cheats** buttons enabled in the emulator menu;
  RetroAchievements login enabled where the build supports it.
- **Twitch "🔴 LIVE" badge** in the header when
  [twitch.tv/shadowswords](https://twitch.tv/shadowswords) is streaming (via
  decapi.me, no API key).
- **Request-a-game form** on the Contact page → posts to a Discord webhook
  (set `discordWebhook` in `~/.config/ssw-arcade/config.json`).
- **Live Discord counts** on the Contact page (members / online now).
- **"Playing now" counter** — a heads-up when other people are in a game.
- **Profile page** (`#/profile`) — browser playtime, games launched, favorites,
  systems touched, cache size.
- **Keyboard shortcuts** (`/`, `g h/p/m/v/f`, `r`, `l`, `?`) with a help overlay.
- **Lite mode** — drops the scanlines, glows and animations for low-end devices;
  respects `prefers-reduced-motion`. Toggle in the footer or with `l`.
- **PWA update prompt** — "New version available — reload" when the service
  worker finds an update.
- Per-route page titles; Open Graph / Twitter card meta for shared links.
- In-app link handling: the native wrapper's `ShadowSwordsApp` UA drops the
  "opens in a new tab" affordance.

### Server (`arcade-server`)
- New endpoints: `/emulatorjs/*` (caching CDN proxy), `/search`, `/play/ping`
  + `/play/stats`, `/twitch/status`, `/discord/info`, `/request` (Discord
  webhook), `/jellyfin/*` (proxy, config-gated). Config file:
  `~/.config/ssw-arcade/config.json`.

## [2.1.0] — 2026-09-08 — Cache, favorites, cloud saves, PWA, netplay

### Added
- **Browser ROM cache** — a downloaded ROM is kept in IndexedDB (1.5 GB budget,
  oldest evicted first), so the second launch of a game is instant and works
  offline. Shows a real download-progress bar while fetching, and "Loaded from
  cache" on a hit. New **Offline & cache** page (`#/cache`) shows usage and has a
  Clear button.
- **Favorites** — a ♥ on every game tile (localStorage). New **Favorites** page
  (`#/favorites`) and a home-page shelf.
- **Continue playing** — the home page now has a shelf of the last 24 games you
  launched; each resumes straight into the emulator.
- **Cloud save-states** — an **☁ Save** / **☁ Load** pair in the player bar
  pushes/pulls the emulator state to the home server
  (`~/.local/share/ssw-arcade/states/`). New **Cloud saves** page (`#/saves`)
  lists every server save with a one-click **Resume**; opening a game from there
  auto-loads its state. Play on your phone, finish on the PC.
- **Netplay** — EmulatorJS netplay is wired to a self-hosted signalling server
  (`arcade-netplay`, `express`+`socket.io`, tailnet `:8712`). The netplay button
  appears in the emulator menu; disable with `localStorage['ssw:netplay']='off'`.
- **Installable PWA** — `manifest.json` + service worker + app icons. "Install" /
  "Add to Home Screen" gives a full-screen app; the shell and browse data work
  offline. Home-screen shortcuts for Play / Favorites / Cloud saves / Surprise me.
- **Controller navigation for the menus** — a connected gamepad now drives focus
  around the site itself (D-pad / left-stick to move, A to select, B to go back),
  not just in-game.
- **Random game** — "🎲 Surprise me" on the home hero (any playable system) and
  "🎲 Random game" on each console's Play page.
- `DOMAIN.md` (how to point a real domain at the site) and `ARCADE.md` (how to
  get arcade romsets to actually load).

### Changed
- ROM downloads for catalog games now go through the cache layer with a progress
  bar instead of EmulatorJS's opaque loader.
- `arcade-server` gained `PUT/GET/DELETE /states/<sys>/<rom>` and
  `/states/list`; the systemd unit now grants write access to just
  `~/.local/share/ssw-arcade`.
- Nav gained **Favorites** and **Saves**; the mobile drawer also has
  **Offline & cache**.

## [2.0.0] — 2026-09-08 — Neon retro + Music / Videos / Contact

### Added
- **Neon-retro redesign** — dark UI with a scan-line CRT overlay, animated grid
  background, cyan/pink neon accents and glows throughout.
- **ShadowSwords neon logo** in the header (replaces the text wordmark).
- **Music** section (`#/music`) — browses albums from the home Music drive,
  streams tracks in-browser (FLAC/MP3/M4A/OGG…), sequential auto-play, sticky
  now-playing bar. Served by `arcade-server` at `/music/`.
- **Videos** section (`#/videos`) — the latest 15 uploads from the
  [@shadowswordsttv](https://www.youtube.com/@shadowswordsttv) YouTube channel,
  embedded. Refreshed from the channel RSS on every build (`data/videos.json`).
- **Contact** section (`#/contact`) — Facebook, Instagram, YouTube, TikTok, X,
  Rumble, and a Discord call-to-action.
- **Console hardware photos** — ~80 systems now show a photo of the actual
  console (Wikipedia), with the neon wordmark logo as the fallback.
- **BIOS support** for disc / BIOS-locked cores — FDS, Sega CD, PC-Engine CD,
  TurboGrafx-CD, 3DO, Atari 5200, Atari 7800, ColecoVision, PC-FX, Neo Geo,
  Satellaview (BS-X), PSX. Served from the RetroBat BIOS pack via `/roms/bios/`
  and passed to EmulatorJS as `EJS_biosUrl`.
- **More box art** — the build now also pulls art from
  `~/ES-DE/downloaded_media/` (N64, PSX freshly scraped) and ROM-adjacent
  `media/boxes` folders on the game drives.
- Mobile nav drawer (☰) for the new sections.

### Fixed
- **PC Engine CD / Sega CD "Network Error"** — the ROM server rejected the
  hand-curated symlink-farm systems (`pcecd`, `segacd`, …) as a path escape.
  It now resolves the *system* directory only and follows game symlinks.
- Stale-CSS caching (`no-store` on HTML/JS/CSS from the self-host server).
- `el()` helper crashed on `dataset` — needed by the music track list.

### Changed
- **Playable systems: ~44.** `sufami` (Sufami Turbo) removed — it needs a base
  cartridge subsystem load EmulatorJS can't do.
- Arcade systems (CPS1/CPS2/MAME/Neo Geo) now show a "romset version" heads-up —
  EmulatorJS's FBNeo/MAME build needs romsets matching *its* version, which is
  usually not what a modern collection ships. Not fixable server-side.
- Amiga flagged as experimental (PUAE rarely boots ADF/WHDLoad in-browser).

### Known limits
- **No browser core exists** for PS2/PS3/PS4/PS5/Vita, PSP, GameCube/Wii/Wii U,
  Switch/3DS, Xbox/360, Dreamcast/NAOMI/Model 2-3, Atari 800, X68000, DOS —
  these stay browse-only.

## [1.1.0] — 2026-09-07 — Full library + self-hosting

### Added
- `build.py` now enumerates **every** system under `~/Games/roms` (~108
  consoles / ~77,000 games), not just the 38 that were scraped into gamelists.
- Console logos for every system (cathode ES-DE theme), rendered white.
- **Self-hosted** at `https://shadow-1.tail51f9d6.ts.net/` via `arcade-server.mjs`
  + `tailscale serve` — the site and the ROM files are one origin (no CORS).
- **Play** section — NES, SNES, GB/GBC/GBA, N64, DS, Genesis/32X, Master System,
  Game Gear, PC Engine, Atari 2600/7800, Lynx, Jaguar, WonderSwan, Neo Geo
  Pocket, Virtual Boy, ColecoVision, C64/VIC-20, PSX and more via EmulatorJS.
  ROMs stream from the home server or load-your-own via file picker.
- **Movies** link to the Jellyfin library (Tailscale, port 8443).
- GitHub Pages moved to a `gh-pages` branch (built by `./deploy.sh`); generated
  `docs/data` + `docs/media` are gitignored.

### Changed
- Redesigned to a webRcade-style 10-foot UI (later superseded by the neon look).

## [1.0.0] — 2026-09-07 — First release

- Static webRcade-style gallery of the ES-DE library on GitHub Pages.
- `build.py` reads gamelists + scraped art, emits a hash-routed vanilla-JS SPA.
- ~4,350 games across 38 systems.
