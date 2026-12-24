# First person kit

Phone-weight files for `js/fpv.js`. Sources in `assets/models/` are not touched.

Each model is one JSON file (geometry in base64) plus images in `tex/`. The public artifact host does not serve `.glb` files to visitors, so there are none here.

| File | What | Made from |
|---|---|---|
| `rifle.json` | M4 with separate magazine, bolt carrier and charging handle | `assets/models/m4a1_pbr_modular_v3.glb` via `build/rifle.mjs` (parts dropped, meshes simplified, 512 px textures) |
| `cco.json`, `acog.json`, `bags.json` | Red dot, 4x, sandbags | `assets/models/v4_hardware/` via `build/rifle.mjs` |
| `hands.json` | Gloved hands in five poses, sleeves, a knee | Original, sculpted in code: `build/hands.py`, then `build/hands.mjs` |
| `yard.json` | Range day: truck, ear muffs, glasses, chest, barriers, sandbags, dirt heaps | `assets/models/az_parking_lot_and_range_pbr_v3.glb` via `build/yard.py` (14 meshes, images at 128 to 768 px) |
| `people.json` | Range day: the range NCO, the ammo hand, a prone shooter (far figures, one shared 512 px picture) | Original, made by Gemini for this game; joined by `build/people.py` |
| `plants.json` | Range day: creosote, brittlebush, young saguaro, tumbleweed (two 512 px pictures) | Original, made by Gemini for this game; joined by `build/plants.py` |

Rifle licensing follows `assets/models/M4A1-PBR-PROVENANCE.md` (purchased, royalty free, no AI training): use it inside the game, do not offer it as a download.

Rebuild: in a scratch folder run `npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp`, copy the two `.mjs` files there, then
`node rifle.mjs <repo>/assets/models glb`, `python3 hands.py raw.glb`, `node hands.mjs raw.glb glb/hands.glb`, `python3 pack.py <repo>/tools/holdtrace/fp glb/*.glb` (numpy).

Hand poses are placed in rifle space: meters, +z muzzle, +y up, +x the shooter's left, origin at the bolt face.
