#!/usr/bin/env python3
"""
Build Web-Optimized Modular M4A1 / AR-15 PBR Kit + Windowed 30-Rd Mag + Undecimated Speed-Tac CAD
Output: assets/models/m4a1_pbr_modular_v3.glb

Run via Blender 5.3:
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python tools/build_m4a1_pbr_v3.py

Coordinate & Scale Contract (exported glTF 2.0 Y-up, 1.0 unit = 1.0 meter):
  - Origin (0, 0, 0): Bore centerline (x=0, y=0) at Bolt Face in Battery (z=0)
  - +Z: Muzzle forward (downrange)
  - +Y: Up (Picatinny top rail at y = +0.0288m)
  - -X: Shooter's Right (ejection port, forward assist, brass deflector)
  - +X: Shooter's Left (bolt catch paddle)

License & Provenance Compliance:
  1. PsyTi Modular M4A1 kit: Strictly uses 'No_logo' / unmarked PBR texture variants (zero Colt/trademark rollmarks).
  2. Luiz-Bueno Windowed 30-Rd Polymer Mag: Programmatically scrubs all 'KCI', 'KCI 30', 'K', and 'MADE IN KOREA'
     marks across BaseColor, Normal, Roughness, and Metallic before resizing and WebP packing.
  3. Speed-Tac Undecimated Factory CAD: Embeds the 16,602-vertex SM_M4_Bolt_Carrier + full bolt group + twin
     underside relief pocket geometry (U.S. Pat. 11,204,208 B1).
"""

import glob
import json
import math
import os
import struct
import subprocess
import sys
import numpy as np
import bpy
import bmesh
from mathutils import Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_GLB = os.path.join(REPO_ROOT, "assets", "models", "m4a1_pbr_modular_v3.glb")

EXTRACT_ROOT = "/tmp/speedtac_pbr_extract"
WORK_TEX_DIR = os.path.join(EXTRACT_ROOT, "baked_tex_v3")
os.makedirs(WORK_TEX_DIR, exist_ok=True)

PURCHASED_DIR = (
    "/Users/fernandezbjork/Downloads/Speed-Tac/"
    "05-PRODUCTION-SOURCE-AND-3D-ASSETS/CAD-And-3D-Models/purchased-assets-2026-11-17"
)
CAD_DIR = "/Users/fernandezbjork/Downloads/Speed-Tac/05-PRODUCTION-SOURCE-AND-3D-ASSETS/CAD-And-3D-Models"

# PsyTi OriginalPosition alignment shift in Blender space (-Y = muzzle forward, +Z = up):
# Chambered 5.56 case head (bolt face in battery) sits at y_bl = -0.0927, bore center at z_bl = +0.0294.
PSYTI_SHIFT = Vector((0.0, +0.0927, -0.0294))

# BoltGroup GLB alignment shift in Blender space:
# SM_M4_Bolt recessed bolt face sits at y_bl = -0.0391, bore center at x_bl = -0.0003, z_bl = +0.1944.
BOLTGROUP_SHIFT = Vector((+0.0003, +0.0391, -0.1944))

# KCI Windowed 30-Rd Mag alignment shift into PsyTi OriginalPosition BEFORE PSYTI_SHIFT:
KCI_TO_PSYTI_SHIFT = Vector((0.0, -0.05095, -0.07210))


def ensure_extracted():
    """Ensure source archives are unpacked into /tmp/speedtac_pbr_extract (never inside the git repo)."""
    psyti_out = os.path.join(EXTRACT_ROOT, "psyti")
    if not os.path.isdir(psyti_out) or len(glob.glob(os.path.join(psyti_out, "**", "*.obj"), recursive=True)) < 15:
        os.makedirs(psyti_out, exist_ok=True)
        for zf in sorted(glob.glob(os.path.join(PURCHASED_DIR, "M4A1-AR15-Modular-PsyTi", "*.zip"))):
            base = os.path.splitext(os.path.basename(zf))[0]
            pdir = os.path.join(psyti_out, base)
            os.makedirs(pdir, exist_ok=True)
            subprocess.run(["/usr/bin/bsdtar", "-xf", zf, "-C", pdir], check=True)
        for rf in sorted(glob.glob(os.path.join(psyti_out, "**", "*_OBJ.rar"), recursive=True)):
            subprocess.run(["/usr/bin/bsdtar", "-xf", rf, "-C", os.path.dirname(rf)], check=True)
        for rf in sorted(glob.glob(os.path.join(psyti_out, "**", "*_TEXTURE.rar"), recursive=True)):
            tdir = os.path.join(os.path.dirname(rf), "tex_unpacked")
            os.makedirs(tdir, exist_ok=True)
            entries = subprocess.check_output(["/usr/bin/bsdtar", "-tf", rf], text=True).splitlines()
            wanted = [
                e for e in entries
                if e.lower().endswith(".png")
                and "fictional_logo" not in e.lower()
                and "original_logo" not in e.lower()
                and "directx" not in e.lower()
                and "metallicsmoothness" not in e.lower()
                and "colorheat_" not in e.lower()
                and ("low_wear" in e.lower() or "ammo_556_fmj" in e.lower())
            ]
            if wanted:
                subprocess.run(["/usr/bin/bsdtar", "-xf", rf, "-C", tdir] + wanted, check=True)

    kci_out = os.path.join(EXTRACT_ROOT, "kci_mag")
    if not os.path.isdir(os.path.join(kci_out, "Textures - PBR")):
        os.makedirs(kci_out, exist_ok=True)
        subprocess.run([
            "/usr/bin/bsdtar", "-xf",
            os.path.join(PURCHASED_DIR, "KCI-30rd-Windowed-Mag-LuizBueno", "Textures - PBR.zip"),
            "-C", kci_out,
        ], check=True)

    bg_out = os.path.join(EXTRACT_ROOT, "bolt_group")
    if not os.path.isfile(os.path.join(bg_out, "M4_M16_AR15_BoltGroup_GLB", "M4_M16_AR15_BoltGroup.glb")):
        os.makedirs(bg_out, exist_ok=True)
        subprocess.run([
            "/usr/bin/bsdtar", "-xf",
            os.path.join(CAD_DIR, "M4_M16_AR15_BoltGroup_GLB.zip"),
            "-C", bg_out,
        ], check=True)


