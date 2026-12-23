# Streamed game save storage (RV-05)

Observed on the running host, 2026-12-12. A directory or mount proves where an
emulator can write data; it does **not** prove that a game saved successfully or
that its save loads after a new launch. None of the entries below is a verified
per-user profile or a tested backup/restore workflow.

| Stream | Current native data location | Storage durability and current evidence |
|---|---|---|
| PS2 / PCSX2 | `/home/ubuntu/.config/PCSX2/{memcards,sstates}` | Writable bind to the host's `~/.config/PCSX2`; also shared with desktop PCSX2. On 2026-12-13 both `Mcd001.ps2` and `Mcd002.ps2` were 8,650,752 bytes of `0xFF`. They are blank, not formatted cards with saves. Preserve host data and avoid concurrent desktop/stream writes. |
| GameCube / Wii / Dolphin | `/home/ubuntu/.local/share/dolphin-emu/{GC,Wii}` | Both directories exist in the container writable layer. On 2026-12-13 the USA/EUR/JAP card folders and the Wii title folder contained no save files. A normal stop/start retains the layer; container recreation does not. |
| Xbox / xemu | `/home/ubuntu/xbox-bios/xbox_hdd.qcow2` | Writable named volume `selkies-xemu-hdd`; HDD image exists. Back up the volume as one coherent image only while xemu is stopped. |
| Wii U / Cemu | `/home/ubuntu/.local/share/Cemu/mlc01/usr/save` | Directory exists in the container writable layer. On 2026-12-13 it held system titles (`00050010`) and system account data, not a game title (`00050000`). The keys are separate read-only binds; do not copy them into a save backup. |
| Nintendo 3DS / Panda3DS | `/home/ubuntu/.local/share/Alber` | Profile root exists in the container writable layer. On 2026-12-13 the only child was `sysdata`, and that directory is emulator key material, not a game save. Do not copy it into a backup. No per-title save directory was present. |
| Switch / Citron | `/opt/citron/user/nand/user/save` | Directory exists in a writable host bind shared with the desktop install. On 2026-12-13 seven save directories were present under the user account. They were not opened and no game was relaunched to load one. Avoid concurrent writes and treat it as a shared profile. |
| Dreamcast / Flycast | `/home/ubuntu/.local/share/flycast/` | `data/` holds BIOS files. Two 131,072-byte VMU images sit beside it: `MK-51035_vmu_save_A1.bin` and `vmu_save_A2.bin`, both dated 2026-12-11 00:20 UTC. Each has a valid root block and an empty directory: no save files. `dc_nvmem.bin` is separate and was touched later that day. |
| Xbox 360 / Xenia | `/home/ubuntu/.local/share/Xenia` | Profile and config exist in the container writable layer. `content_root` and `storage_root` are empty in config. `cache1/autosave` exists and was empty on 2026-12-13. The `cache_host/modules` entries are shader caches, not game saves. A game-created save is still required. |
| PS3 / RPCS3 | `/home/ubuntu/.config/rpcs3/dev_hdd0/home/00000001/savedata` | Directory and one title folder exist in the container writable layer. Preserve firmware, config and data before any container recreation. A directory alone is not a load test. |
| Big Screen / ES-DE | `~/.local/share/ssw-arcade/bigscreen/home/.local/share/retroarch/{saves,states}` | Separate host profile for the preview. It does not merge with the individual streams or desktop ES-DE. |

The mount layout was checked with `docker inspect` using destination, type and
read/write flag only. Paths were checked read-only inside containers. All ten
`/stream/status` endpoints reported `stopped` during this audit.

## Big Screen native save retention, 2026-12-13

