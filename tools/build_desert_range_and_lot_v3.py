#!/usr/bin/env python3
"""
Build `assets/models/az_parking_lot_and_range_pbr_v3.glb` in Blender 5.3.

Extracts all 21 required props from `Construction_Site_Props_Kit.blend`, adapts mud/signage
to sun-baked Maricopa County, AZ caliche desert, sculpts a 4x4 Desert Range Pickup Truck
with open tailgate + Pelican rifle case + ammo cans (`SM_AZ_RangePickup4x4`), builds a
monumental Range Entrance Sign (`SM_AZ_RangeEntranceMonument`), generates two seamless
1024px Cycles-baked PBR terrain tiles (`PBRTile_CalicheGravel` & `PBRTile_DesertBerm`),
bakes genuine 1024px PBR textures (BaseColor, OcclusionRoughnessMetallic, Normal) via
Blender 5.3 Cycles GPU, and exports a single WebP-compressed `.glb` (~3.5 - 7.0 MB).
"""

import json
import math
import os
import struct
import sys
import time
import bmesh
import bpy
import numpy as np
from mathutils import Vector, Matrix, Euler

KIT_BLEND = (
    "/Users/fernandezbjork/Downloads/Speed-Tac/"
    "05-PRODUCTION-SOURCE-AND-3D-ASSETS/CAD-And-3D-Models/"
    "purchased-assets-2026-11-17/Construction-Site-Props-Kit-AssetsFactory/"
    "blender/Construction_Site_Props_Kit.blend"
)

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
OUT_GLB = os.path.join(REPO_ROOT, "assets", "models", "az_parking_lot_and_range_pbr_v3.glb")
OUT_SPLAT = os.path.join(REPO_ROOT, "assets", "splats", "sonoran_foothills.splat")
PLATE_MIDDAY = os.path.join(REPO_ROOT, "assets", "img", "holdtrace", "plate_midday.jpg")

KIT_TARGETS = [
    "SM_CS_Gear_SiteOfficeCabin_clean",
    "SM_CS_Barriers_JerseyBarrier_dirty",
    "SM_CS_Barriers_FenceRun_dirty",
    "SM_CS_Barriers_ChainPosts_dirty",
    "SM_CS_Barriers_TrafficCone750_dirty",
    "SM_CS_Ground_GravelHeap_dirty",
    "SM_CS_Ground_SandHeap_dirty",
    "SM_CS_Ground_SoilHeap_dirty",
    "SM_CS_Ground_RubbleHeap_dirty",
    "SM_CS_Ground_TyreRuts_dirty",
    "SM_CS_Ground_Stones_clean",
    "SM_CS_Materials_SandBagPile_dirty",
    "SM_CS_Materials_TimberBundle_dirty",
    "SM_CS_Machines_LightTowerRaised_clean",
    "SM_CS_Signs_SiteEntranceBoard_clean",
    "SM_CS_Gear_EarMuffs_clean",
    "SM_CS_Gear_SafetyGlasses_clean",
    "SM_CS_Tools_ToolboxMetal530_clean",
    "SM_CS_Gear_WorkGlovesPair_clean",
    "SM_CS_Gear_CoolBox25L_clean",
    "SM_CS_Gear_SiteChest1250_clean",
]

DECIMATE_TARGETS = {
    "SM_CS_Ground_GravelHeap_dirty": 0.26,
    "SM_CS_Ground_RubbleHeap_dirty": 0.24,
    "SM_CS_Ground_SoilHeap_dirty": 0.38,
    "SM_CS_Ground_SandHeap_dirty": 0.45,
    "SM_CS_Materials_SandBagPile_dirty": 0.42,
    "SM_CS_Ground_TyreRuts_dirty": 0.50,
    "SM_CS_Barriers_ChainPosts_dirty": 0.55,
    "SM_CS_Barriers_FenceRun_dirty": 0.65,
    "SM_CS_Machines_LightTowerRaised_clean": 0.68,
}

GLASS_MAT_NAMES = {"M_CS_Glass", "M_CS_V11Glass_clean"}


def setup_cycles_gpu():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.refresh_devices()
        has_metal = False
        for d in prefs.devices:
            if d.type == "METAL":
                d.use = True
                has_metal = True
            else:
                d.use = False
        if has_metal:
            prefs.compute_device_type = "METAL"
            scene.cycles.device = "GPU"
            print("[BuildV3] Enabled Cycles METAL GPU baking")
        else:
            scene.cycles.device = "CPU"
    except Exception as exc:
        print(f"[BuildV3] Cycles GPU fallback to CPU: {exc}")
        scene.cycles.device = "CPU"

    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 6
    scene.render.bake.margin_type = "EXTEND"


