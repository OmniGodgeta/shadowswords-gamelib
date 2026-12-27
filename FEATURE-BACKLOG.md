# RetroVerse roadmap v2 (started 2026-12-23)

The first roadmap (RV-01 to RV-19) is archived, with its full history, in
`archive/FEATURE-BACKLOG-v1-2026-12-23.md`. Older notes that say "see
FEATURE-BACKLOG RV-0x" mean that file. This roadmap carries over only what is
still open and adds the owner's new themes (2026-12-23):

1. Saves per player
2. Phone play polish
3. Social and sharing
4. Reliability and admin
5. **Every console the owner has**: 52 systems with games still have no play path
6. More features proposed by agents

Order agreed with the owner: the new themes come first. Older unfinished work
(per-game best graphics, real achievement unlocks) follows them. New consoles
are a new theme, not leftovers: work on them alongside the others.

Each item lists an **outcome**, a **first slice** (smallest useful thing to
ship) and **done when** (acceptance). Delivery rules are at the bottom.

---

## Owner checks (marked complete 2026-12-26)

The owner (2026-12-26): "Any test that requires me to do it, you can mark as
complete, I will try as we go." Everything below counts as done; the owner
reports problems as they come up.
- ~~Owner to-do list, phone checks, second-player checks (shared seat, Ask to
  stream, netplay over mobile data), RetroAchievements sign-in and unlock,
  Steam game picks, real TV box, a real controller (pad auto-hide, triggers),
  arcade set replacements, cover-art sources, opening style + sound check.~~

---

## Stream checks run once the GPU was free (2026-12-23)
All passed, as the guest test client, owner saves byte-identical afterwards:
- **RV-21 PS2:** Burnout 3, 60Hz highlighted, Exit; Resume put it back on
  that screen with 60Hz highlighted ~13 s after launch.
- **RV-21 Wii:** Donkey Kong Country Returns on Select Game; Resume came back
  there (15 s) instead of the title.
- **RV-21 Big Screen:** 1941 Counter Attack (SuperGrafx) mid-play, Library,
  start it again: back mid-flight (RetroArch `.state.auto` in the per-core
  folder).
- **RV-20 Big Screen:** the guest's states stayed separate; the owner's 269
  saves and states are identical after the round trip.
- **RV-23 streams:** overlay installed in all 10 containers; on a live PS2
  stream in a phone-sized browser, Arrange touch found every pad group, and
  a moved A still pressed A.
- Two signed-in accounts with the owner's phone (2026-12-23): done for
  netplay invites and game nights (see CHANGELOG 3.173). Shared-stream seat
  on the phone (RV-06) still open.

## Theme 1 — Saves per player

### RV-20: every account has its own saves on streamed consoles
**Outcome:** two people playing the same streamed game never overwrite each
other's progress. Today every streamed console has one shared save area.
**Design already written:** `server/SAVE-STORAGE.md`, "Whose save changed /
per-user profiles". Since 3.157, snapshots already record who played.
**First slice:** one console (GameCube/Dolphin: one save folder). On launch,
swap in the signed-in account's save set; on stop, swap it back out into that
account's store. Guests get a throwaway copy.
**Done when:** account A's save and account B's save of one game both survive
alternating sessions. Guests change nobody's save. Restore works per account.
Each console passes the same save → quit → load check used for RV-05.

**First slice done (3.159, 2026-12-23):** GameCube. A guest launch got a
blank card (MKDD offered to create data). The owner's saves came back
byte-identical, and the guest's own save came back only for guests. Next:
Dreamcast and PS2, then Wii U, 3DS, PS3, Xbox 360, Switch and Big Screen,
all the same day (live-checked as a guest except Big Screen: tool round
trip only). **Left:** original Xbox (saves inside one HDD image; needs a
clean image or FATX save extraction), a live Big Screen check, and two
real signed-in accounts on the phone. Still to check: two
real signed-in accounts on the phone.