The Legend of Zelda: A Link to the Past (SNES, Snes9x) created a native
8,192-byte SRAM file at
`~/.local/share/ssw-arcade/bigscreen/home/.local/share/retroarch/saves/Snes9x/The Legend of Zelda - A Link to the Past (NA).srm`.
The game displayed its Player 1 profile with three hearts. After returning to
ES-DE, the whole Big Screen session was exited, and a fresh session was
started, the same release reopened that Player 1 profile and entered the
opening sequence. The file remained in the dedicated Big Screen profile, not
the desktop RetroArch save directory. This confirms profile retention across
a full Big Screen restart. The stream's virtual Select control did not open
the in-game Save and Quit menu; no mid-game progress restore or backup/restore
was tested. Other emulator families remain unverified.

## Big Screen native write, 2026-12-13

A later direct RetroArch launch of the same SNES ROM used the game's Copy
Player command to copy Player 1 onto empty Player 3. The 8,192-byte SRAM file
changed only in the third 0x500-byte slot, which became byte-identical to
slot 1 (17 nonzero bytes). Slot 1 still matched the pre-check snapshot and
slot 2 stayed empty. SHA-256 after the copy was
`10ff32046806f8c06dd66c67f73b0dda3d373e8c742d2804edec47ae7803a44c`.
Stopping RetroArch left that hash unchanged. A new launch showed Player 1 and
Player 3 both with three hearts, and Player 2 empty. Stopping that launch
left the same hash. Player 3 remains that copy in the Big Screen profile.

This launch was RetroArch inside the Big Screen profile bind, not a managed
ES-DE session and not RetroVerse Exit. A second Escape showed "Press again to
quit" and did not end the process; the process was stopped with SIGTERM after
the file was already on disk. The copied profile is the existing three-heart
file, not a new mid-game position. No backup or restore control is justified
yet.

## Focused PS3 follow-up, 2026-12-12

LittleBigPlanet (`BCES00141`) was launched from its RetroVerse detail page.
The new stream tab displayed live RPCS3 video, the game's title, and its
tutorial scene. The stream's Exit action returned to the PS3 library and
`/stream/status?sys=ps3` reported `stopped`. The savedata folder still held
four files; its newest modification was from the prior day, so this run did
not produce a new native save. Touch input attempts did not establish
movement. This is a repeat boot/quit check, **not** a save/load pass.

## PS3 savedata retention check, 2026-12-13

Before another managed launch, copied the existing LittleBigPlanet profile
(`BCES00141`) from RPCS3 to `/tmp/retroverse-ps3-savedata-before-test` and
recorded SHA-256 hashes for its four files (4,823,816 bytes total). After two
launch/quit sessions, recopied the live folder and compared it recursively;
all filenames, sizes and hashes matched exactly. The latest stream rendered
the game's opening cinematic, and RetroVerse Exit returned to the PS3 library;
the status endpoint reported `stopped`. No in-game save was created or loaded.
This is evidence that the existing files remained intact through launch/quit,
not proof that RPCS3 or the game can load a native save after relaunch. Keep
`saves: not_tested` until that game-level check succeeds.

The same four hashes also matched after the 2026-12-13 graphics-profile
boots: one launch at scale 150 and one restored launch at scale 100. Neither
boot created or loaded an in-game save.

## Browser battery saves, 2026-12-13

EmulatorJS keeps a game's own save (SRAM / battery RAM) in IndexedDB through
an IDBFS mount at `/data/saves` with `autoPersist`. The stable build's default
"System Save interval" is 300 seconds. On the first browser session, if that
default is still in place, RetroVerse sets it to 30 seconds and remembers
that it did so. A different interval chosen in the emulator menu is left
alone. `cmd_savefiles` is what writes that file. RetroVerse Exit does not call it. `exitPlayer()` also does not call
`pause()` or `getState()`, because those calls froze N64 and PSX on the main
thread and left the button on "Exiting…". A browser in-game save is therefore
durable after EmulatorJS writes it on its interval or on its own exit.
RetroVerse Exit does not mark the emulator stopped, so that exit write
still runs. Cloud save-states under `/states/` are a
different file and do not satisfy the native-save gate.

