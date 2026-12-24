#!/bin/bash
# Bundle tools/holdtrace for the Holdtrace artifact: engine copied in, paths rewritten.
# Usage: tools/holdtrace/qa/build_artifact.sh [OUT_DIR]   (default /tmp/holdtrace_artifact)
# Prints the out dir. Publish index.html, *.css, js/*, engine/*.js, fp/*.json, fp/tex/*.webp, vendor/*.js and art/* (plus any changed audio or img) from it.
set -e
R="$(cd "$(dirname "$0")/../../.." && pwd)"; O="${1:-/tmp/holdtrace_artifact}"
rm -rf "$O"; mkdir -p "$O/js" "$O/engine" "$O/audio" "$O/img"; cp "$R"/assets/img/holdtrace/*.jpg "$O/img/"
# The artifact has no service worker: drop the manifest and hide the install panel there.
sed -e '/rel="manifest"/d' -e 's#<div id="installPanel"></div>#<div id="installPanel" style="display:none"></div>#' "$R/tools/holdtrace/index.html" > "$O/index.html"
mkdir -p "$O/fp/tex" "$O/vendor"; cp "$R"/tools/holdtrace/fp/*.json "$O/fp/"; cp "$R"/tools/holdtrace/fp/tex/*.webp "$O/fp/tex/"; cp "$R"/vendor/three.module.js "$O/vendor/"   # no .glb and no GLTFLoader: the host will not show them to the public
mkdir -p "$O/studio"; for a in sight_red_dot sight_4x sight_irons metal_knurled_aluminum brass_sooty brass_dull switch_sear_v3 paper_holes weather_dial_v2 metal_dark_painted ride_sky ride_dust ride_rain ride_bucket; do cp "$R/tools/holdtrace/studio/$a.webp" "$O/studio/"; done   # only the studio art the page uses
mkdir -p "$O/art"; cp "$R"/tools/holdtrace/*.css "$O/"; cp "$R/tools/holdtrace/js/kit.css" "$O/js/"; cp "$R"/tools/holdtrace/art/*.jpg "$R"/tools/holdtrace/art/*.ttf "$R"/tools/holdtrace/art/*.png "$R"/tools/holdtrace/art/OFL.txt "$O/art/"
for f in "$R"/tools/holdtrace/js/*.js; do sed -e "s#'../../../js/engine/index.js'#'../engine/index.js'#" -e "s#'../../assets/audio/foley/'#'./audio/'#" -e "s#'../../assets/img/holdtrace/'#'./img/'#" -e "s#'../../../vendor/#'../vendor/#g" "$f" > "$O/js/$(basename "$f")"; done
cp "$R"/js/engine/*.js "$O/engine/"
for a in ar15_556_shot_1.wav ar15_556_shot_2.wav brass_eject_clink.mp3 mag_seat_click.mp3 bolt_lug_lockup.mp3 sear_hammer_snap.mp3 ar15_mag_insert.mp3 ar15_mag_detach.mp3 ar15_bolt_drop.mp3 ar15_full_rack.mp3 ar15_bolt_pull_back.mp3 ar15_dry_fire.mp3 ar15_safety.mp3 ar15_trigger_reset.mp3 ar15_556_shot_far.mp3 ar15_556_shot_side.mp3; do cp "$R/assets/audio/foley/$a" "$O/audio/"; done
if grep -l "\.\./\.\./" "$O"/js/*.js; then echo "BAD PATH"; exit 1; fi
echo "$O"
