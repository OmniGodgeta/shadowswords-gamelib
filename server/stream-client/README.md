# Shared stream controls

The owner toolbar offers Touch controls (with Arrange touch once shown: move,
size or hide pad groups, saved per console and orientation in the browser),
Stream (presets/reconnect/stats) and
Exit. Big Screen also has Library. Watch/Player 2–4 views retain their role on
reconnect, cannot change host quality, and leave without issuing a stop.
The site's joined-window watcher also avoids arming host Quit for those views.
Existing Android lifecycle stop behavior is unchanged; its next APK remains
deferred, so native Watch/Player lifecycle behavior needs separate validation.
The Stream dialog exposes its relationship to the toolbar button, shows a clear
keyboard focus ring, opens at the primary available action and returns focus to
its trigger when closed. Native dialog Tab/Escape behavior is retained. While
the dialog is open, a standard controller uses the D-pad or left stick to move,
A to activate, and B to close. Up and down change the picture preset while that
list is focused. The controller is left to the game when the dialog is closed.
A physical controller on a live stream has not been pressed yet.

## Install without restarting games

```sh
python3 server/stream-client/install.py
# or one container:
python3 server/stream-client/install.py selkies-rpcs3
```

**Wait about 20 seconds after `docker start` before installing.** Selkies
unpacks its web files at startup; installing during that moment leaves it
unable to serve the page (stream shows "404: Not Found", log says "Failed to
extract packaged web files: Permission denied"). `docker restart` the
container to recover.

The installer copies `overlay.js` and `stream-controls.mjs` to the installed
Selkies source and current working web roots. Both are content-versioned; an
original-index backup is kept. Existing open pages need reconnect/reload to
receive new code. Container restarts preserve source edits; rebuilding or
recreating a container requires running the installer again. No image rebuild,
emulator install, container restart or network exposure change is performed.
Big Screen's setup delegates to this installer for `selkies-esde`.

Containers: PS2, Dolphin (GC/Wii), Xemu, Cemu, Panda3DS, Citron, Flycast
(Dreamcast/Naomi/Naomi 2/Naomi GD-ROM/Atomiswave), Xenia, RPCS3 and ES-DE.

## Session and quality behavior

`/stream/open` attaches `rvjob` and `rvsys` for a managed launch. Existing
one-time ticket links attach the current job too. Plain emulator desktop URLs
without a job get no RetroVerse controls. Shared/player role fragments survive
the redirect and reconnect; they never silently become a controlling client.
Old Big Screen links with a job but no system retain their Big Screen route.

Presets use Selkies' existing origin-checked settings messages, published limits
and CBR mode: Lower bandwidth30fps/4000kbps, Balanced60/8000, Sharper60/16000.
Picture size and emulator rendering settings remain unchanged. Bitrate targets
are not traffic caps. Missing/stale stream metrics stay hidden. Unsupported
or locked quality settings are rejected with guidance.

Reconnect reads the existing job then navigates `/stream/open?job=…` with the
same role fragment. It does not launch a game or request takeover. Exit sends
the exact owner job and waits for stop confirmation before returning to that
console's page. Stale jobs cannot quit newer launches. Wii and GameCube, and
the Flycast board aliases, still share their existing emulator instances.

## Verification (2026-12-11)

- Authenticated HTTP verified the exact shared module/index on all ten ports.
- Dreamcast/Crazy Taxi, PS3/LittleBigPlanet and Xbox360/Halo3: measured30fps
  preset, same-job reconnect and confirmed Exit to the correct console page.
  Encoder logs confirmed H264 NVENC CBR4000/30 on all three.
- Dreamcast Watch: disabled preset, no Exit, same-job/#shared reconnect;
  leaving the viewer kept the host running.
- Tests cover presets/locks, stale and mismatched jobs, network errors, console
  return routes, role preservation and joined-window quit-watcher behavior.

Other consoles have installed-client/HTTP checks, not a fresh game boot check
for every system. Physical phone/controller and network-drop checks remain.
Gamepad navigation of the toolbar/dialog is not yet verified.
