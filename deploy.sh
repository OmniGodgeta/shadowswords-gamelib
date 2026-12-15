#!/bin/bash
# RETIRED 2026-12-15. The public GitHub Pages mirror was taken down at the
# owner's request: RetroVerse is tailnet-only. The self-hosted site needs no
# deploy step (arcade-server serves docs/ live; `python3 build.py` refreshes
# data). Do not re-create the gh-pages branch.
echo "deploy.sh is retired: RetroVerse is tailnet-only (no public mirror)." >&2
echo "Self-hosted deploy = edit docs/ (+ 'python3 build.py' for data)." >&2
exit 1
