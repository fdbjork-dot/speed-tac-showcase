# Modular M4A1 / AR-15 PBR Kit, Windowed 30-Rd Mag & Undecimated Speed-Tac CAD Provenance

Authored December 5, 2026 for the Speed-Tac 3D Lab, Bay 02 Gunsmith Vise (`js/ar_live_cycle_3d.js`), and First-Person / Bench PBR Rifle Twin (`js/pbr_rifle_twin.js`). Built reproducibly via Blender 5.3.0 (`tools/build_m4a1_pbr_v3.py`).

## License & Brand-Mark Compliance

1. **PsyTi Modular M4A1 / AR-15 Pack (`CGTrader Order 18176507`, Royalty Free, No AI Training):**
   - Strictly uses the `"No_logo"` / unmarked texture sets on `Lower_Receiver`, `Handguard_KAC_RIS`, and `Magazine_Stanag`.
   - Verified zero Colt or third-party trademark rollmarks across BaseColor, OcclusionRoughnessMetallic, and Normal maps.
2. **Luiz-Bueno Windowed 30-Rd Polymer Magazine (`CGTrader Order 18176517`, Royalty Free, No AI Training):**
   - Programmatically scrubs and erases all `"KCI"`, `"KCI 30"`, `"K"`, and `"MADE IN KOREA"` marks on the floorplate, upper collar rims, and body flanks across BaseColor, Normal, Roughness, and Metallic channels prior to WebP packing.
   - Splits `SM_Body` by alpha mask into `Mag_Windowed_Body` (`OPAQUE`) and `Mag_Windowed_Glass` (`BLEND`) and populates `14` staggered `5.56x45mm` FMJ brass/copper cartridges visible behind the clear polymer window.
3. **Speed-Tac Undecimated Factory Bolt Group CAD (`U.S. Pat. 11,204,208 B1`):**
   - Embeds the undecimated `16,602`-vertex `SM_M4_Bolt_Carrier` + full bolt group (`SM_M4_Bolt`, `SM_M4_Bolt_Carrier_Key`, `SM_M4_Bolt_Cam_Pin`, `SM_M4_Firing_Pin`, `SM_M4_Bolt_Carrier_Retaining_Pin`, `SM_M4_Bolt_Extractor`, `SM_M4_Bolt_Ejector`, `SM_BoltRing_001..003`) + `SpeedTac_DualRelief_Pockets`.
   - Preserves mandatory disclosures (`"Stripped carrier only"` and `"Fit depends on your magazine."`).

## Scale, Coordinate Datum & Runtime Summary

- **Runtime asset:** `assets/models/m4a1_pbr_modular_v3.glb`
- **Authoring script:** `tools/build_m4a1_pbr_v3.py`
- **Scale & Axis Contract:** `1.0 unit = 1.0 meter`, exported Y-up (`export_yup=True`).
  - **Origin `(0, 0, 0)`:** Bore centerline (`x = 0, y = 0`) at Bolt Face in Battery (`z = 0`).
  - **`+Z`:** Muzzle forward (downrange). Note: `SpeedTacPbrRifle.createFirstPersonRig` defaults to `forwardAxis = '-Z'` (rotating `weaponPivot` by `PI` around `+Y` so muzzle points `-Z` and right-side ejection port faces `+X` in standard Three.js camera space).
  - **`+Y`:** Up (MIL-STD-1913 Picatinny top rail plane at `y = +0.0288 m`).
  - **`-X`:** Shooter's Right (ejection port, hinged dust cover, brass deflector, forward assist).
  - **`+X`:** Shooter's Left (bolt catch paddle).
- **Extensions:** `EXT_texture_webp` (WebP PBR BaseColor, OcclusionRoughnessMetallic, Normal maps) and `KHR_mesh_quantization` (`int8` normalized normals and `uint16` normalized UVs, natively supported by `vendor/GLTFLoader.js` with zero WASM decoder overhead).

## Top-Level Modular Node Hierarchy

- `Upper_Receiver`: `Upper_Receiver_Body` + `Upper_Receiver_PortCover`
- `Lower_Receiver`: `Lower_Receiver_Body` (`No_logo` forged 7075-T6 PBR)
- `Firing_Mechanism_Group`: `Firing_Mechanism_Internals` + `Lower_Trigger_Shoe`
- `Carrier_Group`: Undecimated `16,602`-vert `SM_M4_Bolt_Carrier`, bolt assembly, and `SpeedTac_DualRelief_Pockets`
- `Charging_Handle`: `Charging_Handle_Mesh`
- `Buffer_Tube`: `Buffer_Tube_Mesh`
- `Stock_M4SS`: `Stock_M4SS_Mesh`
- `Pistol_Grip_A2`: `Pistol_Grip_A2_Mesh`
- `Barrel_145_M4` / `Barrel_160_HBAR` / `Barrel_103_Light`: Modular stepped M4, 16" heavy, and compact barrel contours
- `Flash_Hider_A2`: `Flash_Hider_A2_Mesh`
- `Gas_Block_MK12` / `Gas_Block_Sight`: Low-profile MK12 gas block and A2 F-marked front sight tower
- `Handguard_KAC_RIS` / `Handguard_Carbine`: Unmarked KAC quad-rail and classic M4 ribbed clamshell handguards
- `Iron_Sight_A2_Front` / `Iron_Sight_A2_Rear` / `Rearsight_Carry_Handle`: Backup A2 sights and detachable carry handle
- `Magazine_Windowed_30`: `Mag_Windowed_Body` + `Mag_Windowed_Glass` + `Mag_Windowed_Follower` + `WindowedMag_Round_00..13`
- `Magazine_Stanag`: `Magazine_Stanag_Mesh` (`No_logo`) + `Stanag_TopRound_0..1`
- `Ammo_556_Round` / `Ammo_556_SpentCase`: Intact `5.56x45mm` FMJ cartridge and standalone spent brass casing for 3D spinning ejection
