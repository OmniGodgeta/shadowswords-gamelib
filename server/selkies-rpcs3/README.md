# RPCS3 stream runtime

The container is `selkies-rpcs3`, host port 8101, tailnet port 8735.
The server launches extracted disc folders with Ubuntu's home. Vulkan uses
the NVIDIA RTX 5070. Do not autostart RPCS3.

## Firmware validation

Firmware lives under `/home/ubuntu/.config/rpcs3/dev_flash`. The presence
of `vsh/module/vsh.self` alone does **not** establish a complete install.
The 2026-12-10 boot test found that file but an empty `sys/external`
directory. RPCS3 rejected the game with `Firmware is missing`.

Reinstalling the existing `/opt/ps3-fw/PS3UPDAT491.PUP` through RPCS3's
firmware installer populated the LLE modules and reported success. This
file is 4.91; the notice that 4.93 is newer does not prevent installation.
Verify at least `dev_flash/sys/external/liblv2.sprx` before a boot test.
Let the first-run module compilation finish. Preserve the container's
configuration, firmware and cache before recreating it; these currently
live in its writable layer.

## Streamed controller profile

`Default.yml` selects `SDL` and `Xbox 360 Controller 1` for player one, with
the standard face buttons, sticks, D-pad, shoulders and triggers. The input
interposer supplies four virtual Xbox pads even though `/dev/input` is empty
in the container's normal filesystem. Use the existing SESSION_ENV preload
when probing input. Do not infer a missing virtual pad from `ls /dev/input`.

The 2026-12-12 audit found no input profile at all: RPCS3 fell back to its
keyboard handler. The missing profile was installed while RPCS3 was stopped;
the Dockerfile now includes it for future builds. Preserve custom profiles
when applying this to an existing container. Player 2–4 still need explicit
profiles and real multiplayer testing.

For an existing container, run `python3 server/selkies-rpcs3/install-controller.py`
from the repository while RPCS3 is stopped. The installer refuses an active
emulator and preserves any existing profile. It does not restart the container.

With SDL enabled, the normal GUI launch stalled before creating a game
window. The site now uses the installed build's `--no-gui --fullscreen`
options. A subsequent launch reached LittleBigPlanet's opening video. Quit
still uses the managed job and wrapped process matcher below.

## Quit matcher

This pinned AppImage rewrites its command line to
`/opt/AppDir/AppRun.wrapped`, although `/proc/<pid>/exe` points to the
RPCS3 binary. Matching `rpcs3` with `pkill -f` misses the running game and
leaves an instance lock that blocks the next launch. The server now
matches `/opt/AppDir/AppRun.wrapped` for stop, relaunch and fullscreen.
Verify the wrapped process, not just processes named `rpcs3`, after quit.

## Catalog limitation

The current stream shelf includes `.pkg` installers/DLC, raw ISOs and an
incorrectly filed PS4 package alongside extracted `PS3_GAME` disc dumps.
Those entries are not all launchable PS3 games. A listing or successful
launch HTTP response does not prove that RPCS3 booted the title.

## LittleBigPlanet graphics profile (2026-12-13)

`config/custom_configs/config_BCES00141.yml` applies only to LittleBigPlanet
PAL. It sets Resolution Scale 150 and Anisotropic Filter Override 16. The
shared `config.yml` stays at scale 100 and anisotropic 0. RPCS3 ignores a
custom file on a CLI boot unless `--config` names it. The managed launch
adds that flag only when the file is readable.

A boot with the file logged `mode=config override`, scale 150 and anisotropic
16 on the RTX 5070, and a later boot reached the studio-card sequence with
non-silent FAudio output. A later pair of boots, one at scale 150 and one at
scale 100, both reached Sackboy standing under the circular door. The
scale-150 frame shows a clearer zipper and floor edge. On that shot
RPCS3's own counter read 29.97 FPS with the RSX at 4.6%. Walking on to the
credits hill read 27.13 FPS with the RSX at 5.0%. The counter was turned
off again afterward. Deleting the file and
booting again logged scale 100.
Both quits left the four existing savedata files unchanged. The file was put
back after that check. `python3 server/selkies-rpcs3/graphics-lbp.py` installs
it, and `--restore` removes it; both refuse to run while RPCS3 is open and
will not replace a custom file they did not write. This is not a mod, and it
does not change stream bitrate.

## Audio backend (2026-12-11)

A repeat boot exposed a Cubeb PulseAudio assertion in
`pulse_stream_get_latency` (`!negative`). This installed build includes FAudio.
The container's `config.yml` Audio Renderer is now `FAudio`; the original is
retained as `config.yml.before-faudio-20261211` in the same directory. Audio
remains enabled. Two subsequent process-start checks succeeded; a concurrent
owner session interrupted the second automated stop check. The user-reported
blank tab / stopped popup remains explicitly tracked in FEATURE-BACKLOG.md.
Do not run console-wide start/stop tests while the owner is trying games.
