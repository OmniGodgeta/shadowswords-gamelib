# Flycast stream runtime

The container is `selkies-flycast`, host port 8091, tailnet port 8726.
Dreamcast and the Naomi/Atomiswave shelves share this instance. Do not
autostart the emulator or recreate the container merely to update the server.

## ROM symlinks

The Dreamcast CHDs under `~/Games/roms/dreamcast` are absolute symlinks.
Mounting only that directory makes the library list work but every launch
fails with `Cannot stat`. In addition to the existing game and BIOS mounts,
preserve this read-only bind when recreating the container:

```sh
--mount 'type=bind,src=/run/media/shadowswords/Programs and OS/Emulators/Sega Dreamcast,dst=/run/media/shadowswords/Programs and OS/Emulators/Sega Dreamcast,readonly'
```

On 2026-12-10 the running container was snapshotted to
`selkies-flycast:boot-path-fix` and recreated with the original runtime
configuration plus this mount. The original is retained, stopped, as
`selkies-flycast-before-path-fix`. No emulator rebuild was performed.

The server launches with Ubuntu's home and forces Vulkan (`pvr.rend = 4`).
Crazy Taxi (NA) was visually verified at its in-game VMU prompt. Closing
the browser stream tab stopped Flycast. Driving and physical-controller
input were not tested.
