#!/bin/zsh
# Pack all traffic models already built in raw/vehicles/build into public/assets/vehicles/cars.bin
cd "$(dirname "$0")" && ../../.venv/bin/python export_materials.py && nice -n 5 ../../.venv/bin/python far.py && node pack.mjs cars $(../../.venv/bin/python -c "from cartypes import T; print(' '.join('car_' + k for k in T))")
