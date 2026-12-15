#!/usr/bin/env python3
"""Install the shared client into existing Selkies containers, without restart."""
import argparse
from pathlib import Path
import subprocess

CONTAINERS = ['selkies-ps2', 'selkies-dolphin', 'selkies-xemu', 'selkies-cemu',
    'selkies-panda3ds', 'selkies-citron', 'selkies-flycast', 'selkies-xenia',
    'selkies-rpcs3', 'selkies-esde']
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('containers', nargs='*', choices=CONTAINERS)
args = parser.parse_args()
here = Path(__file__).resolve().parent
patch = r'''
from pathlib import Path
import hashlib
import re
roots = [*Path('/usr/local/lib').glob('python*/dist-packages/selkies/selkies_web'),
         *Path('/usr/local/lib').glob('python*/site-packages/selkies/selkies_web'),
         *Path('/tmp').glob('selkies_web*')]
roots = [p for p in roots if (p / 'index.html').exists()]
if not roots: raise SystemExit('No Selkies web roots found')
controls = Path('/tmp/retroverse-stream-controls.mjs').read_bytes()
version = hashlib.sha256(controls).hexdigest()[:12]
overlay = Path('/tmp/retroverse-overlay.js').read_text().replace('__RV_CONTROLS_VERSION__', version)
script = '<script src="./retroverse-overlay.js?v=' + hashlib.sha256(overlay.encode()).hexdigest()[:12] + '"></script>'
for root in roots:
    index = root / 'index.html'
    html = index.read_text()
    backup = root / '.retroverse-original.html'
    if not backup.exists(): backup.write_text(html)
    (root / 'retroverse-overlay.js').write_text(overlay)
    (root / 'stream-controls.mjs').write_bytes(controls)
    if 'retroverse-overlay.js' in html:
        html = re.sub(r'<script src="./retroverse-overlay.js[^\"]*"></script>', script, html)
    else:
        html = html.replace('</body>', script + '</body>')
    index.write_text(html)
print('Installed shared client in', len(roots), 'web roots')
'''
for container in args.containers or CONTAINERS:
    subprocess.run(['docker', 'cp', str(here / 'overlay.js'), f'{container}:/tmp/retroverse-overlay.js'], check=True, stdout=subprocess.DEVNULL)
    subprocess.run(['docker', 'cp', str(here / 'stream-controls.mjs'), f'{container}:/tmp/retroverse-stream-controls.mjs'], check=True, stdout=subprocess.DEVNULL)
    result = subprocess.run(['docker', 'exec', '-u', '0', container, 'python3', '-c', patch], check=True, capture_output=True, text=True)
    print(container + ': ' + result.stdout.strip())