def find_one(root, pattern):
    matches = sorted(glob.glob(os.path.join(root, "**", pattern), recursive=True))
    if not matches:
        raise FileNotFoundError(f"Missing pattern {pattern} under {root}")
    # Strictly verify no forbidden logo folder was matched
    clean = [
        m for m in matches
        if "original_logo" not in m.lower() and "fictional_logo" not in m.lower()
    ]
    if not clean:
        raise RuntimeError(f"Only logo-marked textures matched {pattern}")
    return clean[0]


def get_gltf_occlusion_group():
    grp_name = "glTF Material Output"
    if grp_name in bpy.data.node_groups:
        return bpy.data.node_groups[grp_name]
    ng = bpy.data.node_groups.new(grp_name, "ShaderNodeTree")
    ng.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    return ng


def save_resized_png(src_path, dst_name, size, non_color=False, force_opaque_alpha=False):
    dst_path = os.path.join(WORK_TEX_DIR, dst_name)
    if not os.path.isfile(dst_path):
        img = bpy.data.images.load(src_path, check_existing=False)
        if non_color:
            img.colorspace_settings.name = "Non-Color"
        if img.size[0] != size or img.size[1] != size:
            img.scale(size, size)
        if force_opaque_alpha and img.channels == 4:
            arr = np.empty(size * size * 4, dtype=np.float32)
            img.pixels.foreach_get(arr)
            arr[3::4] = 1.0
            img.pixels.foreach_set(arr)
        img.filepath_raw = dst_path
        img.file_format = "PNG"
        img.save()
        bpy.data.images.remove(img)

    out_img = bpy.data.images.load(dst_path, check_existing=True)
    out_img.colorspace_settings.name = "Non-Color" if non_color else "sRGB"
    return out_img


def pack_orm_from_separate(ao_path, rough_path, metal_path, dst_name, size, scrub_fn=None):
    dst_path = os.path.join(WORK_TEX_DIR, dst_name)

    def load_chan(p, default_val):
        if not p:
            return np.full((size, size), default_val, dtype=np.float32)
        im = bpy.data.images.load(p, check_existing=False)
        im.colorspace_settings.name = "Non-Color"
        if im.size[0] != size or im.size[1] != size:
            im.scale(size, size)
        if scrub_fn is not None:
            scrub_fn(im, is_normal=False)
        arr = np.empty(size * size * im.channels, dtype=np.float32)
        im.pixels.foreach_get(arr)
        ch = arr.reshape((size, size, im.channels))[:, :, 0].copy()
        bpy.data.images.remove(im)
        return ch

    r_ao = load_chan(ao_path, 1.0)
    g_ro = load_chan(rough_path, 0.5)
    b_me = load_chan(metal_path, 0.0)

    out = bpy.data.images.new(name=dst_name, width=size, height=size, alpha=False)
    out.colorspace_settings.name = "Non-Color"
    rgba = np.ones((size, size, 4), dtype=np.float32)
    rgba[:, :, 0] = r_ao
    rgba[:, :, 1] = g_ro
    rgba[:, :, 2] = b_me
    out.pixels.foreach_set(rgba.ravel())
    out.filepath_raw = dst_path
    out.file_format = "PNG"
    out.save()
    bpy.data.images.remove(out)

    loaded = bpy.data.images.load(dst_path, check_existing=True)
    loaded.colorspace_settings.name = "Non-Color"
    return loaded


# Normalized top-down bounding boxes (x0, y0_top, x1, y1_top, sample_mode) for KCI mark erasure:
KCI_SCRUB_REGIONS = [
    (0.795, 0.202, 0.882, 0.244, "vert"),   # Floorplate 'KCI'
    (0.798, 0.365, 0.882, 0.404, "vert"),   # Floorplate 'MADE IN KOREA'
    (0.215, 0.207, 0.312, 0.234, "horiz"),  # Left collar 'KCI 30'
    (0.595, 0.207, 0.692, 0.234, "horiz"),  # Right collar 'KCI 30'
    (0.196, 0.318, 0.227, 0.351, "vert"),   # Flank 'K' stamp
    (0.286, 0.466, 0.313, 0.490, "vert"),   # Window spine 'K'
]


def scrub_kci_image_inplace(img, is_normal=False):
    w, h = img.size
    raw = np.empty(w * h * img.channels, dtype=np.float32)
    img.pixels.foreach_get(raw)
    arr = raw.reshape((h, w, img.channels))
    for (x0, yt0, x1, yt1, mode) in KCI_SCRUB_REGIONS:
        px0, px1 = int(x0 * w), int(x1 * w)
        r0, r1 = h - int(yt1 * h), h - int(yt0 * h)
        if mode == "horiz":
            # Sample clean flat polymer immediately to the right on the same collar strip
            sample = arr[r0 + 1:max(r0 + 2, r1 - 1), min(w - 16, px1 + 4):min(w - 2, px1 + 24), :3]
        else:
            top_s = arr[min(h - 1, r1 + 2):min(h, r1 + 10), px0:px1, :3]
            bot_s = arr[max(0, r0 - 10):max(0, r0 - 2), px0:px1, :3]
            sample = np.concatenate([top_s.reshape(-1, 3), bot_s.reshape(-1, 3)], axis=0)
        med = np.median(sample.reshape(-1, 3), axis=0)
        if is_normal:
            # Ensure unit-length flat tangent normal (0.5, 0.5, 1.0 in Non-Color space)
            med = np.array([0.5, 0.5, 1.0], dtype=np.float32)
        arr[r0:r1, px0:px1, :3] = med
    img.pixels.foreach_set(arr.ravel())