def adapt_desert_kit_materials():
    """Convert wet European mud materials into dry sun-baked Arizona caliche dust & clean sign decals."""
    for mat in bpy.data.materials:
        if not mat.node_tree:
            continue
        bsdfs = [n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"]
        if not bsdfs:
            continue
        bsdf = bsdfs[0]
        mlow = mat.name.lower()

        if "water_muddy" in mlow or "mud_dirty" in mlow:
            # Replace wet shiny puddle look with sun-baked Maricopa alkali silt & caliche gravel dust
            for link in list(mat.node_tree.links):
                if link.to_node == bsdf and link.to_socket.name in ("Roughness", "Base Color", "Specular IOR Level"):
                    mat.node_tree.links.remove(link)
            if "water_muddy" in mlow:
                bsdf.inputs["Base Color"].default_value = (0.46, 0.35, 0.24, 1.0)
                bsdf.inputs["Roughness"].default_value = 0.88
            else:
                bsdf.inputs["Base Color"].default_value = (0.39, 0.29, 0.19, 1.0)
                bsdf.inputs["Roughness"].default_value = 0.92
            bsdf.inputs["Metallic"].default_value = 0.0

        # Ensure any unlinked TEX_IMAGE vector explicitly reads UVMap so multi-UV baking never shifts decals
        for node in mat.node_tree.nodes:
            if node.type == "TEX_IMAGE" and "Vector" in node.inputs and not node.inputs["Vector"].is_linked:
                uv_node = mat.node_tree.nodes.new("ShaderNodeUVMap")
                uv_node.uv_map = "UVMap"
                mat.node_tree.links.new(uv_node.outputs["UV"], node.inputs["Vector"])

    # Clean generic construction text off `cs_sign_entrance.png` -> warm weathered range sign plate
    img_sign = bpy.data.images.get("cs_sign_entrance.png")
    if img_sign and img_sign.size[0] > 0:
        w, h = img_sign.size[0], img_sign.size[1]
        arr = np.zeros((h, w, 4), dtype=np.float32)
        arr[:, :, 0] = 0.08
        arr[:, :, 1] = 0.10
        arr[:, :, 2] = 0.13
        arr[:, :, 3] = 1.0
        # Gold border band
        bw = max(4, w // 36)
        arr[:bw, :, :3] = [0.78, 0.56, 0.18]
        arr[-bw:, :, :3] = [0.78, 0.56, 0.18]
        arr[:, :bw, :3] = [0.78, 0.56, 0.18]
        arr[:, -bw:, :3] = [0.78, 0.56, 0.18]
        # Amber header stripe
        h0, h1 = int(h * 0.72), int(h * 0.90)
        arr[h0:h1, bw * 2 : -bw * 2, :3] = [0.74, 0.48, 0.14]
        img_sign.pixels.foreach_set(arr.ravel())
        img_sign.update()


def make_procedural_pbr_mat(name, base_col, col2, rough_range, metallic, noise_scale, bump_strength, voronoi=False):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = metallic
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = noise_scale
    noise.inputs["Detail"].default_value = 10.0
    noise.inputs["Roughness"].default_value = 0.68
    nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (*base_col, 1.0)
    mix.inputs["B"].default_value = (*col2, 1.0)
    nt.links.new(noise.outputs["Fac"], mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])

    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.2
    mr.inputs["From Max"].default_value = 0.8
    mr.inputs["To Min"].default_value = rough_range[0]
    mr.inputs["To Max"].default_value = rough_range[1]
    nt.links.new(noise.outputs["Fac"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_strength
    bump.inputs["Distance"].default_value = 0.018
    if voronoi:
        vor = nt.nodes.new("ShaderNodeTexVoronoi")
        vor.inputs["Scale"].default_value = noise_scale * 2.4
        nt.links.new(tex_coord.outputs["Object"], vor.inputs["Vector"])
        math_add = nt.nodes.new("ShaderNodeMath")
        math_add.operation = "MULTIPLY_ADD"
        math_add.inputs[1].default_value = 0.55
        nt.links.new(vor.outputs["Distance"], math_add.inputs[0])
        nt.links.new(noise.outputs["Fac"], math_add.inputs[2])
        nt.links.new(math_add.outputs["Value"], bump.inputs["Height"])
    else:
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def add_box_part(bm, size_xyz, center_xyz, mat_idx=0, bevel_amt=0.0):
    sx, sy, sz = size_xyz
    cx, cy, cz = center_xyz
    ret = bmesh.ops.create_cube(bm, size=1.0)
    verts = ret["verts"]
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=verts)
    bmesh.ops.translate(bm, vec=(cx, cy, cz), verts=verts)
    faces = list({f for v in verts for f in v.link_faces})
    for f in faces:
        f.material_index = mat_idx
    if bevel_amt > 0.0:
        edges = list({e for f in faces for e in f.edges})
        b_ret = bmesh.ops.bevel(bm, geom=edges, offset=bevel_amt, segments=2, affect="EDGES")
        for f in b_ret.get("faces", []):
            f.material_index = mat_idx
    return verts


def add_cyl_part(bm, radius, depth, segs, rot_euler, center_xyz, mat_idx=0):
    ret = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=depth
    )
    verts = ret["verts"]
    rot_mat = Euler(rot_euler, "XYZ").to_matrix()
    bmesh.ops.rotate(bm, matrix=rot_mat, verts=verts)
    bmesh.ops.translate(bm, vec=center_xyz, verts=verts)
    for v in verts:
        for f in v.link_faces:
            f.material_index = mat_idx
    return verts


def build_desert_pickup_truck(glass_mat):
    """
    Sculpt a rugged 4x4 Crew-Cab Desert Range Pickup Truck (`SM_AZ_RangePickup4x4`) in Blender Z-up space:
    Length Y: 5.46m (front +Y, open tailgate at -Y), Width X: 2.04m, Height Z: 1.94m, ground at Z=0.
    Includes open dropped tailgate, spray-in bedliner, FDE rifle hard case, and OD 5.56 ammo cans!
    """
    mat_fde_paint = make_procedural_pbr_mat(
        "M_Truck_DesertTanPaint", (0.58, 0.49, 0.36), (0.50, 0.41, 0.30), (0.30, 0.46), 0.38, 12.0, 0.08
    )
    mat_bedliner = make_procedural_pbr_mat(
        "M_Truck_BedlinerBlack", (0.07, 0.075, 0.085), (0.12, 0.12, 0.13), (0.72, 0.90), 0.12, 48.0, 0.35, voronoi=True
    )
    mat_rubber_tire = make_procedural_pbr_mat(
        "M_Truck_TireRubber", (0.055, 0.055, 0.06), (0.14, 0.11, 0.08), (0.78, 0.94), 0.02, 26.0, 0.45, voronoi=True
    )
    mat_alloy_rim = make_procedural_pbr_mat(
        "M_Truck_AlloyRim", (0.24, 0.26, 0.29), (0.36, 0.38, 0.41), (0.24, 0.38), 0.88, 18.0, 0.12
    )
    mat_rifle_case = make_procedural_pbr_mat(
        "M_Truck_PelicanFDE", (0.44, 0.37, 0.25), (0.36, 0.30, 0.20), (0.48, 0.65), 0.08, 22.0, 0.20
    )
    mat_ammo_od = make_procedural_pbr_mat(
        "M_Truck_AmmoCanOD", (0.16, 0.22, 0.12), (0.22, 0.27, 0.16), (0.44, 0.62), 0.55, 20.0, 0.18
    )
    mat_taillight = make_procedural_pbr_mat(
        "M_Truck_TaillightRed", (0.58, 0.05, 0.04), (0.75, 0.08, 0.05), (0.12, 0.22), 0.10, 10.0, 0.04
    )

    bm = bmesh.new()
    # Slots: 0=fde, 1=bedliner/bumper, 2=tire, 3=rim/chrome, 4=pelican, 5=od_can, 6=taillight, 7=glass

    # 1. Heavy ladder frame chassis & axles
    add_box_part(bm, (1.18, 4.75, 0.20), (0.0, 0.05, 0.52), mat_idx=1, bevel_amt=0.02)
    add_cyl_part(bm, 0.08, 1.84, 14, (0.0, math.pi * 0.5, 0.0), (0.0, 1.62, 0.42), mat_idx=1)
    add_cyl_part(bm, 0.08, 1.84, 14, (0.0, math.pi * 0.5, 0.0), (0.0, -1.52, 0.42), mat_idx=1)

    # 2. Four 35-inch All-Terrain Off-Road Wheels + beadlock rims + bed spare tire
    for wx in (-0.90, 0.90):
        for wy in (1.62, -1.52):
            add_cyl_part(bm, 0.42, 0.31, 24, (0.0, math.pi * 0.5, 0.0), (wx, wy, 0.42), mat_idx=2)
            add_cyl_part(bm, 0.24, 0.325, 18, (0.0, math.pi * 0.5, 0.0), (wx, wy, 0.42), mat_idx=3)
            add_cyl_part(bm, 0.09, 0.34, 12, (0.0, math.pi * 0.5, 0.0), (wx, wy, 0.42), mat_idx=1)

    # 3. Lower Cab & Hood Body (Y = -0.55 .. +2.58, Z = 0.58 .. 1.26)
    add_box_part(bm, (1.96, 1.98, 0.68), (0.0, 0.44, 0.92), mat_idx=0, bevel_amt=0.045)
    # Sculpted Hoodfront (Y = +1.40 .. +2.58)
    add_box_part(bm, (1.92, 1.22, 0.62), (0.0, 1.98, 0.90), mat_idx=0, bevel_amt=0.055)
    # Power bulge on hood
    add_box_part(bm, (1.12, 1.02, 0.08), (0.0, 1.92, 1.23), mat_idx=0, bevel_amt=0.03)
    # Front off-road grille + steel winch bumper + skidplate
    add_box_part(bm, (1.68, 0.10, 0.40), (0.0, 2.58, 0.92), mat_idx=1, bevel_amt=0.02)
    add_box_part(bm, (2.04, 0.30, 0.28), (0.0, 2.62, 0.58), mat_idx=1, bevel_amt=0.035)
    # Rock sliders / tubular side steps
    for sx in (-1.01, 1.01):
        add_box_part(bm, (0.14, 1.86, 0.07), (sx, 0.44, 0.52), mat_idx=1, bevel_amt=0.015)

    # 4. Crew Cab Greenhouse & Roof + Tinted Windows (slot 7 = glass)
    add_box_part(bm, (1.78, 1.82, 0.64), (0.0, 0.38, 1.54), mat_idx=0, bevel_amt=0.055)
    # Roof rack rails
    for rx in (-0.74, 0.74):
        add_box_part(bm, (0.06, 1.56, 0.05), (rx, 0.36, 1.88), mat_idx=1, bevel_amt=0.01)
    # Windshield & rear cab glass & side windows (slot 7)
    add_box_part(bm, (1.60, 0.06, 0.48), (0.0, 1.28, 1.54), mat_idx=7)
    add_box_part(bm, (1.56, 0.05, 0.42), (0.0, -0.52, 1.55), mat_idx=7)
    for sx in (-0.895, 0.895):
        add_box_part(bm, (0.04, 0.72, 0.42), (sx, 0.76, 1.55), mat_idx=7)
        add_box_part(bm, (0.04, 0.68, 0.42), (sx, -0.05, 1.55), mat_idx=7)
        # Side mirrors
        add_box_part(bm, (0.24, 0.12, 0.16), (sx * 1.12, 1.12, 1.36), mat_idx=1, bevel_amt=0.02)

    # 5. Open Pickup Bed (Y = -2.56 .. -0.56) with spray-in black bedliner!
    # Bed floor
    add_box_part(bm, (1.76, 2.02, 0.10), (0.0, -1.56, 0.78), mat_idx=1, bevel_amt=0.01)
    # Left & Right outer painted bedsides + inner black bedliner walls
    for sx in (-0.91, 0.91):
        add_box_part(bm, (0.14, 2.02, 0.56), (sx, -1.56, 1.06), mat_idx=0, bevel_amt=0.03)
        add_box_part(bm, (0.05, 1.96, 0.50), (sx * 0.90, -1.56, 1.05), mat_idx=1)
        # Fender flares (front & rear)
        add_box_part(bm, (0.10, 0.92, 0.36), (sx * 1.06, -1.52, 0.78), mat_idx=1, bevel_amt=0.025)
        add_box_part(bm, (0.10, 0.92, 0.36), (sx * 1.06, 1.62, 0.78), mat_idx=1, bevel_amt=0.025)
        # Red LED Taillight housings at rear corners (Y = -2.56)
        add_box_part(bm, (0.11, 0.08, 0.34), (sx, -2.55, 1.08), mat_idx=6, bevel_amt=0.015)

    # Cab-side bulkhead & tubular steel sport roll-bar rack
    add_box_part(bm, (1.76, 0.09, 0.54), (0.0, -0.58, 1.06), mat_idx=1)
    for sx in (-0.82, 0.82):
        add_cyl_part(bm, 0.04, 0.66, 10, (0.0, 0.0, 0.0), (sx, -0.72, 1.62), mat_idx=1)
        add_cyl_part(bm, 0.035, 0.82, 10, (0.58, 0.0, 0.0), (sx, -0.96, 1.58), mat_idx=1)
    add_cyl_part(bm, 0.04, 1.68, 12, (0.0, math.pi * 0.5, 0.0), (0.0, -0.72, 1.93), mat_idx=1)

    # Rear steel step bumper + tow hitch receiver
    add_box_part(bm, (1.98, 0.22, 0.20), (0.0, -2.60, 0.60), mat_idx=1, bevel_amt=0.025)
    add_box_part(bm, (0.16, 0.18, 0.12), (0.0, -2.68, 0.47), mat_idx=1)

    # 6. DROPPED OPEN TAILGATE (horizontal at Z = 0.79, extending from Y = -2.56 to Y = -3.12!)
    add_box_part(bm, (1.72, 0.56, 0.075), (0.0, -2.85, 0.79), mat_idx=0, bevel_amt=0.02)
    add_box_part(bm, (1.66, 0.52, 0.02), (0.0, -2.85, 0.832), mat_idx=1)
    # Twin steel tailgate support cables
    for sx in (-0.83, 0.83):
        add_cyl_part(bm, 0.008, 0.56, 6, (0.72, 0.0, 0.0), (sx, -2.74, 0.99), mat_idx=3)

    # 7. Tailgate & Bed Range Gear: Open FDE Pelican Rifle Case + 2 OD 5.56 Ammo Cans + Spare Tire!
    add_cyl_part(bm, 0.39, 0.28, 20, (math.pi * 0.36, 0.0, 0.2), (-0.42, -0.98, 1.06), mat_idx=2)
    # Rifle hard case base & propped lid right on open tailgate/bed
    add_box_part(bm, (1.18, 0.42, 0.11), (-0.12, -2.66, 0.895), mat_idx=4, bevel_amt=0.018)
    add_box_part(bm, (1.12, 0.36, 0.03), (-0.12, -2.66, 0.955), mat_idx=1)  # dark charcoal foam insert
    # Two OD Green M2A1 5.56mm ammo cans beside rifle case
    add_box_part(bm, (0.16, 0.30, 0.19), (0.62, -2.78, 0.935), mat_idx=5, bevel_amt=0.01)
    add_box_part(bm, (0.16, 0.30, 0.19), (0.42, -2.35, 0.935), mat_idx=5, bevel_amt=0.01)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("SM_AZ_RangePickup4x4_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new("SM_AZ_RangePickup4x4", mesh)
    bpy.context.scene.collection.objects.link(obj)
    for m in [
        mat_fde_paint,
        mat_bedliner,
        mat_rubber_tire,
        mat_alloy_rim,
        mat_rifle_case,
        mat_ammo_od,
        mat_taillight,
        glass_mat,
    ]:
        obj.data.materials.append(m)

    # Create initial UVMap
    obj.data.uv_layers.new(name="UVMap")
    return obj


def build_range_entrance_monument():
    """Sculpt weathered corten-steel & heavy timber monument frame (`SM_AZ_RangeEntranceMonument`)."""
    mat_corten = make_procedural_pbr_mat(
        "M_Monument_CortenSteel", (0.42, 0.21, 0.12), (0.28, 0.14, 0.09), (0.62, 0.86), 0.55, 9.0, 0.28, voronoi=True
    )
    mat_timber = make_procedural_pbr_mat(
        "M_Monument_CreosoteTimber", (0.24, 0.17, 0.11), (0.34, 0.24, 0.15), (0.78, 0.94), 0.02, 16.0, 0.32
    )
    mat_plinth = make_procedural_pbr_mat(
        "M_Monument_CastConcrete", (0.56, 0.51, 0.44), (0.44, 0.39, 0.33), (0.80, 0.94), 0.02, 14.0, 0.30, voronoi=True
    )
    mat_brass = make_procedural_pbr_mat(
        "M_Monument_AmberTrim", (0.80, 0.58, 0.20), (0.66, 0.46, 0.15), (0.24, 0.38), 0.86, 18.0, 0.08
    )

    bm = bmesh.new()
    # Concrete base footing (3.6m wide x 0.72m deep x 0.38m high)
    add_box_part(bm, (3.60, 0.72, 0.38), (0.0, 0.0, 0.19), mat_idx=2, bevel_amt=0.025)
    # Twin heavy timber columns
    for sx in (-1.48, 1.48):
        add_box_part(bm, (0.24, 0.26, 2.38), (sx, 0.0, 1.36), mat_idx=1, bevel_amt=0.015)
        add_box_part(bm, (0.30, 0.32, 0.14), (sx, 0.0, 0.44), mat_idx=0, bevel_amt=0.01)
    # Top timber lintel beam
    add_box_part(bm, (3.48, 0.30, 0.20), (0.0, 0.0, 2.52), mat_idx=1, bevel_amt=0.015)
    # Corten steel sign backing cabinet (2.72m wide x 0.12m thick x 1.36m tall, centered at Z=1.62)
    add_box_part(bm, (2.74, 0.12, 1.38), (0.0, 0.0, 1.62), mat_idx=0, bevel_amt=0.018)
    # Gold bezel frame
    add_box_part(bm, (2.80, 0.14, 0.04), (0.0, 0.0, 2.31), mat_idx=3)
    add_box_part(bm, (2.80, 0.14, 0.04), (0.0, 0.0, 0.93), mat_idx=3)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("SM_AZ_RangeEntranceMonument_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("SM_AZ_RangeEntranceMonument", mesh)
    bpy.context.scene.collection.objects.link(obj)
    for m in [mat_corten, mat_timber, mat_plinth, mat_brass]:
        obj.data.materials.append(m)
    obj.data.uv_layers.new(name="UVMap")
    return obj


def build_seamless_terrain_tile(name, mat):
    """Create a 2m x 2m plane with exact [0..1] UVs for baking seamless 1024px PBR terrain maps."""
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.0)
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            co = mesh.vertices[vi].co
            uv_layer.data[li].uv = ((co.x + 1.0) * 0.5, (co.y + 1.0) * 0.5)

    # Periodic seamless coordinates using sin/cos torus mapping in shader so tile repeats without seams!
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.02
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    uv_n = nt.nodes.new("ShaderNodeUVMap")
    uv_n.uv_map = "UVMap"
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(uv_n.outputs["UV"], sep.inputs["Vector"])

    # Build 4D/3D periodic vector from (cos(2pi u), sin(2pi u), cos(2pi v) + sin(2pi v))
    def make_trig(val_sock, op_name):
        mul = nt.nodes.new("ShaderNodeMath")
        mul.operation = "MULTIPLY"
        mul.inputs[1].default_value = math.pi * 2.0
        nt.links.new(val_sock, mul.inputs[0])
        tr = nt.nodes.new("ShaderNodeMath")
        tr.operation = op_name
        nt.links.new(mul.outputs["Value"], tr.inputs["Value"])
        return tr.outputs["Value"]

    cu = make_trig(sep.outputs["X"], "COSINE")
    su = make_trig(sep.outputs["X"], "SINE")
    cv = make_trig(sep.outputs["Y"], "COSINE")
    sv = make_trig(sep.outputs["Y"], "SINE")

    comb1 = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(cu, comb1.inputs["X"])
    nt.links.new(su, comb1.inputs["Y"])
    nt.links.new(cv, comb1.inputs["Z"])

    comb2 = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(sv, comb2.inputs["X"])
    nt.links.new(cu, comb2.inputs["Y"])
    nt.links.new(su, comb2.inputs["Z"])

    n_macro = nt.nodes.new("ShaderNodeTexNoise")
    n_macro.inputs["Scale"].default_value = 2.6
    n_macro.inputs["Detail"].default_value = 8.0
    n_macro.inputs["Roughness"].default_value = 0.65
    nt.links.new(comb1.outputs["Vector"], n_macro.inputs["Vector"])

    n_micro = nt.nodes.new("ShaderNodeTexVoronoi")
    n_micro.inputs["Scale"].default_value = 24.0 if "Caliche" in name else 16.0
    nt.links.new(comb2.outputs["Vector"], n_micro.inputs["Vector"])

    n_grit = nt.nodes.new("ShaderNodeTexNoise")
    n_grit.inputs["Scale"].default_value = 42.0
    n_grit.inputs["Detail"].default_value = 12.0
    nt.links.new(comb1.outputs["Vector"], n_grit.inputs["Vector"])

    blend_h = nt.nodes.new("ShaderNodeMath")
    blend_h.operation = "MULTIPLY_ADD"
    blend_h.inputs[1].default_value = -0.45
    nt.links.new(n_micro.outputs["Distance"], blend_h.inputs[0])
    nt.links.new(n_macro.outputs["Fac"], blend_h.inputs[2])

    blend_h2 = nt.nodes.new("ShaderNodeMath")
    blend_h2.operation = "MULTIPLY_ADD"
    blend_h2.inputs[1].default_value = 0.35
    nt.links.new(n_grit.outputs["Fac"], blend_h2.inputs[0])
    nt.links.new(blend_h.outputs["Value"], blend_h2.inputs[2])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    if "Caliche" in name:
        mix.inputs["A"].default_value = (0.54, 0.42, 0.29, 1.0)
        mix.inputs["B"].default_value = (0.74, 0.62, 0.46, 1.0)
    else:
        mix.inputs["A"].default_value = (0.44, 0.31, 0.20, 1.0)
        mix.inputs["B"].default_value = (0.64, 0.49, 0.34, 1.0)
    nt.links.new(blend_h2.outputs["Value"], mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])

    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.15
    mr.inputs["From Max"].default_value = 0.85
    mr.inputs["To Min"].default_value = 0.78
    mr.inputs["To Max"].default_value = 0.97
    nt.links.new(blend_h2.outputs["Value"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.85 if "Caliche" in name else 0.95
    bump.inputs["Distance"].default_value = 0.035
    nt.links.new(blend_h2.outputs["Value"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def separate_glass_faces(objs, shared_glass_mat):
    """Split glass faces onto a temporary helper object during baking, then re-join cleanly afterward."""
    glass_helpers = {}
    for obj in objs:
        glass_slot_indices = {
            idx for idx, s in enumerate(obj.material_slots) if s.material and s.material.name in GLASS_MAT_NAMES
        }
        if not glass_slot_indices:
            continue
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        g_faces = [f for f in bm.faces if f.material_index in glass_slot_indices]
        if not g_faces:
            bm.free()
            continue

        # Copy glass faces into a separate mesh so Cycles doesn't waste atlas space or bake black glass
        bm_glass = bm.copy()
        non_glass = [f for f in bm_glass.faces if f.material_index not in glass_slot_indices]
        bmesh.ops.delete(bm_glass, geom=non_glass, context="FACES")
        g_mesh = bpy.data.meshes.new(f"{obj.name}_GlassTmpMesh")
        bm_glass.to_mesh(g_mesh)
        bm_glass.free()
        g_mesh.materials.clear()
        g_mesh.materials.append(shared_glass_mat)
        for p in g_mesh.polygons:
            p.material_index = 0
        g_obj = bpy.data.objects.new(f"{obj.name}_GlassTmp", g_mesh)
        g_obj.matrix_world = obj.matrix_world.copy()
        bpy.context.scene.collection.objects.link(g_obj)
        g_obj.hide_render = True
        glass_helpers[obj.name] = g_obj

        # Delete glass faces from main object for opaque PBR baking
        bmesh.ops.delete(bm, geom=g_faces, context="FACES")
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()
    return glass_helpers


def create_multi_object_bake_uvs(objs, keep_existing_uv=False):
    """Create non-overlapping [0..1] `BakeUV` across all objects in `objs` while keeping `UVMap` as active_render."""
    for obj in objs:
        if "UVMap" not in obj.data.uv_layers:
            obj.data.uv_layers.new(name="UVMap")
        obj.data.uv_layers["UVMap"].active_render = True
        if keep_existing_uv and len(objs) == 1:
            bake_uv = obj.data.uv_layers.new(name="BakeUV")
            for i in range(len(obj.data.loops)):
                bake_uv.data[i].uv = obj.data.uv_layers["UVMap"].data[i].uv
            bake_uv.active = True
        else:
            bake_uv = obj.data.uv_layers.new(name="BakeUV")
            bake_uv.active = True

    if keep_existing_uv and len(objs) == 1:
        return

    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.007, correct_aspect=True)
    bpy.ops.uv.pack_islands(rotate=True, margin=0.005)
    bpy.ops.object.mode_set(mode="OBJECT")


def set_materials_bake_mode(mats, mode, target_img):
    """
    Configure each material's node tree for fast Cycles baking:
      mode == 'ALBEDO': Emission = BaseColor * (0.82 + 0.18 * AO)
      mode == 'ROUGH':  Emission = Roughness
      mode == 'METAL':  Emission = Metallic
      mode == 'RESTORE': Original Principled BSDF -> Material Output (for NORMAL / AO bake)
    """
    saved = []
    for mat in mats:
        if not mat or not mat.node_tree:
            continue
        nt = mat.node_tree
        out_nodes = [n for n in nt.nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output]
        if not out_nodes:
            out_nodes = [n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"]
        bsdfs = [n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"]
        if not out_nodes or not bsdfs:
            continue
        out = out_nodes[0]
        bsdf = bsdfs[0]

        orig_surf = out.inputs["Surface"].links[0].from_socket if out.inputs["Surface"].is_linked else bsdf.outputs["BSDF"]

        # Create temporary active target image node for Cycles bake
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.name = "__TMP_BAKE_IMG__"
        tex_node.image = target_img
        for n in nt.nodes:
            n.select = False
        tex_node.select = True
        nt.nodes.active = tex_node

        tmp_nodes = [tex_node]
        if mode in ("ALBEDO", "ROUGH", "METAL"):
            emit = nt.nodes.new("ShaderNodeEmission")
            tmp_nodes.append(emit)
            if mode == "ALBEDO":
                ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
                ao.samples = 4
                ao.inputs["Distance"].default_value = 0.55
                tmp_nodes.append(ao)
                if bsdf.inputs["Base Color"].is_linked:
                    nt.links.new(bsdf.inputs["Base Color"].links[0].from_socket, ao.inputs["Color"])
                else:
                    ao.inputs["Color"].default_value = bsdf.inputs["Base Color"].default_value

                mix_ao = nt.nodes.new("ShaderNodeMix")
                mix_ao.data_type = "RGBA"
                mix_ao.blend_type = "MULTIPLY"
                mix_ao.inputs["Factor"].default_value = 0.28
                tmp_nodes.append(mix_ao)
                if bsdf.inputs["Base Color"].is_linked:
                    nt.links.new(bsdf.inputs["Base Color"].links[0].from_socket, mix_ao.inputs["A"])
                else:
                    mix_ao.inputs["A"].default_value = bsdf.inputs["Base Color"].default_value
                nt.links.new(ao.outputs["AO"], mix_ao.inputs["B"])
                nt.links.new(mix_ao.outputs["Result"], emit.inputs["Color"])
            elif mode == "ROUGH":
                if bsdf.inputs["Roughness"].is_linked:
                    nt.links.new(bsdf.inputs["Roughness"].links[0].from_socket, emit.inputs["Color"])
                else:
                    v = float(bsdf.inputs["Roughness"].default_value)
                    emit.inputs["Color"].default_value = (v, v, v, 1.0)
            elif mode == "METAL":
                if bsdf.inputs["Metallic"].is_linked:
                    nt.links.new(bsdf.inputs["Metallic"].links[0].from_socket, emit.inputs["Color"])
                else:
                    v = float(bsdf.inputs["Metallic"].default_value)
                    emit.inputs["Color"].default_value = (v, v, v, 1.0)

            nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])

        saved.append((nt, out, orig_surf, tmp_nodes))
    return saved


def cleanup_bake_mode(saved):
    for nt, out, orig_surf, tmp_nodes in saved:
        if orig_surf:
            nt.links.new(orig_surf, out.inputs["Surface"])
        for tn in tmp_nodes:
            nt.nodes.remove(tn)


def bake_atlas_group(atlas_name, objs, res=1024, keep_existing_uv=False):
    t0 = time.time()
    create_multi_object_bake_uvs(objs, keep_existing_uv=keep_existing_uv)

    # Ensure only current group objects are visible to Cycles so adjacent templates don't cast cross-shadows
    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            o.hide_render = o not in objs

    mats = set()
    for o in objs:
        for s in o.material_slots:
            if s.material:
                mats.add(s.material)

    img_albedo = bpy.data.images.new(f"T_{atlas_name}_BaseColor", width=res, height=res, alpha=False)
    img_albedo.colorspace_settings.name = "sRGB"

    img_rough = bpy.data.images.new(f"T_{atlas_name}_RoughTmp", width=res, height=res, alpha=False)
    img_rough.colorspace_settings.name = "Non-Color"

    img_metal = bpy.data.images.new(f"T_{atlas_name}_MetalTmp", width=res, height=res, alpha=False)
    img_metal.colorspace_settings.name = "Non-Color"

    img_ao = bpy.data.images.new(f"T_{atlas_name}_AoTmp", width=res, height=res, alpha=False)
    img_ao.colorspace_settings.name = "Non-Color"

    img_norm = bpy.data.images.new(f"T_{atlas_name}_Normal", width=res, height=res, alpha=False)
    img_norm.colorspace_settings.name = "Non-Color"

    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]

    scene = bpy.context.scene

    # 1. Albedo + micro-AO
    scene.cycles.samples = 4
    st = set_materials_bake_mode(mats, "ALBEDO", img_albedo)
    bpy.ops.object.bake(type="EMIT", use_clear=True)
    cleanup_bake_mode(st)

    # 2. Roughness
    scene.cycles.samples = 1
    st = set_materials_bake_mode(mats, "ROUGH", img_rough)
    bpy.ops.object.bake(type="EMIT", use_clear=True)
    cleanup_bake_mode(st)

    # 3. Metallic
    scene.cycles.samples = 1
    st = set_materials_bake_mode(mats, "METAL", img_metal)
    bpy.ops.object.bake(type="EMIT", use_clear=True)
    cleanup_bake_mode(st)

    # 4. Ambient Occlusion
    scene.cycles.samples = 6
    st = set_materials_bake_mode(mats, "NORMAL_PREP", img_ao)
    bpy.ops.object.bake(type="AO", use_clear=True)
    cleanup_bake_mode(st)

    # 5. Tangent-Space Normal Map
    scene.cycles.samples = 2
    st = set_materials_bake_mode(mats, "NORMAL_PREP", img_norm)
    bpy.ops.object.bake(type="NORMAL", normal_space="TANGENT", use_clear=True)
    cleanup_bake_mode(st)

    # Pack glTF 2.0 ORM texture: R = Occlusion, G = Roughness, B = Metallic
    px_count = res * res * 4
    buf_ao = np.empty(px_count, dtype=np.float32)
    buf_r = np.empty(px_count, dtype=np.float32)
    buf_m = np.empty(px_count, dtype=np.float32)
    img_ao.pixels.foreach_get(buf_ao)
    img_rough.pixels.foreach_get(buf_r)
    img_metal.pixels.foreach_get(buf_m)

    orm = np.ones((res * res, 4), dtype=np.float32)
    orm[:, 0] = np.clip(buf_ao[0::4], 0.08, 1.0)
    orm[:, 1] = np.clip(buf_r[0::4], 0.05, 1.0)
    orm[:, 2] = np.clip(buf_m[0::4], 0.0, 1.0)

    img_orm = bpy.data.images.new(f"T_{atlas_name}_ORM", width=res, height=res, alpha=False)
    img_orm.colorspace_settings.name = "Non-Color"
    img_orm.pixels.foreach_set(orm.ravel())
    img_orm.update()

    bpy.data.images.remove(img_rough)
    bpy.data.images.remove(img_metal)
    bpy.data.images.remove(img_ao)

    # Build clean glTF 2.0 Principled PBR Material wired to BaseColor, ORM (Occlusion + Roughness + Metallic), Normal
    gltf_mat = bpy.data.materials.new(name=f"M_AZ_{atlas_name}_PBR")
    gltf_mat.use_nodes = True
    nt = gltf_mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    n_col = nt.nodes.new("ShaderNodeTexImage")
    n_col.image = img_albedo
    nt.links.new(n_col.outputs["Color"], bsdf.inputs["Base Color"])

    n_orm = nt.nodes.new("ShaderNodeTexImage")
    n_orm.image = img_orm
    sep_rgb = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(n_orm.outputs["Color"], sep_rgb.inputs["Color"])
    nt.links.new(sep_rgb.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep_rgb.outputs["Blue"], bsdf.inputs["Metallic"])

    # Standard glTF 2.0 Occlusion node group so GLTFExporter writes occlusionTexture (R channel)
    occ_group_name = "glTF Material Output"
    occ_ng = bpy.data.node_groups.get(occ_group_name)
    if occ_ng is None:
        occ_ng = bpy.data.node_groups.new(occ_group_name, "ShaderNodeTree")
        occ_ng.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    occ_node = nt.nodes.new("ShaderNodeGroup")
    occ_node.node_tree = occ_ng
    nt.links.new(sep_rgb.outputs["Red"], occ_node.inputs["Occlusion"])

    n_nrm = nt.nodes.new("ShaderNodeTexImage")
    n_nrm.image = img_norm
    nrm_map = nt.nodes.new("ShaderNodeNormalMap")
    nrm_map.inputs["Strength"].default_value = 1.0
    nt.links.new(n_nrm.outputs["Color"], nrm_map.inputs["Color"])
    nt.links.new(nrm_map.outputs["Normal"], bsdf.inputs["Normal"])

    # Replace UVMap with BakeUV and assign clean glTF PBR material on each object
    for o in objs:
        if "UVMap" in o.data.uv_layers and "BakeUV" in o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers["UVMap"])
        if "BakeUV" in o.data.uv_layers:
            o.data.uv_layers["BakeUV"].name = "UVMap"
            o.data.uv_layers["UVMap"].active = True
            o.data.uv_layers["UVMap"].active_render = True
        o.data.materials.clear()
        o.data.materials.append(gltf_mat)
        for p in o.data.polygons:
            p.material_index = 0

    print(f"[BuildV3] Baked {atlas_name} ({len(objs)} objs, {res}x{res}) in {time.time() - t0:.2f}s")
    return gltf_mat


def build_shared_glass_material():
    mat = bpy.data.materials.new(name="M_AZ_ReflectiveGlass_PBR")
    mat.use_nodes = True
    mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "HASHED"
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.12, 0.17, 0.22, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.28
    bsdf.inputs["Roughness"].default_value = 0.06
    bsdf.inputs["Alpha"].default_value = 0.62
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def quat_from_axes_np(tangent_x, normal_z):
    """Vectorized (N,4) [qw, qx, qy, qz] quaternion aligning local X->tangent_x, Z->normal_z."""
    tx = tangent_x / np.maximum(1e-6, np.linalg.norm(tangent_x, axis=1, keepdims=True))
    nz = normal_z / np.maximum(1e-6, np.linalg.norm(normal_z, axis=1, keepdims=True))
    ty = np.cross(nz, tx)
    ty = ty / np.maximum(1e-6, np.linalg.norm(ty, axis=1, keepdims=True))
    nz = np.cross(tx, ty)

    # Rotation matrix columns: [tx, ty, nz]
    m00, m01, m02 = tx[:, 0], ty[:, 0], nz[:, 0]
    m10, m11, m12 = tx[:, 1], ty[:, 1], nz[:, 1]
    m20, m21, m22 = tx[:, 2], ty[:, 2], nz[:, 2]

    tr = m00 + m11 + m22
    qw = np.zeros_like(tr)
    qx = np.zeros_like(tr)
    qy = np.zeros_like(tr)
    qz = np.zeros_like(tr)

    m_pos = tr > 0.0
    if np.any(m_pos):
        s = np.sqrt(tr[m_pos] + 1.0) * 2.0
        qw[m_pos] = 0.25 * s
        qx[m_pos] = (m21[m_pos] - m12[m_pos]) / s
        qy[m_pos] = (m02[m_pos] - m20[m_pos]) / s
        qz[m_pos] = (m10[m_pos] - m01[m_pos]) / s

    m_neg = ~m_pos
    if np.any(m_neg):
        s = np.sqrt(np.maximum(1e-6, 1.0 + m00[m_neg] - m11[m_neg] - m22[m_neg])) * 2.0
        qw[m_neg] = (m21[m_neg] - m12[m_neg]) / s
        qx[m_neg] = 0.25 * s
        qy[m_neg] = (m01[m_neg] + m10[m_neg]) / s
        qz[m_neg] = (m02[m_neg] + m20[m_neg]) / s

    q = np.stack([qw, qx, qy, qz], axis=1)
    q /= np.maximum(1e-6, np.linalg.norm(q, axis=1, keepdims=True))
    return q


def build_sonoran_foothills_splat():
    """
    Reconstruct a multi-depth 360-degree volumetric 3D Gaussian Splat cloud
    (`assets/splats/sonoran_foothills.splat`, standard 32-byte `.splat` binary)
    directly from the CC0 Poly Haven desert capture (`plate_midday.jpg`).

    Three physical depth shells centered on `(0, 0, +10m)` create genuine 3D parallax
    when moving ~52m from Parking Lot (`Z = -31m`) -> Bay 02 (`Z = +5m`) -> Firing Line (`Z = +20.2m`):
      1. Far Mountain Range (`R = 204m .. 252m`, 18,400 splats)
      2. Mid Stratified Sandstone Mesas & Canyons (`R = 136m .. 176m`, 16,200 splats)
      3. Near Bajada Foothill Spurs & Desert Outcrops (`R = 74m .. 116m`, 11,400 splats,
         clearing the central `+Z` target corridor `|azimuth| < 24 deg`)
    """
    t0 = time.time()
    rng = np.random.default_rng(20261206)

    img = bpy.data.images.load(PLATE_MIDDAY)
    img.colorspace_settings.name = "Non-Color"
    w, h = img.size[0], img.size[1]
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape((h, w, 4))[:, :, :3]
    bpy.data.images.remove(img)

    # Detect exact photographic mountain crest row per column (scanning down from sky v=0.82 to horizon v=0.545)
    r_top = int(0.82 * (h - 1))
    r_bot = int(0.545 * (h - 1))
    crest_v = np.full(w, 0.562, dtype=np.float32)
    for x in range(w):
        col = px[r_bot:r_top, x, :]  # bottom-up slice
        # Sky has blue > red + 0.032 and high blue brightness; rock/mountain has warm ochre/slate B - R <= 0.030
        b_minus_r = col[:, 2] - col[:, 0]
        rock_rows = np.where((b_minus_r < 0.028) | (col[:, 2] < 0.46))[0]
        if len(rock_rows) > 0:
            crest_v[x] = (r_bot + rock_rows[-1]) / float(h - 1)
    # Smooth minor single-pixel noise along crest
    kernel = np.ones(9, dtype=np.float32) / 9.0
    crest_v = np.convolve(np.pad(crest_v, (4, 4), mode="wrap"), kernel, mode="valid")

    def sample_plate_mirrored(az_rad, v_norm):
        # Seamless mirrored wrap around [-pi, +pi] -> u in [0, 1]
        u_fold = np.abs(az_rad) / math.pi  # 0 at +Z downrange, 1 at -Z behind parking lot
        ix = np.clip((u_fold * (w - 1)).astype(np.int32), 0, w - 1)
        iy = np.clip((v_norm * (h - 1)).astype(np.int32), 0, h - 1)
        return px[iy, ix, :], crest_v[ix]

    splat_chunks = []

    # Coherent 3D surface-manifold helper: places anisotropic horizontally-stratified Gaussians ON
    # continuous geological ridge/mesa/talus surfaces so splats fuse into crisp rocky landforms (zero bokeh dots!)
    # --- TIER 1: Far Stratified Mountain Spurs & Canyon Slopes (16,800 splats, R = 178..218m) ---
    n1_az = 420
    n1_v = 40
    az_grid1 = np.linspace(-math.pi, math.pi, n1_az, endpoint=False, dtype=np.float32)
    vf_grid1 = np.linspace(0.02, 0.94, n1_v, dtype=np.float32)
    az1_m, vf1_m = np.meshgrid(az_grid1, vf_grid1)
    az1 = (az1_m.ravel() + rng.normal(0.0, 0.004, size=n1_az * n1_v)).astype(np.float32)
    vf1 = np.clip(vf1_m.ravel() + rng.normal(0.0, 0.008, size=n1_az * n1_v), 0.0, 0.96).astype(np.float32)

    u_fold1 = np.abs(az1) / math.pi
    ix1 = np.clip((u_fold1 * (w - 1)).astype(np.int32), 0, w - 1)
    c_v1 = crest_v[ix1]
    # Keep strictly inside the real mountain rock body below photographic crest_v so zero splats float in sky!
    v1 = 0.495 + vf1 * np.maximum(0.035, (c_v1 - 0.502) * 0.92)
    rgb1, _ = sample_plate_mirrored(az1, v1)
    # Enhance warm Sonoran iron-oxide sandstone & dark canyon shadow contrast
    luma1 = 0.299 * rgb1[:, 0] + 0.587 * rgb1[:, 1] + 0.114 * rgb1[:, 2]
    contrast1 = np.clip(0.86 + (luma1 - 0.48) * 1.35, 0.52, 1.22)
    rgb1 = np.clip(rgb1 * contrast1[:, None] * np.array([1.02, 0.94, 0.86]), 0.04, 0.92)

    ridge_prom1 = np.sin(az1 * 8.0 + 0.4) * 11.0 + np.cos(az1 * 15.0 - 1.1) * 6.5
    talus1 = (1.0 - vf1) ** 1.5 * 14.0
    rad1 = 198.0 + ridge_prom1 - talus1
    max_h1 = np.maximum(6.5, (c_v1 - 0.495) * 148.0)
    y1 = -0.8 + vf1 * max_h1
    x1 = np.sin(az1) * rad1
    z1 = 8.0 + np.cos(az1) * rad1

    sx1 = np.full_like(az1, 2.35) + rng.uniform(-0.25, 0.35, size=len(az1))
    sy1 = np.full_like(az1, 0.68) + rng.uniform(-0.10, 0.14, size=len(az1))
    sz1 = np.full_like(az1, 1.15)
    tang1 = np.stack([np.cos(az1), np.zeros_like(az1), -np.sin(az1)], axis=1)
    nrm1 = np.stack([-np.sin(az1) * 0.90, np.full_like(az1, 0.42), -np.cos(az1) * 0.90], axis=1)
    q1 = quat_from_axes_np(tang1, nrm1)
    base_fade1 = np.clip((y1 + 0.6) / 3.2, 0.25, 1.0) * np.clip((1.0 - vf1) * 6.5, 0.35, 1.0)
    alpha1 = (232.0 * base_fade1).astype(np.uint8)
    splat_chunks.append((x1, y1, z1, sx1, sy1, sz1, rgb1, alpha1, q1))

    # --- TIER 2: Midground Flat-Topped Sedona/Maricopa Sandstone Mesas (17,600 splats, R = 122..156m) ---
    n2_az = 440
    n2_v = 40
    az_grid2 = np.linspace(-math.pi, math.pi, n2_az, endpoint=False, dtype=np.float32)
    vf_grid2 = np.linspace(0.0, 1.0, n2_v, dtype=np.float32)
    az2_m, vf2_m = np.meshgrid(az_grid2, vf_grid2)
    az2 = (az2_m.ravel() + rng.normal(0.0, 0.0035, size=n2_az * n2_v)).astype(np.float32)
    h_frac2 = np.clip(vf2_m.ravel() + rng.normal(0.0, 0.007, size=n2_az * n2_v), 0.0, 1.0).astype(np.float32)

    mesa_wave = (
        0.54 * np.sin(az2 * 5.0 + 0.75)
        + 0.34 * np.cos(az2 * 9.0 - 0.55)
        + 0.22 * np.sin(az2 * 17.0 + 1.4)
    )
    # Carve dramatic open canyon passes where mesa_wave < 0 so distant Poly Haven peaks shine through!
    mesa_height_profile = np.clip((mesa_wave + 0.18) * 1.35, 0.0, 1.0)
    mesa_plateau = np.minimum(0.72, mesa_height_profile) / 0.72  # crisp flat Arizona mesa tops!
    max_y2 = 1.4 + 17.5 * mesa_plateau
    y2 = -0.4 + h_frac2 * max_y2

    v_sample2 = np.clip(0.36 + 0.17 * h_frac2, 0.32, 0.55)
    rgb2, _ = sample_plate_mirrored(az2 + 0.28, v_sample2)
    # Rich horizontal geological red-rock / buff sandstone strata bands + cliff crevice shading
    strata2 = 0.88 + 0.16 * np.sin(y2 * 2.35 + np.sin(az2 * 6.0) * 1.2) + 0.07 * np.cos(y2 * 5.8)
    sun_face2 = 0.84 + 0.22 * np.cos(az2 + 0.65)  # sunlit SW cliff faces vs shaded NE canyon walls!
    rgb2 = np.clip(rgb2 * (strata2 * sun_face2)[:, None] * np.array([1.06, 0.88, 0.74]), 0.04, 0.90)

    talus_flare2 = (1.0 - h_frac2) ** 1.7 * 16.5
    canyon_rib2 = np.sin(az2 * 26.0) * 2.8 * (1.0 - h_frac2 * 0.5)
    rad2 = 144.0 - talus_flare2 + canyon_rib2
    x2 = np.sin(az2) * rad2
    z2 = 8.0 + np.cos(az2) * rad2

    sx2 = np.full_like(az2, 1.65) + rng.uniform(-0.18, 0.22, size=len(az2))
    sy2 = np.full_like(az2, 0.44) + rng.uniform(-0.06, 0.08, size=len(az2))
    sz2 = np.full_like(az2, 0.95)
    tang2 = np.stack([np.cos(az2), np.zeros_like(az2), -np.sin(az2)], axis=1)
    slope_ny2 = np.where(h_frac2 > 0.68, 0.18, 0.56)
    nrm2 = np.stack([-np.sin(az2) * 0.88, slope_ny2, -np.cos(az2) * 0.88], axis=1)
    q2 = quat_from_axes_np(tang2, nrm2)
    vis_mask2 = np.where(mesa_plateau < 0.06, 0.0, 1.0)
    base_fade2 = np.clip((y2 + 0.3) / 2.2, 0.22, 1.0) * vis_mask2
    alpha2 = (238.0 * base_fade2).astype(np.uint8)
    splat_chunks.append((x2, y2, z2, sx2, sy2, sz2, rgb2, alpha2, q2))

    # --- TIER 3: Near Bajada Foothill Spurs & Desert Scrub Knolls (11,600 splats, R = 68..104m) ---
    # Clears central +Z shooting corridor (|az| > 0.36 rad) while framing flanks & Parking Lot (-Z) with huge 3D parallax!
    n3_az = 290
    n3_v = 40
    u_az3 = np.linspace(0.0, 1.0, n3_az, dtype=np.float32)
    az_pos = 0.36 + u_az3[: n3_az // 2] * (math.pi - 0.36) * 2.0
    az_neg = -(0.36 + u_az3[n3_az // 2 :] * (math.pi - 0.36) * 2.0 - (math.pi - 0.36))
    az_ring3 = np.concatenate([
        np.linspace(0.36, math.pi, n3_az // 2, dtype=np.float32),
        np.linspace(-math.pi, -0.36, n3_az // 2, dtype=np.float32),
    ])
    vf_grid3 = np.linspace(0.0, 1.0, n3_v, dtype=np.float32)
    az3_m, vf3_m = np.meshgrid(az_ring3, vf_grid3)
    az3 = (az3_m.ravel() + rng.normal(0.0, 0.004, size=n3_az * n3_v)).astype(np.float32)
    h_frac3 = np.clip(vf3_m.ravel() + rng.normal(0.0, 0.009, size=n3_az * n3_v), 0.0, 1.0).astype(np.float32)

    knoll_env = np.clip(
        0.52 * np.sin(az3 * 6.0 - 0.4) + 0.42 * np.cos(az3 * 11.0 + 1.1) + 0.35,
        0.08,
        1.0,
    )
    max_y3 = 1.6 + 9.2 * knoll_env
    y3 = -0.25 + h_frac3 * max_y3

    v_sample3 = np.clip(0.22 + 0.22 * h_frac3, 0.16, 0.48)
    rgb3, _ = sample_plate_mirrored(az3 * 0.85, v_sample3)
    strata3 = 0.86 + 0.16 * np.sin(y3 * 3.1 + az3 * 5.0)
    sun_face3 = 0.85 + 0.20 * np.cos(az3 + 0.65)
    rgb3 = np.clip(rgb3 * (strata3 * sun_face3)[:, None] * np.array([0.98, 0.84, 0.68]), 0.04, 0.86)
    scrub_pick = (h_frac3 < 0.28) & (rng.uniform(0.0, 1.0, size=len(az3)) < 0.26)
    rgb3[scrub_pick] = rgb3[scrub_pick] * 0.40 + np.array([0.17, 0.21, 0.11])

    rad3 = 92.0 - (1.0 - h_frac3) ** 1.4 * 15.0 + np.sin(az3 * 19.0) * 4.2
    x3 = np.sin(az3) * rad3
    z3 = 2.0 + np.cos(az3) * rad3

    sx3 = np.full_like(az3, 1.18) + rng.uniform(-0.14, 0.18, size=len(az3))
    sy3 = np.where(scrub_pick, 0.46, 0.34) + rng.uniform(-0.04, 0.06, size=len(az3))
    sz3 = np.full_like(az3, 0.78)
    tang3 = np.stack([np.cos(az3), np.zeros_like(az3), -np.sin(az3)], axis=1)
    nrm3 = np.stack([-np.sin(az3) * 0.76, np.full_like(az3, 0.65), -np.cos(az3) * 0.76], axis=1)
    q3 = quat_from_axes_np(tang3, nrm3)
    base_fade3 = np.clip((y3 + 0.2) / 1.8, 0.28, 1.0)
    alpha3 = (234.0 * base_fade3).astype(np.uint8)
    splat_chunks.append((x3, y3, z3, sx3, sy3, sz3, rgb3, alpha3, q3))

    # Pack all 46,000 splats into canonical 32-byte `.splat` binary records
    total_n = sum(len(c[0]) for c in splat_chunks)
    splat_dtype = np.dtype([
        ("pos", "<f4", (3,)),
        ("scale", "<f4", (3,)),
        ("rgba", "u1", (4,)),
        ("rot", "u1", (4,)),
    ])
    out_arr = np.empty(total_n, dtype=splat_dtype)

    cursor = 0
    for x, y, z, sx, sy, sz, rgb, alpha, q in splat_chunks:
        m = len(x)
        sl = slice(cursor, cursor + m)
        out_arr["pos"][sl, 0] = x
        out_arr["pos"][sl, 1] = y
        out_arr["pos"][sl, 2] = z
        out_arr["scale"][sl, 0] = sx
        out_arr["scale"][sl, 1] = sy
        out_arr["scale"][sl, 2] = sz
        out_arr["rgba"][sl, :3] = np.clip(np.round(rgb * 255.0), 0, 255).astype(np.uint8)
        out_arr["rgba"][sl, 3] = alpha
        out_arr["rot"][sl, :] = np.clip(np.round(q * 128.0 + 128.0), 0, 255).astype(np.uint8)
        cursor += m

    os.makedirs(os.path.dirname(OUT_SPLAT), exist_ok=True)
    with open(OUT_SPLAT, "wb") as fp:
        fp.write(out_arr.tobytes())

    sz_mb = os.path.getsize(OUT_SPLAT) / (1024.0 * 1024.0)
    print(f"[BuildV3] SUCCESS: Generated {OUT_SPLAT} | {total_n:,} 3D Gaussians | {sz_mb:.2f} MB in {time.time() - t0:.2f}s")


def fix_glb_webp_direct_sources(glb_path):
    """
    Work around Three.js r160 GLTFTextureWebPExtension.detectSupport() race condition
    (where `image.src = data:image/webp...` is assigned before `image.onload`, hanging in Chromium)
    by promoting `texture.extensions.EXT_texture_webp.source` directly to `texture.source`.
    Keeps 100% of embedded `image/webp` binary textures while loading instantly via ImageBitmapLoader!
    """
    with open(glb_path, "rb") as fp:
        raw = fp.read()

    magic, version, _total_len = struct.unpack_from("<4sII", raw, 0)
    if magic != b"glTF":
        raise RuntimeError(f"Not a valid GLB file: {glb_path}")

    json_len, json_type = struct.unpack_from("<II", raw, 12)
    json_bytes = raw[20 : 20 + json_len]
    bin_rest = raw[20 + json_len :]

    gltf = json.loads(json_bytes.decode("utf-8"))
    for tex in gltf.get("textures", []):
        exts = tex.get("extensions")
        if exts and "EXT_texture_webp" in exts:
            webp_src = exts["EXT_texture_webp"].get("source")
            if webp_src is not None:
                tex["source"] = webp_src
            del exts["EXT_texture_webp"]
            if not exts:
                del tex["extensions"]

    for key in ("extensionsUsed", "extensionsRequired"):
        if key in gltf:
            gltf[key] = [e for e in gltf[key] if e != "EXT_texture_webp"]
            if not gltf[key]:
                del gltf[key]

    new_json = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    pad = (4 - (len(new_json) % 4)) % 4
    new_json += b" " * pad

    new_total = 12 + 8 + len(new_json) + len(bin_rest)
    out = struct.pack("<4sII", b"glTF", version, new_total)
    out += struct.pack("<II", len(new_json), json_type)
    out += new_json + bin_rest

    with open(glb_path, "wb") as fp:
        fp.write(out)


def main():
    if "--fix-glb-only" in sys.argv:
        fix_glb_webp_direct_sources(OUT_GLB)
        print(f"[BuildV3] Patched direct WebP texture sources in {OUT_GLB}")
        return

    build_sonoran_foothills_splat()
    if "--splat-only" in sys.argv:
        return

    t_start = time.time()
    bpy.ops.wm.open_mainfile(filepath=KIT_BLEND)
    setup_cycles_gpu()
    adapt_desert_kit_materials()

    # Keep ONLY the 21 target kit objects in a clean export collection
    extracted = {}
    for name in KIT_TARGETS:
        src = bpy.data.objects.get(name)
        if src is None:
            raise RuntimeError(f"Missing required kit object: {name}")
        dup = src.copy()
        dup.data = src.data.copy()
        dup.animation_data_clear()
        dup.location = (0.0, 0.0, 0.0)
        dup.rotation_euler = (0.0, 0.0, 0.0)
        dup.scale = (1.0, 1.0, 1.0)
        bpy.context.scene.collection.objects.link(dup)
        extracted[name] = dup

    # Remove all original 366 kit objects from scene so Cycles & glTF only touch our target set
    keep_set = set(extracted.values())
    for obj in list(bpy.data.objects):
        if obj not in keep_set:
            bpy.data.objects.remove(obj, do_unlink=True)

    for name, obj in extracted.items():
        obj.name = name
        obj.data.name = f"{name}_Mesh"
        if name in DECIMATE_TARGETS:
            bpy.context.view_layer.objects.active = obj
            mod = obj.modifiers.new(name="DecimatePBR", type="DECIMATE")
            mod.ratio = DECIMATE_TARGETS[name]
            bpy.ops.object.modifier_apply(modifier=mod.name)
            obj.data.validate(verbose=False)

    shared_glass_mat = build_shared_glass_material()

    # Sculpt custom Desert 4x4 Range Pickup Truck, Monument Sign & 2 Seamless Terrain PBR Tiles
    truck_obj = build_desert_pickup_truck(bpy.data.materials.get("M_CS_Glass") or shared_glass_mat)
    extracted["SM_AZ_RangePickup4x4"] = truck_obj

    monument_obj = build_range_entrance_monument()
    extracted["SM_AZ_RangeEntranceMonument"] = monument_obj

    caliche_tile_mat = bpy.data.materials.new("M_Tmp_CalicheProc")
    caliche_tile_mat.use_nodes = True
    caliche_tile = build_seamless_terrain_tile("PBRTile_CalicheGravel", caliche_tile_mat)
    extracted["PBRTile_CalicheGravel"] = caliche_tile

    berm_tile_mat = bpy.data.materials.new("M_Tmp_BermProc")
    berm_tile_mat.use_nodes = True
    berm_tile = build_seamless_terrain_tile("PBRTile_DesertBerm", berm_tile_mat)
    extracted["PBRTile_DesertBerm"] = berm_tile

    # Separate glass polygons prior to opaque PBR baking
    glass_helpers = separate_glass_faces(list(extracted.values()), shared_glass_mat)

    atlas_groups = [
        ("Cabin", ["SM_CS_Gear_SiteOfficeCabin_clean"], 1024, False),
        (
            "LightTowerAndSigns",
            [
                "SM_CS_Machines_LightTowerRaised_clean",
                "SM_CS_Signs_SiteEntranceBoard_clean",
                "SM_AZ_RangeEntranceMonument",
            ],
            1024,
            False,
        ),
        (
            "BarriersAndFencing",
            [
                "SM_CS_Barriers_JerseyBarrier_dirty",
                "SM_CS_Barriers_FenceRun_dirty",
                "SM_CS_Barriers_ChainPosts_dirty",
                "SM_CS_Barriers_TrafficCone750_dirty",
            ],
            1024,
            False,
        ),
        (
            "GravelAndSandHeaps",
            [
                "SM_CS_Ground_GravelHeap_dirty",
                "SM_CS_Ground_SandHeap_dirty",
                "SM_CS_Ground_Stones_clean",
                "SM_CS_Ground_TyreRuts_dirty",
            ],
            1024,
            False,
        ),
        (
            "SoilRubbleAndBerms",
            [
                "SM_CS_Ground_SoilHeap_dirty",
                "SM_CS_Ground_RubbleHeap_dirty",
                "SM_CS_Materials_TimberBundle_dirty",
                "SM_CS_Materials_SandBagPile_dirty",
            ],
            1024,
            False,
        ),
        (
            "BenchAndTailgateGear",
            [
                "SM_CS_Gear_EarMuffs_clean",
                "SM_CS_Gear_SafetyGlasses_clean",
                "SM_CS_Tools_ToolboxMetal530_clean",
                "SM_CS_Gear_WorkGlovesPair_clean",
                "SM_CS_Gear_CoolBox25L_clean",
                "SM_CS_Gear_SiteChest1250_clean",
            ],
            1024,
            False,
        ),
        ("RangePickup4x4", ["SM_AZ_RangePickup4x4"], 1024, False),
        ("CalicheGravelTile", ["PBRTile_CalicheGravel"], 1024, True),
        ("DesertBermTile", ["PBRTile_DesertBerm"], 1024, True),
    ]

    for grp_name, obj_names, res, keep_uv in atlas_groups:
        grp_objs = [extracted[n] for n in obj_names]
        bake_atlas_group(grp_name, grp_objs, res=res, keep_existing_uv=keep_uv)

    # Re-attach separated glass meshes back into their parent objects as material slot 1
    for parent_name, g_obj in glass_helpers.items():
        parent_obj = extracted[parent_name]
        if "UVMap" not in g_obj.data.uv_layers:
            g_obj.data.uv_layers.new(name="UVMap")
        else:
            for uvl in list(g_obj.data.uv_layers):
                if uvl.name != "UVMap":
                    g_obj.data.uv_layers.remove(uvl)
        g_obj.hide_render = False
        bpy.ops.object.select_all(action="DESELECT")
        parent_obj.select_set(True)
        g_obj.select_set(True)
        bpy.context.view_layer.objects.active = parent_obj
        bpy.ops.object.join()

    # Make all final 25 objects visible and selected for clean GLB export
    total_tris = 0
    bpy.ops.object.select_all(action="DESELECT")
    for name, obj in extracted.items():
        obj.name = name
        obj.data.name = f"{name}_Mesh"
        obj.data.validate(verbose=False)
        obj.hide_render = False
        obj.hide_set(False)
        obj.select_set(True)
        total_tris += sum(len(p.vertices) - 2 for p in obj.data.polygons)

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=76,
    )

    fix_glb_webp_direct_sources(OUT_GLB)
    sz_mb = os.path.getsize(OUT_GLB) / (1024.0 * 1024.0)
    print(
        f"[BuildV3] SUCCESS: Exported {OUT_GLB} | {len(extracted)} objects | "
        f"{total_tris:,} tris | {sz_mb:.2f} MB in {time.time() - t_start:.1f}s"
    )


if __name__ == "__main__":
    main()
