#!/usr/bin/env python3
"""Seed the missing streamed player-one profile; preserve existing mappings."""
from pathlib import Path
import subprocess

container = 'selkies-rpcs3'
probe = subprocess.run(['docker', 'exec', container, 'pgrep', '-f',
                        '/opt/AppDir/AppRun.wrapped'], capture_output=True)
if probe.returncode != 1:
    raise SystemExit('RPCS3 must be stopped before installing its pad profile.')

script = '''
from pathlib import Path
import sys
p = Path('/home/ubuntu/.config/rpcs3/input_configs/global/Default.yml')
p.parent.mkdir(parents=True, exist_ok=True)
try:
    with p.open('x') as f:
        f.write(sys.stdin.read())
except FileExistsError:
    print('Existing pad profile preserved; review it manually if input fails.')
else:
    print('Installed SDL player-one profile.')
'''
subprocess.run(['docker', 'exec', '-i', '-u', 'ubuntu', container,
                'python3', '-c', script],
               input=Path(__file__).with_name('Default.yml').read_text(),
               text=True, check=True)
