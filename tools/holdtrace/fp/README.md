# First person kit

Phone-weight files for `js/fpv.js`. Sources in `assets/models/` are not touched.

| File | What | Made from |
|---|---|---|
| `rifle.glb` | M4 with separate magazine, bolt carrier and charging handle | `assets/models/m4a1_pbr_modular_v3.glb` via `build/rifle.mjs` (parts dropped, meshes simplified, 512 px textures) |
| `cco.glb`, `acog.glb`, `bags.glb` | Red dot, 4x, sandbags | `assets/models/v4_hardware/` via `build/rifle.mjs` |
| `hands.glb` | Gloved hands in five poses, sleeves, a knee | Original, sculpted in code: `build/hands.py`, then `build/hands.mjs` |

Rifle licensing follows `assets/models/M4A1-PBR-PROVENANCE.md` (purchased, royalty free, no AI training): use it inside the game, do not offer it as a download.

Rebuild: in a scratch folder run `npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp`, copy the two `.mjs` files there, then
`node rifle.mjs <repo>/assets/models <repo>/tools/holdtrace/fp`, `python3 hands.py raw.glb`, `node hands.mjs raw.glb <repo>/tools/holdtrace/fp/hands.glb`.

Hand poses are placed in rifle space: meters, +z muzzle, +y up, +x the shooter's left, origin at the bolt face.
