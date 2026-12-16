# Big Screen preview

The installed host ES-DE AppImage and RetroArch run in a bubblewrap sandbox
on Selkies' dedicated virtual display. This is not a stream of the owner's
normal desktop. Twenty RetroArch systems are enabled (8 at first, 12 more on 2026-12-16
after a headless boot of one game each; see `setup.py`). Other consoles
need their own launch/input/return validation before being added.

## Setup

Requires the existing Selkies base image, `selkies-flycast` input libraries,
host ES-DE, RetroArch/cores, bubblewrap, Docker and a systemd user session.
No downloads or privileged package installation are performed.

```sh
python3 server/selkies-esde/setup.py
tailscale serve --bg --https=8736 https+insecure://127.0.0.1:8102
```

The proxy is tailnet-only. Do not reset existing Serve routes or enable
Funnel. Credentials are read privately from the existing stream-auth.json.
Docker publishes only 127.0.0.1:8102. The setup patches the dedicated client's
source and working index with `overlay.js`; restart preserves those patches.
An existing container is retained rather than replaced by the setup script.

Copy `server/arcade-server.mjs` and `server/stream-support.mjs` to their live
home-directory locations and restart arcade-server only when no games are
active. The web entry is `/#/stream/bigscreen`, also linked from Play.

## Session and data

- State lives under `~/.local/share/ssw-arcade/bigscreen/`.
- `home/ES-DE` is a separate profile. Gamelists are seeded once; media/themes
  and ROMs are mounted read-only. The original `~/ES-DE` is never written.
- `home/.local/share/retroarch/{saves,states}` holds preview saves. They are
  intentionally separate; no automatic migration or save merge is attempted.
- `tmp/` supplies only this session's X, audio and input sockets. It is not
  the host `/tmp` or normal desktop sockets.
- `session.py` starts ES-DE in kiosk mode. The transient user service is
  `retroverse-bigscreen-session`, with KillMode=control-group and a five
  second shutdown timeout. Exit stops ES-DE and emulator descendants.
- `return.py` sends SIGINT only to RetroArch processes found in that exact
  service's cgroup, and checks their exit. No global pkill.
- `/stream/open?job=…` attaches the session ID to the dedicated client.
  Library/Exit use that ID; replaced sessions cannot stop a newer launch.
- Fixed 1280×720 video scales within the phone viewport; touch controls use
  the client's built-in sixteenBit profile. The virtual device measured by
  SDL has six axes, eleven buttons and a hat. Its ES-DE mapping lives only
  in this profile's controllers directory. Mouse/pen input is adapted to the
  same pad clusters; real finger events keep their existing multitouch path.
  Physical pads use Selkies' existing Gamepad Input path. No keyboard event
  bypass or secondary controller-to-keyboard bridge is used. The profile-local
  mapping path follows [ES-DE's input implementation](https://gitlab.com/es-de/emulationstation-de/-/raw/master/es-core/src/InputManager.cpp).
- Android source adds :8736 to stream rotation/quit handling. A new APK is
  needed to deliver that native change; web browsers can use the preview now.

## Stream controls (3.46)

`../stream-client/stream-controls.mjs` is dynamically imported by the shared
overlay. Big Screen setup delegates to `../stream-client/install.py`, which
copies both files and versions each by content hash so cached clients get matching code.
The Stream dialog sends the same origin-checked `settings` messages as Selkies'
dashboard, after checking its published ranges/locks. Presets select CBR:
Lower bandwidth=30 fps/4000 kbps; Balanced=60/8000; Sharper picture=60/16000.
No resolution change or encoder replacement is attempted. Values are targets,
not total network traffic limits. Advanced dashboard settings remain available.

Settings persist through Selkies' own client storage; the panel's remembered
label says Last selected, because a user may later change advanced settings.
Measured stream fps and network round-trip latency are displayed only when
the client provides fresh values. No estimate is substituted for missing data.

Reconnect checks `/stream/job?id=…`, then uses `/stream/open?job=…`. It never
posts a new launch, requests takeover, or stops a newer session. Network errors
offer retry guidance; stopped/replaced sessions offer Return to Big Screen.
The 3.47 rollout uses the same client on other consoles; see
`../stream-client/README.md` for console-specific routes and viewer roles.

Verified: actual H264 NVENC CBR 4000/30 and 16000/60 in encoder logs, measured
60→30→60 stream fps, same launch ID after reconnect, portrait dialog layout,
and confirmed Exit afterward. Unit checks cover host locks/ranges, stale jobs
and network failures. Real phone Wi-Fi/drop tests and physical-pad navigation
of the Stream panel are still acceptance work.

## Verification

Desktop UI: ES-DE navigation → 3 Ninjas Kick Back (SNES) title/main menu;
the on-screen pad's Start reached the game menu. D-pad/A/B/Start navigated the
launcher. Library returned to ES-DE without a false stop error; Exit returned
to RetroVerse after the service stopped. Fixed-resolution video fit both
844×390 and 390×844 browser viewports, without ES-DE layout corruption.

Still requires a physical phone, physical Bluetooth/USB controller, audio
listening, save/reload validation and per-system game checks. Menu availability
is not a compatibility guarantee for all 11,326 catalog entries.

## Disable

Use the current session's Exit first, then stop `selkies-esde` and run
`tailscale serve --https=8736 off`. Keep the data directory to preserve saves.
Two stopped initial test containers were retained as backups:
`selkies-esde-before-fixed-resolution` and `selkies-esde-fixed-display-test`.
