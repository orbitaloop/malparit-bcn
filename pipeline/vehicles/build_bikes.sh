#!/bin/zsh
# Rebuild the bikes: build_bikes.sh [kind ...]
cd "$(dirname "$0")" && ../../.venv/bin/python export_materials.py && ../../.venv/bin/python bikes.py $@ && node pack.mjs bikes bike_patinet bike_bici bike_ebike bike_fixie bike_cargo load_paella load_butane load_boxes load_flowers
