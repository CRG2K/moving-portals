#!/bin/sh
# Runs all tests, about 25 minutes on a machine with two cores. The last three need Python with Playwright and Chrome, and index.html
# built by src/build.py. Their lists of jumps and glitches are for reading. The last lines say which parts failed.
cd "$(dirname "$0")" || exit 1
failed=
run() {
  echo; echo "== $1"; shift
  "$@" || failed="$failed
  $*"
}
run "Fields, motion, impacts, symmetries, energy, scenes" node core.js
run "Field equations and conditions at the door" node equations.js
run "A free cube next to a spinning portal" node gyro.js
run "The 2D scenes with straight and with bulging openings" node plane_scenes.js
run "Every scene with random pulls and throws, saved and loaded" node toy.js
run "The sheet with the spinning portal" node smooth.js
run "Pictures of balls and cubes at a portal" python3 seen.py
run "Pictures of the sheet" python3 frames.py
run "The page used with scripted fingers" python3 watch.py ../index.html
echo
[ -z "$failed" ] && echo "All tests passed" || { echo "Failed:$failed"; exit 1; }
