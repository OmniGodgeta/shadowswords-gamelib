#!/usr/bin/env python3
"""Run the installed ES-DE in its own profile, filesystem and streamed X display."""
import os
from pathlib import Path
import subprocess
import sys
import time

if sys.argv[1:] == ['--focus']:
    for _ in range(80):
        result = subprocess.run(['docker', 'exec', '-e', 'DISPLAY=:20',
            'selkies-esde', 'wmctrl', '-a', 'ES-DE'],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=3)
        if result.returncode == 0:
            raise SystemExit(0)
        time.sleep(0.25)
    raise SystemExit('ES-DE window did not appear')

home = Path.home()
data = home / '.local/share/ssw-arcade/bigscreen'
profile = data / 'home'
shared_tmp = data / 'tmp'
# Set geometry before ES-DE creates its GL surface. A later first-viewer
# resize can otherwise leave the launcher rendering at the old dimensions.
display = ['docker', 'exec', '-e', 'DISPLAY=:20', 'selkies-esde', 'xrandr']
for options in [
    ['--newmode', '1280x720', '74.50', '1280', '1344', '1472', '1664', '720', '723', '728', '748', '-hsync', '+vsync'],
    ['--addmode', 'screen', '1280x720'],
]:
    subprocess.run(display + options, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=8)
subprocess.run(display + ['--output', 'screen', '--mode', '1280x720'], check=True, timeout=8)
args = ['/usr/bin/bwrap', '--die-with-parent', '--new-session', '--unshare-pid',
        '--unshare-ipc', '--unshare-uts', '--ro-bind', '/usr', '/usr',
        '--symlink', 'usr/bin', '/bin', '--symlink', 'usr/lib', '/lib',
        '--symlink', 'usr/lib', '/lib64', '--ro-bind', '/etc', '/etc',
        '--ro-bind', '/sys', '/sys', '--proc', '/proc', '--dev', '/dev',
        '--tmpfs', '/run', '--bind', str(shared_tmp), '/tmp',
        '--bind', str(profile), str(home),
        '--ro-bind', str(data / 'input'), '/opt/retroverse-input',
        '--ro-bind', str(home / '.local/bin/ES-DE.AppImage'), '/opt/ES-DE.AppImage']
# ROM symlinks resolve to these existing drives. No writable mount of the
# owner's games, profile, saves, desktop sockets or account directories.
# ~/.local/lib/libretro: buildbot cores (RV-30), read-only like /usr.
for source in [home / 'Games/roms', home / 'Games/bios', home / '.local/lib/libretro',
               Path('/run/media/shadowswords/Programs and OS/Emulators')]:
    if source.exists():
        args += ['--ro-bind', str(source.resolve()), str(source.resolve())]
        if source.is_symlink():
            args += ['--symlink', str(source.resolve()), str(source)]
for name in ['downloaded_media', 'themes']:
    source = home / 'ES-DE' / name
    if source.exists():
        args += ['--ro-bind', str(source), str(home / 'ES-DE' / name)]
env = {
    'HOME': str(home), 'USER': home.name, 'PATH': '/usr/bin:/bin',
    'LANG': 'en_US.UTF-8', 'DISPLAY': ':20', 'SDL_VIDEODRIVER': 'x11',
    'QT_QPA_PLATFORM': 'xcb', 'APPIMAGE_EXTRACT_AND_RUN': '1',
    'SDL_JOYSTICK_ALLOW_BACKGROUND_EVENTS': '1',
    'XDG_RUNTIME_DIR': '/tmp/runtime-ubuntu',
    'PULSE_SERVER': 'unix:/tmp/runtime-ubuntu/pulse/native',
    'PIPEWIRE_RUNTIME_DIR': '/tmp/runtime-ubuntu',
    'LD_PRELOAD': '/opt/retroverse-input/selkies_input_interposer.so:/opt/retroverse-input/libudev.so.1.0.0-fake',
    # SDL sees the interposer as a native Xbox pad: six axes, eleven
    # buttons and one D-pad hat. These are not browser Gamepad indices.
    'SDL_GAMECONTROLLERCONFIG': '030081b85e0400008e02000014010000,X360 Controller,a:b0,b:b1,x:b2,y:b3,back:b6,start:b7,guide:b8,leftshoulder:b4,rightshoulder:b5,leftstick:b9,rightstick:b10,dpup:h0.1,dpdown:h0.4,dpleft:h0.8,dpright:h0.2,leftx:a0,lefty:a1,rightx:a3,righty:a4,lefttrigger:a2,righttrigger:a5,platform:Linux,',
}
args += ['--clearenv']
for key, value in env.items():
    args += ['--setenv', key, value]
args += ['--chdir', str(home), '--', '/opt/ES-DE.AppImage',
         '--no-update-check', '--no-splash', '--force-kiosk']
# Give the launcher's window focus before the first viewer connects; a
# click inside the remote video should not be required to wake its input.
subprocess.Popen([sys.executable, __file__, '--focus'],
                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
os.execv(args[0], args)
