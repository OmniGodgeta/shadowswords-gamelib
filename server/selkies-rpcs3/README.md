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

## Audio backend (2026-12-11)

A repeat boot exposed a Cubeb PulseAudio assertion in
`pulse_stream_get_latency` (`!negative`). This installed build includes FAudio.
The container's `config.yml` Audio Renderer is now `FAudio`; the original is
retained as `config.yml.before-faudio-20261211` in the same directory. Audio
remains enabled. Two subsequent process-start checks succeeded; a concurrent
owner session interrupted the second automated stop check. The user-reported
blank tab / stopped popup remains explicitly tracked in FEATURE-BACKLOG.md.
Do not run console-wide start/stop tests while the owner is trying games.