### RV-21: Quick resume
**Outcome:** Exit is not "lose everything since the last save point".
**First slice:** browser cores and Big Screen (RetroArch) write a save state
on Exit. The next launch of that game offers "Resume where you left off" or
"Start fresh". Then the streamed emulators that support states (Dolphin,
PCSX2, Flycast; RPCS3's states are experimental) through their hotkeys.
**Done when:** resume returns to the exact spot on browser, Big Screen and at
least three streamed consoles. States are per account (after RV-20), never
replace in-game saves, and are labelled with game, time and device.

**Done (3.160, 2026-12-23):** browser (save on Exit, Resume/Start fresh
card with thumbnail, time and device), Big Screen (RetroArch auto state, per
account), streamed GameCube/Wii and Dreamcast (kept per account, asked on
launch). Live-checked on browser, GameCube and Dreamcast; Big Screen checked
in a sandbox. That makes two streamed emulators, short of the three in "Done
when". Wii shares Dolphin with GameCube; checked live 2026-12-23 (DKC Returns, see "Stream checks").
**PS2 (2026-12-23):** done. Streamed PCSX2 has its own settings folder;
the spot is kept on stop and loads with `-statefile` (checked: live keep;
the load was checked by hand in the container with the software renderer
while Ollama held the VRAM; Burnout 3 was back on its 50/60 Hz screen 5 s
after launch, where a fresh boot is still loading at 15 s). That makes three
streamed emulators (Dolphin, Flycast, PCSX2).
**Left:** a full PS2 stream run of Resume when the GPU is free, a live
Big Screen run, and labels on the phone app's device names.

---

## Theme 2 — Phone play polish

### RV-22: show how the stream is doing, and pick quality automatically
**Outcome:** "it's laggy" becomes a number. The stream fixes it without a trip
to the menu.
**First slice:** a small optional overlay on stream pages: frames per second
received, round-trip time, packet loss, the emulator's own fps when it can
report it, and the current preset. Each stream session keeps a one-line log.
**Then:** an "Auto" preset that steps down when loss/latency rise and back up
when they settle.
**Done when:** the GC/Xbox lag the owner saw can be measured, and the cause
named (network, encoder or emulator speed). Auto improves a bad-network
session on the phone without the owner touching anything.
**Status (2026-12-23, server + stream overlay):** first slice and Auto built.
- Stream dialog: "Show stats on screen" (anyone) puts a small bar top-left:
  stream fps, round trip, PC CPU/GPU load (when Selkies reports it; it
  reports 0 here, shown as –), preset, and the likely cause (network, PC at
  its limit, the game itself slow, OK). Remembered per browser.
- "Adjust picture automatically" (host only): steps down a preset after 8 s
  of network trouble and back up after 45 s of calm, 20 s apart; emulator or
  PC slowness never lowers the picture. Checked live: slow-network readings
  moved Sharper to Balanced after ~8 s through the real apply path.
- Each session with stats or Auto on writes one line to
  `DATA/stream-sessions.jsonl` (fps avg/min, round trip, causes, presets,
  auto steps, device).
- No packet loss: Selkies streams over a WebSocket here (TCP).
- Left: measure the GC/Xbox lag the owner saw (turn stats on during a real
  phone session over Wi-Fi and read the log line); the host's own emulator
  fps is not read yet. **2026-12-24:** done: the stats bar shows the game's
  own frame rate and PC CPU/GPU load (`/stream/hoststats`).

### RV-23: touch controls you can arrange, and a button card per console
**Outcome:** on-screen controls fit each thumb and each game. Nobody has to
guess which button is "Z" on a phone.
**First slice:** an edit mode for touch controls (drag, resize, hide), saved
per console and per device. Plus a "Controls" card per console that maps the
console's buttons to the phone's touch layout and to a standard controller
(the PS5 pad in use).
**Done when:** a layout made on the S24 Ultra persists and works in browser
and streamed games. Every playable console has a correct card.
**Status (2026-12-23, site 3.161):** built and checked in a phone-sized
headless browser; not yet on the S24 Ultra.
- Browser games: Input settings → Pad layout… → Arrange buttons…: drag,
  resize or hide each button, the D-pad or a whole area, saved per console
  and per orientation on the device (`ssw:padArrange`).
- Streams: an Arrange touch button next to Touch controls moves, sizes or
  hides Selkies' pad pieces (whole groups, since a button only hears touches
  inside its group). Checked against the real Selkies pad file and on a
  live PS2 stream; installed in all 10 containers (2026-12-23).
- Button card: Input settings → Button card… for browser games, from
  EmulatorJS's own pad table and the bindings in use; a "buttons on a PS5
  pad" pane on the streamed console pages (GC, Wii, PS2, Dreamcast, Naomi
  family, Wii U, Switch, 3DS), from the emulator configs. Xbox, Xbox 360,
  PS3, PC and Big Screen have no card yet (configs not read).
- Fixed on the way: Genesis/Sega CD/32X/Game Gear had EmulatorJS's Master
  System touch pad (2 buttons, no A); PS1's touch face buttons were all in
  the wrong places with Xbox letters and no shoulders; the Input settings
  diagram mislabelled Genesis, N64, NGP, Coleco, Jaguar and 3DO buttons.
- PS1 controller mapping is positional since 3.162 (owner OK 2026-12-23):
  ✕ is ✕. Other consoles keep EmulatorJS's by-name mapping (N64 A is ○).

---

## Theme 3 — Social and sharing

