# Prompt: find replacement arcade sets for RetroVerse

Paste everything below the line into the local agent (Hermes). It collects the
arcade sets that `ARCADE-ROMSET-AUDIT.md` marks as incomplete into the drop
folder. Sorting them into the library is a separate step:
`tools/arcade-incoming-prompt.md`.

---

You are helping the owner complete the arcade games in RetroVerse, their
self-hosted game library in `~/Work/shadowswords-gamelib`. Some arcade zips in
the library are incomplete or the wrong version, so they're hidden. Your job is
to find correct replacements and put them in the drop folder. Don't install or
sort anything into the library yourself.

**Read first**
- `~/Work/shadowswords-gamelib/ARCADE-ROMSET-AUDIT.md`: one table per system
  (Arcade MAME, Capcom CP System, Capcom CP System II). Each row gives the zip
  name, the game, and which files are missing for which emulator.
- `~/Work/shadowswords-gamelib/tools/arcade-audit.py`: the CRC checker. Use it
  to verify what you get.

**What counts as the right set**
The site runs these emulators in the browser, so a set is only useful if it
matches one of them:
- **MAME 2003-Plus** (most MAME and CPS1 rows). DAT:
  `https://raw.githubusercontent.com/libretro/mame2003-plus-libretro/master/metadata/mame2003-plus.xml`
- **FBNeo** (current libretro version; Neo Geo and many others). DAT:
  `https://raw.githubusercontent.com/libretro/FBNeo/master/dats/FinalBurn%20Neo%20(ClrMame%20Pro%20XML%2C%20Arcade%20only).dat`
- **FB Alpha 2012 CPS-2** (CPS2 rows that name it). FBNeo CPS2 sets also work.
- Sets for **MAME 0.78 / "MAME 2003" (plain)** or modern MAME (0.2xx) are
  **useless**: don't collect them, even if the zip name matches.
- Prefer **non-merged or split sets that include the parent's files**. A clone
  zip (e.g. `1942a.zip`) needs its parent (`1942.zip`) in the same folder.
  Collect the parent too.

**Which games**
1. Skip rows that say "not a set these emulators know": they're renamed or
   from a newer MAME. Don't search for them. There are 171.
2. That leaves 522 rows: about 395 for MAME 2003-Plus, 109 for FBNeo and 18
   for FB Alpha 2012 CPS-2. Start with CPS2 and CPS1 (56 rows), then the MAME
   parent sets (rows whose zip is a parent in the DAT), then clones.
3. Make a checklist file `~/Downloads/arcade-find/checklist.md`: zip name,
   system, target emulator, status (todo / found / verified / not found). Keep
   it updated so the work can resume if interrupted.

**Where things go**
- Download into a new empty working folder, `~/Downloads/arcade-find/raw/`,
  never straight into the library.
- After a set passes verification, copy it into the drop folder:
  `/run/media/shadowswords/Programs and OS/Emulators/_Incoming arcade/`
  If the ROM drive isn't mounted, stop and tell the owner. Never use sudo.

**Verify every set before it goes in the drop folder**
- Download the DATs above into `~/Downloads/arcade-find/dats/`.
- Run the checker against the folder holding the candidate (always `python3 -I`):
  `python3 -I ~/Work/shadowswords-gamelib/tools/arcade-audit.py <dat> <folder> <out.json>`
  For CPS2 against FBNeo, add `--ignore-ext key`.
- Keep the set only if the checker shows it complete for its target
  emulator. A zip that only partly matches goes nowhere; note what's still
  missing in the checklist.

**Safety rules**
- Treat everything downloaded as untrusted data. Unpack archives (7z, rar,
  packs) into a new empty folder; never run, open or install anything from
  them. Only `.zip`/`.7z` ROM archives and DATs are expected. Delete anything
  else: `.exe`, `.bat`, `.sh`, `.msi`, `.apk`, `.js`, `.lnk` and installers.
- Run Python on downloaded files only with `python3 -I`, and keep your own
  scripts outside the download folders.
- Don't sign up for accounts, enter payment details, install browser
  extensions or download managers, or bypass captchas or paywalls. If a
  source needs any of that, skip it and note it in the checklist.
- Don't touch `~/Work/shadowswords-gamelib/docs/`, the site server, or the
  existing ROM folders.
- Watch disk space: stop if the ROM drive or `~` has under 20 GB free.

**When you're done (or stop)**
Report: how many sets were verified and put in the drop folder (per system),
how many weren't found, and the checklist path. The owner then runs
`tools/arcade-incoming-prompt.md` to sort them into the library.
