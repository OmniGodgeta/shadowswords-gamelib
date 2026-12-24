#!/usr/bin/env python3
"""Prepare a private ES-DE prototype using software already on this PC.

No downloads, owner-profile edits, public exposure or service restart.
Run once, then configure the tailnet-only :8736 proxy separately.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from xml.etree import ElementTree as ET

home = Path.home()
here = Path(__file__).resolve().parent
data = home / '.local/share/ssw-arcade/bigscreen'
profile = data / 'home'
esde = profile / 'ES-DE'
for directory in [data / 'input', esde / 'settings', esde / 'custom_systems',
                  esde / 'controllers',
                  profile / '.config/retroarch', profile / '.cache',
                  profile / '.local/share', profile / 'Games']:
    directory.mkdir(parents=True, exist_ok=True)
shared_tmp = data / 'tmp'
shared_tmp.mkdir(exist_ok=True)
shared_tmp.chmod(0o1777)
mapping = '030081b85e0400008e02000014010000,X360 Controller,a:b0,b:b1,x:b2,y:b3,back:b6,start:b7,guide:b8,leftshoulder:b4,rightshoulder:b5,leftstick:b9,rightstick:b10,dpup:h0.1,dpdown:h0.4,dpleft:h0.8,dpright:h0.2,leftx:a0,lefty:a1,rightx:a3,righty:a4,lefttrigger:a2,righttrigger:a5,platform:Linux,'
(esde / 'controllers/es_controller_mappings.cfg').write_text(mapping + '\n')

# Restrict the shelf to installed RetroArch cores that have booted a game.
# More consoles must pass a real launch/return test before being enabled here.
systems = {
    'snes': ('Super Nintendo', 'snes9x', '.sfc .smc .zip .7z'),
    'nes': ('Nintendo Entertainment System', 'nestopia', '.nes .zip .7z'),
    'gb': ('Game Boy', 'gambatte', '.gb .zip .7z'),
    'gbc': ('Game Boy Color', 'gambatte', '.gbc .zip .7z'),
    'gba': ('Game Boy Advance', 'mgba', '.gba .zip .7z'),
    'megadrive': ('Mega Drive', 'genesis_plus_gx', '.md .gen .bin .zip .7z'),
    'mastersystem': ('Master System', 'genesis_plus_gx', '.sms .zip .7z'),
    'gamegear': ('Game Gear', 'genesis_plus_gx', '.gg .zip .7z'),
    # Added 2026-12-16 after a headless boot of one game each (RetroArch
    # under Xvfb, BIOS from ~/Games/bios). Left out: cps1/cps2 (clone sets
    # whose parent romsets are missing; FBNeo and MAME both refuse them),
    # megadrivejp (mostly MD+ arranged-soundtrack packs), tg-cd (same games
    # as pcecd), genesis (same folder as megadrive).
    'n64': ('Nintendo 64', 'mupen64plus_next', '.z64 .n64 .v64 .zip .7z'),
    'psx': ('PlayStation', 'mednafen_psx_hw', '.cue .chd .pbp .m3u'),
    'psp': ('PlayStation Portable', 'ppsspp', '.iso .cso .pbp .chd'),
    'nds': ('Nintendo DS', 'melonds', '.nds .zip .7z'),
    'pcengine': ('PC Engine', 'mednafen_pce_fast', '.pce .zip .7z'),
    'pcecd': ('PC Engine CD', 'mednafen_pce_fast', '.cue .chd .ccd'),
    'supergrafx': ('SuperGrafx', 'mednafen_supergrafx', '.sgx .pce .zip .7z'),
    'sega32x': ('Sega 32X', 'picodrive', '.32x .zip .7z'),
    'segacd': ('Sega CD', 'genesis_plus_gx', '.cue .chd .iso'),
    'fds': ('Famicom Disk System', 'mesen', '.fds .zip .7z'),
    'sg-1000': ('SG-1000', 'genesis_plus_gx', '.sg .zip .7z'),
    'neogeo': ('Neo Geo', 'fbneo', '.zip .7z'),
    # RV-30 wave 1 (2026-12-23): headless boots of 14 disks (Batman Caped
    # Crusader, 007 Living Daylights, Super Trolley, Spike in Transylvania,
    # Orthogus...). Disk games take up to ~2 min to load; key prompts use
    # Select+Up/Down (Y/N, 1/2), Select+Start for the on-screen keyboard.
    'amstradcpc': ('Amstrad CPC', 'cap32', '.dsk .cdt .sna .m3u .zip'),
    # Rest of RV-30 wave 1 (2026-12-23), each after a headless boot of one
    # game. atari800/bluemsx/px68k/applewin are buildbot cores in
    # ~/.local/lib/libretro (not packaged for Arch; SOURCES.txt there).
    'gx4000': ('Amstrad GX4000', 'cap32', '.cpr'),
    'atari800': ('Atari 800', 'atari800', '.atr .atx .bin .car .cas .com .xex .xfd .zip'),
    'x68000': ('Sharp X68000', 'px68k', '.dim .hdf .hdm .xdf .2hd .d88 .88d .dup .m3u .zip'),
    'apple2': ('Apple II', 'applewin', '.do .dsk .nib .po .woz .zip'),
    'msx': ('MSX', 'bluemsx', '.rom .mx1 .mx2 .dsk .cas .zip'),
    'msx1': ('MSX (No-Intro)', 'bluemsx', '.rom .mx1 .dsk .cas .zip'),
    'msx2': ('MSX2', 'bluemsx', '.rom .mx2 .dsk .cas .zip'),
}
core_dirs = [Path('/usr/lib/libretro'), home / '.local/lib/libretro']
def core_path(core):
    return next((d / f'{core}_libretro.so' for d in core_dirs if (d / f'{core}_libretro.so').exists()), None)
root = ET.Element('systemList')
shelf = [(system, title, extensions,
          f'/usr/bin/retroarch --fullscreen --config {home}/.config/retroarch/retroarch.cfg -L {core_path(core)} %ROM%')
         for system, (title, core, extensions) in systems.items() if core_path(core)]
for system, title, extensions, command in shelf:
    node = ET.SubElement(root, 'system')
    for tag, value in {
        'name': system, 'fullname': title,
        # ES-DE matches extensions case-sensitively (PSP .ISO were skipped).
        'path': str(home / 'Games/roms' / system),
        'extension': ' '.join(e for x in extensions.split() for e in (x, x.upper())),
        'command': command,
        'platform': system, 'theme': system,
    }.items():
        ET.SubElement(node, tag).text = value
    source = home / 'ES-DE/gamelists' / system
    if source.exists() and not (esde / 'gamelists' / system).exists():
        shutil.copytree(source, esde / 'gamelists' / system)
ET.indent(root)
ET.ElementTree(root).write(esde / 'custom_systems/es_systems.xml', encoding='utf-8', xml_declaration=True)
# --force-kiosk + custom_systems only supplements defaults. Point unapproved
# default systems at an empty ROM root, use explicit absolute approved paths.
(profile / 'empty-roms').mkdir(exist_ok=True)
settings = home / 'ES-DE/settings/es_settings.xml'
text = settings.read_text()
import re
text = re.sub(r'(<string name="ROMDirectory" value=")[^"]*', r'\g<1>' + str(home / 'empty-roms'), text)
text = re.sub(r'(<string name="ThemeFontSize" value=")[^"]*', r'\g<1>large', text)
if not (esde / 'settings/es_settings.xml').exists():
    (esde / 'settings/es_settings.xml').write_text(text)
cfg = profile / '.config/retroarch/retroarch.cfg'
if not cfg.exists():
    cfg.write_text(f'''video_fullscreen = "true"
video_driver = "gl"
audio_driver = "pulse"
input_driver = "x"
input_joypad_driver = "sdl2"
system_directory = "{home}/Games/bios"
savefile_directory = "{home}/.local/share/retroarch/saves"
savestate_directory = "{home}/.local/share/retroarch/states"
input_exit_emulator = "escape"
config_save_on_exit = "false"
''')
# RetroArch said "X360 Controller (1118/654) not configured, using
# fallback"; the packaged sdl2 profiles include that pad.
lines = cfg.read_text()
if 'joypad_autoconfig_dir' not in lines:
    cfg.write_text(lines + 'joypad_autoconfig_dir = "/usr/share/libretro/autoconfig"\n')
# RV-05: RetroVerse Exit ends the bwrap session, which can kill RetroArch
# before it writes battery saves on close. Flush changed SRAM every 10 s.
lines = cfg.read_text()
if 'autosave_interval' not in lines:
    cfg.write_text(lines + 'autosave_interval = "10"\n')
# RV-21 Quick resume: RetroArch writes <game>.state.auto when a game closes
# (Return to ES-DE sends SIGINT, RetroVerse Exit SIGTERM; both quit cleanly)
# and loads it at the next start. Start fresh = Restart in RetroArch's menu.
lines = cfg.read_text()
for key, val in [('savestate_auto_save', 'true'), ('savestate_auto_load', 'true'), ('savestate_thumbnail_enable', 'true')]:
    if f'{key} =' not in lines:
        lines += f'{key} = "{val}"\n'
cfg.write_text(lines)
for name in ['saves', 'states']:
    (profile / '.local/share/retroarch' / name).mkdir(parents=True, exist_ok=True)
# RV-30: GX4000 cartridges only boot on cap32's Plus model, which needs
# 24-bit colour. A folder option file applies it to that ROM folder only.
opt = profile / '.config/retroarch/config/cap32/gx4000.opt'
opt.parent.mkdir(parents=True, exist_ok=True)
opt.write_text('cap32_model = "6128+ (experimental)"\ncap32_gfx_colors = "24bit"\n')
# 2026-12-24: Big Screen runs the owner's own ES-DE (session.py mirrors it).
# Emulators the owner never configured on the desktop, or configured for
# other pads, get the console streams' settings instead: mapped to the
# stream's four virtual pads, full screen, no first-run prompts.
def seed_from_stream(container, src, rel, tweak=None):
    dst = profile / rel
    if dst.exists():
        return
    with tempfile.TemporaryDirectory() as tmp:
        if subprocess.run(['docker', 'cp', f'{container}:{src}/.', tmp], stdout=subprocess.DEVNULL).returncode:
            return
        shutil.copytree(tmp, dst, ignore=shutil.ignore_patterns('*.bak*', '*.keyboard-default'))
    for f in dst.rglob('*.ini'):
        f.write_text(f.read_text(errors='replace').replace('/home/ubuntu', str(home)))
    if tweak:
        tweak(dst)
def dolphin_tweak(d):
    import configparser
    p = d / 'Dolphin.ini'
    c = configparser.ConfigParser(strict=False, interpolation=None); c.optionxform = str; c.read(p)
    for sec, k, v in [('Display', 'Fullscreen', 'True'), ('Display', 'RenderToMain', 'False'),
                      ('Interface', 'ConfirmStop', 'False'), ('Interface', 'PauseOnFocusLost', 'False'),
                      ('Analytics', 'PermissionAsked', 'True'), ('Analytics', 'Enabled', 'False')]:
        if not c.has_section(sec): c.add_section(sec)
        c.set(sec, k, v)
    with open(p, 'w') as f: c.write(f)
def lichii_tweak(d):
    p = d / 'qt-config.ini'
    p.write_text(p.read_text().replace('use_speed_limit\\default=false', 'use_speed_limit\\default=true')
                 .replace('use_speed_limit=false', 'use_speed_limit=true'))
seed_from_stream('selkies-dolphin', '/home/ubuntu/.config/dolphin-emu', '.config/dolphin-emu', dolphin_tweak)
seed_from_stream('selkies-citron', '/home/ubuntu/.config/lichii', '.config/lichii', lichii_tweak)
for name in ['selkies_input_interposer.so', 'libudev.so.1.0.0-fake']:
    subprocess.run(['docker', 'cp', f'selkies-flycast:/usr/lib/x86_64-linux-gnu/{name}', str(data / 'input' / name)], check=True, stdout=subprocess.DEVNULL)
shutil.copy2(here / 'session.py', data / 'session.py')
shutil.copy2(here / 'return.py', data / 'return.py')
inspect = subprocess.run(['docker', 'inspect', 'selkies-esde'], capture_output=True)
if inspect.returncode:
    auth = json.loads((home / '.local/share/ssw-arcade/stream-auth.json').read_text())
    # Env file keeps credentials out of argv and terminal output.
    with tempfile.NamedTemporaryFile(mode='w', prefix='retroverse-env-') as secret:
        secret.write(f'SELKIES_BASIC_AUTH_USER={auth["user"]}\nSELKIES_BASIC_AUTH_PASSWORD={auth["pass"]}\n')
        secret.flush()
        subprocess.run(['docker', 'run', '-d', '--name', 'selkies-esde',
            '--restart', 'no', '--shm-size', '1g', '--gpus', 'all',
            '--runtime', 'nvidia', '-p', '127.0.0.1:8102:8080',
            '--env-file', secret.name, '-e', 'SELKIES_ENABLE_HTTPS=true',
            '-e', 'SELKIES_COMMAND_ENABLED=false',
            '-e', 'SELKIES_MANUAL_RESOLUTION=true', '-e', 'SELKIES_MANUAL_WIDTH=1280',
            '-e', 'SELKIES_MANUAL_HEIGHT=720', '-e', 'SELKIES_ENABLE_RESIZE=false',
            '-v', f'{shared_tmp}:/tmp',
            'ghcr.io/selkies-project/selkies/desktop:main-ubuntu26.04'], check=True, stdout=subprocess.DEVNULL)
# Use the same client installer as all console streams.
subprocess.run(['python3', str(here.parent / 'stream-client/install.py'), 'selkies-esde'], check=True)
print('Prepared isolated profile and selkies-esde on localhost:8102.')