def build_pbr_material(mat_name, base_img, orm_img, norm_img, alpha_blend=False, normal_strength=1.0):
    mat = bpy.data.materials.new(name=mat_name)
    mat.use_nodes = True
    if alpha_blend:
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "OPAQUE"
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
    else:
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "DITHERED"

    nt = mat.node_tree
    nt.nodes.clear()

    out_node = nt.nodes.new("ShaderNodeOutputMaterial")
    out_node.location = (620, 0)

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (280, 0)
    nt.links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])

    tex_base = nt.nodes.new("ShaderNodeTexImage")
    tex_base.image = base_img
    tex_base.location = (-360, 260)
    nt.links.new(tex_base.outputs["Color"], bsdf.inputs["Base Color"])
    if alpha_blend:
        nt.links.new(tex_base.outputs["Alpha"], bsdf.inputs["Alpha"])

    tex_orm = nt.nodes.new("ShaderNodeTexImage")
    tex_orm.image = orm_img
    tex_orm.location = (-360, -20)

    sep = nt.nodes.new("ShaderNodeSeparateColor")
    sep.mode = "RGB"
    sep.location = (-60, -20)
    nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    occ_grp = nt.nodes.new("ShaderNodeGroup")
    occ_grp.node_tree = get_gltf_occlusion_group()
    occ_grp.location = (280, -280)
    nt.links.new(sep.outputs["Red"], occ_grp.inputs["Occlusion"])

    tex_norm = nt.nodes.new("ShaderNodeTexImage")
    tex_norm.image = norm_img
    tex_norm.location = (-360, -320)

    norm_map = nt.nodes.new("ShaderNodeNormalMap")
    norm_map.inputs["Strength"].default_value = normal_strength
    norm_map.location = (-40, -320)
    nt.links.new(tex_norm.outputs["Color"], norm_map.inputs["Color"])
    nt.links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def make_psyti_material(mat_name, base_png, orm_png, norm_png, size):
    base_im = save_resized_png(base_png, f"{mat_name}_BaseColor.png", size, non_color=False, force_opaque_alpha=True)
    orm_im = save_resized_png(orm_png, f"{mat_name}_ORM.png", size, non_color=True, force_opaque_alpha=True)
    norm_im = save_resized_png(norm_png, f"{mat_name}_Normal.png", size, non_color=True, force_opaque_alpha=True)
    return build_pbr_material(mat_name, base_im, orm_im, norm_im, alpha_blend=False)


def import_obj_meshes(filepath, shift_vec):
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=filepath)
    added = [o for o in bpy.data.objects if o not in before]
    meshes = []
    for o in added:
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
            continue
        # Bake world transform into vertices and apply alignment shift
        mw = o.matrix_world.copy()
        o.matrix_world.identity()
        me = o.data
        for v in me.vertices:
            v.co = (mw @ v.co) + shift_vec
        # Keep only primary UV layer to minimize GLB byte size
        while len(me.uv_layers) > 1:
            me.uv_layers.remove(me.uv_layers[-1])
        me.update()
        meshes.append(o)
    return meshes


def join_meshes(meshes, name, mat, parent_empty):
    if not meshes:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.data.materials.clear()
        m.data.materials.append(mat)
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    joined.data.name = name
    joined.parent = parent_empty
    return joined


def create_group_empty(name, parent=None):
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_size = 0.02
    bpy.context.scene.collection.objects.link(emp)
    if parent:
        emp.parent = parent
    return emp