On 2026-12-14 a headless browser started The Legend of Zelda (NES). The
core wrote an 8KB `.srm` under IndexedDB `/data/saves`. RetroVerse Exit
was still present after Exit during one headless check. That check
blocked the emulator's own exit write, and that block has been removed
so quitting saves the way it did before.
A name was registered from the game's own screen. The file select showed
the name and three hearts. After Exit and a relaunch, that same file
select showed the name and three hearts again, and the save file's
contents matched. A cloud save-state was not loaded for that check.
This is the browser NES save. It does not cover the streamed consoles.

On 2026-12-14 a headless browser started Super Mario Bros. (JU) on NES.
The running core's save interval was 30 seconds and the page remembered
that choice. Two seconds later the IndexedDB database `/data/saves` had
no save file in it. The only missing request was the cloud auto
save-state, which is absent until one is written. Exit was used. This
does not show an in-game save surviving a quit and a relaunch.

## Backup and restore gate

1. Test one real in-game save per emulator family: launch, save in the game,
   quit through RetroVerse, relaunch the same release, and load the save.
   Record title, date, emulator, exact save path and observed result. An
   emulator's save-state button is a separate test from native game saves.
2. For layer-backed profiles, move the complete relevant profile to a
   dedicated writable volume or host directory **after** taking a verified
   offline copy. Do not recreate a container until its current writable layer
   has been captured and checked. Preserve RPCS3 firmware/config and Cemu
   installed data as well as saves.
3. Add manual backup only for a tested profile. Require the owning game job
   to be stopped, write to a temporary snapshot, record a manifest/checksum,
   and atomically publish it. Show the time of the last *completed* backup.
   A failed attempt must not replace the previous backup or delay Quit.
4. Keep native profiles shared and clearly labelled until identity and
   ownership are enforced server-side. Before per-user switching, define a
   single writer, an explicit import step for the current shared profile,
   conflict detection, and a recovery copy. Restore requires a stopped game,
   a preview of the target and backup, and a reversible copy of the current
   profile; never silently overwrite another person's progress.

No backup/restore button or save-status claim should appear in the site before
the corresponding console passes steps 1–3.

## Save snapshots (3.147, 2026-12-17)

`server/stream-saves.py` (installed to `~/.local/share/ssw-arcade/stream-saves.py`)
copies each console's save paths into
`~/.local/share/ssw-arcade/stream-saves/<sys>/<YYYYmmdd-HHMMSS>/`
(`saves.tar.gz` + `manifest.json` with size and SHA-256 per file). It lives
under `ssw-arcade` because arcade-server's unit is `ProtectHome=read-only`
with only that folder writable.

- arcade-server runs it after a stream game stops (confirmed stop or the idle
  watcher seeing the emulator gone); unchanged saves are not stored again.
  Newest 10 kept, Xbox HDD image 3. A stream page shows the last backup and
  has Back up now (refused while a game runs).
- Container consoles are read with `docker cp`, which works on a stopped
  container. Never copied: 3DS `sysdata`, Wii U keys, Dreamcast/Naomi BIOS
  and arcade zips, Xenia caches (only `content/` and `cache1/savegame*.bin`).
- First snapshot 2026-12-17 held: Super Smash Bros. Melee card file (GC),
  two Wii U titles' saves, Mario Kart 7 (3DS), Dreamcast VMUs and Naomi
  EEPROM/NVMEM, Xenia `savegame0/1.bin`, the four LittleBigPlanet files,
  PCSX2 memory cards, 137 Switch save files, 269 Big Screen RetroArch saves,
  the xemu HDD (1.1 GB, 762 MB compressed).
- The `-legacy` containers (replaced 2026-12-15) hold fewer save files than
  the current ones; nothing was found only in a legacy container.

**Restore is host-side only for now:**
`python3 -I ~/.local/share/ssw-arcade/stream-saves.py restore <sys> <id>` shows
what would be written; add `--yes` to do it. It refuses while the console's
container (or desktop PCSX2 / lichii) is running, snapshots the current
saves first, checks every file's SHA-256 before writing, and puts the
snapshot's files back without deleting newer ones. Round-trip checked on
GameCube (identical snapshot back into the stopped container, hash
unchanged). A site restore button still waits for the per-console in-game
save/load check in the gate above.

