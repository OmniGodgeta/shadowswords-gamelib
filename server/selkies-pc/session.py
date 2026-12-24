#!/usr/bin/env python3
"""RV-17: run one PC game (Steam, through Proton or native Linux) on the Big Screen stream display.

usage: session.py <game file id from games.json>

Runs as the transient user unit retroverse-pc-session (KillMode=control-group),
so Exit stops the game and its Wine processes. Steam itself runs on the owner's
desktop in its own unit and survives Exit; Steam games need it for Steamworks.
Native games (games.json "native": true) run their Linux binary directly. Their
OpenGL draws on the NVIDIA card: with __GLX_VENDOR_LIBRARY_NAME=nvidia, glxinfo
on :20 reports the RTX 5070 (checked 2026-12-24), same as Big Screen.
"""
import json
import os
from pathlib import Path
import subprocess
import sys
import time

home = Path.home()
data = home / '.local/share/ssw-arcade'
shared_tmp = data / 'bigscreen/tmp'             # X, audio and input sockets of selkies-esde
games = {g['file']: g for g in json.loads((data / 'pc/games.json').read_text())['games']}
game = games.get(sys.argv[1] if len(sys.argv) > 1 else '')
if not game:
    raise SystemExit('unknown PC game')

# 1280x720, same as Big Screen, before the game creates its window.
display = ['docker', 'exec', '-e', 'DISPLAY=:20', 'selkies-esde', 'xrandr']
for options in [
    ['--newmode', '1280x720', '74.50', '1280', '1344', '1472', '1664', '720', '723', '728', '748', '-hsync', '+vsync'],
    ['--addmode', 'screen', '1280x720'],
]:
    subprocess.run(display + options, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=8)
subprocess.run(display + ['--output', 'screen', '--mode', '1280x720'], check=True, timeout=8)

# Steam on the HOST desktop (started inside this session it fails with
# "Problem starting up Steam", and Exit would kill it).
def steam_up():
    return subprocess.run(['pgrep', '-x', 'steamwebhelper'], stdout=subprocess.DEVNULL).returncode == 0
if not steam_up():
    subprocess.run(['systemd-run', '--user', '--unit=retroverse-steam', '--collect', 'steam', '-silent'],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=15)
    for _ in range(90):
        if steam_up():
            break
        time.sleep(1)
    time.sleep(8)

env = {k: v for k, v in os.environ.items() if k not in ('WAYLAND_DISPLAY', 'LD_PRELOAD')}
env.update({
    'DISPLAY': ':20',                            # never the owner's desktop
    'SDL_VIDEODRIVER': 'x11',
    # Wine plays through ALSA -> PipeWire, which ignores PULSE_SERVER.
    'PULSE_SERVER': f'unix:{shared_tmp}/runtime-ubuntu/pulse/native',
    'PIPEWIRE_RUNTIME_DIR': f'{shared_tmp}/runtime-ubuntu',
    'PIPEWIRE_REMOTE': f'{shared_tmp}/runtime-ubuntu/pipewire-0',
    # The stream's virtual pads, as Big Screen sees them.
    'LD_PRELOAD': f'{data}/bigscreen/input/selkies_input_interposer.so:{data}/bigscreen/input/libudev.so.1.0.0-fake',
    'SELKIES_JS_SOCKET_PATH': str(shared_tmp),   # selkies_event<N>.sock live there, not host /tmp
    'SDL_JOYSTICK_ALLOW_BACKGROUND_EVENTS': '1',
    'SDL_GAMECONTROLLERCONFIG': '030081b85e0400008e02000014010000,X360 Controller,a:b0,b:b1,x:b2,y:b3,back:b6,start:b7,guide:b8,leftshoulder:b4,rightshoulder:b5,leftstick:b9,rightstick:b10,dpup:h0.1,dpdown:h0.4,dpleft:h0.8,dpright:h0.2,leftx:a0,lefty:a1,rightx:a3,righty:a4,lefttrigger:a2,righttrigger:a5,platform:Linux,',
})
# Only /tmp/.X11-unix is swapped (to the stream's X socket); the game keeps
# the normal home and drives it needs.
args = ['/usr/bin/bwrap', '--dev-bind', '/', '/', '--bind', str(shared_tmp / '.X11-unix'), '/tmp/.X11-unix',
        '--die-with-parent']
if game.get('native'):
    # Steamworks finds the running host Steam through SteamAppId.
    env.update({'__GLX_VENDOR_LIBRARY_NAME': 'nvidia', 'SteamAppId': game['appid'], 'SteamGameId': game['appid'],
                'SDL_VIDEO_X11_FORCE_EGL': '0'})
    args += ['--chdir', game['dir'], '--', str(Path(game['dir']) / game['exe']), *game.get('args', [])]
else:
    args += ['--', str(home / '.local/bin/launch-proton-game.sh'), game['appid'], game['dir'], game['exe']]

# Games save the stream's 1280x720 window into their own settings (Unity
# prefs, KSP settings.cfg), which would then shrink them on the owner's
# desktop. games.json "keep": files copied before the game starts and put
# back once it has exited (also when Exit stops the session).
keep = [Path(os.path.expanduser(p)) for p in game.get('keep', [])]
saved = {p: p.read_bytes() for p in keep if p.is_file()}
if not saved:
    os.execve(args[0], args, env)

import signal
child = subprocess.Popen(args, env=env)
def stop(*_):
    if child.poll() is None:
        child.terminate()
signal.signal(signal.SIGTERM, stop)
signal.signal(signal.SIGINT, stop)
try:
    while child.poll() is None:
        try:
            child.wait(timeout=1)
        except subprocess.TimeoutExpired:
            pass
    time.sleep(2)            # the game may write its settings while it exits
finally:
    for p, data in saved.items():
        p.write_bytes(data)
