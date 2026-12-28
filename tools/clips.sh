#!/bin/sh
# Records the clips in clips/, or only the ones named: sh tools/clips.sh fast_portal. SIZE and FPS change the format, JOBS records several at the same time, for example:
#   SIZE="--width 3840 --height 2160" FPS=60 sh tools/clips.sh
cd "$(dirname "$0")/.."
export SIZE="${SIZE:---width 1280 --height 720}" FPS
list='
swinging_portal swing clips/swinging_portal.mp4 --seconds 11
sliding_portal side clips/sliding_portal.mp4 --seconds 3.6
tumbling_portal tumble clips/tumbling_portal.mp4 --seconds 6
fast_portal launch clips/fast_portal.mp4 --seconds 6.6
stopped_halfway stop clips/stopped_halfway.mp4 --seconds 4.4
flat_and_half_sphere shape clips/flat_and_half_sphere.mp4 --seconds 8.8
falling_portal plop clips/falling_portal.mp4 --seconds 4.4
endless_fall fall clips/endless_fall.mp4 --seconds 8
endless_fall_as_in_the_games fall clips/endless_fall_as_in_the_games.mp4 --seconds 6 --run __z.W.calm=false
gravity_through_a_portal leak clips/gravity_through_a_portal.mp4 --seconds 6
portal_through_itself self clips/portal_through_itself.mp4 --seconds 6 --arrows 0 --run __z.W.mouths[1].goal.c=[-.05,0,.05];__z.W.move(1,{dir:[0,0,1],amp:.72,slide:1.6})
endless_well well clips/endless_well.mp4 --seconds 5
dominoes dominoes clips/dominoes.mp4 --seconds 6 --arrows 0
spinning_portal twist clips/spinning_portal.mp4 --seconds 6
space_station station clips/space_station.mp4 --seconds 8
plane_fast_portal fast clips/plane_fast_portal.mp4 --seconds 6.6 --plane
plane_slow_portal slow clips/plane_slow_portal.mp4 --seconds 8.25 --plane
plane_cut_in_two cut clips/plane_cut_in_two.mp4 --seconds 6.6 --plane
plane_endless_fall endless clips/plane_endless_fall.mp4 --seconds 8 --plane
'
[ $# = 0 ] || list=$(for n; do echo "$list" | grep "^$n "; done)
echo "$list" | grep . | xargs -P "${JOBS:-1}" -I{} sh -c 'set -f; set -- $1 $SIZE; f=$1; shift; python3 tools/record.py "$@" --fps "${FPS:-30}" >/dev/null && echo "clips/$f.mp4"' _ {}
