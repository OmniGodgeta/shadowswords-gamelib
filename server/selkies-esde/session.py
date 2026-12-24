#!/usr/bin/env python3
"""Run the installed ES-DE in its own profile, filesystem and streamed X display."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time

if sys.argv[1:] == ['--focus']:
    for _ in range(80):
        result = subprocess.run(['docker', 'exec', '-e', 'DISPLAY=:20',
            'selkies-esde', 'wmctrl', '-a', 'ES-DE'],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=3)
        if result.returncode == 0:
            break
        time.sleep(0.25)
    else:
        raise SystemExit('ES-DE window did not appear')
    # 2026-12-24: keep whatever ES-DE opens (Dolphin, Lichii, xemu...) full
    # screen, like the console streams' fullscreenForcer. Ends with the
    # session (this helper's parent is the bwrap process).
    parent = os.getppid()
    while os.getppid() == parent:
        subprocess.run(['docker', 'exec', '-e', 'DISPLAY=:20', 'selkies-esde', 'wmctrl', '-r', ':ACTIVE:',
                        '-b', 'add,fullscreen'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=5)
        time.sleep(3)
    raise SystemExit(0)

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

# 2026-12-23: Big Screen is the owner's own ES-DE: the same consoles, game
# lists, theme and emulators as on the PC (it was a 28-console copy). The
# ES-DE setup is refreshed from the owner's on every start; emulator
# settings are copied once into this profile so friends' saves and settings
# never touch the owner's.
owner = home / 'ES-DE'
mine = profile / 'ES-DE'
for sub in ['custom_systems/es_systems.xml', 'custom_systems/es_find_rules.xml', 'settings/es_settings.xml']:
    src, dst = owner / sub, mine / sub
    dst.parent.mkdir(parents=True, exist_ok=True)
    if src.exists():
        shutil.copy2(src, dst)
    elif dst.exists():
        dst.unlink()
for sub in ['gamelists', 'collections']:
    if (owner / sub).is_dir():
        subprocess.run(['rsync', '-a', '--delete', f'{owner / sub}/', f'{mine / sub}/'],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
# Switch: the owner's Eden has keys but no firmware ("NSP missing a
# Program-type NCA"); Lichii, which the Switch stream uses, has both.
for system in ['switch', 'switch2']:
    gl = mine / 'gamelists' / system / 'gamelist.xml'
    if gl.exists():
        text = gl.read_text(errors='replace')
        if '<alternativeEmulator>' not in text and '<gameList>' in text:
            gl.write_text(text.replace('<gameList>', '<gameList>\n\t<alternativeEmulator>\n\t\t<label>Lichii (Standalone)</label>\n\t</alternativeEmulator>', 1))
EMU_DIRS = ['.config/PCSX2', '.config/ppsspp', '.config/rpcs3', '.config/lichii',
            '.config/melonDS', '.config/dolphin-emu', '.config/duckstation',
            '.config/azahar-emu', '.config/Cemu', '.config/xemu', '.config/Vita3K', '.config/shadps4', '.config/supermodel',
            '.config/flycast', '.local/share/dolphin-emu', '.local/share/duckstation',
            '.local/share/azahar-emu', '.local/share/Cemu', '.local/share/lichii',
            '.local/share/xemu', '.local/share/Vita3K', '.local/share/flycast', '.local/share/PCSX2',
            '.local/share/supermodel', '.config/EKA2L1', '.local/share/EKA2L1',
            '.local/share/shadPS4']
for rel in EMU_DIRS:
    src, dst = home / rel, profile / rel
    if src.is_dir() and not dst.exists():
        dst.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(['rsync', '-a', '--max-size=256M', '--exclude=*[Cc]ache*', '--exclude=shaders',
                        '--exclude=ShaderCache', '--exclude=Dump', '--exclude=Load/Textures', '--exclude=logs',
                        '--exclude=dev_hdd0/game', f'{src}/', f'{dst}/'],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=600)
# shadPS4 asks a "Save Migration" question on the first start of a profile
# without home/1000 (nothing to migrate here); a guest can't answer it from
# the stream, so the user folders exist before the first game.
for sub in ['savedata', 'trophy', 'inputs']:
    (profile / '.local/share/shadPS4/home/1000' / sub).mkdir(parents=True, exist_ok=True)
args = ['/usr/bin/bwrap', '--die-with-parent', '--new-session', '--unshare-pid',
        '--unshare-ipc', '--unshare-uts', '--ro-bind', '/usr', '/usr',
        '--symlink', 'usr/bin', '/bin', '--symlink', 'usr/lib', '/lib',
        '--symlink', 'usr/lib', '/lib64', '--ro-bind', '/etc', '/etc',
        '--ro-bind', '/sys', '/sys', '--proc', '/proc', '--dev', '/dev',
        # The GPU: without these the launcher and every game drew on the CPU
        # (llvmpipe). With them the same X display renders on the RTX 5070.
        '--dev-bind', '/dev/dri', '/dev/dri',
        *[x for d in sorted(Path('/dev').glob('nvidia*')) if not d.is_dir() for x in ('--dev-bind', str(d), str(d))],
        '--tmpfs', '/run', '--bind', str(shared_tmp), '/tmp',
        '--bind', str(profile), str(home),
        '--ro-bind', str(data / 'input'), '/opt/retroverse-input',
        '--ro-bind', str(home / '.local/bin/ES-DE.AppImage'), '/opt/ES-DE.AppImage']
# ROM symlinks resolve to these existing drives. No writable mount of the
# owner's games, profile, saves, desktop sockets or account directories.
# ~/.local/lib/libretro: buildbot cores (RV-30), read-only like /usr.
# ~/.local/bin and ~/.local/opt: the owner's emulators (AppImages), read-only.
for source in [home / 'Games/roms', home / 'Games/bios', home / '.local/lib/libretro',
               home / '.local/bin', home / '.local/opt', home / 'Work/tools/lichii',
               Path('/run/media/shadowswords/Programs and OS/Emulators')]:
    if source.exists():
        args += ['--ro-bind', str(source.resolve()), str(source.resolve())]
        if source.is_symlink():
            args += ['--symlink', str(source.resolve()), str(source)]
# PS Vita (2026-12-24): ~/Games/vita-launch holds one .psvita per dump, and
# tools/rv-vita installs (decrypts) a game on first play. Firmware is shared
# read-only and the installs shared read-write, so a game installed from
# Big Screen is installed for the owner too; saves (ux0/user) stay per profile.
vita_owner = home / '.local/share/Vita3K/Vita3K'
vita_mine = profile / '.local/share/Vita3K/Vita3K'
if (home / 'Games/vita-launch').is_dir() and (vita_owner / 'vs0').is_dir():
    args += ['--ro-bind', str(home / 'Games/vita-launch'), str(home / 'Games/vita-launch')]
    for sub, mode in [('os0', '--ro-bind'), ('vs0', '--ro-bind'), ('sa0', '--ro-bind'), ('pd0', '--ro-bind'),
                      ('ux0/app', '--bind'), ('ux0/patch', '--bind'), ('ux0/addcont', '--bind'), ('ux0/license', '--bind')]:
        (vita_owner / sub).mkdir(parents=True, exist_ok=True)
        (vita_mine / sub).mkdir(parents=True, exist_ok=True)
        args += [mode, str(vita_owner / sub), str(home / '.local/share/Vita3K/Vita3K' / sub)]
for name in ['downloaded_media', 'themes']:
    source = home / 'ES-DE' / name
    if source.exists():
        args += ['--ro-bind', str(source), str(home / 'ES-DE' / name)]
env = {
    'HOME': str(home), 'USER': home.name, 'PATH': f'{home}/.local/bin:/usr/bin:/bin',
    'LANG': 'en_US.UTF-8', 'DISPLAY': ':20', 'SDL_VIDEODRIVER': 'x11',
    'QT_QPA_PLATFORM': 'xcb', 'APPIMAGE_EXTRACT_AND_RUN': '1',
    # The X display offers no GLX vendor hint, so glvnd picked Mesa
    # (llvmpipe, CPU). Name NVIDIA's GLX explicitly; Vulkan finds the GPU
    # through the device nodes bound above.
    '__GLX_VENDOR_LIBRARY_NAME': 'nvidia',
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
# `session.py --run CMD...`: the same sandbox around one command (owner
# checks of an emulator), instead of ES-DE.
if sys.argv[1:2] == ['--run']:
    args += ['--chdir', str(home), '--', *sys.argv[2:]]
    os.execv(args[0], args)
args += ['--chdir', str(home), '--', '/opt/ES-DE.AppImage',
         '--no-update-check', '--no-splash', '--force-kiosk']
# Give the launcher's window focus before the first viewer connects; a
# click inside the remote video should not be required to wake its input.
subprocess.Popen([sys.executable, __file__, '--focus'],
                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
os.execv(args[0], args)
