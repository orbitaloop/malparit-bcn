#!/bin/sh
# full rebuild or some ids: pipeline/landmarks_build.sh [id ...]
cd "$(dirname "$0")/.." && export PYTHONPATH=pipeline && .venv/bin/python pipeline/landmarks.py "$@" && node pipeline/landmarks_pack.mjs "$@" 2>&1 | grep -v prune
