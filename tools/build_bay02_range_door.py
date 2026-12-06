#!/usr/bin/env python3
"""
Sculpt & export `assets/models/bay02_range_door_portal.glb` in Blender 5.3.0.

Builds the Bay 02 Armored Firing-Bay Sectional Blast Door & Firing Booth Portal:
- Heavy reinforced steel portal frame, jamb columns, lintel girder & bolted gussets
- Overhead angled AR500 ballistic baffle soffit louvers & roll-up hood
- Beveled floor threshold with 3D diagonal yellow/black caution hazard chevrons
- Twin vertical hydraulic lift cylinders (`Portal_HydraulicCylinders` + telescoping `HydraulicRod_L` / `HydraulicRod_R`)
- Dual range-status beacon assemblies (`Beacon_Housing`, `Beacon_SafeLens`, `Beacon_HotLens`)
- 4 articulated horizontal ribbed blast-door panels (`DoorPanel_0..3`) that smoothly roll/retract overhead

Coordinate contract (exported with `export_yup=True` for Three.js):
- Three.js +X = Blender +X (portal centered at X = 0, clear opening X = -6.20 .. +6.20m)
- Three.js +Y = Blender +Z (floor at Y = 0.00m, clear opening Y = 0.00 .. +5.76m, overall height 8.25m)
- Three.js +Z = Blender -Y (downrange); Blender +Y = Three.js -Z (studio interior face toward M4 muzzle)
"""

import json
import math
import os
import struct
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector


OUT_REL = os.path.join("assets", "models", "bay02_range_door_portal.glb")


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def make_mat(name, rgba, metallic=0.0, roughness=0.5, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


class MeshBuilder:
    """Collects bmesh geometry in Blender Z-up coordinates for a single-material mesh."""

    def __init__(self, name, material):
        self.name = name
        self.material = material
        self.bm = bmesh.new()

    def add_box(self, cx, cy, cz, sx, sy, sz, bevel=0.0, rot_euler=(0.0, 0.0, 0.0)):
        bm_tmp = bmesh.new()
        bmesh.ops.create_cube(bm_tmp, size=1.0)
        bmesh.ops.scale(bm_tmp, vec=(sx, sy, sz), verts=bm_tmp.verts)
        if bevel > 0.0:
            bmesh.ops.bevel(
                bm_tmp,
                geom=list(bm_tmp.edges),
                offset=bevel,
                segments=1,
                profile=0.5,
                affect="EDGES",
            )
        rot_m = Matrix.Identity(4)
        if any(abs(a) > 1e-6 for a in rot_euler):
            rx, ry, rz = rot_euler
            rot_m = (
                Matrix.Rotation(rz, 4, "Z")
                @ Matrix.Rotation(ry, 4, "Y")
                @ Matrix.Rotation(rx, 4, "X")
            )
        xform = Matrix.Translation((cx, cy, cz)) @ rot_m
        bmesh.ops.transform(bm_tmp, matrix=xform, verts=bm_tmp.verts)
        self._merge_from(bm_tmp)
        bm_tmp.free()

    def add_cylinder(self, cx, cy, cz, radius, depth, segs=16, axis="Z", cap_ends=True):
        bm_tmp = bmesh.new()
        bmesh.ops.create_cone(
            bm_tmp,
            cap_ends=cap_ends,
            cap_tris=True,
            segments=segs,
            radius1=radius,
            radius2=radius,
            depth=depth,
        )
        rot_m = Matrix.Identity(4)
        if axis == "X":
            rot_m = Matrix.Rotation(math.pi * 0.5, 4, "Y")
        elif axis == "Y":
            rot_m = Matrix.Rotation(math.pi * 0.5, 4, "X")
        xform = Matrix.Translation((cx, cy, cz)) @ rot_m
        bmesh.ops.transform(bm_tmp, matrix=xform, verts=bm_tmp.verts)
        self._merge_from(bm_tmp)
        bm_tmp.free()

    def add_prism_xy(self, poly_xy, z0, z1):
        """Extrude a 2D polygon in (x, y) from z0 to z1."""
        bm_tmp = bmesh.new()
        bot = [bm_tmp.verts.new((x, y, z0)) for (x, y) in poly_xy]
        top = [bm_tmp.verts.new((x, y, z1)) for (x, y) in poly_xy]
        n = len(poly_xy)
        bm_tmp.faces.new(list(reversed(bot)))
        bm_tmp.faces.new(top)
        for i in range(n):
            j = (i + 1) % n
            bm_tmp.faces.new([bot[i], bot[j], top[j], top[i]])
        bmesh.ops.recalc_face_normals(bm_tmp, faces=bm_tmp.faces)
        self._merge_from(bm_tmp)
        bm_tmp.free()

    def _merge_from(self, src_bm):
        vert_map = {}
        for v in src_bm.verts:
            vert_map[v.index] = self.bm.verts.new(v.co)
        self.bm.verts.ensure_lookup_table()
        for f in src_bm.faces:
            try:
                self.bm.faces.new([vert_map[v.index] for v in f.verts])
            except ValueError:
                pass

    def finish(self, parent=None, origin=(0.0, 0.0, 0.0), local_location=None):
        if origin != (0.0, 0.0, 0.0):
            ox, oy, oz = origin
            bmesh.ops.translate(self.bm, vec=(-ox, -oy, -oz), verts=self.bm.verts)
        bmesh.ops.triangulate(self.bm, faces=self.bm.faces)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for poly in mesh.polygons:
            poly.use_smooth = False
        mesh.materials.append(self.material)
        obj = bpy.data.objects.new(self.name, mesh)
        obj.location = local_location if local_location is not None else origin
        bpy.context.collection.objects.link(obj)
        if parent is not None:
            obj.parent = parent
        return obj


def create_empty(name, loc=(0.0, 0.0, 0.0), parent=None):
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_type = "PLAIN_AXES"
    emp.empty_display_size = 0.25
    emp.location = loc
    bpy.context.collection.objects.link(emp)
    if parent is not None:
        emp.parent = parent
    return emp


def build_portal():
    reset_scene()

    # PBR Materials (horological gunmetal, armored steel, caution hazard, hydraulic chrome, beacons)
    mat_armor_dark = make_mat("Portal_ArmorGunmetal", (0.105, 0.132, 0.175, 1.0), metallic=0.84, roughness=0.38)
    mat_frame_steel = make_mat("Portal_StructuralSteel", (0.185, 0.222, 0.285, 1.0), metallic=0.88, roughness=0.32)
    mat_panel_face = make_mat("Portal_BlastPanelSteel", (0.145, 0.178, 0.232, 1.0), metallic=0.82, roughness=0.40)
    mat_baffle_matte = make_mat("Portal_BallisticBaffle", (0.075, 0.092, 0.122, 1.0), metallic=0.55, roughness=0.58)
    mat_chrome = make_mat("Portal_HydraulicChrome", (0.84, 0.88, 0.93, 1.0), metallic=0.97, roughness=0.12)
    mat_gold_trim = make_mat(
        "Portal_AmberDatumTrim",
        (0.85, 0.64, 0.25, 1.0),
        metallic=0.86,
        roughness=0.26,
        emission=(0.45, 0.30, 0.07, 1.0),
        emission_strength=0.25,
    )
    mat_caution_yellow = make_mat("Portal_CautionYellow", (0.92, 0.70, 0.06, 1.0), metallic=0.18, roughness=0.46)
    mat_caution_black = make_mat("Portal_CautionBlack", (0.055, 0.062, 0.075, 1.0), metallic=0.22, roughness=0.52)
    mat_rubber_seal = make_mat("Portal_AstragalRubber", (0.04, 0.045, 0.052, 1.0), metallic=0.06, roughness=0.86)
    mat_beacon_safe = make_mat(
        "Portal_BeaconSafeGreen",
        (0.08, 0.88, 0.48, 1.0),
        metallic=0.10,
        roughness=0.18,
        emission=(0.06, 0.92, 0.46, 1.0),
        emission_strength=2.4,
    )
    mat_beacon_hot = make_mat(
        "Portal_BeaconHotRed",
        (0.96, 0.22, 0.12, 1.0),
        metallic=0.10,
        roughness=0.18,
        emission=(0.98, 0.24, 0.10, 1.0),
        emission_strength=0.15,
    )

    root = create_empty("Bay02_RangeDoorPortal", (0.0, 0.0, 0.0))

    # Dimensions in Blender Z-up:
    # Clear opening: X in [-6.20, +6.20] (12.40m wide), Z in [0.00, +5.76] (5.76m tall)
    # Studio interior is +Y_bl (Three.js -Z), outdoor range is -Y_bl (Three.js +Z).
    OPEN_HALF_W = 6.20
    OPEN_H = 5.76
    WALL_TOTAL_H = 8.40

    # 1. Heavy Reinforced Steel Portal Frame, Jamb Columns, Lintel Girder & Roll-Up Drum Hood
    frame_dark = MeshBuilder("Portal_ArmoredFrame", mat_armor_dark)
    frame_steel = MeshBuilder("Portal_StructuralTrim", mat_frame_steel)
    frame_gold = MeshBuilder("Portal_DatumTrim", mat_gold_trim)

    for sign in (-1.0, 1.0):
        jx = sign * (OPEN_HALF_W + 0.56)  # +/- 6.76m
        # Main vertical armored I-beam jamb column (0.96m wide, 0.94m deep, 8.36m tall)
        frame_dark.add_box(jx, 0.0, WALL_TOTAL_H * 0.5, 0.96, 0.94, WALL_TOTAL_H, bevel=0.025)
        # Stepped heavy base anchor shoe bolted to floor
        frame_steel.add_box(jx, 0.06, 0.16, 1.16, 1.18, 0.32, bevel=0.02)
        # Inner armored blast throat reveal liner
        frame_steel.add_box(sign * (OPEN_HALF_W + 0.09), -0.04, OPEN_H * 0.5, 0.18, 0.82, OPEN_H, bevel=0.012)
        # Vertical C-channel door guide track along inner jamb (+Y studio side)
        frame_steel.add_box(sign * (OPEN_HALF_W + 0.12), 0.26, 3.98, 0.22, 0.24, 7.92, bevel=0.008)
        # Brushed amber-gold vertical architectural reveal strip on studio face
        frame_gold.add_box(jx, 0.485, 3.35, 0.055, 0.025, 6.20)

        # Heavy angled corner gussets at top of portal throat
        frame_steel.add_box(
            sign * (OPEN_HALF_W - 0.32),
            0.12,
            OPEN_H - 0.32,
            0.76,
            0.36,
            0.18,
            bevel=0.012,
            rot_euler=(0.0, sign * math.pi * 0.25, 0.0),
        )

        # Hex anchor bolts along jamb face (+Y studio side)
        for bz in (0.32, 1.45, 2.88, 4.32, 5.62, 6.45, 7.45):
            for dx in (-0.30, 0.30):
                frame_steel.add_cylinder(jx + dx, 0.49, bz, 0.028, 0.04, segs=6, axis="Y")

    # Massive overhead box lintel girder + roll-up blast-panel storage hood (Z = 5.76 .. 8.36m)
    span_total = (OPEN_HALF_W + 1.04) * 2.0
    frame_dark.add_box(0.0, 0.08, 6.32, span_total, 1.08, 1.12, bevel=0.03)
    # Upper retractable panel housing / shroud on studio side (+Y)
    frame_dark.add_box(0.0, 0.34, 7.48, span_total - 0.30, 0.88, 1.68, bevel=0.025)
    # Machined steel lintel fascia bar + amber datum reveal line across portal header
    frame_steel.add_box(0.0, 0.64, 5.88, OPEN_HALF_W * 2.0 + 0.48, 0.08, 0.22, bevel=0.01)
    frame_gold.add_box(0.0, 0.685, 5.88, OPEN_HALF_W * 2.0 + 0.32, 0.025, 0.045)

    frame_dark.finish(parent=root)
    frame_steel.finish(parent=root)
    frame_gold.finish(parent=root)

    # 2. Overhead AR500 Ballistic Baffle Soffit & Side Deflector Splays (throat Y in [-0.65, -0.05])
    baffle = MeshBuilder("Portal_BallisticBaffleSoffit", mat_baffle_matte)
    for bi, by in enumerate((-0.12, -0.34, -0.56, -0.78)):
        bz = OPEN_H + 0.10 - bi * 0.03
        # Angled ballistic steel deflector louver canted 28 deg downrange
        baffle.add_box(
            0.0,
            by,
            bz,
            OPEN_HALF_W * 2.0 + 0.10,
            0.24,
            0.055,
            bevel=0.006,
            rot_euler=(math.radians(28.0), 0.0, 0.0),
        )
    # Exterior weather/sun drip canopy projecting slightly downrange (-Y) above opening
    baffle.add_box(0.0, -0.72, OPEN_H + 0.34, span_total, 0.92, 0.14, bevel=0.015, rot_euler=(math.radians(8.0), 0.0, 0.0))
    for sign in (-1.0, 1.0):
        baffle.add_box(sign * (OPEN_HALF_W + 0.24), -0.56, OPEN_H * 0.5 + 0.15, 0.28, 0.72, OPEN_H + 0.35, bevel=0.01)
    baffle.finish(parent=root)

    # 3. Beveled Floor Threshold + 3D Diagonal Yellow/Black Caution Hazard Strip
    thresh_base = MeshBuilder("Portal_ThresholdBase", mat_frame_steel)
    thresh_yellow = MeshBuilder("Portal_CautionYellow", mat_caution_yellow)
    thresh_black = MeshBuilder("Portal_CautionBlack", mat_caution_black)

    thresh_w = OPEN_HALF_W * 2.0 + 1.80
    # Low 24mm beveled steel threshold plate across opening
    thresh_base.add_box(0.0, 0.12, 0.012, thresh_w, 0.68, 0.024, bevel=0.006)

    # Crisp alternating 45-degree yellow/black hazard parallelograms along studio-side threshold (+Y = 0.28..0.44)
    stripe_pitch = 0.36
    stripe_half = 0.18
    y0, y1 = 0.24, 0.43
    skew = 0.16
    num_stripes = int(math.ceil(OPEN_HALF_W * 2.0 / stripe_pitch)) + 2
    x_start = -num_stripes * 0.5 * stripe_pitch
    for idx in range(num_stripes):
        sx0 = x_start + idx * stripe_pitch
        sx1 = sx0 + stripe_half
        sx2 = sx1 + stripe_half
        poly_y = [
            (max(-OPEN_HALF_W, min(OPEN_HALF_W, sx0)), y0),
            (max(-OPEN_HALF_W, min(OPEN_HALF_W, sx1)), y0),
            (max(-OPEN_HALF_W, min(OPEN_HALF_W, sx1 + skew)), y1),
            (max(-OPEN_HALF_W, min(OPEN_HALF_W, sx0 + skew)), y1),
        ]
        if poly_y[1][0] - poly_y[0][0] > 0.02:
            thresh_yellow.add_prism_xy(poly_y, 0.024, 0.029)
        poly_k = [
            (max(-OPEN_HALF_W, min(OPEN_HALF_W, sx1)), y0),
            (max(-OPEN_HALF_W, min(OPEN_HALF_W, sx2)), y0),
            (max(-OPEN_HALF_W, min(OPEN_HALF_W, sx2 + skew)), y1),
            (max(-OPEN_HALF_W, min(OPEN_HALF_W, sx1 + skew)), y1),
        ]
        if poly_k[1][0] - poly_k[0][0] > 0.02:
            thresh_black.add_prism_xy(poly_k, 0.024, 0.029)

    thresh_base.finish(parent=root)
    thresh_yellow.finish(parent=root)
    thresh_black.finish(parent=root)

    # 4. Twin Vertical Hydraulic Lift Cylinders & Telescoping Chrome Piston Rods
    hyd_cyl = MeshBuilder("Portal_HydraulicCylinders", mat_frame_steel)
    for sign, side_tag in ((-1.0, "L"), (1.0, "R")):
        hx = sign * (OPEN_HALF_W + 0.34)  # +/- 6.54m cleanly visible inside jamb face!
        hy = 0.46
        # Lower hydraulic barrel housing (Z = 0.22 .. 3.85m)
        hyd_cyl.add_cylinder(hx, hy, 2.04, 0.088, 3.60, segs=16, axis="Z")
        # Upper hydraulic manifold & accumulator block (Z = 5.85 .. 7.95m)
        hyd_cyl.add_cylinder(hx, hy, 6.90, 0.095, 2.10, segs=16, axis="Z")
        for clevis_z in (0.20, 3.82, 5.86, 7.96):
            hyd_cyl.add_box(hx, hy - 0.06, clevis_z, 0.24, 0.24, 0.12, bevel=0.01)

        # Telescoping chrome piston rod (separate node for live stroke animation!)
        rod_mb = MeshBuilder(f"HydraulicRod_{side_tag}", mat_chrome)
        rod_mb.add_cylinder(hx, hy, 3.00, 0.052, 5.40, segs=14, axis="Z")
        # Crosshead lift yoke linking piston to blast door carriage
        rod_mb.add_box(hx - sign * 0.10, hy - 0.08, 0.42, 0.28, 0.22, 0.14, bevel=0.01)
        rod_mb.finish(parent=root, origin=(hx, hy, 0.30))

    hyd_cyl.finish(parent=root)

    # 5. Range-Status Beacon Light Towers (`SAFE` green / `RANGE HOT` amber-red)
    beacon_body = MeshBuilder("Beacon_Housing", mat_armor_dark)
    beacon_safe = MeshBuilder("Beacon_SafeLens", mat_beacon_safe)
    beacon_hot = MeshBuilder("Beacon_HotLens", mat_beacon_hot)

    # Mount prominent twin beacon housings on upper portal header (X = +/- 4.85m, Z = 6.28m) + jamb eye-level status pods (X = +/- 6.76m, Z = 3.15m)
    for bx in (-4.85, 4.85):
        by = 0.72
        bz = 6.26
        beacon_body.add_box(bx, by, bz, 0.92, 0.24, 0.38, bevel=0.018)
        # Protective cage ribs
        for rz in (-0.15, 0.0, 0.15):
            beacon_body.add_box(bx, by + 0.135, bz + rz, 0.88, 0.02, 0.02)
        # Left module = SAFE (emerald green), Right module = RANGE HOT (amber-red)
        beacon_safe.add_cylinder(bx - 0.22, by + 0.11, bz, 0.11, 0.08, segs=16, axis="Y")
        beacon_hot.add_cylinder(bx + 0.22, by + 0.11, bz, 0.11, 0.08, segs=16, axis="Y")

    # Eye-level vertical safety light bars on both jamb columns (clearly readable in 1440x900 bench shots!)
    for sign in (-1.0, 1.0):
        jx = sign * (OPEN_HALF_W + 0.56)
        by = 0.50
        beacon_body.add_box(jx, by, 3.05, 0.26, 0.12, 0.96, bevel=0.015)
        beacon_safe.add_box(jx, by + 0.055, 2.82, 0.16, 0.05, 0.36, bevel=0.008)
        beacon_hot.add_box(jx, by + 0.055, 3.28, 0.16, 0.05, 0.36, bevel=0.008)

    # Center lintel status light bar right above opening
    beacon_body.add_box(0.0, 0.68, 6.08, 2.60, 0.14, 0.18, bevel=0.01)
    beacon_safe.add_box(-0.62, 0.75, 6.08, 1.08, 0.04, 0.09, bevel=0.006)
    beacon_hot.add_box(0.62, 0.75, 6.08, 1.08, 0.04, 0.09, bevel=0.006)

    beacon_body.finish(parent=root)
    beacon_safe.finish(parent=root)
    beacon_hot.finish(parent=root)

    # 6. Four Articulated Horizontal Ribbed Blast-Door Panels (`DoorPanel_0` .. `DoorPanel_3`)
    panel_w = OPEN_HALF_W * 2.0 + 0.18  # 12.58m (seats 90mm into each C-channel track)
    panel_h = OPEN_H / 4.0              # 1.44m per panel
    panel_y = 0.24                      # rides cleanly in the C-channel tracks at Y = +0.24

    for idx in range(4):
        pz0 = idx * panel_h
        p_emp = create_empty(f"DoorPanel_{idx}", (0.0, panel_y, pz0), parent=root)

        p_skin = MeshBuilder(f"DoorPanel_{idx}_Armor", mat_panel_face)
        p_ribs = MeshBuilder(f"DoorPanel_{idx}_Ribs", mat_armor_dark)
        p_trim = MeshBuilder(f"DoorPanel_{idx}_Trim", mat_frame_steel)

        # Main armored slab (local coordinates -> we pass origin=(0, panel_y, pz0))
        cz_mid = pz0 + panel_h * 0.5
        p_skin.add_box(0.0, panel_y, cz_mid, panel_w, 0.14, panel_h - 0.025, bevel=0.012)

        # 3 deep horizontal structural blast box-ribs per panel (both studio +Y and range -Y faces)
        for r_frac in (0.18, 0.50, 0.82):
            rz = pz0 + panel_h * r_frac
            p_ribs.add_box(0.0, panel_y + 0.075, rz, panel_w - 0.12, 0.065, 0.11, bevel=0.008)
            p_ribs.add_box(0.0, panel_y - 0.065, rz, panel_w - 0.12, 0.045, 0.09, bevel=0.006)

        # 5 vertical stiffener mullions + heavy hinge knuckles across span
        for vx in (-4.8, -2.4, 0.0, 2.4, 4.8):
            p_trim.add_box(vx, panel_y + 0.065, cz_mid, 0.14, 0.055, panel_h - 0.06, bevel=0.006)
            p_trim.add_cylinder(vx, panel_y + 0.095, pz0 + panel_h - 0.02, 0.036, 0.22, segs=10, axis="X")

        # Bottom panel (`DoorPanel_0`) gets heavy EPDM astragal floor seal, caution kickband & twin mechanical latch dogs
        if idx == 0:
            p_seal = MeshBuilder("DoorPanel_0_BottomSeal", mat_rubber_seal)
            p_seal.add_box(0.0, panel_y, pz0 + 0.045, panel_w, 0.18, 0.09)
            p_seal.finish(parent=p_emp, origin=(0.0, panel_y, pz0), local_location=(0.0, 0.0, 0.0))

            p_caut = MeshBuilder("DoorPanel_0_CautionBar", mat_caution_yellow)
            p_caut.add_box(0.0, panel_y + 0.112, pz0 + 0.26, panel_w - 0.60, 0.018, 0.075)
            p_caut.finish(parent=p_emp, origin=(0.0, panel_y, pz0), local_location=(0.0, 0.0, 0.0))

            # Twin heavy center cam-lock latch bars
            for lx in (-1.35, 1.35):
                p_trim.add_box(lx, panel_y + 0.12, pz0 + 0.52, 0.85, 0.06, 0.10, bevel=0.008)

        # Eye-level panel (`DoorPanel_1`, Z = 1.44..2.88m) gets brushed-gold datum strip right at boreY = 2.40m!
        if idx == 1:
            p_gold = MeshBuilder("DoorPanel_1_BoreDatumBar", mat_gold_trim)
            p_gold.add_box(0.0, panel_y + 0.114, 2.40, panel_w - 1.20, 0.02, 0.048)
            p_gold.finish(parent=p_emp, origin=(0.0, panel_y, pz0), local_location=(0.0, 0.0, 0.0))

        p_skin.finish(parent=p_emp, origin=(0.0, panel_y, pz0), local_location=(0.0, 0.0, 0.0))
        p_ribs.finish(parent=p_emp, origin=(0.0, panel_y, pz0), local_location=(0.0, 0.0, 0.0))
        p_trim.finish(parent=p_emp, origin=(0.0, panel_y, pz0), local_location=(0.0, 0.0, 0.0))

    # Export GLB (Y-up for Three.js, zero external dependencies, single-primitive meshes)
    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    out_path = os.path.join(repo_root, OUT_REL)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
    )

    verify_glb(out_path)


