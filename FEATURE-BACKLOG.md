# RetroVerse roadmap

Updated 2026-12-12. Covers the site, its streaming server and the companion
Android app. This is the proposed implementation order; milestones are scoped
by outcomes rather than promised release dates. Work can be split into the
small first slices below instead of starting several large features at once.

## Current baseline

- Site 3.43 (`07443ed`) shipped catalog cleanup, launch feedback, verified
  process-stop feedback, launch-ID-scoped browser quits and controller testing.
- Self-hosted 3.44 changes PS3 launch to prepare in the console page, then
  open a current-session redirect by user gesture. Kingdom Hearts HD 1.5 ReMIX
  reached its system-data prompt; job-scoped Quit confirmed RPCS3 stopped.
  Repetition on the owner's physical phone remains an acceptance check.
- Self-hosted 3.45 adds a Big Screen preview: separate ES-DE profile/display,
  eight classic systems, on-screen pad, Library return and confirmed Exit.
  Desktop/phone-size browser checks passed; physical hardware and audio/save
  checks remain. Android 1.6.19 includes the :8736 mapping. A physical
  phone check is still open.
- Favorites, saves, curated collections, franchises, Surprise me, party chat,
  invites, Watch and Player 2 links already exist. New work below extends them.
- Achievement listings and existing RetroAchievements progress are implemented;
  the current browser emulator cannot submit new unlocks.
- **Double-check 2026-12-18 (3.154):** the listing had silently broken (RA's
  hash lookup now refuses unregistered clients, and whole-file MD5s missed
  headered/zipped/byte-swapped ROMs). Fixed: RA-style hashing on the server
  + per-console hash lists from the web API. New **My achievements** page
  (`#/achievements`). Still open: a check with a real account (owner's own
  key on the phone), and in-game unlocks (see RV-04 below).
- The app has native party-call handoff code. Reliability needs testing across
  lifecycle transitions; this is no longer a request to build handoff from zero.
- Controller detection is local to the browser. Physical-controller input,
  emulator mappings, real-phone behaviour and save integrity need verification.

## Phase 1 — multiplayer you can trust (owner's priority, 2026-12-15)

**Done on this PC (3.116):** `tools/netplay-e2e.mjs` passes exit, host reload,
link drops, 4 seats (+ full room, rejoin, per-seat input) and a 3-way voice
party. Eight bugs fixed — see CHANGELOG 3.116.

**Still open, needs the owner:**
- Run `sudo bash tools/setup-turn.sh` once so the server hands out the TURN
  relay (it has only ever served STUN). Then check `/np/ice` lists `turn:`.
- Phone ↔ PC: browser netplay on the phone (Wi-Fi and mobile data), a party
  call with the phone's mic/speaker, and the Android app backgrounding during
  a game and a call. Owner can plug the phone into this PC for an adb session.
- Shared streamed consoles (RV-06): secure containers done; seat model
  (host = P1, friends get P2-P4, host can take back) phone-verified at 3.128.

## Done — RV-01: reliable game sessions (closed 2026-12-16)

**Phone test (2026-12-16): marked complete by the owner** (phone seat P2 in
the app; the phone controller cycle is not required). **Closed by the owner
2026-12-16** with one known issue: Mario Kart 8 Deluxe crashed at boot under
Citron after its first run (save, Mii database and shader cache ruled out;
its v0.8.0 update not). Switch streaming moved from Citron to Lichii the same day,
which also runs Switch 2; MK8D boots, relaunches and
takes controller input on Lichii. Save read-back
is now confirmed on GameCube (Melee) and 3DS (Super Mario 3D Land shows its
saved file on relaunch); Switch saves are written and kept.

**Outcome:** Play opens the selected game; leaving it has a clear, safe result.
**Area:** site, server, Android validation.

- Verify the revised PS3 launch flow on the owner's physical phone without
  running automated start/stop tests at the same time.
- Verify popup navigation, audio startup, cancellation, old-tab closure and
  newer-session takeover. Preserve the original failure reason in the UI.
- Test a physical controller on phone and desktop, including Player 2 and
  disconnect/reconnect. Show setup guidance for unmapped devices.
- Keep a small tested-game record per console: game, emulator build, device,
  boot/gameplay/input/audio/quit/save results and date. Distinguish these checks.

