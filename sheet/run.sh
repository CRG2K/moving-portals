#!/bin/sh
# Computes src/sheet.json: the shapes, the motion of space, the gravity and the path of the cube.
set -e
cd "$(dirname "$0")"
python3 shapes.py
gcc -O3 -march=native -ffast-math relax.c -o /tmp/relax -lm
/tmp/relax 40 1 .1 .015 14000 6000 < /tmp/sheet_in.txt > /tmp/sheet_out.txt
python3 pack.py  # uses paths.js