def verify_glb(path):
    size = os.path.getsize(path)
    with open(path, "rb") as f:
        magic, version, length = struct.unpack("<4sII", f.read(12))
        assert magic == b"glTF" and version == 2, f"Invalid GLB header: {magic} v{version}"
        chunk_len, chunk_type = struct.unpack("<I4s", f.read(8))
        assert chunk_type == b"JSON"
        gltf = json.loads(f.read(chunk_len).decode("utf-8"))

    node_names = {n.get("name") for n in gltf.get("nodes", [])}
    required = {
        "Bay02_RangeDoorPortal",
        "Portal_ArmoredFrame",
        "Portal_BallisticBaffleSoffit",
        "Portal_CautionYellow",
        "Portal_CautionBlack",
        "Portal_HydraulicCylinders",
        "HydraulicRod_L",
        "HydraulicRod_R",
        "Beacon_SafeLens",
        "Beacon_HotLens",
        "DoorPanel_0",
        "DoorPanel_1",
        "DoorPanel_2",
        "DoorPanel_3",
    }
    missing = required - node_names
    assert not missing, f"Missing required GLB nodes: {missing}"
    assert "extensionsRequired" not in gltf, f"Unexpected extensionsRequired: {gltf.get('extensionsRequired')}"

    total_tris = 0
    for m in gltf.get("meshes", []):
        for prim in m.get("primitives", []):
            idx_acc = gltf["accessors"][prim["indices"]]
            total_tris += idx_acc["count"] // 3

    print(
        f"[OK] Exported {path} ({size:,} bytes, {len(gltf.get('meshes', []))} meshes, "
        f"{total_tris:,} tris, all {len(required)} required portal nodes verified)"
    )


if __name__ == "__main__":
    try:
        build_portal()
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        raise