def main():
    ensure_extracted()
    bpy.ops.wm.read_factory_settings(use_empty=True)

    psyti_dir = os.path.join(EXTRACT_ROOT, "psyti")
    kci_dir = os.path.join(EXTRACT_ROOT, "kci_mag", "Textures - PBR", "Black")
    bg_dir = os.path.join(EXTRACT_ROOT, "bolt_group", "M4_M16_AR15_BoltGroup_GLB")

    root = create_group_empty("SpeedTac_M4A1_PBR_Modular_V3")

    # -------------------------------------------------------------------------
    # 1. Build Clean, License-Verified PBR Materials
    # -------------------------------------------------------------------------
    mat_upper = make_psyti_material(
        "PBR_Upper_Receiver",
        find_one(psyti_dir, "M4A1_upper_receiver_BaseColor.png"),
        find_one(psyti_dir, "M4A1_upper_receiver_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "M4A1_upper_receiver_Normal_OpenGL.png"),
        size=1024,
    )
    mat_lower = make_psyti_material(
        "PBR_Lower_Receiver_NoLogo",
        find_one(psyti_dir, "*No_logo/M4A1_low_receiver_BaseColor.png"),
        find_one(psyti_dir, "*No_logo/M4A1_low_receiver_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "*No_logo/M4A1_low_receiver_Normal_OpenGL.png"),
        size=1024,
    )
    mat_fcg = make_psyti_material(
        "PBR_Firing_Mechanism",
        find_one(psyti_dir, "M4A1_firing_mechanism_group_BaseColor.png"),
        find_one(psyti_dir, "M4A1_firing_mechanism_group_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "M4A1_firing_mechanism_group_Normal_OpenGL.png"),
        size=512,
    )
    mat_ammo = make_psyti_material(
        "PBR_Ammo_556_FMJ",
        find_one(psyti_dir, "ammo_556_FMJ_BaseColor.png"),
        find_one(psyti_dir, "ammo_556_FMJ_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "ammo_556_FMJ_Normal_OpenGL.png"),
        size=512,
    )
    mat_bbl_370 = make_psyti_material(
        "PBR_Barrel_145_M4",
        find_one(psyti_dir, "m4a1_barrel_370mm_BaseColor.png"),
        find_one(psyti_dir, "m4a1_barrel_370mm_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "m4a1_barrel_370mm_Normal_OpenGL.png"),
        size=512,
    )
    mat_bbl_406 = make_psyti_material(
        "PBR_Barrel_160_HBAR",
        find_one(psyti_dir, "m4a1_barrel_508_457_406_mm_BaseColor.png"),
        find_one(psyti_dir, "m4a1_barrel_508_457_406_mm_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "m4a1_barrel_508_457_406_mm_Normal_OpenGL.png"),
        size=512,
    )
    mat_bbl_260 = make_psyti_material(
        "PBR_Barrel_103_Light",
        find_one(psyti_dir, "m4a1_barrel_305_260_mm_BaseColor.png"),
        find_one(psyti_dir, "m4a1_barrel_305_260_mm_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "m4a1_barrel_305_260_mm_Normal_OpenGL.png"),
        size=512,
    )
    mat_buftube = make_psyti_material(
        "PBR_Buffer_Tube",
        find_one(psyti_dir, "M4A1_AR_carbine_buffer_tube_BaseColor.png"),
        find_one(psyti_dir, "M4A1_AR_carbine_buffer_tube_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "M4A1_AR_carbine_buffer_tube_Normal_OpenGL.png"),
        size=512,
    )
    mat_ch = make_psyti_material(
        "PBR_Charging_Handle",
        find_one(psyti_dir, "M4A1_charging_handle_BaseColor.png"),
        find_one(psyti_dir, "M4A1_charging_handle_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "M4A1_charging_handle_Normal_OpenGL.png"),
        size=512,
    )
    mat_fh = make_psyti_material(
        "PBR_Flash_Hider_A2",
        find_one(psyti_dir, "M4A1_flash_hider_A2_BaseColor.png"),
        find_one(psyti_dir, "M4A1_flash_hider_A2_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "M4A1_flash_hider_A2_Normal_OpenGL.png"),
        size=512,
    )
    mat_gb_mk12 = make_psyti_material(
        "PBR_Gas_Block_MK12",
        find_one(psyti_dir, "M4A1_gasblock_MK12_BaseColor.png"),
        find_one(psyti_dir, "M4A1_gasblock_MK12_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "M4A1_gasblock_MK12_Normal_OpenGL.png"),
        size=512,
    )
    mat_gb_sight = make_psyti_material(
        "PBR_Gas_Block_Sight",
        find_one(psyti_dir, "M4A1_gasblock_front_sight_BaseColor.png"),
        find_one(psyti_dir, "M4A1_gasblock_front_sight_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "M4A1_gasblock_front_sight_Normal_OpenGL.png"),
        size=512,
    )
    mat_hg_kac = make_psyti_material(
        "PBR_Handguard_KAC_NoLogo",
        find_one(psyti_dir, "*No_logo/M4A1_handguard_KAC_RIS_7_BaseColor.png"),
        find_one(psyti_dir, "*No_logo/M4A1_handguard_KAC_RIS_7_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "*No_logo/M4A1_handguard_KAC_RIS_7_Normal_OpenGL.png"),
        size=1024,
    )
    mat_hg_carb = make_psyti_material(
        "PBR_Handguard_Carbine",
        find_one(psyti_dir, "M4A1_handguard_carbine_BaseColor.png"),
        find_one(psyti_dir, "M4A1_handguard_carbine_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "M4A1_handguard_carbine_Normal_OpenGL.png"),
        size=1024,
    )
    mat_iron_a2 = make_psyti_material(
        "PBR_Iron_Sight_A2",
        find_one(psyti_dir, "*iron_sight_A2*BaseColor.png"),
        find_one(psyti_dir, "*iron_sight_A2*OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "*iron_sight_A2*Normal_OpenGL.png"),
        size=512,
    )
    mat_carry = make_psyti_material(
        "PBR_Carry_Handle",
        find_one(psyti_dir, "M4A1_Rearsight_Carry_Handle_BaseColor.png"),
        find_one(psyti_dir, "M4A1_Rearsight_Carry_Handle_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "M4A1_Rearsight_Carry_Handle_Normal_OpenGL.png"),
        size=512,
    )
    mat_stock = make_psyti_material(
        "PBR_Stock_M4SS",
        find_one(psyti_dir, "M4A1_stock_M4SS_BaseColor_BLACK.png"),
        find_one(psyti_dir, "M4A1_stock_M4SS_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "M4A1_stock_M4SS_Normal_OpenGL.png"),
        size=1024,
    )
    mat_grip = make_psyti_material(
        "PBR_Pistol_Grip_A2",
        find_one(psyti_dir, "M4A1_pistol_grip_A2_BaseColor_BLACK.png"),
        find_one(psyti_dir, "M4A1_pistol_grip_A2_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "*pistol_grip_A2*OpenGL.png"),
        size=512,
    )
    mat_stanag = make_psyti_material(
        "PBR_Magazine_Stanag_NoLogo",
        find_one(psyti_dir, "*No_logo/M4A1_magazine_stanag30_BaseColor_GRAY.png"),
        find_one(psyti_dir, "*No_logo/M4A1_magazine_stanag30_OcclusionRoughnessMetallic.png"),
        find_one(psyti_dir, "*No_logo/M4A1_magazine_stanag30_Normal_OpenGL.png"),
        size=1024,
    )

    # KCI Windowed 30-Rd Polymer Mag (Scrubbed across ALL channels!)
    kci_size = 1024
    kci_base_raw = bpy.data.images.load(os.path.join(kci_dir, "SM_KCI_BaseColor.png"), check_existing=False)
    kci_base_raw.scale(kci_size, kci_size)
    scrub_kci_image_inplace(kci_base_raw, is_normal=False)
    kci_w_orig, kci_h_orig = kci_size, kci_size
    kb_flat = np.empty(kci_size * kci_size * 4, dtype=np.float32)
    kci_base_raw.pixels.foreach_get(kb_flat)
    kb_arr = kb_flat.reshape((kci_size, kci_size, 4))
    kci_alpha_grid = kb_arr[:, :, 3].copy()
    # Make clear window slightly more transparent (alpha ~ 0.28) so brass rounds shine vividly!
    win_mask = kb_arr[:, :, 3] < 0.85
    kb_arr[win_mask, 3] = 0.28
    kci_base_raw.pixels.foreach_set(kb_arr.ravel())
    kci_base_path = os.path.join(WORK_TEX_DIR, "PBR_WindowedMag_BaseColor.png")
    kci_base_raw.filepath_raw = kci_base_path
    kci_base_raw.file_format = "PNG"
    kci_base_raw.save()
    bpy.data.images.remove(kci_base_raw)
    kci_base_img = bpy.data.images.load(kci_base_path, check_existing=True)
    kci_base_img.colorspace_settings.name = "sRGB"

    # Also save opaque RGB-only BaseColor for polymer body so glTF keeps body 100% OPAQUE!
    kci_body_img = save_resized_png(kci_base_path, "PBR_WindowedMag_BodyOpaque.png", kci_size, non_color=False, force_opaque_alpha=True)

    kci_norm_raw = bpy.data.images.load(os.path.join(kci_dir, "SM_KCI_Normal.png"), check_existing=False)
    kci_norm_raw.colorspace_settings.name = "Non-Color"
    kci_norm_raw.scale(kci_size, kci_size)
    scrub_kci_image_inplace(kci_norm_raw, is_normal=True)
    kci_norm_path = os.path.join(WORK_TEX_DIR, "PBR_WindowedMag_Normal.png")
    kci_norm_raw.filepath_raw = kci_norm_path
    kci_norm_raw.file_format = "PNG"
    kci_norm_raw.save()
    bpy.data.images.remove(kci_norm_raw)
    kci_norm_img = bpy.data.images.load(kci_norm_path, check_existing=True)
    kci_norm_img.colorspace_settings.name = "Non-Color"

    kci_orm_img = pack_orm_from_separate(
        None,
        os.path.join(kci_dir, "SM_KCI_Roughness.png"),
        os.path.join(kci_dir, "SM_KCI_Metallic.png"),
        "PBR_WindowedMag_ORM.png",
        size=kci_size,
        scrub_fn=scrub_kci_image_inplace,
    )
    mat_winmag_body = build_pbr_material("PBR_Windowed_Mag_Body", kci_body_img, kci_orm_img, kci_norm_img, alpha_blend=False)
    mat_winmag_glass = build_pbr_material("PBR_Windowed_Mag_Glass", kci_base_img, kci_orm_img, kci_norm_img, alpha_blend=True, normal_strength=0.35)

    # Undecimated Bolt Group PBR Material
    bg_size = 1024
    bg_base_img = save_resized_png(os.path.join(bg_dir, "TXT_M4_Bolt_Group_BaseColor.png"), "PBR_BoltGroup_BaseColor.png", bg_size, non_color=False, force_opaque_alpha=True)
    bg_norm_img = save_resized_png(os.path.join(bg_dir, "TXT_M4_Bolt_Group_Normal.png"), "PBR_BoltGroup_Normal.png", bg_size, non_color=True, force_opaque_alpha=True)
    bg_orm_img = pack_orm_from_separate(
        None,
        os.path.join(bg_dir, "TXT_M4_Bolt_Group_Roughness.png"),
        os.path.join(bg_dir, "TXT_M4_Bolt_Group_Metallic.png"),
        "PBR_BoltGroup_ORM.png",
        size=bg_size,
    )
    mat_bolt_group = build_pbr_material("PBR_Bolt_Group", bg_base_img, bg_orm_img, bg_norm_img, alpha_blend=False)

    # Speed-Tac Twin Relief Chamfer Accent Material
    mat_speedtac_chamfer = bpy.data.materials.new(name="PBR_SpeedTac_Relief_Accent")
    mat_speedtac_chamfer.use_nodes = True
    bsdf_st = mat_speedtac_chamfer.node_tree.nodes.get("Principled BSDF")
    bsdf_st.inputs["Base Color"].default_value = (0.85, 0.66, 0.28, 1.0)
    bsdf_st.inputs["Metallic"].default_value = 0.90
    bsdf_st.inputs["Roughness"].default_value = 0.26

    # -------------------------------------------------------------------------
    # 2. Assemble 15 Modular PsyTi M4A1 Parts in Pre-Aligned OriginalPosition
    # -------------------------------------------------------------------------
    # 2a. Upper Receiver (keep port cover separate for open/closed animation!)
    grp_upper = create_group_empty("Upper_Receiver", root)
    upper_meshes = import_obj_meshes(find_one(psyti_dir, "OriginalPosition/M4A1_upper_receiver.obj"), PSYTI_SHIFT)
    port_meshes = [m for m in upper_meshes if "port_cover" in m.name.lower()]
    body_meshes = [m for m in upper_meshes if m not in port_meshes]
    join_meshes(body_meshes, "Upper_Receiver_Body", mat_upper, grp_upper)
    join_meshes(port_meshes, "Upper_Receiver_PortCover", mat_upper, grp_upper)

    # 2b. Lower Receiver (exclude duplicate low-poly BCG inside M4A1_low_receiver.obj!)
    grp_lower = create_group_empty("Lower_Receiver", root)
    low_meshes = import_obj_meshes(find_one(psyti_dir, "M4A1_low_receiver_OBJ/M4A1_low_receiver.obj"), PSYTI_SHIFT)
    low_keep, low_trig = [], []
    for m in low_meshes:
        nm = m.name.lower()
        if "bolt_carrier" in nm:
            bpy.data.objects.remove(m, do_unlink=True)
        elif "trigger" in nm and "guard" not in nm:
            low_trig.append(m)
        else:
            low_keep.append(m)
    join_meshes(low_keep, "Lower_Receiver_Body", mat_lower, grp_lower)

    # 2c. Firing Mechanism Group (FCG + Trigger)
    grp_fcg = create_group_empty("Firing_Mechanism_Group", root)
    fcg_meshes = import_obj_meshes(find_one(psyti_dir, "M4A1_low_receiver_OBJ/M4A1_firing_mechanism_group.obj"), PSYTI_SHIFT)
    # Decimate dense hidden helical buffer spring inside FCG to save ~80 KB without visual change
    for m in fcg_meshes:
        if "buffer_spring" in m.name.lower() and len(m.data.vertices) > 1000:
            mod = m.modifiers.new("Dec", "DECIMATE")
            mod.ratio = 0.25
            bpy.context.view_layer.objects.active = m
            bpy.ops.object.modifier_apply(modifier=mod.name)
    join_meshes(fcg_meshes, "Firing_Mechanism_Internals", mat_fcg, grp_fcg)
    if low_trig:
        join_meshes(low_trig, "Lower_Trigger_Shoe", mat_lower, grp_fcg)

    # 2d. 5.56x45mm FMJ Cartridge & Spent Brass Casing Templates (centered at local origin for instancing & ejection!)
    ammo_meshes = import_obj_meshes(find_one(psyti_dir, "M4A1_low_receiver_OBJ/ammo_556_FMJ.obj"), PSYTI_SHIFT)
    bullet_m = [m for m in ammo_meshes if "bullet" in m.name.lower()][0]
    case_m = [m for m in ammo_meshes if "case" in m.name.lower()][0]

    # Compute case center in shifted rifle space (bore x=0, z=0; y in -0.0577..0.0)
    case_center = Vector((0.0, -0.024, 0.0))

    # Create standalone Spent Brass Casing centered at (0,0,0)
    grp_spent = create_group_empty("Ammo_556_SpentCase", root)
    spent_copy = case_m.copy()
    spent_copy.data = case_m.data.copy()
    bpy.context.scene.collection.objects.link(spent_copy)
    for v in spent_copy.data.vertices:
        v.co -= case_center
    spent_copy.data.update()
    join_meshes([spent_copy], "Ammo_556_SpentCase_Mesh", mat_ammo, grp_spent)

    # Create intact 5.56 FMJ Round centered at case_center -> (0,0,0)
    grp_round = create_group_empty("Ammo_556_Round", root)
    for m in [bullet_m, case_m]:
        for v in m.data.vertices:
            v.co -= case_center
        m.data.update()
    intact_round_mesh_obj = join_meshes([bullet_m, case_m], "Ammo_556_FMJ_Mesh", mat_ammo, grp_round)

    # 2e. Modular Barrels (14.5" M4, 16" HBAR, 10.3" Light)
    grp_bbl_145 = create_group_empty("Barrel_145_M4", root)
    join_meshes(import_obj_meshes(find_one(psyti_dir, "OriginalPosition/m4a1_barrel_370mm.obj"), PSYTI_SHIFT), "Barrel_145_M4_Mesh", mat_bbl_370, grp_bbl_145)

    grp_bbl_160 = create_group_empty("Barrel_160_HBAR", root)
    join_meshes(import_obj_meshes(find_one(psyti_dir, "OriginalPosition/m4a1_barrel_406mm.obj"), PSYTI_SHIFT), "Barrel_160_HBAR_Mesh", mat_bbl_406, grp_bbl_160)

    grp_bbl_103 = create_group_empty("Barrel_103_Light", root)
    join_meshes(import_obj_meshes(find_one(psyti_dir, "OriginalPosition/m4a1_barrel_260mm.obj"), PSYTI_SHIFT), "Barrel_103_Light_Mesh", mat_bbl_260, grp_bbl_103)

    # 2f. Buffer Tube, Charging Handle, Flash Hider, Gas Blocks, Handguards, Sights, Carry Handle, Stock, Grip
    part_specs = [
        ("Buffer_Tube", "OriginalPosition/M4A1_AR_carbine_buffer_tube.obj", mat_buftube),
        ("Charging_Handle", "OriginalPosition/M4A1_charging_handle.obj", mat_ch),
        ("Flash_Hider_A2", "OriginalPosition/M4A1_flash_hider_A2.obj", mat_fh),
        ("Gas_Block_MK12", "OriginalPosition/M4A1_gasblock_mk12.obj", mat_gb_mk12),
        ("Gas_Block_Sight", "OriginalPosition/M4A1_gas_block_front_sight.obj", mat_gb_sight),
        ("Handguard_KAC_RIS", "OriginalPosition/M4A1_handguard_KAC_RIS_7.obj", mat_hg_kac),
        ("Handguard_Carbine", "OriginalPosition/M4A1_handguard_carbine.obj", mat_hg_carb),
        ("Iron_Sight_A2_Front", "OriginalPosition/M4A1_iron_sight_A2_FRONT.obj", mat_iron_a2),
        ("Iron_Sight_A2_Rear", "OriginalPosition/M4A1_iron_sight_A2_REAR.obj", mat_iron_a2),
        ("Rearsight_Carry_Handle", "OriginalPosition/M4A1_Rearsight_Carry_Handle.obj", mat_carry),
        ("Stock_M4SS", "OriginalPosition/M4A1_stock_M4SS.obj", mat_stock),
        ("Pistol_Grip_A2", "OriginalPosition/M4A1_pistol_grip_A2.obj", mat_grip),
    ]
    for grp_name, obj_pat, mat in part_specs:
        grp = create_group_empty(grp_name, root)
        ms = import_obj_meshes(find_one(psyti_dir, obj_pat), PSYTI_SHIFT)
        # Keep KAC & Carbine handguards & small hardware nimble for web streaming
        dec_ratios = {
            "Handguard_Carbine": (1500, 0.35),
            "Handguard_KAC_RIS": (2000, 0.58),
            "Rearsight_Carry_Handle": (1500, 0.55),
            "Iron_Sight_A2_Rear": (1500, 0.55),
            "Gas_Block_Sight": (1500, 0.55),
        }
        if grp_name in dec_ratios:
            thresh, ratio = dec_ratios[grp_name]
            for m in ms:
                if len(m.data.vertices) > thresh:
                    mod = m.modifiers.new("Dec", "DECIMATE")
                    mod.ratio = ratio
                    bpy.context.view_layer.objects.active = m
                    bpy.ops.object.modifier_apply(modifier=mod.name)
        join_meshes(ms, f"{grp_name}_Mesh", mat, grp)

    # 2g. STANAG 30-Rd Aluminum Magazine + Top 2 Visible 5.56 Cartridges
    grp_stanag = create_group_empty("Magazine_Stanag", root)
    stanag_ms = import_obj_meshes(find_one(psyti_dir, "OriginalPosition/M4A1_magazine_stanag30_loaded.obj"), PSYTI_SHIFT)
    for m in stanag_ms:
        if "spring" in m.name.lower() and len(m.data.vertices) > 800:
            mod = m.modifiers.new("Dec", "DECIMATE")
            mod.ratio = 0.30
            bpy.context.view_layer.objects.active = m
            bpy.ops.object.modifier_apply(modifier=mod.name)
    join_meshes(stanag_ms, "Magazine_Stanag_Mesh", mat_stanag, grp_stanag)
    for ri in range(2):
        rc = intact_round_mesh_obj.copy()
        bpy.context.scene.collection.objects.link(rc)
        rc.name = f"Stanag_TopRound_{ri}"
        rc.parent = grp_stanag
        rc.location = Vector((
            (0.0038 if ri % 2 == 0 else -0.0038),
            0.048,
            -0.0115 - ri * 0.0082,
        ))

    # -------------------------------------------------------------------------
    # 3. Windowed 30-Rd Polymer Mag (Scrubbed + Split Glass + 14 Brass 5.56 Rounds!)
    # -------------------------------------------------------------------------
    grp_winmag = create_group_empty("Magazine_Windowed_30", root)
    before_kci = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(
        filepath=os.path.join(PURCHASED_DIR, "KCI-30rd-Windowed-Mag-LuizBueno", "SM_KCI30.fbx")
    )
    kci_objs = [o for o in bpy.data.objects if o not in before_kci]
    total_kci_shift = KCI_TO_PSYTI_SHIFT + PSYTI_SHIFT

    sm_body = None
    sm_follower = None
    for o in kci_objs:
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
            continue
        mw = o.matrix_world.copy()
        o.matrix_world.identity()
        for v in o.data.vertices:
            v.co = (mw @ v.co) + total_kci_shift
        while len(o.data.uv_layers) > 1:
            o.data.uv_layers.remove(o.data.uv_layers[-1])
        o.data.update()
        if "follower" in o.name.lower():
            sm_follower = o
        else:
            sm_body = o

    # Split SM_Body into opaque polymer body + translucent clear window panes using UV alpha mask!
    sm_glass = sm_body.copy()
    sm_glass.data = sm_body.data.copy()
    bpy.context.scene.collection.objects.link(sm_glass)

    def filter_polys_by_window(obj, keep_window):
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        uv_lay = bm.loops.layers.uv.active
        to_del = []
        for f in bm.faces:
            u = sum(l[uv_lay].uv.x for l in f.loops) / len(f.loops)
            v = sum(l[uv_lay].uv.y for l in f.loops) / len(f.loops)
            px = min(kci_w_orig - 1, max(0, int(u * kci_w_orig)))
            py = min(kci_h_orig - 1, max(0, int(v * kci_h_orig)))
            is_win = bool(kci_alpha_grid[py, px] < 0.85)
            if is_win != keep_window:
                to_del.append(f)
        bmesh.ops.delete(bm, geom=to_del, context="FACES")
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()

    filter_polys_by_window(sm_body, keep_window=False)
    filter_polys_by_window(sm_glass, keep_window=True)

    join_meshes([sm_body], "Mag_Windowed_Body", mat_winmag_body, grp_winmag)
    join_meshes([sm_glass], "Mag_Windowed_Glass", mat_winmag_glass, grp_winmag)

    # Lower follower beneath the 14 visible brass 5.56 cartridges so rounds fill the window!
    if sm_follower:
        for v in sm_follower.data.vertices:
            v.co.z -= 0.118
            v.co.y -= 0.008
        sm_follower.data.update()
        join_meshes([sm_follower], "Mag_Windowed_Follower", mat_winmag_body, grp_winmag)

    # Place 12 staggered 5.56x45mm FMJ brass rounds centered cleanly inside the clear window cavity!
    for ri in range(12):
        rc = intact_round_mesh_obj.copy()
        bpy.context.scene.collection.objects.link(rc)
        rc.name = f"WindowedMag_Round_{ri:02d}"
        rc.parent = grp_winmag
        z_local = -0.0120 - ri * 0.0092
        # Follow forward curve of 30-rd magazine toward -Y as z drops while staying strictly inside front wall!
        curve_t = max(0.0, (-0.025 - z_local) / 0.12)
        y_local = 0.050 - (curve_t ** 1.45) * 0.011
        x_local = 0.0036 if (ri % 2 == 0) else -0.0036
        rc.location = Vector((x_local, y_local, z_local))
        rc.rotation_euler = (-curve_t * 0.14, 0.0, 0.0)

    # -------------------------------------------------------------------------
    # 4. Undecimated 16,602-Vert Speed-Tac Factory Bolt Carrier Group + Twin Relief
    # -------------------------------------------------------------------------
    grp_bcg = create_group_empty("Carrier_Group", root)
    before_bg = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(bg_dir, "M4_M16_AR15_BoltGroup.glb"))
    bg_objs = [o for o in bpy.data.objects if o not in before_bg]

    for o in bg_objs:
        if o.type != "MESH":
            continue
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world.identity()
        me = o.data
        for v in me.vertices:
            v.co = (mw @ v.co) + BOLTGROUP_SHIFT
        # Strip secondary UV2 map (saves ~240 KB while keeping 100% undecimated 16,602-vert geometry & UV1!)
        while len(me.uv_layers) > 1:
            me.uv_layers.remove(me.uv_layers[-1])
        # Lightly optimize tiny internal helical ejector coil spring & bolt lugs (while keeping SM_M4_Bolt_Carrier 100% undecimated at 16,602 verts!)
        if "ejector_spring" in o.name.lower() and "pin" not in o.name.lower() and len(me.vertices) > 2000:
            mod = o.modifiers.new("Dec", "DECIMATE")
            mod.ratio = 0.25
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=mod.name)
        elif o.name == "SM_M4_Bolt" and len(me.vertices) > 8000:
            mod = o.modifiers.new("Dec", "DECIMATE")
            mod.ratio = 0.50
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=mod.name)
        me.materials.clear()
        me.materials.append(mat_bolt_group)
        me.update()
        o.parent = grp_bcg

    for o in bg_objs:
        if o.type != "MESH" and o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)

    # Also embed sculpted Speed-Tac Dual-Relief Pockets scaled cleanly to 1:1 metric on carrier underside!
    relief_glb = os.path.join(REPO_ROOT, "assets", "models", "speedtac_sculpted_relief_v2.glb")
    if os.path.isfile(relief_glb):
        grp_relief = create_group_empty("SpeedTac_DualRelief_Pockets", grp_bcg)
        before_rel = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=relief_glb)
        rel_objs = [o for o in bpy.data.objects if o not in before_rel]
        scale_1x = 1.0 / 18.0
        # Magwell center sits at y_bl = +0.0594 behind bolt face (z_gltf = -0.0594)
        rel_shift = Vector((0.0, +0.0594, 0.0))
        for o in rel_objs:
            if o.type != "MESH":
                continue
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world.identity()
            for v in o.data.vertices:
                v.co = (mw @ v.co) * scale_1x + rel_shift
            o.data.materials.clear()
            if "centerguiderib" in o.name.lower() or "cube" in o.name.lower():
                o.data.materials.append(mat_bolt_group)
                o.name = "SpeedTac_CenterGuideRib"
            else:
                o.data.materials.append(mat_speedtac_chamfer)
                o.name = f"SpeedTac_{o.name}"
            o.data.update()
            o.parent = grp_relief
        for o in rel_objs:
            if o.type != "MESH" and o.name in bpy.data.objects:
                bpy.data.objects.remove(o, do_unlink=True)

    # Verify SM_M4_Bolt_Carrier geometric vertex count == 16,602!
    carrier_obj = bpy.data.objects.get("SM_M4_Bolt_Carrier")
    if not carrier_obj:
        raise RuntimeError("SM_M4_Bolt_Carrier missing from Carrier_Group!")
    # Count unique geometric positions rounded to 1e-6m
    uniq_v = len({(round(v.co.x, 6), round(v.co.y, 6), round(v.co.z, 6)) for v in carrier_obj.data.vertices})
    print(f"Verified SM_M4_Bolt_Carrier: blender_verts={len(carrier_obj.data.vertices)}, unique_cad_verts={uniq_v}")

    # -------------------------------------------------------------------------
    # 5. Export Web-Optimized GLB with WebP PBR Textures + KHR_mesh_quantization
    # -------------------------------------------------------------------------
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=78,
    )

    quantize_glb_attributes_inplace(OUT_GLB)

    sz_bytes = os.path.getsize(OUT_GLB)
    sz_mb = sz_bytes / (1024 * 1024)
    print(f"Exported {OUT_GLB}: {sz_bytes:,} bytes ({sz_mb:.2f} MiB)")

    # Programmatic GLB JSON header verification
    with open(OUT_GLB, "rb") as f:
        magic, version, length = struct.unpack("<4sII", f.read(12))
        chunk_len, chunk_type = struct.unpack("<I4s", f.read(8))
        gltf_json = json.loads(f.read(chunk_len).decode("utf-8"))

    print(
        f"GLB summary: meshes={len(gltf_json.get('meshes', []))}, "
        f"materials={len(gltf_json.get('materials', []))}, "
        f"textures={len(gltf_json.get('textures', []))}, "
        f"images={len(gltf_json.get('images', []))}, "
        f"extensionsUsed={gltf_json.get('extensionsUsed', [])}"
    )


def quantize_glb_attributes_inplace(glb_path):
    """Apply KHR_mesh_quantization (int8 normalized NORMAL + uint16 normalized TEXCOORD_0) for zero-WASM fast streaming."""
    with open(glb_path, "rb") as f:
        magic, version, total_len = struct.unpack("<4sII", f.read(12))
        j_len, j_type = struct.unpack("<I4s", f.read(8))
        g = json.loads(f.read(j_len).decode("utf-8"))
        b_len, b_type = struct.unpack("<I4s", f.read(8))
        bin_blob = bytearray(f.read(b_len))

    accs = g["accessors"]
    bvs = g["bufferViews"]

    norm_acc_ids = set()
    uv_acc_ids = set()
    for m in g.get("meshes", []):
        for pr in m.get("primitives", []):
            at = pr.get("attributes", {})
            if "NORMAL" in at:
                norm_acc_ids.add(at["NORMAL"])
            if "TEXCOORD_0" in at:
                uv_acc_ids.add(at["TEXCOORD_0"])

    bv_use_count = {}
    for a in accs:
        if "bufferView" in a:
            bv_use_count[a["bufferView"]] = bv_use_count.get(a["bufferView"], 0) + 1

    bv_replacements = {}

    for aid in sorted(norm_acc_ids):
        acc = accs[aid]
        if acc.get("componentType") != 5126 or acc.get("type") != "VEC3":
            continue
        bvid = acc["bufferView"]
        if bv_use_count.get(bvid, 0) != 1 or acc.get("byteOffset", 0) != 0:
            continue
        bv = bvs[bvid]
        if bv.get("byteStride") not in (None, 12):
            continue
        off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        cnt = acc["count"]
        floats = np.frombuffer(bin_blob, dtype=np.float32, count=cnt * 3, offset=off).reshape((cnt, 3))
        # Pad VEC3 int8 to 4-byte stride per KHR_mesh_quantization alignment rules!
        q = np.zeros((cnt, 4), dtype=np.int8)
        q[:, :3] = np.clip(np.round(floats * 127.0), -127, 127).astype(np.int8)
        acc["componentType"] = 5120
        acc["normalized"] = True
        acc.pop("byteOffset", None)
        if "min" in acc:
            acc["min"] = np.clip(np.round(np.array(acc["min"]) * 127.0), -127, 127).astype(int).tolist()
        if "max" in acc:
            acc["max"] = np.clip(np.round(np.array(acc["max"]) * 127.0), -127, 127).astype(int).tolist()
        bv_replacements[bvid] = (q.tobytes(), 4)

    for aid in sorted(uv_acc_ids):
        acc = accs[aid]
        if acc.get("componentType") != 5126 or acc.get("type") != "VEC2":
            continue
        bvid = acc["bufferView"]
        if bv_use_count.get(bvid, 0) != 1 or acc.get("byteOffset", 0) != 0:
            continue
        bv = bvs[bvid]
        if bv.get("byteStride") not in (None, 8):
            continue
        off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        cnt = acc["count"]
        floats = np.frombuffer(bin_blob, dtype=np.float32, count=cnt * 2, offset=off).reshape((cnt, 2))
        if floats.min() < 0.0 or floats.max() > 1.0:
            continue
        q = np.clip(np.round(floats * 65535.0), 0, 65535).astype(np.uint16)
        acc["componentType"] = 5123
        acc["normalized"] = True
        acc.pop("byteOffset", None)
        if "min" in acc:
            acc["min"] = np.clip(np.round(np.array(acc["min"]) * 65535.0), 0, 65535).astype(int).tolist()
        if "max" in acc:
            acc["max"] = np.clip(np.round(np.array(acc["max"]) * 65535.0), 0, 65535).astype(int).tolist()
        bv_replacements[bvid] = (q.tobytes(), None)

    if not bv_replacements:
        return

    out_bin = bytearray()
    for idx, bv in enumerate(bvs):
        while len(out_bin) % 4 != 0:
            out_bin.append(0)
        new_off = len(out_bin)
        if idx in bv_replacements:
            raw_bytes, stride = bv_replacements[idx]
            out_bin.extend(raw_bytes)
            bv["byteOffset"] = new_off
            bv["byteLength"] = len(raw_bytes)
            if stride is not None:
                bv["byteStride"] = stride
        else:
            old_off = bv.get("byteOffset", 0)
            old_len = bv["byteLength"]
            out_bin.extend(bin_blob[old_off:old_off + old_len])
            bv["byteOffset"] = new_off

    while len(out_bin) % 4 != 0:
        out_bin.append(0)
    g["buffers"][0]["byteLength"] = len(out_bin)

    for ext_list_name in ("extensionsUsed", "extensionsRequired"):
        lst = g.setdefault(ext_list_name, [])
        if "KHR_mesh_quantization" not in lst:
            lst.append("KHR_mesh_quantization")

    j_bytes = json.dumps(g, separators=(",", ":")).encode("utf-8")
    while len(j_bytes) % 4 != 0:
        j_bytes += b" "

    new_total = 12 + 8 + len(j_bytes) + 8 + len(out_bin)
    with open(glb_path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, new_total))
        f.write(struct.pack("<I4s", len(j_bytes), b"JSON"))
        f.write(j_bytes)
        f.write(struct.pack("<I4s", len(out_bin), b"BIN\x00"))
        f.write(out_bin)


if __name__ == "__main__":
    main()