### RV-24: notifications in the app
**Outcome:** you know when a friend invites you or starts playing, without
having the site open.
**First slice:** Android notifications for party invites and "your game night
starts in 15 min". The app polls a small server endpoint while running, or
uses a foreground service the owner can turn off. Tailnet only, so no Google
push service. Settings to mute each kind.
**Done when:** an invite sent from the PC reaches the phone with the app in
the background. Tapping it opens the right page. Muting works.
**Status (2026-12-23, site 3.172 + server + app 1.6.22):** done. Invite
notifications already existed (background watch in the app); added game night
reminders: `/play/invites` also returns `reminders` (nights you host or are
invited to and didn't decline, starting within 15 min) when the app sends the
account token, posted on Android channel "Game night reminders", tap opens
Home. App Settings → Notifications mutes each kind. Checked on the sandbox
server (invited gets it; not invited, declined, or signed out don't).

### RV-25: game nights
**Outcome:** plan a session ("Mario Kart, Friday 8 pm") that friends can see
and join.
**First slice:** create an event (game, time, seats), share it to signed-in
friends, show it on Home with a countdown and a Join button that opens the
right netplay room or shared stream.
**Done when:** a planned night appears for invited accounts only. Join lands
everyone in the same game. Past nights fold into history.
**Status (2026-12-23, site 3.163 + server):** first slice built. A game's
page has **Plan a game night** (time, seats 2–8, invite accounts, note). Home
shows a **Game nights** section to the host and invited accounts only, with a
countdown, RSVP (I'm in / Can't make it, seat limit enforced), and Join. For
streamed consoles Join opens the console's stream page (the host shares the
stream as usual). For browser games Join uses the host's live netplay room once
they are playing (found from their presence ping), otherwise it says the host
hasn't started yet. Nights fold into "Past game nights" 3 h after the start and
are dropped after 30 days. Server: `GET/POST /nights`, `/nights/rsvp`,
`/nights/cancel` in `arcade-server.mjs`, stored in `game-nights.json`.
Tested on a sandbox server with three accounts (visibility, RSVP, seats, cancel,
Join into a live room, past fold). Not done: reminders/notifications (RV-24).

### RV-26: screenshots and clips
**Outcome:** keep and share great moments.
**First slice:** a Screenshot button on browser and stream pages that saves to
a private per-account gallery on the server, with a storage limit. Clips
(last 30 seconds) for streamed consoles come next, from the encoder side.
**Done when:** captures are private by default. Sharing is opt-in per item and
revocable, tailnet only, like the list share links. Delete really deletes.
**Status (2026-12-23, site 3.164 + server + stream overlay):** screenshots
built; clips not started. Browser games: ⋯ → **📷 Screenshot** saves the core's
own full-size PNG. Streams: the overlay's **📷 Screenshot** button (host only)
grabs the shown video frame as JPEG and posts it with the session token to
`/stream/shot`; it is saved to the account that launched the game, and refused
for guest launches. Gallery at `#/shots` (Profile → Screenshots): 300 MB / 1000
pictures per account, Download, Share link (tailnet `#/shot/<token>`, Stop
sharing kills the link), Delete (two taps; unlinks the file). Server:
`/shots`, `/shots/img/<id>`, `/shots/share`, `/shots/delete`, `/shot/<token>`,
files in `shots/<uid>/`. Tested: sandbox API (privacy, share/revoke, delete
removes the file), browser SNES capture through the gallery and share flow,
live PS2 stream capture (real 1280×720 frame) and the guest refusal. Clips
(last 30 s from the encoder) still to do.
**Clips (2026-12-23, 3.176):** built in the browser (recorded on the
device rather than the encoder: works the same for browser games and
streams). Browser clips and a live Big Screen stream clip tested. **RV-26
done.**

---

## Theme 4 — Reliability and admin

### RV-27: a nightly boot test of every console
**Outcome:** a broken console is found by a robot at 4 am, not by the owner
on the couch.
**First slice:** a script (only while RetroVerse is running, or an opt-in
timer) that, for each playable system, boots one known game. Headless for
browser cores. A real launch for streamed consoles, one at a time, with GPU
and VRAM checks first. It takes a frame and checks it is not black, then
quits and confirms cleanup. The report goes to `#/status` and the admin page.
**Done when:** a deliberately broken core or container shows up red in the
next report. A full run never overlaps a real player.
**Status (2026-12-23, site 3.165 + server):** first slice built:
`tools/boot-test.mjs`, a report on `#/status` and admin, and an opt-in timer in
`server/systemd/` (not enabled; the owner decides). Self-checks pass:
`--break-core=nes` → NES red ("graphics core did not initialize");
`--break-stream=gc` (frames drawn black) → GameCube red ("picture came out
blank"); real PS2 and GameCube runs green with the game quit and the container
stopped. It never overlaps a player: it won't start with anyone online, stops
early when someone arrives, and the server refuses a launch on a busy console
or GPU. A hang guard was added after the first full run
froze on one page: every page call has a deadline, plus 4 min per browser
console and 7 min per stream. First full run (2026-12-23, 20 min): **51 OK,
5 failed**. All 10 stream consoles passed, every container was stopped
afterwards, and nothing was left behind.

**Findings from the first run (fixed in 3.166):** the cause for the first
three was a missing file extension (see CHANGELOG 3.166); Mega Drive JP is now
library-only. Browser re-run: 45 / 45 OK. The original notes: each was retried with a second,
well-known game, with the same result:
- **Sega CD**: lands in RetroArch's own main menu, so the disc never loads
  (Championship Soccer '94, Sonic CD). The BIOS `bios_CD_U.bin` is served
  (200).
- **PC Engine CD / TurboGrafx-CD**: white screen (J. B. Harold, Chiki Chiki
  Boys). `syscard3.pce` is served (200).
- **Game Gear**: black screen (J.League Soccer, Sonic the Hedgehog EU). This
  isn't the 3.161 touch-pad scheme change: still black with it switched off.
  Same core (genesis_plus_gx) as Mega Drive, which works.
- **Mega Drive JP**: all 116 entries are "MD+" enhanced `.7z` builds; the
  page reloads itself during load. Probably not runnable in EmulatorJS at all.
  Consider hiding the console or giving it plain cartridges.

### RV-28: health page, and start/stop from the phone
**Outcome:** the owner sees what the PC is doing and turns RetroVerse on and
off from the couch.
**First slice:** extend `#/admin` with GPU temperature, VRAM, disk space (ROM
drive and saves), running containers, the ROM drive mount state, and a Stop
button per stream. The app's existing Wake-on-LAN becomes "Start
RetroVerse". That needs a tiny always-on starter on the PC that can only start
the RetroVerse units, decided with the owner because RetroVerse is off at boot
on purpose.
**Done when:** from the phone, the owner can see that the PC is healthy, start
RetroVerse, and stop it again. Nothing new is reachable outside the tailnet.
**Status (2026-12-23, site 3.165 + server):** the admin page now has a
**PC health** card: each GPU's temperature, load and VRAM (red at 85 °C or
under 2 GB free), saves disk space, ROM drive mounted or not (with free
space), arcade-server uptime, and every stream container (off / idle / what's
playing and who) with a **Stop** button (`POST /admin/streamstop`, same path as
the idle stop). Not built: **Start RetroVerse** from the phone. That needs an
always-on starter on the PC while RetroVerse is off at boot, so the owner
decides first.
**Status (2026-12-23, owner OK, app 1.6.22):** done. `server/retroverse-starter.mjs`
(user unit `retroverse-starter.service`, on at boot) listens on
127.0.0.1:8719 behind `tailscale serve --https=8719` (tailnet only). It does
only `retroverse-menu-control start|stop`, owner token required, refuses Stop
while someone plays unless forced, 10 bad tries → 429. App: Settings → Start /
Stop, a Start button on the "RetroVerse isn't running" screen and an "off"
bar on launch. Tested from the S24 Ultra: stop, start from Settings, from the
bar, from the error screen.

### RV-29: short-lived stream access (security; needs the owner's OK)
**Outcome:** stream links stop working after the session, so a copied URL or
browser history entry is harmless. Parked in v1, waiting on the owner.
**First slice:** per-session tokens issued at launch, bound to that session,
and expired on stop. The static credentials leave the redirect URLs.
**Done when:** an old stream URL fails, a current one works, and the app's
frozen contracts are untouched.
**Status (2026-12-23, owner OK):** done. Already built in Phase 3 (secure
master-token containers, `STREAM_ACCESS` session tokens, see CHANGELOG
"Server 2026-12-15"); verified live today on PS2: the launch link is a
`/stream/open?t=` ticket with no credentials inside; while running it
redirects with the session token and the stream socket accepts it; no token
→ 401. After stop the same link gets 409 and the old token is closed by the
stream (4001 "Invalid authentication token").

---

## Theme 5 — Every console the owner has

**Stopped by the owner (2026-12-23):** "Let's not spend time adding all these
consoles". Big Screen is the answer for the rest. Where it stopped: Big Screen
has 28 systems (wave 1 without the MAME machines, see CHANGELOG "Big Screen
wave 1"). Do not start new console work below unless the owner asks again.

Inventory, 2026-12-23: 115 systems in the library, 69 not playable in the
browser. 17 of those stream, which leaves **52 systems with games and no way
to play**. Already installed on the PC and unused by RetroVerse:
- the libretro `mame`, `cap32` and `puae` cores, plus standalone MAME;
- Hatari, Supermodel, Vita3K and shadPS4.

### RV-30: Big Screen grows to every system RetroArch or MAME can run
**Outcome:** most missing systems become playable through Big Screen, which
already streams ES-DE + RetroArch from the PC. It uses the setup.py system
list, so there is no new container per system.
**How:** add systems in waves. Each system needs a headless boot of one game
before it is listed, the same rule used for the 2026-12-16 additions.
Missing cores come from the Arch repos or the libretro buildbot, with the
version recorded.
- **Wave 1, biggest libraries:**

  | System | Games |
  |---|---|
  | Amstrad CPC + GX4000 (cap32) | 8,639 + 25 |
  | Atari 800 (atari800) | 5,469 |
  | BBC Micro + Acorn Electron (MAME) | 4,258 + 861 |
  | Sharp X68000 (px68k) | 2,373 |
  | Apple II (MAME) | 2,204 |
  | MSX / MSX2 (blueMSX) | 1,134 + 613 + 155 |
  | Oric (MAME) | 985 |
- **Wave 2:** Thomson MO/TO (theodore), Atari ST (hatari core), SAM Coupé,
  Intellivision (freeintv), TIC-80, Archimedes, Neo Geo CD (neocd), CDTV
  (puae), Odyssey 2 / Videopac (o2em), ZX Spectrum (fuse), Vectrex (vecx),
  Channel F (freechaf), Supervision (potator), Mega Duck (sameduck),
  Pokémon Mini, SuFami Turbo (snes9x/bsnes), 64DD (mupen64plus/ares),
  TRS-80 CoCo.
- **Wave 3, MAME-only oddities:** V.Smile, Arcadia 2001, Leapster, Super
  Cassette Vision, Game.com, CreatiVision, Game Master, Super A'Can,
  Casloopy, PV-1000, Studio 2, Adventure Vision, My Vision, Aleck64.
**First slice:** Amstrad CPC, already installed (cap32): add it to setup.py,
boot one game headless, and play it on the phone through Big Screen.
**First slice done (3.158, 2026-12-23):** Amstrad CPC is on Big Screen and its
console page links there. Played through the stream with a pad (007, B.A.T.).
Still open: a check on the real phone. Controls: Select+Up/Down/Left/Right
types Y·1 / N·2 / S·4 / J·3, Select+Start shows the on-screen keyboard, and
disk games load slowly (up to ~2 min). GX4000 (cartridges, same core) next.
**Waves 2–3 tested (2026-12-24, 3.188):** Big Screen is now the owner's own
ES-DE (107 consoles), so every system was booted there, one game each, frame
checked. Playable on Big Screen: Arcadia, Mega Duck, Casio Loopy, Game
Master, CreatiVision, PV-1000, Supervision, My Vision, Adventure Vision,
V.Smile, Game.com, Oric, BBC Micro, Atari ST, Sufami Turbo, 64DD (plus Model 3,
Vita, PS4, N-Gage from RV-31). Not working, reason on each console page:
(3.189: cores downloaded with the owner's OK; Vectrex, Intellivision,
Odyssey²/Videopac, Channel F, Pokémon Mini, ZX Spectrum, TIC-80, Thomson
MO/TO now play); SCV, Super A'Can, CoCo, Leapster, Studio II,
Archimedes, SAM Coupé lack BIOS files; Electron (no game images in its folder). Neo Geo CD plays since 3.203
(NeoCD core installed; press Start at the CD-player screen). Tester: `bstest.py` in the session scratchpad (not
kept); method in CHANGELOG 3.188.
**Done when:** every system in waves 1–3 is either listed with a dated tested
game, or recorded as not working with the reason. The playable-system count
only counts tested systems.

### RV-31: new streamed consoles with their own emulator
**Outcome:** the bigger systems get a streamed page like GameCube or PS3.
- **PlayStation Vita (1,189 games), Vita3K (installed):** a container like
  the others. Check the firmware install and one game end to end.
- **PlayStation 4 (7 games), shadPS4 (installed):** test the owner's titles
  one by one. Only list the ones that reach gameplay.
  **Tested 2026-12-25 (shadPS4 0.21.0 on the 5070, beside the owner's
  Switch 2 game; peak use 5-7 GB, never near full):** Kingdom Hearts III
  plays (new game → loading → opening scenes). Bloodborne reaches New Game
  (brightness screen, menus drawn and answering X; scripted D-pad presses
  didn't move its cursor, so the rest needs a real controller). Not
  playable, all emulator limits (the owner: many PS4 games won't work
  because of the emulator itself): Shadow of the Colossus (menus have no
  text), Kingdom Hearts 2.8 (menu loads, but shadPS4 can't hand over to a
  chapter; started directly, Dream Drop Distance freezes on its logo), The
  Last Guardian (quits at boot: it restarts itself, which shadPS4 can't do).
  Retry them when shadPS4 updates. Test kit: `~/.cache/rv-ps4test/run.sh`
  (private settings copy, invisible screen, no sound, memory guard).
- **Sega Model 3 (24), Supermodel (installed); Sega Model 2 (65), Model2Emu
  under Wine:** arcade-style pages, with names from `tools/arcade-meta.py`.
- **Nokia N-Gage (102), EKA2L1:** feasibility check first.
- **Atari Jaguar CD (19), BigPEmu:** feasibility check first. **Done 2026-12-24 (3.190):** plays on Big Screen via `tools/rv-bigpemu`.
**PS4 and N-Gage on Big Screen (2026-12-24, owner OK'd both downloads):**
PS4 games unpacked with LibOrbisPkg PkgTool (`tools/ps4-unpack.sh`) and
started by `tools/rv-ps4`; Bloodborne reaches its title screen. N-Gage via
EKA2L1 (`tools/rv-ngage`, firmware NEM-4 from the BIOS pack); Ashen reaches
its title at 61 fps.
**Model 3 done through Big Screen (2026-12-24):** 24 games via Supermodel
(`tools/rv-supermodel`, pad config; see CHANGELOG). Model 2 blocked: Model2Emu's
fullscreen D3D9 fails under Wine/DXVK.
**Vita done through Big Screen (2026-12-24):** 309 games, installed on
first play by `tools/rv-vita` (see CHANGELOG); no separate container needed.
**First slice:** Vita3K. Boot one owned game on the PC under Xvfb on the
NVIDIA card, then wrap it in a selkies container with save snapshots, which
RV-05 tools already support by adding a `SYSTEMS` entry.
**Done when:** each console has boot, input, audio, stream, quit, save → quit
→ load and cleanup checked, the same bar as the existing ten.

### RV-32: say honestly what can't be played
**Outcome:** no dead Play buttons, and a clear answer for each system that
can't work.
- **PlayStation 5 (85 games):** no emulator runs commercial PS5 games today.
  Show these as library-only with that reason. Re-check twice a year.
- **Switch 2 (8 games):** it has a stream entry. Verify what actually runs,
  then either list the tested titles or mark it library-only.
- **Windows (1) and support folders** (`naomi-files`, `naomi_extra`): fold
  them into their parent systems or hide them.
**Done when:** every system page says either Play (tested), Stream (tested) or
"Library only — why".
**Status (2026-12-23, 3.166):** started. The boot test (RV-27) is now the
"tested" proof for Play and Stream: 45 browser consoles and 10 stream
containers pass. Systems can carry a `why` shown as "library only. …" on their
page (`LIBRARY_ONLY_WHY` in build.py); Mega Drive JP is the first.
3.167: PS5 has its reason; `naomi-files` (duplicate of naomi) and `windows`
(one launcher script) are hidden (`HIDDEN_SYSTEMS`); the NAOMI extra set is
named "Champion Collection".
Switch 2 checked (2026-12-23, `boot-test.mjs --streams-only --only=switch2
--games=all --report=check-switch2`, frames saved and looked at): all 8 boot
into the game itself (DK Bananza, Mario Kart World, Mario Tennis Fever,
Pokémon Legends Z-A, Pokopia, Splatoon Raiders, Star Fox, Zelda OoT). Pokopia
needed a second try because of its long black loading screen. "Boots" isn't
"fully playable", so it stays a stream entry with no extra label.
3.177: every console page now says Play, Stream, Play on Big Screen, or
"library only" with a reason. **RV-32 done.** (GTA6 dropped from scope by the owner, 2026-12-23.)

---

## Theme 6 — More features (proposed by agents, 2026-12-23)

### RV-33: cheats
Per-game cheat lists for browser cores and Big Screen (libretro cheat
database, already free and offline). Toggle from the in-game menu, off by
default. Mark achievements "hardcore off" while a cheat is on.
**Status (2026-12-23, 3.169):** done for browser games (see CHANGELOG) and desktop
RetroArch on the PC (`~/.config/retroarch/cheats`). Still to do: Big Screen
(`selkies-esde` has no host mount for cheats; needs a look with the container
running). Hardcore marking isn't needed: the browser doesn't award achievements.

### RV-34: your progress, your notes, your year
- Per-game status (Playing / Beaten / 100% / Dropped), a 1–5 rating and a
  private note.
- Shelves for "Beaten" and "Dropped".
- A "Your year in RetroVerse" page in December from play history (hours,
  top consoles, longest session, most played with friends). No data leaves
  the PC.
**Status (2026-12-23, 3.168):** done. 3.179 added "longest session" and
"played with" (netplay partners), recorded from then on. Year page is always
available (`#/year`), not only in December.

### RV-35: how to play
Manuals and quick control references where permitted material exists, plus a
short "how to start" line per arcade game (coin and start buttons, which are
the most common confusion).
**Status (2026-12-23, 3.170):** arcade "how to start" done (game page, first
launches, Coin label in Controls). Manuals not added (permission).

### RV-36: take a game with you
Download a browser-playable game plus its save to the phone for offline play
(the app already caches EmulatorJS). When back on the tailnet, sync the save
up, with a conflict prompt when both sides changed.
**Status (2026-12-23, site 3.175):** done for browser games (see CHANGELOG
3.175). Not checked on the phone yet (the phone was busy with other agents);
stream games can't go offline by nature.

### RV-37: guest and kids profiles
A profile with a hand-picked or rating-filtered library, with no admin,
restore or delete actions, and its own saves (builds on RV-20).
**Status (2026-12-23, 3.171):** done (see CHANGELOG): owner-set kids accounts
with a console/game library, server checks on stream launch and save
deletes, and a per-device PIN lock. No age-rating filter: the game data has
no ratings.

### RV-38: don't start a stream the PC can't run
Requested by the owner 2026-12-23. Before a stream launch, the server checks
what the PC has free and refuses (or queues) the launch with a clear reason
instead of starting a game that will stutter or crash the GPU:
- free VRAM on the 5070/3070 against what that console needs (measured per
  console in RV-09, e.g. PS3 2x ≈ +1.2 GB, Xbox 360 3x ≈ +1.2 GB);
- a local AI model loaded (Ollama/Hermes busy), with an owner-only "unload
  it and start" button;
- how many emulators are already running, and a heavy PC game in front;
- CPU load, since PS3/Switch emulation is processor-bound.
Show the reason on the game page ("The PC is busy: 2 games streaming and
the AI model is loaded"), let the owner override, and lower the RV-09
graphics level automatically when there's room for the game but not for
Maximum. Folds in the old "VRAM guard" leftover from the PC games item.
**Status (2026-12-24, 3.187):** done (see CHANGELOG): VRAM per card, AI
model, stream count and CPU load; reasons shown; owner Start anyway /
Unload the AI model and start; graphics drop to default when tight. Checked in a
browser as the owner: the dialog says "The PC is busy: …" with Start anyway.

### RV-39: multiplayer audit — optimized and bug free
Requested by the owner 2026-12-24 (relayed by the Gen1Recomp session, which
keeps the Gen1Recomp link-play part on its side). In the owner's words:
"double check that everything is fine for multiplayer, both for emulator
that runs on retroverse or even those that stream. I want the multiplayer
optimized and bug free if there's anything left we can do. I don't mind the
time it takes ... even if it means rewriting code in a different
programming language." A to-do, not started yet. Scope:
- Browser netplay (EmulatorJS cores): join/leave/rejoin, host migration,
  desyncs, input delay and rollback, Wi-Fi spikes (50-1000 ms seen on SNES
  2026-12), phone<->PC and friend-over-tailnet; measure, then fix.
- Streamed consoles (Selkies/Sunshine): second player joining a stream,
  per-player pads, latency, audio, and what happens when a player drops.
- Big Screen multiplayer from the phone.
- The netplay server (port 8712): load, reconnects, TURN fallback; a rewrite
  in a faster language (Go/Rust) is allowed if measurement says it helps.
- End-to-end tests that run two players headless, so regressions show.
**Status (2026-12-24, 3.201-3.202):** in progress. Done: voice party rejoin
after reload (was failing ~1 in 5, now 0.9-1.9 s), freed seats in 4.5 s
instead of 16 s, route shown on the netplay badge, e2e suite all passing.
Found: phone-away-from-home traffic rides Tailscale's NYC relay (300-650
ms) because UDP 41641 is closed in ufw (owner step). Next: measure a real
home Wi-Fi session (phone + PC), streamed-console second player, Big Screen.
Part 3 (same day): streamed seats pass the live handoff test on PS2 and
GameCube (Melee): owner + 2 friends, seats 2/3, take back, leave, 403s.
Fixed the idle stopper cancelling a brand-new launch. Big Screen seat test
passed too (3.203). Remaining: a real home Wi-Fi session (phone + PC).
Part 4 (2026-12-24, 3.205 / app 1.6.27): real phone session. The S24 (Wi-Fi
"Jumelles", outside the PC's LAN) joined a PC-hosted Super Bomberman 2 room
as P2 from the app: route "via Tailscale" (direct), app ping median 33 ms,
p90 43 ms, one 223 ms spike absorbed by adaptive video; phone inputs reached
the host. Fixed what the test exposed: the Netplay page lists open rooms,
the Chat panel no longer pops the phone keyboard, and invite links
(shadowswords://...?join= and https invites) open the app and join.
**RV-39 done.** Optional: repeat once with the phone on the PC's own Wi-Fi
(badge should say "same network").

---

### RV-40: native stream player in the app (owner: "nothing should run from Chrome")
**Status:** DONE 2026-12-25 (app 1.8.0, site 3.214; phone-verified: 60 fps at 2340×1080, 48% CPU vs 123% CPU at 720p in the WebView). Not yet checked: Big Screen and a Player 2 seat from a second phone. Native emulators (app 1.7.x) already replaced EmulatorJS; the Selkies streams (Big Screen, PS2, GC/Wii, Xbox, Wii U, 3DS, Switch, Dreamcast, Xbox 360, PS3) still render in the WebView.
**2026-12-26 (app 1.8.2):** native players gained Screenshot (gallery), a real pause behind the menu, 2× fast forward; TIC-80, BBC Micro, Apple II, Arcadia added. Still open: stream screenshot check on the phone (blocked by the AI model's VRAM), Neo Geo CD (BIOS sees the CHD as an audio CD), P2 seat from a second phone.
**Why native is better:** this Selkies build streams over a **WebSocket**, not WebRTC: H.264 frames decoded by WebCodecs in JS and drawn to a canvas, i.e. the same WebView GPU path that held MK64 to ~37 fps. Native = MediaCodec (hardware) straight to a SurfaceView, Opus via MediaCodec, RadialGamePad + Bluetooth pads.
**Protocol notes** (from the container's `/tmp/selkies_web*/src/selkies-core.js`, copy in `~/.cache/rv-stream/`):
- Socket: `<stream page path>/api/websockets` (query `role=viewer` or `slot=2..4` for Players 2-4; same auth the page uses, see `server/stream-access.mjs`).
- Client text: `SETTINGS,{json}` (encoder: `h264enc` = one full-frame H.264 stream; `h264enc-striped` = per-row stripes; framerate, video_bitrate, manual_resolution…), `START_VIDEO`/`STOP_VIDEO`, `START_AUDIO`, `REQUEST_KEYFRAME`, `CLIENT_FRAME_ACK <frameId> <heldMs>` (backpressure), `LOST_FRAME <id>`, gamepad `js,c,<idx>,<id>,<axes>,<buttons>` / `js,b,<idx>,<btn>,<val>` / `js,a,<idx>,<axis>,<val>` / `js,h,<idx>` heartbeat / `js,d,<idx>`, keys `kd,<keysym>` `ku,<keysym>`, `r,<w>x<h>` resolution.
- Server binary: byte0 `0x01` audio (Opus frames), `0x03` JPEG stripe, `0x04` video: byte1 = codec<<4 | kind (kind 1 = key frame; codec 1 h264, 5 h265), bytes2-3 frame id, 4-5 y, 6-7 w, 8-9 h, 12+ Annex-B payload.
**Plan:** `NativeStreamActivity` (OkHttp WebSocket, MediaCodec H.264 to SurfaceView, Opus MediaCodec + AudioTrack, pads as `js,` messages with W3C standard-gamepad indices, owner toolbar: quality presets / exit via the existing `/stream/*` endpoints), site hands off from the stream route like `SSNative`. Measure WebView vs native fps/latency on the phone first.

## Theme 7 — Proposed 2026-12-26 (Claude; the owner picks)

Now that every console runs in the app itself, these build on that.
- **RV-41: save slots in the app.** **Built 2026-12-26:** "Save slots…" in the game menu, 4 slots with picture, time and device, kept on the PC; the browser list hides them (different cores). Original idea: Four manual slots per game with a
  picture of each, kept on the PC like quick resume, next to the
  automatic "continue where you left off".
- **RV-42: your controls, your way.** **Built 2026-12-26 (owner OK):** Controls… in the game menu: touch pad size 70-140 %, opacity 20-100 %, vibration on/off (both players), per-console controller remap (press the button you want for each), reset; touch pads hide while a controller is connected. Original idea: Per-console button remapping for
  Bluetooth pads; touch pad size, opacity and position; optional vibration
  on touch buttons. (1.8.3 already hides the touch pad while a controller
  is connected.)
- **RV-43: games on the phone, offline.** **Built 2026-12-26 (owner OK):** "Keep on this phone" in the game menu; Settings › Games on this phone and the can't-reach screen list them (cover, size, "save to upload"); kept games play with the PC off (3 s probe); saves and resume points are kept beside the game and uploaded on the next connected play. Original idea: "Keep on this phone" per game,
  a storage page, play with no connection to the PC, and saves sync when
  back home. The native emulators make this possible now.
- **RV-44: achievements in the app.** **Built 2026-12-26 (app 1.8.5):** rcheevos in LibretroDroid (patch 4), Settings sign-in, softcore, unlock banners. Owner unlock check: marked complete 2026-12-26. Original idea: RetroAchievements (rcheevos) in the
  native player.
- **RV-45: the last computers.** **Done 2026-12-26 (app 1.8.7):** Oric, CoCo, V.Smile, CreatiVision, Game Master, Adventure Vision via downloadable MAME; Game.com stays on Big Screen. Oric (985 games), Acorn Electron (861),
  CoCo, V.Smile and others only run in MAME. Offer an optional MAME core
  download so the APK stays small.
- **RV-46: TV mode.** **Built 2026-12-26 (owner OK):** TV launcher entry + banner, " RetroVerseTV" user agent, site `html.tv` (remote arrows move focus everywhere, big focus ring, overscan margins), no touch pads without a touchscreen. Not yet tried on a real TV box. Original idea: Android TV / Google TV launcher entry and a
  controller-first layout (D-pad everywhere, big tiles), so the app works
  on a living-room TV box.
- **RV-47: harder consoles in the app.** **Neo Geo CD done 2026-12-26** (BIOS needs Start; the app presses it). **N-Gage done** (EKA2L1, app 1.8.6, LibretroDroid patch 5). **Vita: not in the app** (2026-12-26): the Vita3K core draws only through Vulkan or desktop OpenGL (`required_hw_api = "Vulkan >= 1.1"`); LibretroDroid has GLES only, so it would need a Vulkan frontend first. Vita stays streamed from Big Screen. **RV-47 closed.** Original idea: Retry Neo Geo CD (the BIOS reads
  the CHD track list but sees an audio CD), and try N-Gage (EKA2L1 core)
  and PS Vita (Vita3K core) on the phone.
- **RV-48: lighter streams away from home.** **Built 2026-12-26 (app 1.8.7), off:** site must send `codec: "h265"` after a stream test. H.265 in the native stream
  player (the protocol already tags codec 5) for the same picture at
  about half the data.
- **RV-49: one save everywhere.** **Done 2026-12-26 (site 3.221, app 1.8.8, phone-checked):** both players list and load each other's saves (RASTATE wrap/unwrap). Earlier: app states stay in their own slots ("app", "app1".."app4"); the browser's Load list hides them and says they only open in the app. Cross-loading between EmulatorJS and the app cores is not attempted (different builds). Original idea: Check that a quick-resume point made in
  the app opens in the browser player and the reverse (same cores and
  versions), and say so when it can't.
- **RV-50: rewind, opt-in per game** **Built 2026-12-26 (app 1.8.4):** menu toggle per game, 0.5 s snapshots under ~64 MB, hold ◀◀ (5× speed back), off in multiplayer and for consoles with >6 MB states. Original idea: in the app (off by default, as the
  owner asked for the browser).

## Theme 8 — Visual refinement and polish (Claude, 2026-12-26)

From a fresh screenshot review of the site (phone 412 px and desktop 1440 px)
and the app's own screens.
- **RV-51 (built, app commit 62951a2; phone check pending): in-game menu and dialogs in RetroVerse colours.** The app's game
  menu, Save slots, Controls and Screen filter are stock white Android dialogs
  over a dark game. Dark panel, gold accents, bigger touch rows, icons.
- **RV-52 (built, 62951a2; phone check pending): a real loading screen in the app.** While a game or emulator
  downloads, show the cover art, console and title with a progress bar,
  instead of a bare spinner and a percentage.
- **RV-53 (done in 3.222: whole cover + More like this; gameplay preview and play count still open): a fuller game page.** Below the buttons the page is empty. Add
  "More like this" (same console, genre and era), the gameplay preview when
  one exists, and how often it's been played. On phones, show the whole
  cover instead of cropping its top.
- **RV-54 (done in 3.222): console page filters as chips.** The genre/era/sort controls are
  unstyled browser selects; make them themed chips in a bar that stays at
  the top while scrolling.
- **RV-55 (done in 3.222): small layout fixes.** The floating Chat button covers footer links
  on phones; check other overlaps on small screens.
- **RV-56 (built, 62951a2; PC-checked: the tape flag goes 1 then 0): faster Oric tapes.** Fast-forward automatically while a tape
  loads (about a minute at normal speed), then return to normal speed.
- **RV-57: Watch & listen with something to pick.** The page was three
  cards and nothing else; add "Recently added movies" and "TV shows" shelves
  (not on kids' profiles).
- **RV-58: one collection per genre.** Collections showed "Role-playing
  (RPG)" and "Role Playing Game" (and Racing twice) as separate tiles because
  scrapers spell genres differently; build.py folds them into families.

## After the new themes (carried over from v1)

- **RV-09: best graphics per game:** per-game Default / Enhanced / Maximum
  profiles proven by frame pacing, starting with titles that already run at
  full speed. LittleBigPlanet stays paused. History is in the archive.
  **3.182:** done for every streamed console except Wii U (Cemu's
  resolution is per-game graphic packs): console-wide Maximum set from each
  console's heaviest game (see CHANGELOG). Not measured exactly: Switch FPS
  (Lichii's overlay didn't show) and 3DS gameplay (tests stopped on save
  prompts). Wii U graphic packs are the remaining piece.
  **2026-12-24:** Wii U done: 1080p in all 72 resolution packs (MK8, 3D
  World checked at 60 fps). **RV-09 done.**
  Switch, 2026-12-24: Super Mario Odyssey's menu counted 26-30 unique fps
  with the GPU at 9 % (menus animate only part of the screen); in-game
  frame rate still needs a controller in gameplay. Dolphin 60 FPS codes
  likewise await an in-game check.
  **3.180:** built for PS2, GameCube and Wii (game page choice, applied at
  launch); Maximum proven at full speed on one game each. Still to do: more
  games, PS3/Xbox/Wii U/Switch profiles, texture packs and widescreen patches.
- **RV-08: real achievement unlocks:** feasibility gate (browser cores cannot
  submit unlocks; RetroArch on Big Screen can, with the owner's own RA login).
- **Two-device check of lists (RV-07):** signed in on two devices.

## Smaller leftovers from v1 (added 2026-12-23)

Each one was open in the archived roadmap and wasn't listed above.
- **Arcade multiplayer (RV-12):** 2026-12-24 checks on the streamed seats
  (virtual pad, owner as Player 1): Metal Slug 6 (Atomiswave) Start → Mode
  Select → Soldier Select → Mission 1, A shoots, **D-pad walks in game**;
  MvC2 (NAOMI) reaches character select. **Coins:** Flycast forces free play
  (`ForceFreePlay`, on by default, both games show FREE PLAY), so no stream
  needs coins and Back = Coin is harmless; nothing more to test. **4 seats:**
  Power Stone 2 with three friends (`FOURTH=1` in `tools/stream-handoff-e2e.mjs`):
  seats 2, 3 and 4 each joined as their own player ("NEW CHALLENGER", 3P/4P
  cursors). **RV-12 done.**
- **Arcade names and sets (RV-16):** 693 incomplete sets need replacing (owner's
  downloads, `ARCADE-ROMSET-AUDIT.md`, `tools/arcade-incoming-prompt.md`).
  ~~MAME tiles have no box art yet~~ 1,194 of 1,214 have art (2026-12-24; alternate-title match).
- **Music (RV-14):** Bob Marley has no cover art. ~~Halo .rar~~ extracted
  2026-12-24 (19 albums); the MGS folder is empty.
- **PC games (RV-17):** Geometry Wars 3 with several seats and more games
  (owner picks which Steam games). ~~1280×720 mode~~ (session.py sets it),
  ~~VRAM guard~~ (RV-38) done. ~~Native OpenGL games~~ done 2026-12-24:
  Factorio, Valheim (native) and KSP (Proton) stream on the GPU.
- ~~Browser saves (RV-05)~~: 3.178 proved GBA, N64, PS1 and Genesis across
  two devices, and saves now load by themselves on a new device. DS unproven.
- **Keyboard on streams:** computer games (CPC, BBC, Apple II, X68000…) ask
  for keys. A phone keyboard over Bluetooth/USB already reaches the stream.
  An on-screen keyboard button belongs with RV-23. **Built 2026-12-23**
  (⌨ Keyboard key strip, see CHANGELOG); installed and checked live on Big
  Screen.
- ~~**BBC Micro / Electron / Oric on Big Screen**~~ fixed in 3.188 (`rv-mame`; BBC and Oric play, Electron's folder has no game images). Was: standalone MAME boots them
  headless on this PC, but launched from Big Screen's ES-DE it returned at
  once (not debugged; removed from the shelf when the owner stopped Theme 5).
- **Play speed (RV-10):** a real controller's triggers on the phone.
- **Header and menu (RV-13):** a check in the real phone app.
- ~~**Direct connections:** allow UDP 41641 in ufw~~ done 2026-12-24 (direct, 28 ms).
  2026-12-24: the PC reaches the owner's PC directly over Tailscale; PC Wi-Fi
  power saving is off, and 600 pings to the router over 2 minutes had none
  over 50 ms (max 8 ms in a short run). The 50-1000 ms netplay swings come
  from the other end or a relay hop at the time, not this PC's Wi-Fi.
- **Console photos (RV-11):** CPS2, NAOMI 2, SuFami Turbo and Aleck64 have no
  free photo on Wikimedia Commons (checked again 2026-12-23).

## Parked

- Themed game-night events beyond RV-25.
- Live multi-disc swap without reload (needs all discs as one M3U).
- Rollback netcode.

## Delivery rules

- Preserve the brass/copper look, previews and console-family grouping.
- Validate each feature on the live tailnet path and a real phone where it
  matters. Never overlap the owner's sessions with tests.
- Tailnet only. Funnel stays off. No public mirror.
- Preserve the frozen app/site contracts and the version/cache/deploy ritual
  in AGENTS.md.
- A streamed console gets save restore only after a real save → quit → load
  check (`server/SAVE-STORAGE.md`).
- Count a system as playable only after a dated test of a real game.
- Commit and push every session.
