#!/bin/zsh
# Rebuild the traffic: build_cars.sh [type ...]   (given types are modelled again, two at a time, then everything is packed)
cd "$(dirname "$0")"; P=../../.venv/bin/python; T=(${@:-$($P -c "from cartypes import T; print(*T)")}); [ $# -eq 0 ] && T=(${=T}); printf '%s\n' $T | xargs -P 2 -n 1 $P cars.py && ./pack_cars.sh