**First slice:** reproduce one PS3 launch from the owner's device, capture its
launch-ID timeline, and fix or precisely isolate the first failing step.
**Desktop follow-up (2026-12-12):** LittleBigPlanet boots through the managed
`--no-gui --fullscreen` RPCS3 path; the SDL profile loads. Streamed A/Cross
jump and Menu pause/resume were observed. Exit stopped the process. Analog
movement via desktop mouse adapter and physical-phone/controller behavior
remain open; save/load was not exercised.
The dated `stream-checks.json` entry now records this as basic gameplay and
streamed touch input only; physical controller, audio and saves remain
unchecked.
**Repeat desktop test (2026-12-13):** a fresh managed job's `/stream/open`
link displayed the game. LittleBigPlanet's tutorial rendered; streamed
A/Cross advanced from the opening video and D-pad left visibly moved Sackboy.
RetroVerse Exit returned to the library and `/stream/status?sys=ps3` confirmed
that exact job stopped. The prior job-status/ended-tab mismatch was stale: the
job subsequently stopped, while this fresh job streamed normally. Physical
controller, analog-stick, audio listening, phone behavior and save/reload are
still unverified.
**Save retention check (2026-12-13):** after recording an offline SHA-256
snapshot of LittleBigPlanet's four existing RPCS3 savedata files, two more
managed launch/quit sessions left all names, sizes and hashes unchanged. The
latest stream rendered the opening cinematic and RetroVerse Exit returned to
the PS3 library with the status endpoint stopped. This confirms the existing
files were preserved, but no in-game save was created or loaded; RV-01/RV-05
save/reload acceptance remains open.
**Big Screen save check (2026-12-13):** The Legend of Zelda: A Link to the
Past (SNES/Snes9x) created a native Player 1 profile (three hearts). After
returning to ES-DE, exiting the complete Big Screen session, and starting a
fresh session, launching the same game and selecting Player 1 loaded the saved
profile and entered its opening sequence. This verifies native SRAM profile
retention across a full session restart. The virtual Select control did not
open the game's Save and Quit menu, so manual save-command behavior and
mid-game progress restoration remain unverified. Other emulator families
still need their own save/load checks.
**Big Screen write check (2026-12-13):** the same SRAM file was copied, inside
the game's Copy Player menu, from Player 1 onto the empty Player 3 slot.
Player 1 and Player 2 were unchanged. After the RetroArch process stopped,
a new launch of the same ROM showed Player 3 with the same three hearts.
This was a direct RetroArch launch in the Big Screen profile, not RetroVerse
Exit, and it is not a mid-game Save and Quit. PS3 save/load and the other
emulator families remain open.
**Browser save interval check (2026-12-14):** Super Mario Bros. (JU) on NES
started in a headless browser. The core's own save interval was 30 seconds.
Two seconds later no save file was in IndexedDB. The missing request was
only the cloud auto save-state.
**Leave notice (2026-12-14):** Exit sends the leave notice after it stops
the netplay poll. A later signal does not mark the host as back. Exit
does not mark the emulator stopped, so the emulator can still write its
save on the way out.
**Failed boot (2026-12-13):** a browser game that cannot start leaves the
playing screen and shows the reason: a missing file, or a console with no
browser emulator. Exit is not involved, and no save is written.
**Netplay seat (2026-12-13):** Player 2's connection can no longer move
Player 1 by labelling the press as Player 1. The host applies that
connection as Player 2. Two browsers on this PC confirmed a press marked
as Player 1 was applied as Player 2, and a repeat of that press was
dropped. No game was played.
**Netplay host drop (2026-12-13):** two browsers on this PC linked as Player
1 and Player 2 in about two seconds over a direct connection. Closing the
guest's connection reconnected in about three seconds. Closing the host's
did not: the guest's reconnect answered the host's old offer, the host
applied it to the new offer, and the data channel stayed closed. The host
now sends one numbered offer, the guest skips an offer it already answered,
and the host skips an answer for an older offer. The same two-browser check
then reconnected in about three seconds after a host-side drop. This is not
the phone-to-PC test, and no game was played.
**Idle cutoff (2026-12-13):** a launched game with no stream viewer was
stopped about a minute later, including while the launch dialog was still
waiting. A status check for the current job now keeps that wait alive. An
older job’s check does not. No game was launched for this check. The running
server was updated and restarted while every emulator slot was stopped.
**Stale quit (2026-12-13):** the server already refuses to stop a newer
game. The old dialog now says the session was replaced and does not offer
another quit. No game was launched for this check.
**Launch wait (2026-12-13):** the progress dialog used to quit the emulator
after two minutes even when the game was still starting or already running.
It now waits up to ten minutes for startup and does not stop a running
session because the dialog stayed open. No game was launched for this check.
**Play-link fix (2026-12-13):** a Play link for a streamed game now opens that
game’s stream page. It had entered the browser player, found no core, and
shown “Couldn't load that ROM.” Browser games still open in the browser.
No game was launched for this check.
**Session feedback fix (2026-12-13):** `/stream/open?job=…` now distinguishes
preparing, stopped, replaced and unavailable jobs instead of presenting one
generic ended-session message. Focused server tests passed. Synced the tracked
server/support modules to the live host and restarted arcade-server after
confirming all ten emulator slots were stopped; `/health` returned OK.
**Session cycle on every console (2026-12-15):** `tools/stream-cycle-e2e.mjs`
ran launch → picture → streamed gamepad input → Exit → relaunch → stale Exit
refused → Exit in a desktop browser. Passed with the screen confirmed: PS2
(Tekken 5), GameCube (Melee, save kept across relaunch), Wii (Mario Kart),
Xbox (Halo), Xbox 360 (Halo 3), Switch (Mario Kart 8 Deluxe), Dreamcast
(Crazy Taxi), Naomi (Capcom vs SNK 2), Atomiswave (Metal Slug 6) and Wii U
(Mario Kart 8, New Super Mario Bros. U, after fixing Cemu's audio setting). Fixed on
the way: Naomi mount/BIOS/GD-ROM path, Flycast BIOS folder, GameCube/Wii/Wii U
gamepad mappings, one-missed-probe launch failure, 3DS moved from Panda3DS to
Azahar (Super Mario 3D Land: controller, sound, Vulkan), seven truncated Wii
files hidden. **Saves (2026-12-16):** saves are written and kept across Exit
and relaunch on GameCube (Melee, confirmed by the game), 3DS (Super Mario 3D
Land) and Switch (Celeste); only Melee showed the game reading it back. Open:
Mario Kart 8 Deluxe crashes at boot after its first run.
The PS3 desktop flow is covered by the earlier LittleBigPlanet record.
Phone test: marked complete by the owner 2026-12-16. Save read-back seen on
GameCube and 3DS (2026-12-16). Closed 2026-12-16; MK8D boot crash recorded
as a known per-game issue.
**Done when:** repeated launch → game screen → input → quit → relaunch works on
phone and desktop; stale quits leave newer games alone; a save survives relaunch.
A process-start check alone cannot satisfy this milestone.

## Next major feature — RV-02: Big Screen through ES-DE

**Outcome:** a Big Screen button in Play opens the PC's ES-DE library as a
streamed, controller-friendly launcher. Phone support is a core requirement.
**Area:** streaming session, ES-DE integration, site and Android navigation.

**Preview implemented (3.45):** `/#/stream/bigscreen` starts isolated ES-DE;
3 Ninjas Kick Back (SNES) booted, accepted on-screen Start, returned through
Library, and the full session exited. D-pad/A/B/Start navigated ES-DE through
the same virtual pad. Portrait/landscape layouts were browser-size checks,
not a physical phone test. See `server/selkies-esde/README.md` for setup/data.

- Prototype an isolated streamed session using the existing library and art.
  Keep the owner's working desktop and existing ES-DE configuration intact.
- Select and launch a game in ES-DE; exit the game back to the launcher.
- Provide phone-friendly entry, readable menus, portrait/landscape handling,
  touch navigation and a persistent way to leave or return to the launcher.
- Support Bluetooth/USB controllers, with a clear fallback for touch input.
  Launcher navigation and in-game controls both need a defined input path.
- Decide who controls the shared session, how another person joins, and what
  happens when the owner disconnects. Reuse the existing tailnet authentication.
- Add the new session to Android stream navigation and quit handling if it
  needs a new route or port.

**2026-12-16: shelf widened from 8 to 20 systems.** Added N64, PlayStation,
PSP, DS, PC Engine, PC Engine CD, SuperGrafx, 32X, Sega CD, Famicom Disk
System, SG-1000 and Neo Geo after one game each booted headlessly (RetroArch
under Xvfb with the real BIOS folder). Through the stream: Nintendo 64 (007:
The World Is Not Enough) and PSP (300: March to Glory) launched from ES-DE
with the virtual pad and ran. Fixed: ES-DE matches extensions
case-sensitively (uppercase `.ISO` PSP games were missing), and RetroArch now
uses the packaged X360 autoconfig instead of its fallback. Left out: CPS1/CPS2
(clone romsets without their parents; FBNeo and MAME both refuse them),
Mega Drive JP (mostly MD+ arranged-soundtrack packs), TurboGrafx-CD (same
games as PC Engine CD). App 1.6.19 already carries the :8736 port mapping.

**Next slice:** physical-phone touch, Bluetooth/USB controller, audio listening
and save/reload checks (owner's phone).
**Dependencies:** reliable session ownership and quit handling from RV-01. The
prototype can use a known-good console while the PS3-specific issue is isolated.
**Done when:** the complete launcher → game → launcher → leave flow works on a
real phone with touch and a controller, as well as on desktop, with audio and
session cleanup checked. No public desktop exposure.

## Requested next after RV-02 — RV-12: arcade games in multiplayer

**Asked by the owner 2026-12-16:** arcade games should work multiplayer.
To settle first: which arcade path (browser-played MAME/FBNeo sets through
EmulatorJS netplay and party rooms, and/or the streamed Naomi, Naomi 2 and
Atomiswave seats in `selkies-flycast`). Known blocker: the CPS1/CPS2 folders
hold clone romsets whose parent sets are missing (MAME and FBNeo both refuse
`sf2hf`, `nemoj`, `dstlk`, `megamn2d`), so those need complete sets first.
**Done when:** 2–4 players (remote, each with their own controller) can join
the same arcade game, each controls their own player, coins/Start work per
player, and leaving or rejoining doesn't break the session.

**Status 2026-12-16 (3.134): both paths work.** Owner chose both.
- Browser (EmulatorJS netplay): Neo Geo, CPS1 (FBNeo) and CPS2
  (fbalpha2012_cps2) pass `tools/netplay-e2e.mjs four`; Metal Slug and D&D
  Tower of Doom showed per-player coins/Start in game. See CHANGELOG 3.134.
- Streamed (selkies-flycast): Power Stone 2 seats 2/3 each join as their own
  player via Start; Back is Coin and no longer opens Flycast's menu (Exit was
  reachable by guests). Crazy Taxi (Dreamcast) Start reaches Mode Selection.
  Not yet seen: coin on a non-free-play Naomi/Atomiswave game, a 4-player
  Atomiswave title, the d-pad mapping in game.
- **Correction (same day):** the MAME folder is NOT a 0.37-era set. A
  file-by-file audit (`ARCADE-ROMSET-AUDIT.md`, `tools/arcade-audit.py`)
  shows 1,781 of 2,309 MAME games complete for a browser emulator (1,624 on
  mame2003_plus, 102 more on mame2003, 55 on FBNeo); Mortal Kombat, The
  Simpsons, Asteroids, Donkey Kong Jr. boot today. The ones tried before
  (dkong, pacman, 1942) are among the 528 incomplete or unknown sets.
  CPS1 110/136, CPS2 218/240, Neo Geo 113/113. Per-game emulator choice is
  RV-16.

## Requested 2026-12-16 — RV-13: a cleaner, modern header and menu

**Asked by the owner:** redesign the top bar and the hamburger menu with
better organisation, higher visual quality and some animation; a really
modern look. Remove **Videos** (it only links to the owner's YouTube) and
**Lounge** (it repeats other sections). Put **Big Screen** in Play. Rename
and regroup freely so everything is easy to find.
**Proposed grouping (to confirm with the owner):**
- Top bar: Home · Play · Watch · Library, plus search and the account chip.
- **Play:** Consoles, Big Screen, Arcade, PC games (RV-17), Surprise me,
  Netplay / Play together.
- **Watch & listen:** Movies, Live TV, Music.
- **Yours:** Favorites, Continue playing / Cloud saves, Account, Contact.
**Constraints:** `#/play`, `#/play/random`, `#/movies`, `#/netplay` are used
by the app's shortcuts and must keep working. `#/videos` and `#/lounge`
should redirect (old links, bookmarks) instead of 404ing. Update the
"Top nav labels" line in AGENTS.md §5: the app does not read the labels
(checked 2026-12-16, only the four hashes above). Header ids the app's
account chip/back button logic uses stay (`#menu-btn`, `#back-btn`,
`#bar-nav`, `#acct-chip`). Respect reduced-motion for the animations.
**Done when:** the drawer opens with a smooth animation, groups read at a
glance on a phone and desktop, no dead entries, Videos/Lounge are gone and
their hashes redirect, Big Screen is one tap from Play.
**Status 2026-12-16 (3.136): done.** Header, side menu, Watch & listen, `#/chat`, redirects. Not yet checked on the real phone app.

## Requested 2026-12-16 — RV-14: an organised Music section

**Asked by the owner:** Music looks messy and names are hard to read.
**Found (music/index.json, 32 "albums", 8,412 tracks):** folder names carry
download tags ("Backstreet Boys - Discography 1995-2025 FLAC (Jamal The
Moro…", "Dire Straits - Discography [FLAC Songs] [PMEDIA] ⭐️", "Nirvana -
Discography 1989-2009 Mp3 320 kbps"); a whole discography is one album of
100–1,668 tracks; track titles keep "2-10." prefixes or "Artist –" repeats,
and some lose their first letters ("re they have no reflections").
**Plan:** read tags (artist/album/track number/year, cover art) from the
files on the server instead of folder names; group Artist → Album (year) →
tracks; strip release-group and format tags; artist and album art; A–Z
artist index and search; keep playlists like Classic Rock Hits/Club Hits as
"Mixes".
**Done when:** every artist shows real albums in order with clean titles and
art, and no tag junk shows anywhere.
**Status 2026-12-16 (3.137): done.** Tag-based index + new Music page. Left:
Bob Marley has no cover art in its folders; the Halo/MGS folders hold a
.rar instead of audio (extract them to show up).

## Requested 2026-12-16 — RV-15: every console looks great

**Asked by the owner:** many consoles in the Consoles section have the wrong
picture; make all images look great and redesign freely. Builds on RV-11.
**Plan:** go through every tile on a phone and desktop, list wrong or weak
pictures (wrong hardware, collages, low resolution, odd crops), replace them
with one clean hardware photo or consistent artwork per console, and polish
the grid (hover/press animation, consistent lighting, names). Owner reviews
a contact sheet before it ships.
**Status 2026-12-16 (3.138): done** (see CHANGELOG). Shipped without the
owner's contact-sheet review, to be checked on the phone; tile images are on
disk only, so any single picture can be swapped back quickly. Left: CPS2,
NAOMI 2, SuFami Turbo, Aleck64 have no usable free photo yet.

## Requested 2026-12-16 — RV-16: arcade games with real names and the right emulator

**Asked by the owner:** CPS2, Neo Geo and other arcade games have odd names
(zip names like `1944j`, `19xxb`, `mslug`); rename them correctly.
**Have:** `tools/arcade-audit.py` reads each emulator's official list (DAT),
which carries the proper title, year and maker for every set, and which
emulator has every file for each zip (`ARCADE-ROMSET-AUDIT.md`).
**Plan:** build.py takes title/year/maker from the DAT ("1944: The Loop
Master (Japan 000620)"), groups clones under their parent ("Street Fighter
II" with regions/revisions as versions), records the best emulator per game
(mame2003_plus / mame2003 / FBNeo / fbalpha2012_cps2) and the site uses it;
incomplete sets are hidden or marked until replaced.
**Done when:** arcade lists read like real game names, one entry per game
with versions inside, and every listed game boots.
**Status 2026-12-16 (3.135): implemented.** `tools/arcade-meta.py` +
build.py + game-page "Other versions". Remaining: the 693 sets to replace
(`ARCADE-ROMSET-AUDIT.md`, owner's downloads via
`tools/arcade-incoming-prompt.md`); MAME tiles have no box art yet.

## Requested 2026-12-16 — RV-17: PC games through streaming

**Asked by the owner:** many PC games playable in RetroVerse via streaming;
find the PC games installed on this machine.
**Installed (2026-12-16 scan):** Steam: Dyson Sphere Program, Factorio,
Geometry Wars 3: Dimensions Evolved, Geometry Wars: Retro Evolved, Kerbal
Space Program, Monster Hunter Wilds, Monster Hunter: World, No Man's Sky,
Palworld, Valheim. Other launchers/scripts: Clair Obscur: Expedition 33,
Final Fantasy VII Rebirth (exits after the title screen on NVIDIA Linux),
Metal Gear Solid 4 (black screen, unresolved), Command & Conquer: Red Alert
2 + Yuri's Revenge, StarCraft: Remastered, Uncharted, Kitten Space Agency,
KSP2 Redux, Waves 2: Notorious, Minecraft (ATLauncher), Roblox (Sober),
Star Citizen (RSI launcher).
**Approach to decide:** (a) a Selkies "PC" seat that runs the game on the
host desktop session (Sunshine/Moonlight-style, one game at a time, the
owner's GPU); (b) a dedicated container per game (heavy, many games won't
run in a container). Must reuse the stream session rules (owner, seats,
Exit), launch each game with its known-good script, stop it cleanly on
Exit, and check VRAM first (a full 12 GB 5070 deadlocks the driver; see the
2026-12-16 crash). Multiplayer seats only for local-co-op games.
**Done when:** a PC game tile launches and streams in the app like Big
Screen, with Exit closing the game, for the games that pass a check.

**Feasibility checked 2026-12-17 (approach a, on the Big Screen container):**
- The Selkies display is Xvfb (`:20`, OpenGL = llvmpipe, CPU only), but
  NVIDIA **Vulkan** renders on the 5070 and presents to it: vkcube ~350 fps.
  So Proton games (DXVK/VKD3D) run on the GPU in the stream; native Linux
  OpenGL games (Factorio, KSP) would be CPU-rendered: leave them out or
  find a Vulkan path.
- Geometry Wars: Retro Evolved (Steam 8400, DX9) launched with
  `launch-proton-game.sh` on `:20`: title screen rendered, 199 MiB VRAM.
  Needs: X socket from `bigscreen/tmp/.X11-unix`, `WAYLAND_DISPLAY` unset
  (else vkcube/Wine draw on the owner's desktop), Steam already running on
  the HOST desktop (started inside the sandbox it fails: "Problem starting
  up Steam").
- Audio: Wine uses ALSA → PipeWire, which ignores `PULSE_SERVER`; it reached
  the stream only with `PIPEWIRE_RUNTIME_DIR`/`PIPEWIRE_REMOTE` pointed at
  `bigscreen/tmp/runtime-ubuntu/pipewire-0` (as session.py does).
- Stop: `wineserver -k` with that game's prefix (the launcher's exit leaves
  the game running).
- **Not yet checked:** controller input from the stream (Big Screen preloads
  `selkies_input_interposer.so`; Wine/winebus may need SDL or hidraw), a
  1280×720 mode for the game window, VRAM guard before launch, and the
  arcade-server launch/Exit route + Play tiles.

**First slice implemented (3.143):** `#/stream/pc` with both Geometry Wars
games; launch, picture, audio, stream gamepad input, replace and idle stop
verified headless (`server/selkies-pc/README.md`). Next: physical phone +
controller, GW3 multi-seat, then heavier games (VRAM check each).

## Requested 2026-12-16 — RV-18: browser consoles have no sound

**Reported by the owner:** no sound on CPS1, N64, NES, Game Boy, SNES and
others; streamed consoles have sound.
**Checked 2026-12-16 (headless Chromium, desktop and app user agent):** the
audio engine starts and produces output (Super Mario World, Tetris, The
Simpsons measured audio), so the site generates sound. Still to find: the
owner's device and path (Android app vs a browser), whether it ever worked,
whether the in-game volume slider or phone media volume is low, and test on
the physical phone via WebView remote debugging (AudioContext state).
**Done when:** sound plays on the owner's phone in the app for each listed
system.

**Fixed (3.141):** the cause was EmulatorJS's own saved mute (`ejs-settings`
in the app's WebView storage, applied to every game). The owner unmuted and
confirmed sound on every console; game start now clears a saved mute.

## Requested 2026-12-17 — RV-19: animated logo and an intro with sound (not urgent)

**Outcome:** the RetroVerse logo on the site's Home page animates like the
app's opening, and the app's intro gets a short sound when the logo appears,
with a fresh animation style tried for it.
**Area:** `docs/assets/` (Home header) and the Flutter app's splash/intro.

- Home: animate the logo once per visit, in the spirit of the app's opening.
  Respect `prefers-reduced-motion` and Lite mode; never delay the page.
- App intro: try one or two new animation styles with a short logo sound.
  Keep it brief, respect the phone's silent mode/media volume, and offer a
  setting to turn the intro sound off. Original audio only.
- App changes ship in an APK, so they need the owner's OK to release.

**App half built (1.6.22, not released):** Ember + Pixel styles with original
sound, Settings → Opening (style, Preview, sound switch; silent on
silent/vibrate). Emulator-checked. Needs the owner's OK to release, then a pick.
**Site half done (3.156):** one-time pop + sheen on the Home header logo;
reduced motion / Lite skip it; checked at 390 px.
**Done when:** the owner picks an intro style on the phone and the Home logo
animates without slowing first paint.

## Phone test 2026-12-17 (owner, S24 Ultra)

- Browser games: R2/L2 speed badges and steps work; ×20/×50 lagged, so they
  are removed (3.151). In-game save survives Exit; Play history shows it.
- Stream presets switch fine. Wi-Fi off → mobile data: no visible drop.
- **Controller on streams (all, incl. PC): one press = "controller
  detected", the next closes the stream.** Cause: Android's fallback keys
  for unconsumed pad buttons (B/Y → Back, A/X/Start → select). Fixed in app
  1.6.21 (drops pad fallback keys while a game/stream is open); release
  pending the owner's OK, then retest.
- PC games: too laggy, same button problem. The PC streams had no RetroVerse
  bar (overlay allowlist lacked `pc`, fixed 3.151). Host side measured
  smooth: 60 stream fps, NVENC, GPU 12%. The phone was on a Tailscale DERP
  relay (NYC) when checked, which fits the 60–200+ ms netplay delay too.
  Next: retest on home Wi-Fi with a direct path (`tailscale status` shows
  "direct"); allowing UDP 41641 in ufw helps direct connections.
- Phone ↔ PC netplay works (MK64 linked); lists sync across two devices.
- **Retest 2026-12-17/18 (direct Wi-Fi path, app 1.6.21):** streams still
  closed on a button press → site cause, not Android: the site's menu pad
  handler ran under the stream frame (fixed 3.152). Then no input at all →
  the frame's `allow="gamepad"` only covered `/stream/open`'s origin, not the
  redirected stream port (fixed 3.153, plus a site→stream pad relay). GC at
  ~1 fps → Dolphin on Mesa llvmpipe; now Vulkan. Xbox software GL → now
  VirtualGL on NVIDIA. Phone-size streams halved emulator speed → consoles
  pinned to 720 lines in the screen's shape, emulators stretch (owner's
  choice). Owner result: controls work on GC, Xbox and PC; Geometry Wars
  smooth; GC/Xbox still laggy before the 720p pin — retest pending.

## Soon — RV-03: stream controls that suit the connection

**Outcome:** users can choose a usable stream and recover from interruptions.
**Area:** site, streaming integration and Android.

**First slice implemented (3.46, Big Screen only):** a Stream panel offers
Lower bandwidth (30 fps/4 Mbps video target), Balanced (60/8) and Sharper
picture (60/16). Encoder logs confirmed CBR target/frame-rate changes;
display resolution stayed at 1280×720. Measured stream fps changed 60→30→60.
Reconnect reused the same launch ID and resumed video, without a new emulator
launch. Missing or stale metrics stay hidden. Portrait panel layout passed.
Android APK work is deferred at the owner's request.

**Console rollout implemented (3.47):** the same client is installed in all ten
containers, covering PS2, GC/Wii, Xbox, Wii U, 3DS, Switch, Flycast boards,
Xbox 360, PS3 and Big Screen. Dreamcast/PS3/Xbox 360 passed preset/reconnect/Exit
checks. Watch/Player role fragments are preserved and host-only controls are
disabled in those views. All clients passed authenticated HTTP asset checks;
this does not replace per-console game/physical-device acceptance tests.

- Add Low delay, Balanced and Sharper picture presets using supported stream
  settings. Label the trade-off in plain language.
- Show stream latency, resolution and dropped frames when available. Keep
  stream frame rate separate from emulator performance.
- Add reconnect / return-to-session controls and a readable interrupted state.
- Keep Quit and controller setup easy to reach on a phone without covering
  game controls. Add keyboard focus and gamepad navigation to these controls.

**Next slice:** compare presets on a physical phone over Wi-Fi and during a
real network interruption; validate the remaining consoles with actual games.
Keyboard focus treatment for the Stream dialog is implemented in the shared
client: visible focus ring, semantic trigger/dialog link, initial focus on the
main available action and return focus after close. Native Tab/Escape behavior
is retained. While that dialog is open, a standard controller moves through
its controls: D-pad or left stick, A activates the focused control, B closes
and returns focus to Stream, and up/down on the preset list changes the
choice instead of leaving it. The pad is not read while the dialog is closed.
The updated client is installed in all ten containers; an already open stream
page needs a reload. A physical controller on a live stream, phone Wi-Fi
preset comparison and a real network-drop recovery remain open.
**Dependencies:** RV-01; use the same controls for RV-02 where possible.
**Done when:** presets change the actual stream, an interrupted connection can
recover, and a phone user can always find Quit. Unavailable metrics stay hidden.

## Soon — RV-04: better game discovery and detail pages

**Outcome:** choosing what to play is easier across browser and streamed games.
**Area:** catalog, site UI and metadata.

- Give streamed titles proper detail pages: cover, description, controls,
  player count, disc selection and known issues.
- Add filters for play method, console, genre, local multiplayer and tested
  compatibility. Show unknown values honestly.
- Add dated compatibility labels: Untested, Boot checked, Gameplay checked
  and Known issue, backed by the tested-game records from RV-01.
- Offer useful missing-art / incorrect-title reporting from a game page.
- Make global search and console-page search use the same cleaned game names.

**Implemented (3.48–3.49):** prepared streamed games now have detail pages,
cleaned-name global search, dated compatibility labels/filtering, related-disc
links, metadata and cover/title reporting. Unknown checks remain explicit.
Search-to-detail and the 390px phone layout were verified.

**Catalog artwork progress:** audited missing covers, starting with Xbox 360
(completed in 3.50: all 32 prepared entries have reviewed artwork). Match by exact
release/serial or an unambiguous cleaned title; never substitute unrelated art.
`stream-art.json` preserves exact file mappings, source URLs and hashes;
`catalog_art.py` keeps these through builds. A read-only coverage report is
available with `python3 tools/report-art-coverage.py`; use `--system <id>` for
the unresolved rows in one catalog. It distinguishes local files that exist,
remote image URLs, broken local references and missing images, so generated
or support files do not get mistaken for verified cover art.
**Coverage audit (2026-12-12):** 56,030 rows: 15,313 valid local images,
16,317 remote image references, one broken local reference and 24,399 missing
images. These totals include non-game/support entries and unplayable systems.
Prepared Xbox (99/99), Xbox 360 (32/32) and PS3 (19/19) catalogs have no gaps.
Among other active stream catalogs, missing rows include support files and
updates (Wii U 4, Switch 7, 3DS 3, GameCube 1, PS2 5); Dreamcast has 31 gaps,
including prototypes, translations and some retail/homebrew titles. The local
ES-DE media tree has no Dreamcast downloaded-media directory, so those gaps
need reviewed artwork sources before adding mappings. The one broken Archimedes row was Mr. Doo: the catalog named a local
cover that is not on disk, and there is no libretro box for it either.
That path is no longer published, so the tile is the console sleeve.
A catalog build now drops a local cover path when the file was not written.
No cover was invented.
The streamed-game detail page already offers “Report missing cover or
incorrect details” through the existing `reportGame` flow; no duplicate report
feature is needed.
The homepage now separates catalog games from browser-supported systems.
Further count auditing should distinguish unique titles, release/disc entries,
browser support, prepared streams and individually tested compatibility.
Genre and local-multiplayer filters stay limited to catalogs that actually
have the data. A 2026-12-13 count: GameCube, Wii, Switch, SNES, N64 and GBA
are mostly tagged; Mega Drive is about 70%; Wii U and Xbox 360 are sparse;
Dreamcast, Naomi, Atomiswave and PS3 have no genre or player count in the
catalog. Surprise me skips a metadata database and a split-archive part.
The catalog page links the other disc of that same release. Repeated disc
numbers are not linked. A streamed game page links the other discs of that same release, including
a CD2 file and a “Disc 1 of 2” title. A different game is not grouped in.
Search uses the same cleaned title as the console shelf. An internal
program file can be found by the game name.
An update archive shares its folder with one prepared game, so that catalog
page offers the prepared file and uses the folder name. Split `.r00` parts,
`_meta.sqlite` databases, and a file named `tmd.0` stay off the shelf.
A Wii U catalog page whose file is `code/*.rpx` offers the prepared game
folder when that exact folder is on the stream list. It does not start the
game. A file that is not that shape still has to match the stream list
exactly.
A catalog row whose name is only an internal .rpx program uses the game
folder name on the shelf and the detail page. A row that already has a
game title is unchanged.
The search box also skips a save dump when the query is its title id or
account hash. A real game name still suggests that game.
Search drops a save file once that console’s catalog is loaded. The game
itself still matches its own name.
A console shelf hides files under a save folder. They are not listed as
games. Opening one directly says it is a save file.
Opening Play on an unprepared streamed file stays on that explanation instead
of a stream page that cannot launch it. A prepared game still opens its
stream page.
A catalog page offers Play via live stream only for a file the stream list
can launch. An unprepared copy, including a save dumped into the catalog,
says it is not prepared and links to that console’s stream list.
A browser console’s Play page says the games run in the browser. A streamed
console still opens its own stream page.
On this site, Library “playable only” includes a streamed console as well
as a browser core. The public mirror still has no streams, so that filter
stays browser-only there.
The console page now hides an empty genre menu and, below 80%
coverage, says how many titles are untagged. Untagged titles stay out of
2+ players. A stored count of 10 or 1–10 is included; a count of 1 or 0
is not. That is a label, not new metadata.

**First slice:** one streamed-game detail page with existing metadata, a Play
button and a dated test result. Establish the pattern before expanding it.
**Dependencies:** RV-01 test records for compatibility claims.
**Done when:** a title can be found by its real name and opened from either
search or its console shelf, with accurate play-method and disc information.

## After that — RV-05: Continue Playing and safer saves

**Outcome:** users know where their progress is and can return without losing it.
**Area:** site, server storage and Android.

- Extend Continue Playing to streamed games. Say whether the action reopens
  the game, resumes a supported state, or requires loading an in-game save.
- Show save status and the last successful backup time, with manual backup
  and restore where the emulator's save format permits it.
- Design per-user native save profiles before exposing profile switching in
  shared streamed sessions. Define conflict handling and recovery first.
- Add an optional personal session history and playtime view with controls
  to clear it. Keep collection local or account-scoped; no third-party tracking.

**Progress labels (2026-12-13):** Continue Playing on Home, Play, and Profile
says a browser game opens in the browser and that a cloud save-state loads
when one exists, except on Nintendo 64. It says the game’s own save is
separate. The cloud-saves page says those files are emulator snapshots from
the Saves button. Recently streamed still says to reopen the game page and
load an in-game save inside the game. No backup button was added.
A browser game's own save is EmulatorJS battery RAM. The first session
moves the stock five-minute interval to 30 seconds. A different chosen
interval stays. Exit does not call into the core to flush the last few
seconds, because that call froze N64 and PSX. It also does not mark the
emulator stopped, so the emulator's own exit write still runs.
The Legend of Zelda (NES) was registered in the game, quit with RetroVerse
Exit, and opened again: the file select still showed the registered name
and three hearts. That is one browser save. Streamed consoles and the
other browser families are still open.
**First slice (3.53–3.54):** locally track successfully launched streamed titles,
show them on Home and Play with dates, and offer Reopen game page and Clear
history. Next: document each console's native save path and verify a real
save/quit/relaunch before adding backup or restore controls.
**Save audit started (2026-12-12):** the running Flycast, Xenia, RPCS3 and
Dolphin containers have no writable save-data bind or named volume; their
emulator profiles remain in container writable layers. Preserve those layers
before any recreation. Big Screen uses its separate host profile under
`~/.local/share/ssw-arcade/bigscreen/`. Save survival across an ordinary quit
and relaunch still needs an in-game check before any UI promise or backup tool.
The observed paths and backup/restore gate are in
[`server/SAVE-STORAGE.md`](server/SAVE-STORAGE.md). Dreamcast has two
131,072-byte VMU images dated 2026-12-11. Both are formatted and their
directories are empty, so there is no save to reload.
Xenia's autosave directory is empty, and its module cache is not a save.
Dolphin's memory-card folders are empty. 3DS `sysdata` is key material, not
a game save. LittleBigPlanet's four existing PS3 savedata
files remained byte-for-byte unchanged through the later graphics-profile
launches as well (scale 150, then a restored scale-100 boot). No in-game save
was created or loaded; PS3 save/load remains unverified.
The 2026-12-12 LittleBigPlanet follow-up booted to the tutorial and exited
cleanly, but made no new savedata write; PS3 save/load and touch input remain
unverified.
The 2026-12-13 Zelda follow-up wrote a new slot from the game's own Copy
Player command and that slot was still on the file select after a new
RetroArch launch. That is one Big Screen native write. It does not open the
backup/restore UI: the quit was not RetroVerse Exit, and no family has a
mid-game Save and Quit yet.
**Browser save backup (3.145):** the game's own save (battery/memory card) is
backed up automatically and on Exit, newest 5 per game, with Back up /
Restore in the in-game Saves menu and a list on the Saves page. Verified on
SNES; other cores use the same EmulatorJS save path but are untested.
**Streamed saves (3.147):** automatic host snapshots of every streamed
console's saves after each game, Back up now on stream pages, host-side
restore (SAVE-STORAGE.md). Left: a site restore button per console once
that console passes an in-game save → quit → load check.
**GameCube restore (3.155):** GameCube passed the save → quit → load check;
the owner can restore a snapshot from its stream page. Other consoles keep
host-side restore until each passes its own check.
Dreamcast passed too (Crazy Taxi VMU). PS2's memory cards are blank: it needs
one real save made in a game first.
**2026-12-23:** Xbox, Wii U, 3DS and Switch passed too (six consoles with site
Restore). Big Screen passed with RetroVerse Exit (10 s SRAM autosave added).
PS2 passed (Burnout 3 profile on a freshly formatted card 1). PS3 passed
(Kingdom Hearts HD 1.5 system data). Xbox 360 passed after creating the
missing Xenia profile (360 games could not save before).
**Status 2026-12-23: done.** Progress survives quit/relaunch on every streamed
console and on browser SNES; every streamed console has owner restore; save
changes are labelled with game and account, with per-user profiles designed.
Still unverified: browser cores other than SNES (same EmulatorJS save path).
**Play history (3.150):** `#/history` shows browser play time per game,
7/30-day and all-time totals, streamed games by last opened, Remove, Clear
all and an off switch. Device-local only. **3.151:** streamed games count
watched time (server times each job: running → last tick with a viewer;
`GET /stream/played?ids=`, 14 days); verified with a real Big Screen run.
**Whose save (3.157):** snapshots after a game carry the game and the launching
account; per-user native profiles are designed (SAVE-STORAGE.md) and left
unbuilt while the owner is the only launcher.
**Dependencies:** RV-01 save-survival check and reliable identity/session handling.
**Done when:** progress survives quit/relaunch, a backup can be restored, and one
user's native saves cannot silently replace another's. Exit must remain prompt;
never block it on a cloud upload or EmulatorJS pause/getState.

## After that — RV-06: play together without accidental takeovers

**Outcome:** friends can join or take turns without disrupting the current game.
**Area:** site sessions, existing party/chat transport and Android calls.

- Add a request-a-turn queue with accept, decline, cancel and expiry.
- Let the host hand control to a spectator or invite a specific Player 2.
- Add one session panel showing who is playing, watching and talking.
- Verify party audio across game changes, app backgrounding, swipe-away and
  reopening. Keep mute/leave state consistent between the app and site.

**First slice:** request and cancel a turn while another person keeps playing.
**First slice implemented (3.55):** listeners in an existing party can request
or cancel; requests are visible in the party panel, expire after five minutes,
and the current player retains control. Targeted server-helper tests pass.
Two-client live validation, accept/decline, explicit handoff, and session
controls across background/reopen remain next.
**Party reconnect (2026-12-14):** a party link that stays disconnected for
4 seconds, or stays on "connecting" for 20 seconds, is replaced. An answer
that names an older offer is ignored. Two browsers on this PC joined a
listener call and the audio link connected in about one second. If that old
connection rejects the replacement offer, the answer is tried once on a new
connection instead of being dropped. Closing one side of a connected
listener call on this PC linked it again in about 4 seconds. The 4-second
disconnected timer and the 20-second connecting timer were not the path
that ran. A third listener on this PC connected to both others in about
2 seconds. A talker with a microphone and one listener then connected,
and the listener received a live audio track. Speaker playback was not
checked. Muting now reaches the other person in under a second; it used
to wait for the 10-second refresh.
**Handoff security gate (2026-12-13):** the stream client currently derives
owner/player UI from `#shared` / `#player2`–`#player4`; this is not bound to a
RetroVerse party member or turn request. The launcher does not provision
Selkies session tokens. Before adding Accept or control-transfer actions, bind
each party member to an authorized server-side viewer/controller role and
gamepad slot, then verify that a viewer cannot send input. Selkies documents
master-token orchestration and per-client role/slot tokens in its
[Secure Mode](https://docs.selkies.io/latest/secure-mode/) guide.
**Runtime probe (2026-12-13):** the installed ES-DE image exposes
`--master-token`, `--enable-collab`, and `--enable-player2`–`--enable-player4`.
A disposable network-isolated container accepted a token table with the master
token (HTTP 200); a viewer token could not administer the table (HTTP 401).
None of the ten active stream containers currently has
`SELKIES_MASTER_TOKEN`. A controlled migration must preserve each container's
writable emulator profile before enabling these roles.
**Live turn queue (2026-12-13):** the running server had no `/party/turn`
route, so a request from the site never arrived. It now accepts request and
cancel, returns the queue on party create and ping, and answers accept or
decline with 403. There are still no Selkies role tokens, so a request cannot
hand anyone the controls. A throwaway party proved request 200, accept 403,
and leave removed the room. `POST /stream/reconnect` on the running server
also returns 403. Ordinary reconnect still uses `/stream/open?job=`, which
does not grant a role.
**Server-side handoff slice (working tree only):** secure launches issue an
owner token, party members receive read-only viewer tokens, turn acceptance
replaces the controller role, and only the owner can stop/return/resolve turns.
Startup clears any retained Selkies token tables before the HTTP server starts;
systems whose table cannot be cleared stay blocked until a retry succeeds.
Secure access checks also reject expired, replaced, or non-running jobs. Unit
and UI contract tests pass, but the live host is not migrated because its ten
containers have no master tokens and the restart would need a planned stream
maintenance window.
**Host migration inventory (2026-12-13):** the real server is already healthy
on the host (`/health` returned OK; the served index uses 3.56). The user
systemd bus is hidden from the Codex sandbox, so an in-sandbox connection
failure does not mean the service is down. All ten stream containers are
healthy; no emulator game process was active during inspection. Their writable
container layers total about 1.83 GiB and the host had about 180 GiB free.
Exact host ports, GPU/runtime, restart policy, bind mounts and read/write modes
were inventoried; ROM, firmware, keys and game files are mounted read-only,
while intended emulator settings/state paths remain writable. The mount list
must be recreated exactly in any token migration.
**Secure mode live (2026-12-15):** all 10 containers migrated
(`tools/selkies-secure-migrate.py`). `tools/stream-handoff-e2e.mjs` passes
15/15 live on PS2 and Big Screen (owner, viewer, no-token, outsider, request,
accept, control moves, owner-only stop). Owner decisions 2026-12-15: 1-4
remote players with their own controllers -> seats, not a passed
controller. 3.122: Ask to play (anyone in the party) -> Let them play ->
own gamepad seat 2-4, gamepad only; host keeps Player 1 + keyboard/mouse;
Take back. Still open: a real phone as the seated friend.
**Dependencies:** RV-01 ownership protection; Big Screen uses the same rules.
**Done when:** two real clients can join, hand off and leave without killing
another person's session, duplicating voice or silently restarting the game.
Reuse existing party/chat infrastructure.

## Later — RV-07: personal shelves and things to play next

**Outcome:** the library feels personal without requiring endless browsing.
**Area:** site, account data and discovery.

- Add user-created playlists such as Play next, Finished and Couch co-op.
- Offer shareable read-only collection links with clear privacy controls.
- Add history-based suggestions and a filtered Surprise me action, including
  options for multiplayer and games the user has not tried.
- Add curated short-session and game-night shelves using accurate metadata.

**First slice:** create, rename and reorder one personal Play next list using
existing game identifiers, then reopen it on another signed-in device.
**First slice implemented (3.56):** `#/play-next` supports rename, add-from-
favorites, reorder and remove. Signed-in lists use private existing account
settings and reload across devices; signed-out lists are explicitly device-
local. The catalog is checked on page load and unavailable entries are labelled.
Targeted data-contract tests pass. Reopening on a second signed-in device still
needs a live two-device check.
**Second slice (3.144):** Finished and Couch co-op lists, "+ Add to list" on
every game page, and `#/surprise` with 2+ players / not played yet / console
filters. **Share links done (3.146):** opt-in per list, revocable, live,
read-only, owner display name only. **Home (3.148):** list shelves and
"Because you played" (same console, same main genre). Curated game-night
shelf already existed ("Two-player night"). RV-07 is complete apart from the
two-device sign-in check.
**Dependencies:** stable catalog identifiers from RV-04. Suggestions can wait
until sufficient history exists; they must not fabricate recommendations.
**Done when:** playlists persist, unavailable games are labelled, and sharing
exposes only the collection the user chose to share.

## Later / feasibility gate — RV-08: real achievement unlocks

**Outcome:** supported games can earn verified achievements during play.
**Area:** emulator integration, site overlays and account settings.

- Prove a supported emulator/core can detect and submit one legitimate unlock.
- Surface achievement progress and unlock notifications in the game overlay.
- State which cores and modes support earning; distinguish existing-account
  progress from achievements earned during this session.
- Define what offline play, save states, cheats and any supported achievement
  modes mean before promising consistent earning behaviour.

**First slice:** an isolated compatibility proof with one supported core and
one game, using a test account. Do not advertise unlock support before it works.
**Dependencies:** an achievement-capable emulator integration. Existing login,
ROM matching and achievement listings are already present.
**Compatibility finding (2026-12-13):** the current browser player is
EmulatorJS and only lists RetroAchievements metadata/progress; it does not
evaluate or submit unlocks. The local RetroArch install has a usable supported
core path (including Snes9x, Gambatte and mGBA), and its achievements feature
is configured. The verified direction is to run supported games through the
local ES-DE/RetroArch path, not to add unlock claims to the browser player.
The official RetroAchievements support list names these cores and requires
game-file hashes to match; the proof still needs one real game and an isolated
test account. No credential or account detail belongs in this repository.
**Done when:** an unlock earned in a real session appears on the external
account and is confirmed after reloading. A toast alone is insufficient.

## Requested — RV-09: best visual experience per game

**Outcome:** use the best compatible graphics this PC can sustain, including
game-specific visual enhancements and mods where they work. Owner request:
maximum graphics and the best visual experience, not just a sharper video feed.
**Area:** emulator/game profiles, mod inventory, streaming and game details.
**Paused (2026-12-13):** the owner asked to stop the LittleBigPlanet launches
and move on. Do not boot it again for this slice. The sharper profile stays
installed, the four savedata files stay untouched, and a mod stays closed.
The next requested work is RV-11. RV-10 stays later.

- Inventory each emulator's renderer, internal resolution/upscaling, texture
  filtering, anti-aliasing, shaders and supported widescreen/frame-rate patches.
  Build per-game Default, Enhanced and Maximum stable profiles rather than
  assuming every title tolerates the same highest settings.
- Find compatible visual mods/HD texture packs, lighting improvements and game
  patches where available. Check the actual game edition, region, emulator
  build and mod dependencies before offering an install. Record provenance and
  versions; keep original game files and saves intact with a reversible setup.
- Keep emulator rendering quality separate from stream resolution/bitrate.
  Pair a verified graphics profile with a suitable picture preset, and explain
  the data/performance trade-off on a phone as well as a larger display.
- Compare actual game screenshots and sustained frame pacing, gameplay speed,
  input/audio and stability. Prefer the highest profile that passes those
  checks; label untested enhancements honestly and provide Restore defaults.
- Show verified enhancements/mods on the game's future detail page. Avoid
  promising mods or maximum graphics for an entire console without evidence.

**First slice:** pick one already boot-tested title, record its current visuals
and performance, verify one higher graphics profile, then evaluate a compatible
visual mod if one exists. No mod download/install was part of the stream-control
rollout; this request is saved as roadmap work.
**Graphics profile (2026-12-13):** LittleBigPlanet (`BCES00141`) has a per-game
RPCS3 file, `config_BCES00141.yml`, marked `retroverse-lbp-enhanced-2026-12-13`.
It changes only Resolution Scale to 150 and Anisotropic Filter Override to 16.
The shared `config.yml` stays Vulkan, 1280×720, scale 100, anisotropic off.
Managed launch adds `--config` only while that file is readable, so removing
it returns this title to the shared default. Other PS3 games never receive it.

A quiet boot with the file present logged `mode=config override` and those two
values, rendered on the NVIDIA RTX 5070, and reached the Sony Computer
Entertainment splash. Removing the file and booting again logged an empty
config path, scale 100 and anisotropic 0. Both sessions were stopped through
`/stream/stop`. The four existing savedata files stayed byte-for-byte
identical, and the disc was not modified. The enhanced file was installed
again afterward, so the next LittleBigPlanet launch uses scale 150. Restore
while RPCS3 is stopped: `python3 server/selkies-rpcs3/graphics-lbp.py --restore`.

The splash and the earlier scale-100 information screen are different frames,
so this does not yet prove a visible quality change.

**Enhanced-profile boot (2026-12-13, later):** with the file present, the log
again showed `mode=config override`, scale 150 and anisotropic 16. About twenty
seconds after the session reported running, the picture had reached the
studio-card sequence (Testology and FMOD), past the Sony splash. FAudio opened
a 48 kHz stereo device, and a two-second capture from that device peaked at
6491 of 32767, so the logo audio was not silent. The four savedata hashes were
unchanged and `/stream/stop` returned the slot to stopped. A timed screen
grab cannot be read as the game's frame rate. Input, a same-scene comparison,
the remote stream, sustained frame pacing and any mod remain open.

**Same scene (2026-12-13):** a temporary keyboard profile mapped Cross to X,
which skipped the intro. Scale 150 and scale 100 both reached Sackboy standing
under the circular door. On the scale-150 frame the zipper and the cardboard
edge are clearer; an edge measurement of that crop was 7.31 versus 4.43 at
scale 100. The pictures are the same shot, not a paused identical frame, and
the scene is dark, so the difference is small. A 10 Hz sample of the scale-150
shot had 18 different frames out of 20, which shows the picture was moving, not
the emulator's frame time. Both sessions were stopped with `/stream/stop`. The
four savedata hashes were unchanged. The SDL Xbox 360 profile was put back
(same hash as before the test) and the scale-150 file was installed again.
**Frame time (2026-12-13):** RPCS3's own overlay, enabled only for this boot,
read 29.97 FPS on the scale-150 opening shot while Sackboy sat under the
door. PPU was 1.0%, SPU 6.8%, RSX 4.6%, total 12.5%. That is one quiet shot
at the game's 30 FPS pace, not a busy level and not the screen grabber's
rate. The overlay was turned back off and the graphics file hash matches the
pre-check copy. The SDL pad profile was restored as well. Savedata hashes
were unchanged.

**Opening path (2026-12-13):** Cross skipped the movie. Sackboy started under
the circular door at 29.72 FPS, RSX 5.1%. Holding right walked him along that
path: 29.96 FPS, RSX 5.2%. The title card on that path read 27.16 FPS, RSX
4.7%. Holding right longer reached the credits hill, with the cardboard
clouds, the “Who are…” sign and the photographs. That frame read 27.13 FPS,
SPU 7.3%, RSX 5.0%. More is on screen than the empty path, and the GPU is
still almost idle. It is not a level full of moving objects. The emulator
was stopped, the overlay turned back off, and the SDL pad restored. Savedata
hashes were unchanged. A busier made level, a streamed or physical pad, and
any mod remain open.

**Stored picture settings (2026-12-13, read only):** no game process was running.
Nothing below was changed.

- PS3, other titles: shared Vulkan default, scale 100, anisotropic off.
- Xbox 360: Xenia `gpu` any, draw scale 1×1, anisotropic override left to the
  game, VSync on.
- PS2: PCSX2 renderer auto, internal scale 1, anisotropy off, VSync off.
- Wii U: Cemu graphic API stored as 1, VSync off. The number was not remapped.
- GameCube and Wii: Dolphin `GFX.ini` is empty, so no internal resolution is saved.
- Dreamcast, Naomi and Atomiswave: Flycast `pvr.rend = 4` (Vulkan). No internal
  resolution is stored.
- Xbox: Xemu has no display section.
- 3DS: Panda3DS has no user graphics file yet.
- Switch: Citron `backend` 1 with a Vulkan device selected, `resolution_setup`
  6, `scaling_filter` 5, `anti_aliasing` 2. Those three indexes were not
  translated into multipliers. Do not raise another console's scale until a
  quiet boot of one title proves it.
**Dependencies:** RV-01 tested-game records and RV-03 stream controls; RV-04 will
surface the verified profiles. The Android APK remains deferred.
The streamed game page says picture presets change the video stream’s frame
rate and bitrate, and do not change the emulator’s internal resolution.
**Done when:** the chosen game shows a verified visual improvement on the PC
and remote stream, gameplay remains stable, and the original profile can be
restored without losing saves or modifying the original game files.

## Later — RV-10: play speed on the triggers

**Outcome:** during a browser game, L2 slows time and R2 speeds it up, one
step per press.

**Trimmed (3.151):** ×20 and ×50 removed after the phone test (lag); fast
side stops at ×10, slow side unchanged.
**Implemented (3.142):** ladder works headless with keys (5 presses each way,
opposite trigger returns to ×1, hold/release don't change it). ×50 is
CPU-bound (~×35 on the PC headless; the badge shows the real speed). Games
still get L2/R2. Still to see: a real controller's triggers on the phone.
**Area:** in-game controls in `docs/assets/app.js`. Not started. Do this after
the active RV-01–RV-09 checks.

Today L2 and R2 are hold switches. Holding R2 calls EmulatorJS fast-forward
(on or off). Holding L2 calls slow-motion, or half speed, or virtual button
29. The owner wants presses instead of holding:

- R2, from normal speed: ×2, then ×4, then ×10, then ×20, then ×50. Another
  R2 at ×50 stays at ×50.
- L2, from normal speed, in the same steps the other way: ½, then ¼, then
  ¹⁄₁₀, then ¹⁄₂₀, then ¹⁄₅₀. Another L2 at the slowest step stays there.
- The opposite trigger walks one step back toward normal speed, then into its
  own ladder, so play can return to ×1.
- Show the current step. A press is one step; holding does not keep climbing.
- Browser cores only for the first slice. Streamed consoles stay at normal
  speed until that emulator has its own speed control. Do not change speed
  during a netplay link.
- L2 and R2 are also real game triggers. The first slice has to say whether
  the game still receives that press. Do not ship a ladder that only the menu
  pad can see.

**Done when:** on one browser core, five R2 presses reach ×50, five L2 presses
from normal reach ¹⁄₅₀, the opposite trigger returns to ×1, and releasing the
trigger does not snap back to normal.

## Requested — RV-11: one clean picture per console

**Outcome:** every console tile shows one hardware subject on the brass tile,
without a collage or a leftover backdrop.
**Area:** `docs/media/consoles/` and the tile treatment in `style.css`.

The first pass stopped using the Wikipedia lead image, which was often a
collage. `build.py --refresh-photos` picks one hardware file per article.
72 photos were replaced. PS3 is now the fat console and its controller,
seen from the front, instead of the rear panel. NES is the NES set, not a
Famicom collage. Game Gear is the handheld. GameCube is the silver console
and controller on a clear field, and SNES is the smaller model with its
controller. Atari 2600 is the wood console and joystick, not the museum
kiosk. Apple II is one Plus, not the 1977 group photo. Amiga is the computer
with its monitor, and Amiga 500 is the Plus from the front. PlayStation 5
is the console and controller on a clear field. The arcade tile is one
Pac-Man cabinet. Naomi is the F355 Challenge cabinet. Atomiswave is the
orange hardware unit. Game covers stay as they are. The brass tile stays.
Model 2 is the Sega Rally twin cabinet, and Model 3 is the Daytona USA 2
cabinet. Both had been a circuit board from a different board set. BBC
Micro is the front of the computer, and the Electron is the keyboard unit.
MS-DOS is an IBM PC from the front. PlayStation and Dreamcast are the
console and controller. Xbox 360, Switch, PC Engine, Jaguar and
WonderSwan were already photographed and are now shown on the shelf.
Nintendo DS is the open blue original. Switch is the docked console
with its controllers. Capcom Play System is one Street Fighter II
cabinet. Capcom Play System 2 and Naomi 2 still have no single-subject
photo. Master System, PlayStation 4, Commodore 64, VIC-20, PC-FX,
SG-1000, the Atari 8-bit computer, Satellaview and Wii had been eaten
down to scraps and now show the machine. Amstrad CPC is the CPC 464 with its monitor and keyboard. Oric is
one Atmos. Thomson MO/TO is one MO5 and is listed with the computers. Tiger
Game.com is the handheld. Neo Geo CD is the front of the console
with its controller, and the Atari ST is a 1040STf with its monitor.
PC Engine CD is a Duo and TurboGrafx-CD is a TurboDuo; those shelves
had been the cartridge console. Xbox is the closed console with the
Duke controller, PlayStation 2 is the original console with a
DualShock, and Wii U is the console with the GamePad. Game Boy Color
is the atomic purple handheld. The Color Computer is the gray machine
on a clear field. Atari 5200 includes its controller, and Channel F
includes both of its controllers. ColecoVision is the console with its
controller; that shelf had been the console with an expansion module.
Arcadia 2001 is the Emerson console with both controllers; that shelf
had been a clone on a particle-board table. Super Cassette Vision keeps
its light gray case and controller. Watara Supervision is the handheld; that shelf had been a game
cartridge with a price tag. A cut-out teal console is no longer
erased down to its rim. Sega Pico has no games in this catalog, so
it is not on a shelf. Leapster stays empty because the public
photos include a child. MSX stays the V-20 keyboard: the full Hit Bit
shot also includes a tape deck on a wood floor. The X68000 stays the
tower: the other public shot is a desk full of games and a monitor.
Casio Loopy, the PV-1000, Studio II, and Super A'Can are each the
console with its controller. Those shelves had no picture. Adventure Vision is the tabletop console, and the Game Master is
the handheld. Those shelves had no picture. Game.com is the handheld
on a clear field; that shelf had been the same machine on black cloth
with a game cartridge. V.Smile had no cleaner
single-machine photo. The only My Vision photo includes the box,
the manual, and the power supply, so that shelf stays empty. Later V.Smile shots are the console on a wood
table or the same radio. Other Archimedes shots are a key close-up,
the keyboard on a blue desk, or a museum table. The current photo stays,
and the keyboard is whole: the pale blue backdrop matches the keys in
brightness, so only the blue is removed. The GX4000 photos found so far are the console on a green
museum table, so that shelf is still empty. NES,
Nintendo 3DS, SAM Coupé and Mega Duck were the same kind of eaten
light shell and now show the machine.

**Done when:** a pass across the console shelf shows one subject per tile, and
the PS3, GameCube, and SNES tiles no longer show a collage or a leftover mat.

## Ideas to keep parked

- Emulator-aware graphics presets beyond the existing per-console filters.
- Multi-disc: done for browser PSX/3DO/Sega CD in 3.149 (shared memory card + Change disc). A live swap without reloading would need all discs loaded as one M3U.
- Game manuals and control-reference cards using available, permitted material.
- Personal screenshots / clips with storage limits and explicit sharing controls.
- Replace static stream credentials embedded in redirect URLs with short-lived,
  session-scoped access. Keep streams tailnet-only and avoid credentials in
  browser history or copied links.
- Optional themed game-night events after queues, playlists and multiplayer
  metadata are dependable.

## Delivery rules

- Preserve the brass/copper visual direction, previews and console-family grouping.
- Validate each feature on the live tailnet path and a real phone where relevant.
  Coordinate live game tests so they do not overlap the owner's sessions.
- Keep the public mirror browse-only and tailnet services private. Funnel stays off.
- Preserve frozen app/site contracts and the version/cache/deploy ritual in AGENTS.md.
- Use focused checks for each slice. Planning adds no new approval gate; normal
  project commit/push permissions and current user instructions continue to apply.

## Historical backlog and research

The dated material below is retained for context. Its old agent assignments and
unfinished-status labels are historical; the current roadmap above takes precedence.

**Status 2026-09-11 late:** the layout agent has finished and is gone; the
netplay agent now owns all remaining work. Netplay internals are `NP`, `np*()`,
`handlePingReply`, `acceptInvite`, `/np/*`, `/play/invite*`.

### Done (netplay agent)

1. ✅ **Voice chat** (2.22.17) — mic on the same `RTCPeerConnection`, 🎙 toggle in
   the sheet, `npVoice` pref, `#np-remote-audio` playback, renegotiation via
   `onnegotiationneeded`. The `#np-video` element is video-only now; game audio +
   voices share the audio element.
2. ✅ **Live RTT / persistent status** (2.22.17 + 2.22.12) — 2 s datachannel
   ping/pong shown in the `#np-live` badge and Diagnostic line; link state is a
   badge, not a 5 s toast.
3. ✅ **Host-authoritative video** (2.22.9) — supersedes the old input-echo drift
   fix. `NP.video` path streams canvas + game audio to the guest.
4. ✅ **Role-aware auto-reconnect** (2.22.18) — host persists `ssw:hostNp` and
   re-hosts the same room (server `reuse`); guest re-joins on link loss; explicit
   exit clears it, reload does not.
5. ✅ **"Both ready" gate** (2.22.18) — `{t:"ready"}` handshake, `✓ ready` in the
   badge, both-ready toast.
6. ✅ **Push-to-talk / mic mute** (2.22.19) — `npPTT` pref, floating `#np-ptt`
   (hold-to-talk or tap-to-mute), `MediaStreamTrack.enabled` mute.
7. ✅ **Watch-party WebRTC transport** (2.22.19) — `WNP`: host streams canvas +
   game audio over a signaling room; watcher plays it. JPEG stream kept as
   fallback.

### Superseded / will likely not do

- **Rollback / input-delay netcode** — was item 2. With host-authoritative video
  the guest renders the host's screen, so there is no drift to roll back. Only
  revisit if a future mode runs two cores again (then use
  `gameManager.getFrameNum()` + `Module.postMainLoop`).

### Remaining (netplay agent)

1. **Native push invite — code done (2.22.20), needs an APK build.** Site posts
   `{cid,origin,on}` to the app's `SSNotify`; `MainActivity` polls
   `/play/invites` while backgrounded and deep-links back. Build/test the APK;
   Android 13+ needs the `POST_NOTIFICATIONS` grant.
2. **Push-to-talk — done (2.22.19).**
3. Longer term: invite history, spectator→player promote, TURN relay on `shadow`
   if remote peers ever fail to connect.

### UI pass (2026-09-12, "netplay agent")

Done in 2.22.21, all in `docs/assets` + `build.py`:

- Transparent, larger logo; header icons (menu/search/profile) 2× and matching
  SVGs; `--bar-h` 68 px.
- `build.py` strips the white background from `media/consoles/*.webp`
  (`strip_light_bg`) so console tiles aren't white-boxed.
- Mobile now-playing chip no longer overlaps the Preview/Box-art toggle;
  [View game] centred, next at the right.

Left to do (not started): true box-art for art-less **games** is the existing
generated sleeve (`coverArt` → `.tile-art.noart`) — could be upgraded to a
per-game procedural cover if it still looks flat.

### Follow-up UI batch (2026-09-12)

- The Play landing page now has the curated popular-games backdrop; home has
  Movies and Music shelves; and desktop has a secondary left rail.
- Lounge chat is a deliberately small shared `/chat` feed, including the
  floating party-chat window. Do not add another transport for that feature.
- Tile-art badges are gone. Art-less sports games use the themed generated
  sleeves. In the in-app player, the floating pad control remains the one
  place to hide/show the touch pad; the duplicate top-menu Pad/Portrait items
  were removed and games explicitly enter landscape.

### Do not

- Re-enable Tailscale Funnel (§4) or EmulatorJS `:8712` lockstep (§12).
- Empty `NETPLAY_ICE` — host-only ICE cannot cross the tailnet (mDNS). See
  `NETPLAY-UI-CONTRACT.md`.
- Break the `#np-video` stacking (touch pad must stay above it) or the
  `<details>` Diagnostics in the netplay sheet.

### Planned 2026-09-13 — owner's priorities

Owner decisions: **party calls = native Android** (survives app close, OS
floating bubble); **RetroAchievements = web login now + cheevos unlocks after**;
**graphics = per-console options**.

#### A. Party calls (Discord-like) — started
- ✅ Server party room on `arcade-server.mjs`: `/party` (create/join),
  `/party/ping`, `/party/leave`, `/party/sig` (directed/broadcast). Members have
  a 45s heartbeat; empty rooms are GC'd after 30 min.
- ✅ Web `PARTY` mesh (voice, lower CID offers) + call UI at the top of the chat
  panel; watchers join as listeners; room code is posted to chat.
- ✅ Android `PartyService` (foreground, mic type) + draggable overlay bubble,
  notification mute/leave, `partyStart/partyStop/partyMute/canOverlay/
  requestOverlay` bridge, `window.__sswPartyAction`.
- ⏳ **Not done — true persistence after swipe-away.** The call still lives in
  the Activity WebView; pressing back while on a call now backgrounds the app
  (`backgroundApp`/`moveTaskToBack`) so the call + bubble survive, but a
  force-stop/swipe-away still ends it. To finish: host the party call in a
  headless WebView owned by `PartyService`, hand the call over from the Activity
  when it backgrounds, and expose the bubble's mute via the service.
- ✅ Watcher → talker: `🎙 Use microphone` rebuilds the peers with a mic track.
- ✅ In-game access: `💬 Chat & party` in the `⋯` menu shows the panel above the
  game (mounted via `uiRoot()`).
- ✅ Watch/invite → call: `/watch` and `/play/invite` carry `party`; accepting
  or opening a watch link joins the party as a listener.
- ⏳ Unify the netplay `#np-*` voice with the party call so a watcher joining a
  netplay session lands on the same call.

#### B. RetroAchievements
- Done: `raSettingsForm()` (prefs `raEnabled/raUser/raKey`) in profile Settings
  and the in-game Achievements panel, plus a **Test connection** button
  (`raTest()` → `API_GetUserProfile.php`; RA sends CORS `*`, no proxy needed).
- Next: list a game's achievements (needs the RA game id from the ROM MD5:
  `dorequest.php?r=gameid&m=<md5>`, then `API_GetGameInfoAndUserProgress.php`).
- In-game unlocks/popups still need a cheevos-capable emulator build (the
  self-hosted `stable` EJS has none) or rcheevos wasm. Render popups via a
  `uiRoot()` overlay (`raToast({title,desc,points,icon})`).

#### C. Per-console graphics — started
- ✅ `gfxFilterFor(sys)`/`saveGfxFilter()` (LS `gfxPresets`, like padPresets),
  applied in `routePlayGame`; `gfxPanel(sys)` from the in-game `🖼 Graphics`
  entry (Pixel-perfect / Smooth / CRT per console).
- Next: per-core internal-resolution + texture-filter options where EJS/core
  exposes them (N64 stays WebGL1).

### Research: PS2 / GameCube / Xbox feasibility (2026-09-16)

Owner asked to start researching bringing these systems (and their netplay)
into RetroVerse, with the existing per-console auto-mapped-controls pattern
(`CORE_SHOULDERS`/`CORE_TRIGGERS`/`CORE_STICKS` in app.js, `controlsPanel()`)
extended to them. Findings below are desk research only — **nothing
implemented, nothing installed**. Ranked by how real the path is:

**Xbox (original) — effectively not feasible today.** No WASM/browser port
exists, and none is in progress as far as could be found. The reference
emulator ([xemu](https://xemu.app/)) is QEMU-based — it dynamically
recompiles x86 machine code at runtime, which is fundamentally incompatible
with the browser sandbox's ban on self-modifying/JIT-generated code. This
isn't "hasn't been done yet", it's the same wall EmulatorJS itself cites for
why PS2/GameCube/Wii/3DS aren't on their roadmap either (GPU drivers, JIT,
RAM). Park this one; revisit only if WASM JIT sandboxing rules genuinely
change upstream (unlikely on any near-term horizon).

**PlayStation 2 — the most promising path, still early.** [Play!](https://github.com/jpd002/Play-)
(jpd002) has an actual, working WASM build with a public demo
(playjs.purei.org), built via Emscripten. ~49% of its ~2,642 tested games are
rated fully playable — real, but well below desktop PCSX2's compatibility, so
"PS2 games work" would need to become "*some* PS2 games work" as the honest
framing. It is **not** a libretro/EJS core — it has its own bespoke JS API,
so nothing about our current EJS wiring (`simulateInput`, `getState`/
`loadState`, `EJS_Buttons`, the whole netplay layer) carries over for free;
integrating it means a second, parallel "player" implementation alongside the
EJS one, and building netplay for it from scratch (no built-in netplay in
Play! itself — same host-authoritative-video or input-sync approach we
already built for EJS would need porting to Play!'s API, not reused as-is).

**GameCube — a narrower experimental path.** [wasm-dolphin](https://github.com/dougchansan/wasm-dolphin)
compiles upstream Dolphin via Emscripten with a custom PowerPC→WASM JIT and a
**WebGPU** presentation path. WebGPU is the catch for us specifically: Android
WebView's WebGPU support is still patchy/version-dependent, and the app is a
WebView wrapper — this could easily work in a desktop browser and not in the
Android app on the exact hardware it needs to work on. Best-documented result
is Super Smash Bros. Melee near-100% speed on a modern desktop browser;
broader GameCube/Wii compatibility beyond that isn't characterized. GPLv2+
licensing (same family as Dolphin) — fine for private/self-hosted use
(copyleft triggers on distribution, not on running it), just don't ship the
core as part of a distributed release without the sources.

**Controls auto-mapping, if any of this lands**: the existing pattern
(`CORE_SHOULDERS`/`CORE_TRIGGERS`/`CORE_STICKS` sets in app.js gate which
button groups `controlsPanel()`/`padSvg()` show per system; RetroPad slot ids
0-15 already cover face buttons, d-pad, shoulders, triggers, and both sticks)
extends cleanly in *shape* to PS2/GameCube/Xbox controllers — all three use a
D-pad + twin analog sticks + shoulders + triggers, same slot set as
N64/PSX/3DO already in `CORE_STICKS`. The real work isn't the mapping UI,
it's that neither Play! nor wasm-dolphin speaks the EJS `gameManager.
simulateInput(player, retropadId, value)` contract this app currently hooks
everywhere (netplay input included) — each would need its own input-binding
translation layer written from its own JS API outward.

**Bottom line (superseded below)**: PS2 (via Play!) is the only one worth a
real prototype spike if pursued via WASM — partial compatibility and real
integration work, but real. GameCube (via wasm-dolphin) is a maybe, gated on
Android WebView WebGPU support. Xbox isn't actionable with current browser
technology. None of the three have any existing netplay to build on that way.

#### Revised direction (2026-09-16, owner's idea): run the real emulators on
#### `shadow`, stream to the browser — this beats WASM across the board

Owner asked "wouldn't there be a way to run these consoles from my own
computer" instead of chasing partial WASM ports. **This is the better path.**
`shadow` has an **RTX 5070 (12GB)** — comfortably enough GPU for PCSX2,
Dolphin, and Xemu at full speed, and very likely Cemu (WiiU) and
Ryujinx-family (Switch) too for a lot of the library. That changes the whole
calculus versus the WASM research above:

- **Compatibility**: real PCSX2/Dolphin/Xemu/Cemu/Ryujinx instead of Play!'s
  ~49% or wasm-dolphin's one-well-supported-game state. This is the actual
  emulator, full stop.
- **How to get it into a browser tab**: [Selkies-GStreamer](https://github.com/selkies-project/selkies-gstreamer)
  — a real, actively maintained, GPU-accelerated Linux-desktop-to-browser
  WebRTC streaming platform (started at Google; the project's own pitch is
  "self-hosted GeForce Now/Stadia/Moonlight+Sunshine, but browser-based, no
  client install"). **We already have its one hard prerequisite**: a TURN
  server (`server/turn/`, set up for netplay). This is the concrete next
  step if this is pursued — a proof of concept would be: install one
  emulator (PCSX2 first, most requested), get Selkies streaming its window
  to a browser tab over the tailnet, confirm input round-trips.
- **Netplay, solved uniformly, independent of what each emulator supports
  natively**: this app already built (and just fixed the lag on) exactly the
  mechanism needed — host captures its own output, streams it over WebRTC,
  guest forwards input back (`npStartHostStream`/`npShowHostVideo`, N64's
  video-mirror mode). The *same trick* works for a native emulator's window
  instead of an EJS canvas: whoever's actually running PCSX2/Dolphin/Xemu on
  `shadow` is "host", everyone else watches that stream and forwards input,
  same as N64 does today. This sidesteps needing each emulator's own netplay
  entirely — important because it varies a lot:
  - **Dolphin's netplay is official, mature, and widely used** (the
    competitive Melee scene runs on it) — confirmed the owner's framing here.
  - **PCSX2's netplay is NOT what the owner assumed** — worth correcting:
    it was never officially merged; an unofficial fork exists, is limited to
    roughly seven fighting games, and the project is abandoned. For PS2,
    the host-stream approach isn't just the *easier* path, it's closer to
    the *only* general-purpose one.
  - **Xemu has no netplay feature at all.** Same conclusion — host-stream is
    the path, not "wait for Xemu to add it."
  - Two people who *both* separately install Dolphin (or PCSX2, for the
    handful of games its fork supports) can still use the emulator's own
    native netplay directly, peer to peer, with no involvement from this
    site at all — that's simply a "how to play" answer, not something to
    build, and stays the lower-latency option when both sides have it set up.
- **WiiU/Switch**: no WASM path exists for either (more demanding than
  GameCube/PS2, nobody's attempted it) — but the Selkies-streaming answer
  applies identically. Cemu and Switch emulators are both GPU-heavy;
  whether "most of the library at full speed" holds on an RTX 5070 needs
  actually trying it, but it's a plausible target, not a stretch.

**Update (2026-09-16, same day): validated, not just proposed.** Owner said
go ahead. Installed `nvidia-container-toolkit`, configured Docker's NVIDIA
runtime, built a Selkies+PCSX2 container
(`server/selkies-ps2/`, Dockerfile + README with full details and gotchas).
**Confirmed working end-to-end**: PCSX2 auto-detected the real BIOS and
scanned 400+ real games straight from the owner's own mounted game drive
(no copy/download step — this was an explicit requirement), and a launched
game (Bully) ran at native 640x448 / Vulkan / **60 FPS / 100% speed**,
reachable over the tailnet. This is no longer "maybe" — it works, on this
hardware, today. **Still not done**: wiring it into RetroVerse's UI (right
now it's a standalone container reached directly, nothing in `app.js` links
to it), a `tailscale serve` URL, and a separate config volume instead of
sharing the host desktop's PCSX2 config. See the README for the full list.
The same container shape should generalize to Dolphin/Xemu/Cemu/Switch —
untried so far, PS2 was the one proven end-to-end.

### Roadmap: Big Screen mode through ES-DE (owner request, 2026-12-11)

Add a Big Screen option in Play that streams ES-DE on this Linux PC as a
controller-driven launcher for the installed emulators. This is roadmap work,
not part of the catalog / launch-feedback / controller-setup delivery.

- Phone support is required: responsive launch controls, portrait/landscape
  handling, readable menus, a touch-input plan and Bluetooth/USB controllers.
- Start with a dedicated streamed session so navigating ES-DE does not take
  over the owner's working desktop. Reuse the existing tailnet-only streaming
  and authentication; never expose a public desktop.
- Check which existing ES-DE systems and emulator commands can work in that
  session. The host already has `~/ES-DE/custom_systems/es_systems.xml` and
  `es_find_rules.xml`; do not reinstall or replace that library blindly.
- Closing a game should return to ES-DE. Leaving Big Screen should terminate
  that session's game and launcher, with explicit quit confirmation.
- Define single-session ownership, Watch / Player 2 behaviour, audio, controller
  handoff and touch navigation before implementation. Verify on a real phone.

### Follow-up: PS3 blank stream tab / unexpected stopped message (2026-12-11)

Owner observed a PS3 launch opening a blank tab, followed by “Emulator stopped”
on returning to the progress popup. Keep this open until the user-facing flow
is verified independently of automated tests. Test cancellation, old-tab close,
newer session takeover, popup navigation, audio startup and real-phone behaviour.
Automated stop requests overlapped the owner's testing in this session, so their
observed symptom is not proof of a remaining RPCS3 boot failure. New browser stop
requests must carry the launch ID and must not stop a newer game. Avoid concurrent
live emulator tests while the owner is testing.

## Platform expansion requested by owner — 2026-12-11

Add these to the future platform inventory, after the current PS3 and Big Screen
work. These are requested targets, not claims that a working emulator or a
launchable local game has been verified.

- **PlayStation 4:** inspect the existing local launcher/emulator configuration,
  select a known working owned title, then prove boot, input, audio, streaming,
  quit and return-to-ES-DE. Expose only verified launchable entries.
- **PlayStation 5:** verify what the installed local tools actually support
  before adding a Play button. Require a reproducible game boot; a launcher,
  system listing or executable appearing in ES-DE is insufficient.
- **Nintendo Switch 2:** inventory the owner's local setup and validate a real
  launch path first. Keep compatibility and availability explicit per title.
- **Nintendo 3DS:** already has the Panda3DS streamed-console path (:8727).
  Include it in real-game, phone/controller and Big Screen return-flow testing;
  this is validation/completion work rather than a missing-system implementation.
- **GTA6 through LarpCity on this PC:** inspect the owner's LarpCity installation
  and determine the actual supported game launch method, availability, input and
  streaming path. Treat this as a title/launcher integration, not a new console.
  Do not claim it is playable until the full local and remote flow is demonstrated.

For every additional platform, record: local executable and version, game source
path, supported game formats, a dated tested title, hardware/renderer, controller
and phone behaviour, saves, cleanup and return-to-launcher behaviour. Add a
platform-specific status when the capability check is complete; unverified
platforms must not inflate the playable-system count.
