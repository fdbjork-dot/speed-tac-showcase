#!/bin/bash
# Bundle tools/holdtrace for the Holdtrace artifact: engine copied in, paths rewritten.
# Usage: tools/holdtrace/qa/build_artifact.sh [OUT_DIR]   (default /tmp/holdtrace_artifact)
# Prints the out dir. Publish index.html, js/*.js and engine/*.js (plus any changed audio or img) from it.
set -e
R="$(cd "$(dirname "$0")/../../.." && pwd)"; O="${1:-/tmp/holdtrace_artifact}"
rm -rf "$O"; mkdir -p "$O/js" "$O/engine" "$O/audio" "$O/img"; cp "$R"/assets/img/holdtrace/*.jpg "$O/img/"
cp "$R/tools/holdtrace/index.html" "$O/"
for f in "$R"/tools/holdtrace/js/*.js; do sed -e "s#'../../../js/engine/index.js'#'../engine/index.js'#" -e "s#'../../assets/audio/foley/'#'./audio/'#" -e "s#'../../assets/img/holdtrace/'#'./img/'#" "$f" > "$O/js/$(basename "$f")"; done
cp "$R"/js/engine/*.js "$O/engine/"
for a in ar15_556_shot_1.wav ar15_556_shot_2.wav brass_eject_clink.mp3 mag_seat_click.mp3 bolt_lug_lockup.mp3 sear_hammer_snap.mp3 ar15_mag_insert.mp3 ar15_mag_detach.mp3 ar15_bolt_drop.mp3 ar15_full_rack.mp3 ar15_bolt_pull_back.mp3 ar15_dry_fire.mp3 ar15_safety.mp3 ar15_trigger_reset.mp3 ar15_556_shot_far.mp3 ar15_556_shot_side.mp3; do cp "$R/assets/audio/foley/$a" "$O/audio/"; done
if grep -l "\.\./\.\./" "$O"/js/*.js; then echo "BAD PATH"; exit 1; fi
echo "$O"
