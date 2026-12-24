# PC games (RV-17 preview)

Steam games run through Proton (or natively, `"native": true`) on Big Screen's Selkies display (`selkies-esde`,
`:20`, port 8736). One host session runs at a time: starting a PC game stops
Big Screen and the other way round.

## Setup

```sh
python3 -I server/selkies-pc/setup.py   # copies session.py + games.json to ~/.local/share/ssw-arcade/pc/
cp server/arcade-server.mjs ~/ && systemctl --user restart arcade-server   # when no game is running
```

`setup.py` also copies each game's Steam cover (`appcache/librarycache/<appid>/library_600x900.jpg`)
to `docs/media/pc/<file>.jpg`. Add a game: an entry in `games.json` (Steam
appid, install dir, exe), rerun setup. A game is listed only if its exe exists.

## How a launch works

- arcade-server starts the transient unit `retroverse-pc-session`
  (`session.py <file>`, KillMode=control-group). Exit, the idle watcher and a
  new launch stop it, which ends the game and all its Wine processes.
- `session.py` sets 1280×720, makes sure Steam runs on the **host desktop**
  (own unit `retroverse-steam`, survives Exit; Steam started inside the
  session fails with "Problem starting up Steam"), then runs
  `~/.local/bin/launch-proton-game.sh` in a bwrap that only swaps
  `/tmp/.X11-unix` for the stream's X socket.
- Environment: `DISPLAY=:20`, `WAYLAND_DISPLAY` removed (else Wine/Vulkan draw
  on the owner's desktop); `PIPEWIRE_RUNTIME_DIR`/`PIPEWIRE_REMOTE` to the
  stream's PipeWire (Wine uses ALSA→PipeWire and ignores `PULSE_SERVER`);
  `LD_PRELOAD` of Big Screen's input interposer with
  `SELKIES_JS_SOCKET_PATH` = `bigscreen/tmp` (the pad sockets live there).
- Only Proton/Vulkan games: the display is Xvfb, where OpenGL is CPU-only.

## Verified 2026-12-17

Geometry Wars: Retro Evolved and Geometry Wars 3: Dimensions Evolved launched
from the site, full 1280×720, on the GPU (143 / 252 MiB), audio in the
stream, and stream gamepad D-pad moved the GW menu. Replacing one game with
the other, the idle stop and Big Screen still work. Not yet: a physical
controller/phone, GW3 multiplayer seats, Steam overlay, saves.

## Native games and kept settings (2026-12-24)

- `"native": true`: the Linux binary (`dir`/`exe`, optional `args`) runs
  directly with `__GLX_VENDOR_LIBRARY_NAME=nvidia`, so OpenGL draws on the
  RTX 5070 even on the stream's Xvfb (glxinfo on :20 reports it), and
  `SteamAppId` so Steamworks finds the host Steam.
- `"keep"`: settings files copied before launch and written back after the
  game exits (also on Exit). Games save the stream's 1280×720 window into
  them (Unity prefs, KSP `settings.cfg`), which would shrink the game on the
  owner's desktop.
