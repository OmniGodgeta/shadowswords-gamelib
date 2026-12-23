# Self-hosting `shadow`

The public GitHub Pages mirror is browse + play only. The **self-hosted**
instance on `shadow` (`https://retroverse.tail51f9d6.ts.net/`) adds the ROM
stream, BIOS, music, cloud save-states and netplay.

## Pieces

| File | What it is | Runs as |
|------|-----------|---------|
| `arcade-server.mjs` | Zero-dependency Node server: static site + `/roms/…` (Range) + `/roms/bios/…` + `/music/…` + `/states/…` (cloud save-states). Binds `127.0.0.1:8710`. | `arcade-server.service` (user unit) |
| `arcade-server.service` | systemd **user** unit. `ProtectHome=read-only` + `ReadWritePaths=%h/.local/share/ssw-arcade`, plus the PS2 memory card and Switch save folders (stream save restore/per-account swap); nothing else in home is writable. | — |
| `arcade-netplay/` | EmulatorJS netplay signalling server (`express` + `socket.io` + `cors`, from [EmulatorJS/EmulatorJS-Netplay](https://github.com/EmulatorJS/EmulatorJS-Netplay), patched to bind `127.0.0.1:8712`). | `arcade-netplay.service` (user unit) |
| `setup-arcade-serving.sh` | Publishes 8710 / 8096 / 8712 to the tailnet via `tailscale serve`, and prints the Funnel commands for public access. | run by hand |

## Streamed catalog details

`GET /stream/game?sys=…&file=…` returns metadata only for an exact prepared
catalog entry. `/stream/search?q=…` searches the same cleaned release names.
List/search responses omit long descriptions. Discovery caches for five minutes;
a cold index yields between consoles so other requests can progress.

Curated cover mappings live in root `stream-art.json`; local hash-versioned
images under `docs/assets/stream-covers/` are tracked source assets. Keep both
when deploying. Exact prepared-file mappings override existing art; missing
assets fall back. Source/edition notes and hashes remain in the manifest.
`build.py` reuses mappings via `catalog_art.py`. To refresh current catalog and
search data without a full build, run `python3 tools/refresh-stream-art.py`.
Validate with `node tools/stream-art.test.mjs`.

Dated test evidence lives in the repository root `stream-checks.json`, matched by
console and exact file or serial. Keep this file beside the site's `docs/`
directory. Record observed boot, gameplay, controller, audio, quit and save
checks separately; starting an emulator process does not prove a game works.

## Optional config — `~/.config/ssw-arcade/config.json`

```json
{
  "twitch": "shadowswords",
  "discordWebhook": "https://discord.com/api/webhooks/…",
  "discordInvite": "QnMc35rUdB",
  "jellyfinUrl": "http://127.0.0.1:8096",
  "jellyfinKey": "<Jellyfin API key from Dashboard → API Keys>"
}
```

All keys are optional and hot-reloaded (~30 s). Without `discordWebhook` the
request form returns 501; without `jellyfinKey` the `/jellyfin/*` proxy is off
and Movies stays a link-out. `twitch` drives the header LIVE badge (via
decapi.me, no API key needed).

## Install

For the owner toolbar, presets/reconnect and spectator-safe controls on all
streamed consoles, run `python3 server/stream-client/install.py` from the repo
root after creating/rebuilding the Selkies containers. It patches their web
clients without restarting games. See [the shared-client notes](stream-client/README.md).
The server redirect changes also require copying both server modules to their
live home-directory locations and restarting arcade-server when no games run.

## Secure stream sessions (RV-06)

Secure mode is opt-in per container. `~/.local/share/ssw-arcade/selkies-master-tokens.json`
maps container names to Selkies master tokens; the file must be mode `0600`.
`selkies-secure-systems.json` lists the containers that were migrated. Keep
that marker even if a token file needs repair: on startup the server clears
each marked Selkies token table before binding port 8710, and refuses launches
for any system whose table cannot be cleared. An invalid/missing token file
with a secure marker blocks all streams instead of silently falling back to
legacy access. Do not mark a container until its master token has been set and
its existing writable profile has been backed up.

**All 10 containers are secure as of 2026-12-15.** Use the tool, never hand
edits: `python3 tools/selkies-secure-migrate.py status|migrate <name>|rollback <name>`.
`migrate` snapshots the container (`<name>:pre-secure` image), keeps the old
one as `<name>-legacy`, and recreates it with identical binds/GPU/env plus:
- `SELKIES_MASTER_TOKEN` (stored only in the 0600 token file),
- `SELKIES_ENABLE_BASIC_AUTH=false`: the stream is gated by server-issued
  session tokens; a password prompt would block secure links,
- `SELKIES_COMMAND_ENABLED=false`: RetroVerse never uses Selkies' shell
  channel, and a friend holding a turn must not get one,
- ports bound to `127.0.0.1` (Tailscale serve proxies there).

Selkies' client reads its session token from `?token=`; the RetroVerse
overlay reads `#token=…&rvrole=…`. `/stream/open` sets both. The server
reloads the token file when it changes, and refuses a console listed as
secure that has no usable token. Without a token the stream page loads but
shows nothing (no direct desktop access; roll back a container to get one).
After rebuilding a container from its image, rerun the migration (and the
stream-client installer if the overlay is missing).

Live check (launches and stops a real game):
`node tools/stream-handoff-e2e.mjs` (PS2) or
`SYS=bigscreen FILE=es-de STREAM_URL=https://retroverse.tail51f9d6.ts.net:8736/ node tools/stream-handoff-e2e.mjs`.
Watch VRAM first: a loaded Ollama model (~8 GB) plus a stream can exhaust
the 12 GB card and deadlock the NVIDIA driver (happened 2026-12-15). The
server now refuses launches below 2 GB free (`SSW_MIN_FREE_VRAM_MB`).

```bash
# 1. server + save-states
cp arcade-server.mjs ~/arcade-server.mjs
cp arcade-server.service ~/.config/systemd/user/
mkdir -p ~/.local/share/ssw-arcade/states
systemctl --user daemon-reload
systemctl --user enable --now arcade-server.service

# 2. netplay (optional)
mkdir -p ~/arcade-netplay && cp arcade-netplay/* ~/arcade-netplay/
cd ~/arcade-netplay && npm install --omit=dev
cp ../arcade-netplay.service ~/.config/systemd/user/     # adjust path if needed
systemctl --user daemon-reload
systemctl --user enable --now arcade-netplay.service

# 3. publish to the tailnet
./setup-arcade-serving.sh
```

Save-states are written to `~/.local/share/ssw-arcade/states/<system>/<base64url(rompath)>.state`
and listed at `GET /states/list`. The front end sets `EJS_loadStateURL` from
there when you open a game from the **Cloud saves** page.

Netplay defaults to `https://retroverse.tail51f9d6.ts.net:8712/`. Override in the
browser console with `localStorage['ssw:netplay'] = 'https://…/'` or disable it
with `localStorage['ssw:netplay'] = 'off'`.

## Emulator controller config (RV-01, 2026-12-15)

Selkies hands each emulator its streamed controllers through a preload
library (`selkies_input_interposer.so`); inside a container they show up to
SDL as four "Xbox 360 Controller"s (GUID `030081b85e0400008e02000014010000`).
Some emulators were still mapped to the keyboard. Files in
`server/emulator-config/` map players 1–4 to those controllers; copy them in
with `docker cp` (then `chown ubuntu:ubuntu`) after a container is recreated:

| Console | File | Into the container |
|---|---|---|
| GameCube | `dolphin/GCPadNew.ini` | `/home/ubuntu/.config/dolphin-emu/` (plus `[Core] SIDevice0-3 = 6` in `Dolphin.ini`) |
| Wii | `dolphin/WiimoteNew.ini` | same folder (Wii Remote + Nunchuk; pointer on the right stick) |
| Wii U | `cemu/controller0-3.xml` | `/home/ubuntu/.config/Cemu/controllerProfiles/` (P1 GamePad, P2–4 Pro Controller) |

The old keyboard files are kept beside them (`*.keyboard-default`). PS2,
Xbox, Xbox 360 and Flycast consoles already read the controllers; Switch
needs its Lichii config (below).

3DS: Azahar replaced Panda3DS in `selkies-panda3ds` (container name kept)
on 2026-12-15. Panda3DS never opened the controllers, sent no sound and drew
on the CPU. Azahar 2127.1.1 (official `azahar.AppImage`, sha256 checked) is
extracted to `/opt/azahar-extracted` (`chmod -R a+rX` after extracting);
Panda3DS stays in `/opt/panda3ds-extracted` as a fallback, its autostart
renamed `panda3ds.desktop.disabled-rv01`. Run
`emulator-config/azahar/apply-config.py` in the container (Azahar closed) to
map P1 to the controller and pick Vulkan (OpenGL lands on llvmpipe there).
The AES keys are in `~/.local/share/azahar-emu/sysdata/` but Azahar still
refuses encrypted dumps ("Failed to determine system mode (Error 8)"), so the
library was decrypted in place with `tools/n3ds-decrypt.py --in-place` (the
owner asked for the encrypted copies to go). Many dumps were already
decrypted but still flagged encrypted; the tool fixes those flags too.

Switch and Switch 2: the owner's **Lichii** (native Linux, Eden-based, build
650, the same build as `~/Work/tools/lichii/build-650`) replaced Citron under
Wine in `selkies-citron` on 2026-12-16 (container name and port kept; the
Citron container is kept as `selkies-citron-before-lichii`, image
`selkies-citron:before-lichii`). Lichii is copied to `/opt/lichii`; Citron's
autostart is renamed `citron.desktop.disabled-lichii`. Mounts (set with
`tools/selkies-secure-migrate.py remount`):
`~/.local/share/lichii/nand` read-write and `.../keys` read-only at
`/home/ubuntu/.local/share/lichii/`, the Switch 2 folder at
`/home/ubuntu/Games/switch2`, and the `Nintendo Switch` drive folder plus
`~/Work/tools/lichii/library/content` (updates/DLC links) at their host paths.
The nand is the owner's live desktop data (saves backed up first to
`~/.local/share/ssw-backups/lichii-saves-before-stream-2026-12-16/`); don't
play the same game on the desktop and the stream at once. Lichii runs as root
like the rest of the session, so the launch `chown`s the nand back to uid 1000
at start and after Lichii exits. Its config is built from the owner's with
`python3 -I emulator-config/lichii/apply-config.py ~/.config/lichii/qt-config.ini OUT`
and copied to `/home/ubuntu/.config/lichii/qt-config.ini` (Lichii closed);
`nx2_switches.txt` and `custom/` are copied as-is. Gotchas found:
- Lichii stores SDL GUIDs with the CRC bytes zeroed: the Selkies pad is
  `030000005e0400008e02000014010000`, though its log prints `030081b8…`.
  With the CRC GUID nothing reaches the game.