## Correction: browser saves were wiped on every Exit (fixed 3.149, 2026-12-17)

The 2026-12-14 note above ("A browser in-game save is therefore durable…")
was wrong for practice. EmulatorJS runs its `exit` handler on
`beforeunload` (so on RetroVerse Exit, a reload, or leaving the page): it
writes the save, then `FS.unmount("/data/saves")`. The IDBFS `autoPersist`
sync queued by that write runs after the unmount, sees an empty folder and
deletes every key in IndexedDB `/data/saves`, i.e. every browser game's own
save in that browser. Reproduced on PSX (Spyro) and SNES (A Link to the
Past): one `.srm` stored → RetroVerse Exit → none. 3.149 replaces the
unmount of `/data/saves` with a no-op once the game starts; the queued sync
then stores the final save. Verified after the fix: the save is still in
IndexedDB after Exit and loads on relaunch (PSX and SNES).

Anything played before 3.149 lost its browser in-game save at each Exit,
unless the game was resumed from a cloud save-state. The 3.145 server
backups (`?kind=srm`, Saves → Restore game save) exist only from 3.145 on.

## Multi-disc games share one memory card (3.149)

PSX / 3DO / Sega CD games whose discs the catalog links (9 PSX and 8 3DO
games today) use one save name without the disc marker (e.g. `Metal Gear
Solid.srm` instead of `… CD1.srm` / `… CD2.srm`), like one memory card in a
real console. On first launch the newest older per-disc `.srm` is copied to
the shared name (the old file is kept). The in-game ⋯ menu has "Change to
disc N": it writes the save, waits for IndexedDB, and opens the other disc.
Verified headless with Metal Gear Solid: a disc-1 save was adopted, then
disc 2 loaded the same card.

## GameCube passes the save/quit/load check; site Restore enabled (3.155, 2026-12-18)
- **Check (gate step 1):** Mario Kart: Double Dash!! (NA), Dolphin 2606a in
  `selkies-dolphin`. First launch asked to create memory-card data; Yes wrote
  `GC/USA/Card A/01-GM4E-MarioKart Double Dash!!.gci` (24,640 bytes,
  2026-12-17 22:30 UTC). The session was ended through RetroVerse (idle
  stop after the viewer left). Every later launch (five, through 12-18) went
  from Press Start straight to the main menu with no prompt: the game read
  its save. The owner's own Smash Bros. Melee card file was also written in a
  session (01:19 UTC) and kept. Steps 2–3 were already met by 3.147
  (snapshots with SHA-256 manifest, atomic publish, last completed time).
- **Online restore:** `stream-saves.py restore gc <id> --yes --online` works
  while the container runs, refusing while `dolphin-emu` runs (checked with
  a live game: "the game is still running"). Round trip of the newest
  snapshot left the card folder byte-identical, files owned by 1000:1000.
- **Site:** `POST /stream/saves/restore?sys=gc&id=` — owner (admin) only,
  `STREAM_RESTORE_OK = {gc}`, refused while a game runs/starts or a
  backup/restore is busy; launches are refused while saves are busy. The
  GameCube stream page lists the backups under "Restore a backup" for the
  owner, with a confirm. Wii shares the Dolphin snapshot but has not had its
  own check, so it has no button.

## Dreamcast passes; PS2 still open (2026-12-18)
- **Dreamcast (Flycast, `selkies-flycast`):** Crazy Taxi (NA) had written
  `CRAZYTAXI_DC` (23 blocks) to its per-game VMU `MK-51035_vmu_save_A1.bin`
  in a 12-16 session. A fresh launch shows "LOADING CRAZY TAXI (15K)" (the
  game reading that file) and goes to Press Start with no create-file step.
  Site Restore enabled (Dreamcast page only; the snapshot also holds the
  Naomi/Atomiswave EEPROM/NVMEM files, restored merge-only). `--online`
  guard: `pgrep -f /usr/bin/flycast` (its main thread is named
  `Flycast-rend`, so `-x` cannot be used; GC now uses `-f /bin/dolphin-emu`).
  Round trip of the newest snapshot: files byte-identical.
