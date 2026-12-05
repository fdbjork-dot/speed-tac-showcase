# Original Speed-Tac Arizona Range Environment Kit

Authored December 5, 2026 for the Speed-Tac Outdoor Arizona Range (`DesertRange_Environment` in `js/world.js`). Created 100% procedurally from scratch using Blender 5.3.0 (`build_arizona_range_kit.py`); no third-party mesh, image, rig, animation, or external texture is embedded. Released under CC0-1.0 / project license for unrestricted Speed-Tac distribution.

## Binary & Runtime Summary

- **Runtime file:** `arizona_range_environment_kit.glb`
- **Authoring script:** `build_arizona_range_kit.py`
- **Scale & Axis Contract:** `1.0 unit = 1.0 meter`, exported Y-up (`export_yup=True`), matching `DesertRange_Environment` (`js/world.js`, `y = 0.000m` ground plane, preserving `LANE_VISUALS` sightlines).
- **Byte size:** `80,700` bytes (`78.81 KiB`, within the `95 KB` / `97,280`-byte budget)
- **SHA-256:** `640bbc0eafa0451cb1ca006b4141d02a3db16f4392b68648a8a0087af1bc2e0b`
- **Generator:** `Khronos glTF Blender I/O v5.3.43` (glTF 2.0 binary, Y-up)
- **Required extensions:** None (`extensionsRequired` omitted; zero Draco, meshopt, or WebAssembly decoder dependencies; zero external textures or image URIs)
- **Total geometry:** `16` single-material `MeshStandardMaterial` child meshes across `5` root `Group`/`Empty` nodes at `(0, 0, 0)`, `1,558` triangles total

## Node & Mesh Hierarchy

Every root node sits at `(0, 0, 0)` (Y-up in glTF, base grounded at `y = 0.000m`) and contains single-material child meshes (`len(mesh.materials) == 1` / `Array.isArray(material) === false`) for direct Three.js instancing and cloning:

1. **`range_shade_pavilion`** - `336` triangles total (`6.420m x 3.728m x 4.259m` Y-up, peaceful desert firing-line shade structure with weathered corten posts, Douglas-fir timber rafters, corrugated desert steel sloped roof, and warm linear soffit lighting)
   - `range_pavilion_corten_posts`: `144` tris, material `range_corten_steel` (`#7d4b34`, roughness `0.60`, metallic `0.36`)
   - `range_pavilion_timber_rafters`: `84` tris, material `range_douglas_fir` (`#9c6638`, roughness `0.76`, metallic `0.02`)
   - `range_pavilion_steel_roof`: `96` tris, material `range_galv_roof_steel` (`#68747e`, roughness `0.44`, metallic `0.58`)
   - `range_pavilion_soffit_light`: `12` tris, material `range_soffit_warm_glow` (`#ffe4a6`, emissive `#ffca6b` strength `1.5`, roughness `0.24`, metallic `0.08`)
2. **`range_zero_bench`** - `448` triangles total (`1.560m x 0.995m x 1.445m` Y-up, heavy cast-concrete and oiled walnut precision shooting bench with integrated V-saddle sandbag rest, rear ear bag, and machined brass tray)
   - `range_zero_bench_concrete`: `124` tris, material `range_cast_concrete` (`#a49c90`, roughness `0.90`, metallic `0.02`)
   - `range_zero_bench_walnut_top`: `88` tris, material `range_oiled_walnut` (`#6e472b`, roughness `0.62`, metallic `0.04`)
   - `range_zero_bench_sandbag`: `112` tris, material `range_burlap_sandbag` (`#786f54`, roughness `0.88`, metallic `0.00`)
   - `range_zero_bench_brass_tray`: `124` tris, material `range_machined_brass` (`#c79a3b`, roughness `0.30`, metallic `0.80`)
3. **`range_wind_flag`** - `168` triangles total (`1.802m x 4.700m x 0.520m` Y-up, concrete-collared galvanized range mast with pulley arm/cleat and hoisted desert orange pennant)
   - `range_wind_flag_base`: `28` tris, material `range_cast_concrete` (`#a49c90`, roughness `0.90`, metallic `0.02`)
   - `range_wind_flag_pole`: `88` tris, material `range_galv_mast` (`#9aa5b1`, roughness `0.40`, metallic `0.74`)
   - `range_wind_flag_pennant`: `52` tris, material `range_wind_pennant_orange` (`#d94e1f`, roughness `0.80`, metallic `0.02`); hoisted node translation `[0.042, 4.240, 0.000]` Y-up with local mesh origin at `x = 0.0` (hoist edge extending to `+1.50m`) so `js/world.js` can animate wind flutter cleanly via `rotation.y`.
4. **`range_spotting_scope`** - `364` triangles total (`0.672m x 1.492m x 0.666m` Y-up, splayed 3-leg carbon tripod grounded at `y = 0`, olive-drab angled-eyepiece spotting scope, and optical glass)
   - `range_spotting_scope_tripod`: `180` tris, material `range_satin_carbon` (`#1f252c`, roughness `0.34`, metallic `0.40`)
   - `range_spotting_scope_body`: `120` tris, material `range_olive_drab` (`#4c593a`, roughness `0.46`, metallic `0.28`)
   - `range_spotting_scope_glass`: `64` tris, material `range_optic_lens` (`#182c38`, roughness `0.12`, metallic `0.42`)
5. **`range_sonoran_boulder_cluster`** - `242` triangles total (`3.637m x 1.780m x 2.080m` Y-up, natural berm-framing faceted red-ochre Arizona granite boulders with low desert saguaro/prickly-pear accent sized below `1.8m` height so `LANE_VISUALS` sightlines stay unobstructed)
   - `range_boulder_granite`: `100` tris, material `range_arizona_granite` (`#9f5c40`, roughness `0.90`, metallic `0.02`)
   - `range_boulder_cactus`: `142` tris, material `range_sonoran_cactus` (`#4e6e42`, roughness `0.80`, metallic `0.00`)

## Verification

- Built and verified directly in Blender 5.3.0 with programmatic GLB binary header/JSON contract assertions (`export_yup=True`, `<= 95 KB`, `extensionsRequired` absent, zero images/textures, `len(primitives) == 1` per mesh, `ground_y == 0.0`, and `range_wind_flag_pennant` hoist pivot translation `[0.042, 4.240, 0.000]`).
- Visual Arizona golden-hour showcase proof (`proof_arizona_range_kit.png`) rendered and inspected in Blender EEVEE (`AgX` / `None`).
- Reproducible via `/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python /Users/fernandezbjork/.gemini/antigravity/brain/b6696fca-e7eb-4768-b8e4-7496735bae42/scratch/arizona-range-kit/build_arizona_range_kit.py`.
