#!/bin/sh
# Computes src/turning.json: the sheet of the spinning portal. Run ../sheet/run.sh first. Takes about three minutes.
set -e
cd "$(dirname "$0")"
python3 mesh.py
node film.js
python3 pack.py