- **PS2:** both PCSX2 cards (`Mcd001/002.ps2`) are blank (all 0xFF, never
  formatted), so no save exists to check. Burnout 3 (French PAL) needs a new
  profile with name entry before it formats/saves; not completed by blind
  pad input. Needs one real save made by a person, then the check.

## 3DS backups missed Azahar saves (fixed 2026-12-18)
`selkies-panda3ds` runs Azahar now, which keeps saves and extdata on its
virtual SD card (`~/.local/share/azahar-emu/sdmc`, 24 KB). The snapshot list
only had the old Panda3DS folder (`Alber`), so the 12-16 Azahar save
(title 00040000/00053f00, `GameData.bin`) was never backed up. Added as
`azahar-sdmc` (Azahar's NAND and `sysdata` keys stay out). First snapshot
with it: `n3ds/20261218-122552`, 7 files. The other consoles' paths were
re-checked against the emulators they run now.

## Whose save changed (3.157, 2026-12-23) and per-user profiles (design)
Each streamed console has one native save set (one memory card, one Xbox
HDD), shared by everyone who launches a game on it. Rule adopted: **no save
change is anonymous or unrecoverable.**
- Every snapshot taken after a game is labelled `after <game> · <account>`
  (`guest` when no account launched it); the launching account is stored on
  the job (`job.who`). The stream page shows it on the last backup and on
  every Restore row; manual ones say "backed up by hand".
- A snapshot is taken after every game that changed anything, so a save
  someone else overwrote is still in the list, and the owner can restore it.

**Per-user native profiles (not built; decided design for when friends use
streamed consoles on their own):**
1. Profile = a snapshot set under `stream-saves/<sys>/users/<account>/`.
2. On launch by account A when the last player was B: snapshot the live set
   as B's (`stop` already does this), then restore A's latest set (empty
   if new: start from a blank card, never from B's saves).
3. On stop: snapshot as A's. Exit stays prompt: restore happens before the
   emulator starts, never on Exit.
4. Conflicts: none can merge (cards are binary images). If A's profile was
   restored and the live set had unsnapshotted changes (crash, no stop
   snapshot), keep that set as `orphan-<time>` and say so to the owner.
5. Seats (Player 2-4) play inside the host's session and write the host's
   saves; that is by design and labelled with the host's account.
Only worth building once someone other than the owner launches streamed
games regularly; today the owner is the only launcher.

## Xbox, Wii U, 3DS and Switch pass; site Restore on (2026-12-23)
Driven through the stream with the relayed test pad, after a PC reboot and a
fresh container start (so every save below was read back from disk):
- **Xbox (xemu):** Halo: Combat Evolved → Campaign lists the owner's profile
  "Shad" (Current level: The Pillar of Autumn), made in an earlier session.
  Guard `pgrep -f /opt/xemu-extracted/AppRun`. Snapshot = whole
  `xbox_hdd.qcow2` (1.25 GB; Halo touches it every boot, so every session
  makes one; keep=3). Round trip byte-identical.
- **Wii U (Cemu):** Mario Kart 8 main menu shows 38 coins from the 12-16
  session (`00050000/1010ec00/.../userdata.dat`). Guard
  `/opt/cemu-extracted/AppRun`. Round trip identical.
- **3DS (Azahar):** Super Mario 3D Land (`0004000000053F00`) file select has
  file A "World 1" from 12-16; B and C are New Game. Guard
  `/opt/azahar-extracted/AppRun`. Round trip identical.
- **Switch (Lichii in `selkies-citron`, saves on the host):** Mario Kart 8
  Deluxe under profile 2 "ShadowSwords" (`2351B713…`). The save had no Mii
  chosen, so the game asked "Select a Mii"; picked "Player" (Switch A is
  the right face button = standard button 1), reached the menu, quit,
  relaunched: straight to the main menu with that Mii. Online restore uses
  the guard container for the emulator check and chowns the save tree there
  first (Lichii runs as root; its new files stay root-owned until the next
  launch chowns them). Round trip identical.
  Gotcha: the desktop check is `pgrep -if lichii`, so any host process whose
  command line mentions "lichii" (even a shell with a path) refuses restore.
  Fails safe.
- **Lichii update dialog (live, outside git):** the container's
  `~/.config/lichii/qt-config.ini` had `check_for_updates=true`, so streams
  opened on an "Update Available" dialog over the game. Set to false
  (backup `qt-config.ini.bak-updates-20261223`).
- **Still host-side only:** PS2 (blank cards), PS3 (only LittleBigPlanet's
  save; the owner paused booting it), Xbox 360 (no game saves yet), Big
  Screen (needs a RetroVerse-Exit check).
`STREAM_RESTORE_OK = {gc, dreamcast, xbox, wiiu, n3ds, switch}`.

## Big Screen passes with RetroVerse Exit; SRAM autosave (2026-12-23)
- Big Screen's RetroArch runs on the host inside bwrap (its profile is bound
  over `$HOME`, so `savefile_directory = "/home/shadowswords/.local/…"` in
  its config is the Big Screen profile, not the desktop one).
- Battery saves were written only when content closed cleanly; Exit ends the
  bwrap session (`--die-with-parent`), which can kill RetroArch first. Now
  `autosave_interval = "10"` (setup.py + live config, backup
  `retroarch.cfg.bak-autosave-20261223`).
- Check: A Link to the Past (NA), Snes9x. Copy Player 1 → 2 at 00:43:34; the
  `.srm` was written at 00:43:40 with RetroArch still running (autosave).
  Ended with the site's Exit (`POST /stream/stop`), new session, same game:
  slot 2 is there. Slot 2 is left as that copy of file 1.
- Online restore guard: `hostproc = retroverse-bigscreen-session` (host
  `pgrep -f`; the whole session must be gone). Round trip identical.
- ES-DE navigation for tests: in a game list, Back opens Gamelist options
  with "Jump to…" a letter (the shoulders switch consoles). No-Intro "The …"
  names sort under T.

## PS2 passes (2026-12-23)
Burnout 3: Takedown (French PAL). Boot asks 50/60 Hz every time (60 Hz,
then "Oui" to the screen test). Start → New profile → default name
BURNOUT → OK → save profile: Oui → Profil 1 → "memory card N°1 is not
formatted, format?" Oui (card 1 was verified all-0xFF first) → "Sauvegarde
réussie". Ended with the site's Exit; relaunch → Load profile shows
BURNOUT, saved 23/12/2026, in Profil 1. Card 1 is now formatted with that
profile; card 2 is still blank. Guard: `/opt/pcsx2-extracted/AppRun` in
`selkies-ps2`, plus the existing desktop `pgrep -if pcsx2` (case-insensitive:
any host command line mentioning PCSX2 refuses; fails safe). Round trip
identical. Eight consoles with site Restore; PS3 and Xbox 360 remain.

## PS3 passes without LittleBigPlanet (2026-12-23)
Kingdom Hearts HD 1.5 ReMIX (`BLUS31212`): first boot "System data will now
be created" → OK wrote `savedata/BLUS31212-BISLPM66676LAUNCHER` (SYS-00,
PARAM.SFO, ICON0), then the display-area setup (Cross = save). Site Exit,
relaunch: straight to the collection menu with neither prompt. Guard
`/opt/AppDir/AppRun.wrapped` (the AppImage's argv[0]). LittleBigPlanet was not
booted. Round trip identical. Nine consoles; Xbox 360 remains.

## Xbox 360 could not save at all; fixed, passes (2026-12-23)
- Xenia had **no profile** ("ProfileManager: Found 0 Profiles"), so no 360
  game could write a save (`content/` did not exist).
- Made one through Xenia's own menu bar over the stream (Profile → Show
  Profile Menu → Create Profile; Xenia's ImGui needs a slow press, a quick
  click only highlights): gamertag **ShadowSwords**, XUID
  `E03000008A3F29FF`. Xenia does not remember the sign-in, so its config
  now has `logged_profile_slot_0_xuid = "E03000008A3F29FF"` (live, outside
  git; backup `xenia-canary.config.toml.bak-profile-20261223`). Log on the
  next boot: "Found 1 Profiles", signed in.
