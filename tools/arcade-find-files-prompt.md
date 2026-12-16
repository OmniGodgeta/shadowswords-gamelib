# Prompt: find the missing arcade ROM files on this PC

Paste everything below the line into a local agent (Hermes, Codex, Claude
Code…) started in `~/Work/shadowswords-gamelib`.

---

You are helping complete the arcade romsets of RetroVerse, a self-hosted game
library in `~/Work/shadowswords-gamelib`. Read `AGENTS.md` there first, then
`ARCADE-ROMSET-AUDIT.md` (which games are incomplete and which files each one
lacks) and `tools/arcade-audit.py` (the checker).

**Goal:** find, on this PC's own drives only, copies of the files the audit
lists as missing, put them where the games need them, and prove it with the
checker. Do not download ROMs or romsets from the internet and do not visit
ROM sites; if a file is not on these drives, list it as still missing.

**Folders (the ROM drive must be mounted at `/run/media/$USER/Programs and OS`):**
- MAME: `~/Games/roms/mame` (→ `Emulators/Arcade MAME/ROM`)
- CPS1: `~/Games/roms/cps1`, CPS2: `~/Games/roms/cps2`, Neo Geo: `~/Games/roms/neogeo`
- BIOS zips: `~/Games/bios`

**Steps**
1. Get the reference lists (plain-text DAT files, not ROMs) into a new empty
   folder under your scratch/temp dir:
   - FBNeo: `https://raw.githubusercontent.com/libretro/FBNeo/master/dats/FinalBurn%20Neo%20(ClrMame%20Pro%20XML%2C%20Arcade%20only).dat`
   - MAME 2003-Plus: `https://raw.githubusercontent.com/libretro/mame2003-plus-libretro/master/metadata/mame2003-plus.xml`
   - MAME 2003: `https://raw.githubusercontent.com/libretro/mame2003-libretro/master/metadata/mame2003.xml`
2. Run the checker for a baseline (`python3 -I` always):
   `python3 -I tools/arcade-audit.py <dat> <real rom folder> <out.json>`
   for mame×{2003-plus, 2003, fbneo}, cps1×{fbneo, 2003-plus, 2003},
   cps2×{fbneo with `--ignore-ext key`, 2003}, neogeo×fbneo. Note the counts.
3. Build an index of every `.zip`/`.7z` on all mounted drives
   (`/run/media/$USER/*`, `~/Games`, `~/Downloads`; skip `/proc`, `/sys`,
   system dirs). For each archive record entry names, sizes and CRC32 (zip
   central directory; `7z l -slt` for 7z). Read-only: never modify, move or
   delete anything you find. Save the index as JSON in scratch.
4. For every incomplete game, look up each missing file **by CRC32 and size**
   (names differ between versions; CRC is the truth). Also check whether a
   missing parent zip (e.g. `pacman.zip` for `mspacman`) exists elsewhere.
5. Before changing any game zip, copy the original to
   `~/.local/share/ssw-backups/arcade-<date>/<system>/`. Then add the found
   files into the game's zip under the name the DAT expects (stored or
   deflate, flat, no folders). If a whole matching zip is found, copy it in
   only when the checker says it is more complete than the current one.
   Never delete a game zip.
6. Re-run the checker. Report per system: complete before → after, which
   games got fixed, and the games still incomplete with their exact missing
   file names, CRCs and sizes (a table).
7. Write the result into `ARCADE-ROMSET-AUDIT.md` (regenerate the tables) and
   add a dated line to `CHANGELOG.md`. Commit and push in that repo with a
   clear message. Do not edit `docs/assets/*`, the server or the app.

**Rules:** no sudo; don't touch running services; never print secrets; keep
every original (backups first); if the ROM drive is not mounted, stop and say
so instead of mounting it with sudo.
