#!/usr/bin/env python3
"""Print catalog image coverage and unresolved entries as JSON."""
import argparse
import json
from pathlib import Path
from art_coverage import build_report

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--system', help='show unresolved entries for one system')
parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[1] / 'docs', help='site root (defaults to docs/)')
args = parser.parse_args()
report = build_report(args.root)
if args.system:
    report['systems'] = [row for row in report['systems'] if row['id'] == args.system]
    if not report['systems']:
        parser.error(f"unknown system: {args.system}")
    row = report['systems'][0]
    report['totals'] = {key: row[key] for key in ('games', 'local', 'remote', 'broken', 'missing')}
print(json.dumps(report, ensure_ascii=False, indent=2))
