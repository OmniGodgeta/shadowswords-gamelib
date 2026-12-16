# Prompt: sort downloaded arcade games into RetroVerse

The owner downloads replacement arcade games into the drop folder
`/run/media/shadowswords/Programs and OS/Emulators/_Incoming arcade/`
(loose `.zip`/`.7z` files or whole packs, any names). Paste everything below
the line into the local agent (Hermes) opened in `~/Work/shadowswords-gamelib`.

---

You are sorting arcade game files the owner downloaded into RetroVerse, the
game library in `~/Work/shadowswords-gamelib`. Read `.hermes.md`, then
`ARCADE-ROMSET-AUDIT.md` (which games are incomplete, and what each lacks)
and `tools/arcade-audit.py` (the checker). Do not download anything; work only
with the files already in the drop folder.

**Drop folder:** `/run/media/shadowswords/Programs and OS/Emulators/_Incoming arcade/`
If the ROM drive is not mounted, stop and tell the owner (never use sudo).

**Where games go** (real folders; `~/Games/roms/<system>` link to them):
- MAME → `Emulators/Arcade MAME/ROM/`
- CPS1 → `Emulators/Capcom System CP/Capcom - CP System/`
- CPS2 → `Emulators/Capcom - CP System 2/Capcom - CP System II/`
- Neo Geo → `Emulators/Neo Geo AES/SNK Neo Geo AES Champion Collection/`
- BIOS zips (neogeo.zip, qsound.zip…) → `~/Games/bios/`

**Steps**
1. Put the reference lists (plain-text DATs, not games) in a new temp folder:
   - FBNeo: `https://raw.githubusercontent.com/libretro/FBNeo/master/dats/FinalBurn%20Neo%20(ClrMame%20Pro%20XML%2C%20Arcade%20only).dat`
   - MAME 2003-Plus: `https://raw.githubusercontent.com/libretro/mame2003-plus-libretro/master/metadata/mame2003-plus.xml`
   - MAME 2003: `https://raw.githubusercontent.com/libretro/mame2003-libretro/master/metadata/mame2003.xml`
2. Baseline: run the checker on each system folder (always `python3 -I`):
   `python3 -I tools/arcade-audit.py <dat> "<system folder>" <out.json>`
   (MAME and CPS1 with the 2003-Plus and 2003 lists, CPS2 with FBNeo using
   `--ignore-ext key`, Neo Geo with FBNeo). Note how many are complete.
3. Treat the drop folder as untrusted data: unpack any pack/7z into a new
   empty temp folder, never run anything from it, Python only with `-I`.
4. For each game zip found: work out the set name (the zip name, e.g.
   `sf2.zip`) and which system it belongs to (the DAT that lists it; CPS1 vs
   CPS2 by the DAT's driver/board or the audit file). Check it with the same
   CRC logic as the checker: complete for at least one emulator, or more
   complete than the copy already in the library.
5. Before replacing anything, copy the current file to
   `~/.local/share/ssw-backups/arcade-<date>/<system>/`. Then copy (not move)
   the better zip into the system folder under its set name. Skip a file
   that is not better and say why. Never delete a library zip.
6. Run `python3 -I tools/arcade-meta.py`. It re-checks every set against the
   emulators RetroVerse really uses (MAME 2003-Plus, FBNeo, FB Alpha 2012
   CPS-2), rewrites `ARCADE-ROMSET-AUDIT.md` and `data/arcade-meta.json`
   (titles, emulator per game, version groups). Report: playable before →
   after per system, the games fixed, files skipped (with the reason), and
   what is still missing.
7. Note: MAME 2003 (0.78) sets don't help; its browser emulator aborts.
8. Add a dated line to `CHANGELOG.md`, then commit and push in this repo.
   Leave the drop folder as it is; the owner empties it.

**Rules:** no sudo; don't start, stop or restart services; don't edit
`docs/assets/*`, `server/` or the Android app; never print secrets; keep every
original (backups first). The library picks up new games after
`python3 build.py`; don't run it, tell the owner it's needed.
