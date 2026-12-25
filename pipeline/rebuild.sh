#!/bin/zsh
# Rebuild the whole city data from what is in raw/ (about 3 minutes).
cd "$(dirname "$0")"; P=../.venv/bin/python; for s in terrain parse_cadastre buildings ground street; do echo "== $s $(date +%T)"; $P $s.py || exit 1; done; echo "== done $(date +%T)"
