#!/usr/bin/env python3
"""Return to ES-DE by terminating only the game emulator in our session cgroup."""
import os
from pathlib import Path
import signal
import subprocess
import time

group = subprocess.check_output(['systemctl', '--user', 'show',
    'retroverse-bigscreen-session', '-p', 'ControlGroup', '--value'], text=True).strip()
if not group or not group.startswith('/user.slice/') or not group.endswith('/retroverse-bigscreen-session.service'):
    raise SystemExit('Big Screen is not running')
root = Path('/sys/fs/cgroup') / group.lstrip('/')
targets = []
for process_file in root.rglob('cgroup.procs'):
    for pid in process_file.read_text().split():
        try:
            # RetroArch, or standalone MAME for the BBC/Electron/Oric shelf (RV-30).
            if Path(f'/proc/{pid}/comm').read_text().strip() in ('retroarch', 'mame'):
                targets.append(int(pid))
                os.kill(int(pid), signal.SIGINT)
        except (FileNotFoundError, ProcessLookupError):
            pass
def running(pid):
    try:
        # An exited child can remain as a zombie until its parent reaps it.
        # It is no longer a running game and cannot receive another signal.
        return Path(f'/proc/{pid}/stat').read_text().rsplit(')', 1)[1].split()[0] != 'Z'
    except FileNotFoundError:
        return False

for _ in range(50):
    remaining = [pid for pid in targets if running(pid)]
    if not remaining:
        print(f'Returned from {len(targets)} game process(es)')
        break
    time.sleep(0.1)
else:
    raise SystemExit('The game has not exited. Try Exit to end the session.')