- Bindings use the pad's raw joystick numbers (Xbox: LB 4, RB 5, Back 6,
  Start 7, Guide 8). The desktop DualSense profile looks like gamepad order
  only because a DualSense's raw order is the same. Putting Minus/Home on
  4/5 made L+R fire Lichii's Home+Minus "Exit" hotkey.
- The desktop asks for a profile at every boot and is 21:9; the stream config
  turns the prompt off (default profile) and uses 16:9.
- Lichii reads `.nsz`/`.xcz`, so the "Decompressed/…" copies are no longer
  listed (still mounted, unused).

Wii U: Cemu's `settings.xml` had audio API 0 (DirectSound, Windows only);
every game then stalled after "Run title" on its boot image. The Wii U launch
now rewrites it to 3 (Cubeb) before starting Cemu. The container also starts
an idle Cemu from `/etc/xdg/autostart/cemu.desktop`; a launch stops it first.

To print the controllers an emulator will see (run in the container):
`LD_PRELOAD=/usr/lib/x86_64-linux-gnu/selkies_input_interposer.so:/usr/lib/x86_64-linux-gnu/libudev.so.1.0.0-fake python3 sdlprobe.py` (copy `tools/sdlprobe.py` in first)
(ctypes on the system `libSDL2`: `SDL_NumJoysticks` / `SDL_JoystickGetGUIDString`).

Flycast reads BIOS files from `~/.local/share/flycast/`, not `data/`; the
launch copies them to both. `selkies-flycast` also mounts the drive's
`Emulators/Arcade Flycast` folder read-only at the same path (added with
`tools/selkies-secure-migrate.py bind`; the previous container is kept as
`selkies-flycast-prebind`), because every Naomi set links into it.

Check a console end to end with `SYS=<id> FILE="<file>" node
tools/stream-cycle-e2e.mjs` (launch → picture → input → Exit → relaunch →
stale Exit refused → Exit). It saves screenshots; look at them, because a
non-blank picture can be an error dialog.