- Check: Sonic Generations first boot → "This game saves data
  automatically… Saving…" wrote `content/E03000008A3F29FF/53450848/…/SYS-DATA`.
  Site Exit, relaunch: the title now offers New Game **and Continue**.
- Guard `/opt/xenia-extracted/AppRun`. Round trip identical.
- **All ten streamed consoles** now pass and have site Restore:
  `STREAM_RESTORE_OK = {gc, dreamcast, xbox, wiiu, n3ds, switch, bigscreen,
  ps2, ps3, xbox360}`. Wii (shares Dolphin) and Naomi/Atomiswave (share
  Flycast's snapshot) have no page of their own for it.

## Per-account saves, GameCube first (RV-20, 3.159, 2026-12-23)
Built from the design above. `stream-saves.py profile <sys> <account> --owner <id>`
runs in the launch, after the previous game is closed and before the emulator
starts (`STREAM_PROFILE_OK` in arcade-server, `PROFILE_FILES` in the tool).
- `stream-saves/<sys>/profile.json` says whose saves are live. When it is
  missing, they belong to the owner (the first account), since the owner was
  the only player before profiles.
- On a launch by someone else, the live set is filed under
  `stream-saves/<sys>/users/<that account>/` (tar.gz + manifest with sha256).
  Then the live files are cleared and the launcher's own set is copied in
  (checksums verified). A new account gets a blank card, never another
  account's saves. A normal snapshot ("before switching saves: A -> B") is
  taken first, so a switch can be undone from the Restore list.
- Signed-out players use the shared set `guest`.
- profile.json changes only after everything worked. If loading fails, the
  launch fails ("nobody's save was mixed up") and no game starts.
- **GameCube:** only `GC/*/Card */*.gci` (one file per game per region, GCI
  folder mode). Wii saves sit next to the system titles in `Wii/title`, so
  they stay shared.
- Seats 2–4 play in the host's session, on the host's saves.
- The owner's Restore writes into the saves that are live at that moment;
  the stream page says whose they are.
- Check: tool round trip owner → test account (blank) → owner, byte-identical.
  Live as a guest: the server log said `profile u_12f… -> guest (filed 2,
  loaded 0)`. Mario Kart: Double Dash!! asked "Would you like to create data
  … on the Memory Card in Slot A?" (the owner's save was not visible). Made a
  guest save and exited. Then owner (the owner's original two .gci files,
  identical), guest (only the guest's file came back) and owner again
  (identical). The test guest set was deleted afterwards. The live set is
  the owner's.
- Next consoles: Dreamcast (VMU files), PS2 (host memory cards; whole-card
  files, so one card image per account), then the rest. Each one needs its
  own `PROFILE_FILES` and the same check.

## Per-account saves: Dreamcast and PS2 (RV-20, 2026-12-23)
- **Dreamcast:** `flycast/*vmu_save*.bin`. Flycast keeps one VMU per game
  (`<id>_vmu_save_A1.bin`) and makes a blank formatted one when it is
  missing. `dc_nvmem.bin` (clock, language) and the NAOMI/Atomiswave
  eeprom/nvmem files stay shared. Live check as a guest: Crazy Taxi said
  "Press A to create a new file", so the owner's file was not visible. A
  guest file was made; then owner (5 VMUs identical), guest (2 back) and
  owner again (identical).
- **PS2:** the two whole 8 MB cards `memcards/Mcd001.ps2` and `Mcd002.ps2`.
  These are host files shared with the desktop PCSX2, so an account without
  a set gets two blank (0xFF, unformatted) cards. After every streamed PS2
  session, still under the saves lock, the stop backup switches back to the
  owner's cards (`STREAM_PROFILE_HOME`). The desktop always sees the owner's
  saves. The swap also refuses while the desktop PCSX2 runs. Live check as a
  guest: Burnout 3 (PAL) showed its first-run 50/60 Hz screen and an empty
  "Charger profil" list. On exit the server logged `back to the owner's
  saves: switched`, and both cards matched the pre-test hashes.
- **Service fix found here:** `arcade-server.service` has
  `ProtectHome=read-only`, so the server could not write the host-side
  PS2/Switch save folders. The first guest launch failed safely ("Read-only
  file system"; no game started). This also means the owner's Restore button
  for PS2 and Switch could never have worked from the site; their checks were
  run by hand. Both folders are now in `ReadWritePaths` (`-` prefixed, so a
  missing folder does not block startup). Repo copy and live unit updated.

## Per-account saves: the other consoles (RV-20, 2026-12-23)
What counts as an account's (PROFILE_FILES / PROFILE_SKIP in the tool); the
rest stays shared:
- **Wii U:** `save/00050000/*` (games). System titles, `system/act`,
  `system/pdm` shared.
- **3DS:** Azahar `title/*` + `extdata/*` under `sdmc/Nintendo 3DS`, and
  Panda3DS `Alber/*/SaveData|FormatInfo`. `Alber/SharedFiles` and the Mii
  database (system data) stay shared.
- **PS3:** all of `savedata` (one folder per game).
- **Xbox 360:** `Xenia/content/<xuid>/<title>`. The profile (`FFFE07D1`:
  gamertag, achievements) and `0000000000000000` (installed updates/DLC)
  stay shared, as does `cache1`.
- **Switch:** `save/0000000000000000/*` (user saves). Host folder shared
  with the desktop emulator, so like PS2 it goes back to the owner's after
  each session.
- **Big Screen:** RetroArch `saves/*`, except PPSSPP's `PSP/NAND`, `SYSTEM`,
  `FLASH0`.
- **Original Xbox: not per account.** Its saves live inside the 1.2 GB
  `xbox_hdd.qcow2` (FATX), and there is no clean image to give a new
  account. It stays one shared set until there is (a clean pre-formatted
  HDD image, or FATX save extraction).

Also changed:
- A switch removes the folders the cleared files leave behind. Without
  this, an empty `savedata/<game>` or Xenia title folder could read as a
  broken save.
- The desktop guard (`desktop_running`) was `pgrep -if <name>`. That
  matched the Switch launch's helper loops (their command line mentions
  `.../lichii/nand`) for about 5 s after a game closed, and also matched
  any container process. So the first Switch guest launch was refused.
  The guard now matches only host processes whose program (argv[0])
  carries the name, skipping docker/containerd cgroups.

Checks: tool round trip on all six (owner → test account: no account files,
shared files untouched → owner: every staged file identical). Then live as
a guest:
- PS3 KH 1.5: empty savedata, "System data will now be created".
- Xbox 360 Sonic Generations: new save made, "New Game" with "Continue"
  greyed out; the 4.1-style update content stays shared.
- Switch Super Mario Odyssey: first-time "Start / Assist Mode" screen; on
  exit the server logged `back to the owner's saves: switched`, and all 180
  files matched.
- Wii U Mario Kart 8: started on an empty folder and wrote its own save.
  The owner's MK8 save turned out to be the game's untouched default (same
  hash in every backup), so the game itself could not show a difference.
- 3DS Mario Kart 7: new save created fresh.
After each: owner (identical to the filed set), guest (its files back),
owner again (identical). Test guest sets and test switch snapshots deleted.
Big Screen was checked by the tool round trip only; no live ES-DE run.
