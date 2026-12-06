#!/usr/bin/env python3
"""
Blender 5.3 V4 PBR Hardware Sculptor
Generates 5 production-grade, lightweight, game-ready PBR .glb assets into:
  assets/models/v4_hardware/
    1. acog_ta31.glb        (TA31 4x32 ACOG, ~0.148m long, emissive ACOG_FiberOpticRed)
    2. cco_m68.glb          (M68 CCO / CompM4s, ~0.135m long, QRP2 mount, CCO_RubyLens)
    3. brake_3chamber.glb   (3-Chamber Competition Muzzle Brake, ~0.068m long)
    4. suppressor_qd556.glb (QD 5.56 Suppressor, ~0.162m long, TIG welds + flash-hider cap)
    5. burlap_sandbags.glb  (3 Stacked Woven Burlap Sandbags, ~0.38m wide, woven PBR maps)

Coordinate & Scale Contract (exported glTF 2.0, export_yup=True, 1.0 unit = 1.0 meter):
  - Blender -Y  -> glTF +Z (forward / downrange)
  - Blender +Z  -> glTF +Y (up)
  - Blender +X  -> glTF +X (shooter's left)
  - Blender -X  -> glTF -X (shooter's right)

Run via Blender 5.3:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python tools/blender_sculpt_v4_hardware.py
"""

import math
import os
import sys
import numpy as np
import bpy
import bmesh
from mathutils import Matrix, Vector, Euler

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(REPO_ROOT, "assets", "models", "v4_hardware")
TEX_TMP_DIR = "/tmp/speedtac_v4_hardware_tex"
PROOF_PNG = (
    "/Users/fernandezbjork/.gemini/antigravity/brain/"
    "e7c5175e-2143-4d49-a597-65e000e3dd8e/scratch/v4_hardware_proof.png"
)

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TEX_TMP_DIR, exist_ok=True)
os.makedirs(os.path.dirname(PROOF_PNG), exist_ok=True)


# =============================================================================
# Scene & Material Helpers
# =============================================================================

def reset_scene():
    """Clear all objects, meshes, materials, and images for a clean deterministic build."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Ensure a clean scene exists
    if not bpy.context.scene:
        bpy.ops.scene.new(type="NEW")


def make_pbr_mat(
    name,
    base_color=(0.15, 0.15, 0.15, 1.0),
    metallic=0.0,
    roughness=0.5,
    emission=None,
    emission_strength=0.0,
    alpha=1.0,
    coat=0.0,
    ior=1.45,
    albedo_img=None,
    normal_img=None,
    normal_strength=1.0,
    double_sided=False,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (400, 0)

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (80, 0)
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["IOR"].default_value = ior
    bsdf.inputs["Alpha"].default_value = alpha
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat

    if emission is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (
            emission[0], emission[1], emission[2], 1.0
        )
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if alpha < 0.999:
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "OPAQUE"

    if albedo_img is not None:
        tex_a = nt.nodes.new("ShaderNodeTexImage")
        tex_a.location = (-320, 160)
        tex_a.image = albedo_img
        nt.links.new(tex_a.outputs["Color"], bsdf.inputs["Base Color"])

    if normal_img is not None:
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.location = (-360, -160)
        tex_n.image = normal_img
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.location = (-120, -160)
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_mesh_object(name, bm, mat, smooth_angle_deg=35.0, box_uv_scale=4.0, keep_uvs=False):
    """Finalize bmesh into a Blender object with crisp hard/smooth normals and UVs."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    # Generate clean box UVs if not explicitly created
    if not keep_uvs:
        uv_layer = bm.loops.layers.uv.verify()
        for f in bm.faces:
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for loop in f.loops:
                co = loop.vert.co
                if az >= ax and az >= ay:
                    u, v = co.x * box_uv_scale, co.y * box_uv_scale
                elif ax >= ay and ax >= az:
                    u, v = co.y * box_uv_scale, co.z * box_uv_scale
                else:
                    u, v = co.x * box_uv_scale, co.z * box_uv_scale
                loop[uv_layer].uv = (u, v)

    # Edge-split sharp creases above smooth_angle_deg so glTF exports crisp bevel shading
    if smooth_angle_deg is not None and smooth_angle_deg > 0.0:
        thresh = math.radians(smooth_angle_deg)
        sharp_edges = []
        for e in bm.edges:
            if len(e.link_faces) == 2:
                ang = e.calc_face_angle(0.0)
                if ang > thresh:
                    sharp_edges.append(e)
        if sharp_edges:
            bmesh.ops.split_edges(bm, edges=sharp_edges)

    for f in bm.faces:
        f.smooth = True

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


# =============================================================================
# Parametric BMesh Primitives (Blender space: -Y forward, +Z up, +X left)
# =============================================================================

def add_lathe_y(bm, profile, segments=32, center_xz=(0.0, 0.0), cap_start=True, cap_end=True,
                radius_mod=None):
    """
    Revolve a list of (y, radius) points around a line parallel to the Blender Y axis
    passing through (cx, *, cz).
    radius_mod: optional callable(y, theta, r) -> (r_x, r_z) for fluted/knurled/organic shapes.
    """
    cx, cz = center_xz
    rings = []
    for y, r in profile:
        ring = []
        for i in range(segments):
            th = (2.0 * math.pi * i) / segments
            if radius_mod is not None:
                rx, rz = radius_mod(y, th, r)
            else:
                rx = rz = r
            v = bm.verts.new((cx + math.cos(th) * rx, y, cz + math.sin(th) * rz))
            ring.append(v)
        rings.append(ring)

    for r_idx in range(len(rings) - 1):
        r0 = rings[r_idx]
        r1 = rings[r_idx + 1]
        for i in range(segments):
            ni = (i + 1) % segments
            try:
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
            except ValueError:
                pass

    if cap_start and rings and profile[0][1] > 1e-6:
        try:
            bm.faces.new(list(reversed(rings[0])))
        except ValueError:
            pass
    if cap_end and rings and profile[-1][1] > 1e-6:
        try:
            bm.faces.new(rings[-1])
        except ValueError:
            pass
    return rings


def add_hollow_lathe_y(bm, outer_prof, inner_prof, segments=32, center_xz=(0.0, 0.0)):
    """Create a thick-walled hollow tube/bell with closed front & rear annular rims."""
    outer_rings = add_lathe_y(
        bm, outer_prof, segments=segments, center_xz=center_xz, cap_start=False, cap_end=False
    )
    inner_rings = add_lathe_y(
        bm, list(reversed(inner_prof)), segments=segments, center_xz=center_xz,
        cap_start=False, cap_end=False
    )
    # Bridge start rim (outer_rings[0] <-> inner_rings[-1]) and end rim (outer_rings[-1] <-> inner_rings[0])
    for i in range(segments):
        ni = (i + 1) % segments
        try:
            bm.faces.new((outer_rings[0][ni], outer_rings[0][i], inner_rings[-1][i], inner_rings[-1][ni]))
        except ValueError:
            pass
        try:
            bm.faces.new((outer_rings[-1][i], outer_rings[-1][ni], inner_rings[0][ni], inner_rings[0][i]))
        except ValueError:
            pass


def add_box(bm, cx, cy, cz, sx, sy, sz, rot_euler=(0.0, 0.0, 0.0), bevel=0.0):
    """Add a centered box with optional chamfer bevel."""
    mat = (
        Matrix.Translation((cx, cy, cz))
        @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal((sx, sy, sz, 1.0))
    )
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts = res["verts"]
    if bevel > 0.0:
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(
            bm, geom=edges, offset=bevel, segments=2, affect="EDGES", clamp_overlap=True
        )
    return verts


def add_cyl_between(bm, p0, p1, r0, r1=None, segments=20, cap_ends=True):
    """Add a cylinder or frustum between 3D points p0 and p1."""
    if r1 is None:
        r1 = r0
    v0 = Vector(p0)
    v1 = Vector(p1)
    axis = v1 - v0
    length = axis.length
    if length < 1e-7:
        return
    z_dir = axis.normalized()
    up = Vector((0.0, 0.0, 1.0)) if abs(z_dir.z) < 0.95 else Vector((1.0, 0.0, 0.0))
    x_dir = up.cross(z_dir).normalized()
    y_dir = z_dir.cross(x_dir).normalized()

    ring0, ring1 = [], []
    for i in range(segments):
        th = (2.0 * math.pi * i) / segments
        radial = x_dir * math.cos(th) + y_dir * math.sin(th)
        ring0.append(bm.verts.new(v0 + radial * r0))
        ring1.append(bm.verts.new(v1 + radial * r1))

    for i in range(segments):
        ni = (i + 1) % segments
        try:
            bm.faces.new((ring0[i], ring0[ni], ring1[ni], ring1[i]))
        except ValueError:
            pass
    if cap_ends:
        try:
            bm.faces.new(list(reversed(ring0)))
            bm.faces.new(ring1)
        except ValueError:
            pass


def add_knurled_cyl_between(bm, p0, p1, radius, flutes=28, depth=0.0006, cap_ends=True):
    """Add a cylinder with real geometric radial knurling ridges."""
    v0 = Vector(p0)
    v1 = Vector(p1)
    axis = v1 - v0
    if axis.length < 1e-7:
        return
    z_dir = axis.normalized()
    up = Vector((0.0, 0.0, 1.0)) if abs(z_dir.z) < 0.95 else Vector((1.0, 0.0, 0.0))
    x_dir = up.cross(z_dir).normalized()
    y_dir = z_dir.cross(x_dir).normalized()

    segs = flutes * 2
    # Chamfered end rings + knurled body rings
    e0 = v0 + z_dir * min(0.0008, axis.length * 0.12)
    e1 = v1 - z_dir * min(0.0008, axis.length * 0.12)
    stations = [
        (v0, radius - depth * 1.1, False),
        (e0, radius, True),
        (e1, radius, True),
        (v1, radius - depth * 1.1, False),
    ]
    rings = []
    for pt, r_base, is_knurled in stations:
        ring = []
        for i in range(segs):
            th = (2.0 * math.pi * i) / segs
            r = r_base + (depth if (is_knurled and i % 2 == 0) else 0.0)
            radial = x_dir * math.cos(th) + y_dir * math.sin(th)
            ring.append(bm.verts.new(pt + radial * r))
        rings.append(ring)

    for k in range(len(rings) - 1):
        for i in range(segs):
            ni = (i + 1) % segs
            try:
                bm.faces.new((rings[k][i], rings[k][ni], rings[k + 1][ni], rings[k + 1][i]))
            except ValueError:
                pass
    if cap_ends:
        try:
            bm.faces.new(list(reversed(rings[0])))
            bm.faces.new(rings[-1])
        except ValueError:
            pass


def add_tube_path(bm, points, radius, segments=10, closed=False):
    """Sweep a circular tube along a 3D polyline."""
    pts = [Vector(p) for p in points]
    n_pts = len(pts)
    if n_pts < 2:
        return
    rings = []
    prev_x = None
    for idx, p in enumerate(pts):
        if idx == 0:
            tangent = (pts[1] - pts[0]).normalized()
        elif idx == n_pts - 1:
            tangent = (pts[-1] - pts[-2]).normalized()
        else:
            tangent = (pts[idx + 1] - pts[idx - 1]).normalized()
        if prev_x is None:
            ref = Vector((0.0, 0.0, 1.0)) if abs(tangent.z) < 0.9 else Vector((1.0, 0.0, 0.0))
            x_dir = ref.cross(tangent).normalized()
        else:
            x_dir = (prev_x - tangent * prev_x.dot(tangent))
            if x_dir.length < 1e-6:
                ref = Vector((0.0, 0.0, 1.0)) if abs(tangent.z) < 0.9 else Vector((1.0, 0.0, 0.0))
                x_dir = ref.cross(tangent).normalized()
            else:
                x_dir.normalize()
        y_dir = tangent.cross(x_dir).normalized()
        prev_x = x_dir

        ring = []
        for i in range(segments):
            th = (2.0 * math.pi * i) / segments
            ring.append(bm.verts.new(p + (x_dir * math.cos(th) + y_dir * math.sin(th)) * radius))
        rings.append(ring)

    count = n_pts if closed else n_pts - 1
    for k in range(count):
        r0 = rings[k]
        r1 = rings[(k + 1) % n_pts]
        for i in range(segments):
            ni = (i + 1) % segments
            try:
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
            except ValueError:
                pass
    if not closed:
        try:
            bm.faces.new(list(reversed(rings[0])))
            bm.faces.new(rings[-1])
        except ValueError:
            pass


def add_curved_lens_disk(bm, y_center, z_axis, radius, bulge=0.0022, segments=28, rings=4, face_neg_y=True):
    """Create a subtly convex optical lens disk facing -Y (objective) or +Y (ocular)."""
    sign = -1.0 if face_neg_y else 1.0
    center_v = bm.verts.new((0.0, y_center + sign * bulge, z_axis))
    ring_verts = []
    for r_i in range(1, rings + 1):
        frac = r_i / rings
        r = radius * frac
        y_off = sign * bulge * (1.0 - frac * frac)
        ring = []
        for s in range(segments):
            th = (2.0 * math.pi * s) / segments
            ring.append(bm.verts.new((math.cos(th) * r, y_center + y_off, z_axis + math.sin(th) * r)))
        ring_verts.append(ring)

    # Center fan
    for s in range(segments):
        ns = (s + 1) % segments
        if face_neg_y:
            bm.faces.new((center_v, ring_verts[0][ns], ring_verts[0][s]))
        else:
            bm.faces.new((center_v, ring_verts[0][s], ring_verts[0][ns]))
    # Outer quads
    for r_i in range(rings - 1):
        r0 = ring_verts[r_i]
        r1 = ring_verts[r_i + 1]
        for s in range(segments):
            ns = (s + 1) % segments
            if face_neg_y:
                bm.faces.new((r0[s], r0[ns], r1[ns], r1[s]))
            else:
                bm.faces.new((r0[ns], r0[s], r1[s], r1[ns]))


def export_glb_and_stats(out_path):
    """Export current scene to GLB and return vertex/triangle/size/bounds statistics."""
    total_verts = 0
    total_tris = 0
    min_pt = Vector((1e9, 1e9, 1e9))
    max_pt = Vector((-1e9, -1e9, -1e9))

    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        me = obj.data
        total_verts += len(me.vertices)
        for poly in me.polygons:
            total_tris += max(0, len(poly.vertices) - 2)
        for v in me.vertices:
            w = obj.matrix_world @ v.co
            # Convert Blender (x, y, z) -> glTF (x, z, -y)
            gx, gy, gz = w.x, w.z, -w.y
            min_pt.x = min(min_pt.x, gx)
            min_pt.y = min(min_pt.y, gy)
            min_pt.z = min(min_pt.z, gz)
            max_pt.x = max(max_pt.x, gx)
            max_pt.y = max(max_pt.y, gy)
            max_pt.z = max(max_pt.z, gz)

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=80,
    )
    size_bytes = os.path.getsize(out_path)
    dims = max_pt - min_pt
    return {
        "file": os.path.basename(out_path),
        "path": out_path,
        "bytes": size_bytes,
        "kb": size_bytes / 1024.0,
        "verts": total_verts,
        "tris": total_tris,
        "dims_gltf_m": (round(dims.x, 4), round(dims.y, 4), round(dims.z, 4)),
    }


# =============================================================================
# 1. TA31 4x32 ACOG (~0.148m long)
# =============================================================================

def build_acog_ta31(out_path):
    reset_scene()

    mat_body = make_pbr_mat(
        "ACOG_AnodizedBlack", base_color=(0.045, 0.047, 0.052, 1.0),
        metallic=0.80, roughness=0.42
    )
    mat_steel = make_pbr_mat(
        "ACOG_SteelHardware", base_color=(0.09, 0.095, 0.105, 1.0),
        metallic=0.88, roughness=0.38
    )
    mat_rubber = make_pbr_mat(
        "ACOG_RubberMatte", base_color=(0.03, 0.032, 0.035, 1.0),
        metallic=0.05, roughness=0.82
    )
    mat_brass = make_pbr_mat(
        "ACOG_BrassLanyard", base_color=(0.76, 0.56, 0.22, 1.0),
        metallic=0.92, roughness=0.30
    )
    mat_lens = make_pbr_mat(
        "ACOG_LensGlass", base_color=(0.04, 0.14, 0.18, 1.0),
        metallic=0.28, roughness=0.06, coat=0.9, ior=1.52
    )
    # Separate named emissive material for Three.js Maricopa sunlight modulation!
    mat_fiber_red = make_pbr_mat(
        "ACOG_FiberOpticRed",
        base_color=(1.0, 0.02, 0.01, 1.0),
        metallic=0.02,
        roughness=0.12,
        emission=(1.0, 0.03, 0.008),
        emission_strength=4.8,
        coat=0.85,
    )
    mat_fiber_housing = make_pbr_mat(
        "ACOG_FiberOpticHousing",
        base_color=(1.0, 0.22, 0.16, 0.16),
        metallic=0.0,
        roughness=0.06,
        alpha=0.16,
        coat=0.8,
    )

    z_opt = 0.0385  # Optical centerline height above Picatinny rail

    # --- Main Forged ACOG Housing (length 0.148m: y_bl from -0.074 front to +0.074 rear) ---
    bm_body = bmesh.new()

    # Hollow objective bell + central tube + tapered eyepiece
    outer_profile = [
        (-0.0740, 0.0218),  # Front objective hood lip
        (-0.0720, 0.0228),  # Objective outer rim
        (-0.0470, 0.0226),  # Straight 32mm objective bell
        (-0.0420, 0.0215),  # Bell shoulder taper
        (-0.0300, 0.0178),  # Forward prism transition
        (-0.0180, 0.0188),  # Forged prism swell
        (+0.0140, 0.0188),  # Central prism body
        (+0.0240, 0.0168),  # Rear prism taper
        (+0.0380, 0.0156),  # Eyepiece neck
        (+0.0450, 0.0176),  # Tapered eyepiece flare
        (+0.0700, 0.0182),  # Eyepiece rear barrel
        (+0.0725, 0.0172),  # Rear chamfer
    ]
    inner_profile = [
        (-0.0740, 0.0182),  # Front inner hood
        (-0.0580, 0.0172),  # Objective lens seat
        (-0.0560, 0.0160),
        (+0.0580, 0.0142),
        (+0.0725, 0.0154),  # Ocular recess
    ]
    add_hollow_lathe_y(bm_body, outer_profile, inner_profile, segments=32, center_xz=(0.0, z_opt))

    # Iconic forged ACOG lower saddle/prism spine connecting tube down to TA51 mount
    add_box(bm_body, 0.0, -0.004, 0.0225, 0.024, 0.068, 0.020, bevel=0.0022)
    # Forged angled shoulder ribs on left/right of prism housing
    for side in (-1.0, 1.0):
        add_box(bm_body, side * 0.0165, -0.006, z_opt - 0.004, 0.007, 0.038, 0.016,
                rot_euler=(0.0, side * 0.25, 0.0), bevel=0.0014)
        # Lanyard anchor bosses
        add_cyl_between(
            bm_body,
            (side * 0.017, 0.006, z_opt - 0.008),
            (side * 0.022, 0.006, z_opt - 0.008),
            0.0028, 0.0024, segments=12
        )

    # Top forged spine cradle under the fiber-optic collector
    add_box(bm_body, 0.0, -0.020, z_opt + 0.0200, 0.0135, 0.064, 0.0075, bevel=0.0015)
    # Fiber-optic front & rear protective metal end-caps + mini BUIS iron sight post/notch
    add_box(bm_body, 0.0, -0.051, z_opt + 0.0235, 0.0145, 0.008, 0.011, bevel=0.0012)
    add_box(bm_body, 0.0, +0.014, z_opt + 0.0220, 0.0140, 0.008, 0.009, bevel=0.0012)
    # Mini emergency front blade & rear ghost ring/peep ears
    add_box(bm_body, 0.0, -0.067, z_opt + 0.0245, 0.0032, 0.005, 0.0075, bevel=0.0005)
    for side in (-1.0, 1.0):
        add_box(bm_body, side * 0.0048, +0.015, z_opt + 0.0278, 0.0028, 0.005, 0.0048, bevel=0.0005)

    # Turret bosses (Elevation top-rear, Windage right side -X)
    add_cyl_between(bm_body, (0.0, +0.026, z_opt + 0.013), (0.0, +0.026, z_opt + 0.025), 0.0095, 0.0088, segments=20)
    add_cyl_between(bm_body, (-0.013, +0.002, z_opt), (-0.025, +0.002, z_opt), 0.0095, 0.0088, segments=20)

    # Knurled elevation & windage turret caps
    add_knurled_cyl_between(
        bm_body, (0.0, +0.026, z_opt + 0.0235), (0.0, +0.026, z_opt + 0.0325),
        radius=0.0086, flutes=20, depth=0.00045
    )
    add_knurled_cyl_between(
        bm_body, (-0.0235, +0.002, z_opt), (-0.0325, +0.002, z_opt),
        radius=0.0086, flutes=20, depth=0.00045
    )

    create_mesh_object("ACOG_MainBody", bm_body, mat_body, smooth_angle_deg=34.0)

    # --- Rubber Eyecup Rim (rear +Y) ---
    bm_rub = bmesh.new()
    add_hollow_lathe_y(
        bm_rub,
        [(0.069, 0.0188), (0.0740, 0.0185)],
        [(0.069, 0.0156), (0.0740, 0.0160)],
        segments=28, center_xz=(0.0, z_opt)
    )
    create_mesh_object("ACOG_EyepieceRubber", bm_rub, mat_rubber, smooth_angle_deg=45.0)

    # --- TA51 Picatinny Rail Mount & Thumb-Screw Nuts ---
    bm_mount = bmesh.new()
    # Base clamp body sitting cleanly on z_bl = 0.0 (Picatinny rail top)
    add_box(bm_mount, 0.0, -0.004, 0.0085, 0.0275, 0.074, 0.014, bevel=0.0014)
    # Picatinny dovetail rail channel lips at z_bl = 0.0..0.0055
    for side in (-1.0, 1.0):
        add_box(bm_mount, side * 0.0132, -0.004, 0.0032, 0.0048, 0.074, 0.0064, bevel=0.0008)
    # Two recoil cross-lugs at bottom
    for ly in (-0.024, +0.016):
        add_box(bm_mount, 0.0, ly, 0.0018, 0.021, 0.0048, 0.0036, bevel=0.0004)
    # Left-side (+X) locking bar & two knurled TA51 thumb-screw nuts
    add_box(bm_mount, +0.0158, -0.004, 0.0068, 0.0042, 0.064, 0.0095, bevel=0.0009)
    for ny in (-0.022, +0.014):
        # Bolt shank across mount
        add_cyl_between(bm_mount, (-0.015, ny, 0.0072), (+0.021, ny, 0.0072), 0.0032, 0.0032, segments=14)
        # Iconic knurled TA51 thumb nut on +X side
        add_knurled_cyl_between(
            bm_mount, (+0.0175, ny, 0.0072), (+0.0258, ny, 0.0072),
            radius=0.0074, flutes=22, depth=0.00055
        )
        # Screw head cap on -X side
        add_cyl_between(bm_mount, (-0.014, ny, 0.0072), (-0.0168, ny, 0.0072), 0.0050, 0.0046, segments=16)

    create_mesh_object("ACOG_TA51Mount", bm_mount, mat_steel, smooth_angle_deg=32.0)

    # --- Brass Turret Retention Lanyards ---
    bm_brass = bmesh.new()
    # Elevation cap lanyard loop (from top turret cap down to right/rear boss)
    elev_pts = [
        (0.0, +0.026, z_opt + 0.0328),
        (-0.007, +0.025, z_opt + 0.0335),
        (-0.017, +0.022, z_opt + 0.0260),
        (-0.022, +0.016, z_opt + 0.0140),
        (-0.020, +0.008, z_opt - 0.0065),
    ]
    add_tube_path(bm_brass, elev_pts, radius=0.00075, segments=8)
    # Windage cap lanyard loop (from right turret cap to lower-right boss)
    wind_pts = [
        (-0.0328, +0.002, z_opt),
        (-0.0345, +0.004, z_opt - 0.006),
        (-0.0290, +0.007, z_opt - 0.012),
        (-0.0210, +0.007, z_opt - 0.008),
    ]
    add_tube_path(bm_brass, wind_pts, radius=0.00075, segments=8)
    # Small brass swage ferrules on cap tops
    add_cyl_between(bm_brass, (0.0, +0.026, z_opt + 0.0322), (0.0, +0.026, z_opt + 0.0338), 0.0022, 0.0020, segments=12)
    add_cyl_between(bm_brass, (-0.0322, +0.002, z_opt), (-0.0338, +0.002, z_opt), 0.0022, 0.0020, segments=12)
    create_mesh_object("ACOG_BrassLanyards", bm_brass, mat_brass, smooth_angle_deg=50.0)

    # --- Glowing Red Fiber-Optic Collector Tube (Separate Named Material!) ---
    bm_fiber = bmesh.new()
    add_cyl_between(
        bm_fiber,
        (0.0, -0.0485, z_opt + 0.0255),
        (0.0, +0.0115, z_opt + 0.0255),
        0.0023, 0.0023, segments=18
    )
    create_mesh_object("ACOG_FiberOpticTube", bm_fiber, mat_fiber_red, smooth_angle_deg=50.0)

    # Translucent Acrylic Protective Sleeve + Ribs over Fiber-Optic Tube
    bm_fh = bmesh.new()
    add_cyl_between(
        bm_fh,
        (0.0, -0.0470, z_opt + 0.0255),
        (0.0, +0.0100, z_opt + 0.0255),
        0.0042, 0.0042, segments=18
    )
    create_mesh_object("ACOG_FiberOpticSleeve", bm_fh, mat_fiber_housing, smooth_angle_deg=50.0)

    # --- Optical Lenses (Objective front & Ocular rear) ---
    bm_lens = bmesh.new()
    add_curved_lens_disk(bm_lens, y_center=-0.0615, z_axis=z_opt, radius=0.0170, bulge=0.0024, face_neg_y=True)
    add_curved_lens_disk(bm_lens, y_center=+0.0640, z_axis=z_opt, radius=0.0145, bulge=0.0018, face_neg_y=False)
    create_mesh_object("ACOG_Lenses", bm_lens, mat_lens, smooth_angle_deg=60.0)

    return export_glb_and_stats(out_path)


# =============================================================================
# 2. M68 CCO / CompM4s (~0.135m long)
# =============================================================================

def build_cco_m68(out_path):
    reset_scene()

    mat_body = make_pbr_mat(
        "CCO_AnodizedBlack", base_color=(0.042, 0.044, 0.048, 1.0),
        metallic=0.78, roughness=0.44
    )
    mat_steel = make_pbr_mat(
        "CCO_SteelHardware", base_color=(0.085, 0.090, 0.098, 1.0),
        metallic=0.88, roughness=0.38
    )
    mat_polymer = make_pbr_mat(
        "CCO_PolymerBlack", base_color=(0.036, 0.038, 0.042, 1.0),
        metallic=0.06, roughness=0.62
    )
    mat_rubber = make_pbr_mat(
        "CCO_RubberMatte", base_color=(0.028, 0.030, 0.033, 1.0),
        metallic=0.04, roughness=0.84
    )
    # Named Ruby Anti-Reflective Objective Lens material
    mat_ruby = make_pbr_mat(
        "CCO_RubyLens",
        base_color=(0.62, 0.05, 0.10, 1.0),
        metallic=0.38,
        roughness=0.05,
        emission=(0.22, 0.015, 0.03),
        emission_strength=0.18,
        coat=1.0,
        ior=1.54,
    )
    mat_ocular = make_pbr_mat(
        "CCO_OcularGlass",
        base_color=(0.05, 0.11, 0.14, 1.0),
        metallic=0.22,
        roughness=0.06,
        coat=0.9,
        ior=1.52,
    )

    z_opt = 0.0390  # Standard AR cowitness optical centerline

    # --- Ruggedized Tubular CompM4s Main Housing (0.135m: y_bl -0.0675 to +0.0675) ---
    bm_body = bmesh.new()
    outer_prof = [
        (-0.0640, 0.0202),
        (-0.0620, 0.0212),  # Front objective bezel
        (-0.0380, 0.0212),
        (-0.0340, 0.0196),  # Front step down
        (-0.0220, 0.0196),
        (-0.0180, 0.0215),  # Reinforced central saddle
        (+0.0200, 0.0215),
        (+0.0240, 0.0194),  # Rear step down
        (+0.0580, 0.0194),
        (+0.0620, 0.0204),  # Rear ocular rim
        (+0.0640, 0.0196),
    ]
    inner_prof = [
        (-0.0640, 0.0168),
        (-0.0460, 0.0158),
        (+0.0480, 0.0152),
        (+0.0640, 0.0164),
    ]
    add_hollow_lathe_y(bm_body, outer_prof, inner_prof, segments=32, center_xz=(0.0, z_opt))

    # Central squared turret block & mounting saddle (kept cleanly below inner bore)
    add_box(bm_body, 0.0, 0.001, z_opt - 0.006, 0.038, 0.036, 0.028, bevel=0.0030)

    # Signature CompM4s Lower-Right (-X, lower) AA Battery Compartment Housing
    # Positioned outside the objective bell bore radius so interior lens view stays 100% clear!
    batt_x, batt_z = -0.0235, z_opt - 0.0165
    add_cyl_between(bm_body, (batt_x, -0.042, batt_z), (batt_x, +0.018, batt_z), 0.0092, 0.0092, segments=22)
    # External webbing bridge (only along central saddle, never clipping inside front bell)
    add_box(bm_body, -0.0155, -0.006, batt_z + 0.0045, 0.013, 0.044, 0.012, bevel=0.0020)
    # Knurled battery cap at front (-Y) of battery compartment
    add_knurled_cyl_between(
        bm_body, (batt_x, -0.041, batt_z), (batt_x, -0.051, batt_z),
        radius=0.0096, flutes=24, depth=0.00050
    )

    # Rotary Brightness Intensity Switch (upper-right rear quadrant)
    rot_dir = Vector((-0.72, 0.0, 0.69)).normalized()
    p_sw0 = Vector((0.0, +0.024, z_opt)) + rot_dir * 0.016
    p_sw1 = Vector((0.0, +0.024, z_opt)) + rot_dir * 0.027
    add_cyl_between(bm_body, p_sw0, p_sw1, 0.0088, 0.0084, segments=20)
    add_knurled_cyl_between(bm_body, p_sw1 - rot_dir * 0.001, p_sw1 + rot_dir * 0.0085,
                            radius=0.0092, flutes=18, depth=0.00065)

    # Recessed Elevation (top) & Windage (-X right) Turret Caps
    add_knurled_cyl_between(
        bm_body, (0.0, -0.004, z_opt + 0.019), (0.0, -0.004, z_opt + 0.0265),
        radius=0.0072, flutes=18, depth=0.0004
    )
    add_knurled_cyl_between(
        bm_body, (-0.019, -0.004, z_opt + 0.003), (-0.0265, -0.004, z_opt + 0.003),
        radius=0.0072, flutes=18, depth=0.0004
    )

    create_mesh_object("CCO_MainBody", bm_body, mat_body, smooth_angle_deg=34.0)

    # --- QRP2 Torque-Limiting Picatinny Mount (z_bl = 0.0 to ~0.022) ---
    bm_mount = bmesh.new()
    # Lower Picatinny rail clamp base (resting flat on z_bl = 0.0)
    add_box(bm_mount, 0.0, 0.000, 0.0068, 0.0285, 0.056, 0.0115, bevel=0.0014)
    for side in (-1.0, 1.0):
        add_box(bm_mount, side * 0.0135, 0.000, 0.0028, 0.0045, 0.056, 0.0056, bevel=0.0007)
    # Recoil cross-lug
    add_box(bm_mount, 0.0, 0.000, 0.0018, 0.021, 0.0050, 0.0036, bevel=0.0004)
    # QRP2 Spacer Riser Block (with recessed side lightening pocket ribs)
    add_box(bm_mount, 0.0, 0.000, 0.0165, 0.0245, 0.044, 0.0115, bevel=0.0015)
    # Left-side (+X) locking jaw
    add_box(bm_mount, +0.0160, 0.000, 0.0070, 0.0048, 0.048, 0.0096, bevel=0.0010)
    # Prominent QRP2 Torque-Limiting Knurled Thumb Knob on +X side!
    add_cyl_between(bm_mount, (-0.0155, 0.0, 0.0072), (+0.022, 0.0, 0.0072), 0.0042, 0.0042, segments=16)
    add_knurled_cyl_between(
        bm_mount, (+0.0195, 0.0, 0.0072), (+0.0345, 0.0, 0.0072),
        radius=0.0108, flutes=26, depth=0.00085
    )
    # End cap of QRP2 knob
    add_cyl_between(bm_mount, (+0.0342, 0.0, 0.0072), (+0.0365, 0.0, 0.0072), 0.0085, 0.0072, segments=20)
    create_mesh_object("CCO_QRP2Mount", bm_mount, mat_steel, smooth_angle_deg=32.0)

    # --- Open Front & Rear Flip-Up Lens Caps (Polymer) ---
    bm_caps = bmesh.new()
    # Front cap ring (-Y) + top hinge + open flip lid angled ~112 deg up/back
    add_hollow_lathe_y(
        bm_caps,
        [(-0.0675, 0.0226), (-0.0565, 0.0226)],
        [(-0.0675, 0.0205), (-0.0565, 0.0205)],
        segments=28, center_xz=(0.0, z_opt)
    )
    # Front hinge knuckle at top
    add_cyl_between(bm_caps, (-0.007, -0.0635, z_opt + 0.0242), (+0.007, -0.0635, z_opt + 0.0242), 0.0028, 0.0028, segments=12)
    # Front open lid (swung open upward & slightly rearward)
    f_pivot = Vector((0.0, -0.0635, z_opt + 0.0245))
    f_ang = math.radians(112.0)  # tilted up and slightly back
    f_up = Vector((0.0, -math.cos(f_ang), math.sin(f_ang)))  # along lid radius
    f_norm = Vector((0.0, -math.sin(f_ang), -math.cos(f_ang)))  # lid thickness normal
    f_center = f_pivot + f_up * 0.0225
    add_cyl_between(bm_caps, f_center - f_norm * 0.0022, f_center + f_norm * 0.0022, 0.0218, 0.0210, segments=26)
    # Rim lip on open front lid
    add_cyl_between(bm_caps, f_center + f_norm * 0.0018, f_center + f_norm * 0.0046, 0.0212, 0.0205, segments=26)

    # Rear cap ring (+Y) + top hinge + open flip lid angled ~115 deg up/forward
    add_hollow_lathe_y(
        bm_caps,
        [(+0.0565, 0.0218), (+0.0675, 0.0218)],
        [(+0.0565, 0.0196), (+0.0675, 0.0196)],
        segments=28, center_xz=(0.0, z_opt)
    )
    add_cyl_between(bm_caps, (-0.007, +0.0635, z_opt + 0.0235), (+0.007, +0.0635, z_opt + 0.0235), 0.0028, 0.0028, segments=12)
    r_pivot = Vector((0.0, +0.0635, z_opt + 0.0238))
    r_ang = math.radians(115.0)
    r_up = Vector((0.0, math.cos(r_ang), math.sin(r_ang)))
    r_norm = Vector((0.0, math.sin(r_ang), -math.cos(r_ang)))
    r_center = r_pivot + r_up * 0.0215
    add_cyl_between(bm_caps, r_center - r_norm * 0.0022, r_center + r_norm * 0.0022, 0.0208, 0.0200, segments=26)
    add_cyl_between(bm_caps, r_center + r_norm * 0.0018, r_center + r_norm * 0.0044, 0.0202, 0.0195, segments=26)

    create_mesh_object("CCO_FlipLensCaps", bm_caps, mat_polymer, smooth_angle_deg=35.0)

    # --- Rubber Turret Retention Straps ---
    bm_rub = bmesh.new()
    strap_pts = [
        (0.0, -0.004, z_opt + 0.0268),
        (-0.012, -0.004, z_opt + 0.0245),
        (-0.022, -0.004, z_opt + 0.0155),
        (-0.0268, -0.004, z_opt + 0.003),
    ]
    add_tube_path(bm_rub, strap_pts, radius=0.0011, segments=8)
    create_mesh_object("CCO_RubberStraps", bm_rub, mat_rubber, smooth_angle_deg=50.0)

    # --- Ruby Anti-Reflective Objective Lens (front -Y) ---
    bm_ruby = bmesh.new()
    add_curved_lens_disk(bm_ruby, y_center=-0.0510, z_axis=z_opt, radius=0.0160, bulge=0.0026, face_neg_y=True)
    create_mesh_object("CCO_RubyObjectiveLens", bm_ruby, mat_ruby, smooth_angle_deg=60.0)

    # --- Ocular Lens (rear +Y) ---
    bm_oc = bmesh.new()
    add_curved_lens_disk(bm_oc, y_center=+0.0530, z_axis=z_opt, radius=0.0154, bulge=0.0016, face_neg_y=False)
    create_mesh_object("CCO_OcularLens", bm_oc, mat_ocular, smooth_angle_deg=60.0)

    return export_glb_and_stats(out_path)


# =============================================================================
# 3. 3-Chamber Competition Muzzle Brake (~0.068m long)
# =============================================================================

def build_brake_3chamber(out_path):
    reset_scene()

    mat_park = make_pbr_mat(
        "Brake_ParkerizedSteel", base_color=(0.075, 0.078, 0.084, 1.0),
        metallic=0.88, roughness=0.46
    )
    mat_mach = make_pbr_mat(
        "Brake_MachinedSteel", base_color=(0.14, 0.145, 0.155, 1.0),
        metallic=0.92, roughness=0.30
    )
    mat_port_dark = make_pbr_mat(
        "Brake_BoreCarbon", base_color=(0.025, 0.025, 0.028, 1.0),
        metallic=0.35, roughness=0.85
    )

    # Length 0.068m: y_bl from -0.034 (muzzle front / glTF +Z) to +0.034 (rear crush washer / glTF -Z)
    bm = bmesh.new()

    # 1. Rear Crush-Washer Collar (+0.0300 to +0.0340) + Threaded Shoulder Collar (+0.0195 to +0.0300)
    add_hollow_lathe_y(
        bm,
        [
            (+0.0195, 0.0114),
            (+0.0210, 0.0118),
            (+0.0285, 0.0118),  # Wrench collar
            (+0.0298, 0.0108),  # Groove
            (+0.0305, 0.0112),  # Crush washer front
            (+0.0340, 0.0098),  # Crush washer tapered rear
        ],
        [
            (+0.0195, 0.0036),
            (+0.0340, 0.0062),  # 1/2x28 thread socket
        ],
        segments=28, center_xz=(0.0, 0.0)
    )
    # Machined spanner wrench flats on collar (left/right subtle raised boss pads)
    add_box(bm, 0.0, +0.0248, 0.0, 0.0222, 0.0072, 0.0185, bevel=0.0010)

    # 2. Top & Bottom Longitudinal Spine Bridges (connecting rear collar through 3 chambers to front crown)
    # Chamfered competition brake profile: width 0.023m, height 0.020m
    # Top spine (+Z_bl = +Y_gltf) and Bottom spine (-Z_bl = -Y_gltf) leave wide-open lateral gas chambers!
    for z_sign in (-1.0, 1.0):
        add_box(bm, 0.0, -0.0065, z_sign * 0.0082, 0.0226, 0.0530, 0.0046, bevel=0.0016)

    # 3. Four Machined Baffle Walls forming 3 Distinct Angled Lateral Gas-Baffle Chambers!
    # Chamber 1: y in (+0.0085 .. +0.0175)
    # Chamber 2: y in (-0.0065 .. +0.0025)
    # Chamber 3: y in (-0.0215 .. -0.0125)
    # Baffle walls at: rear transition (+0.0185), wall 1 (+0.0055), wall 2 (-0.0095), front muzzle crown (-0.0280)
    # Each internal baffle wall has left & right angled vanes swept rearward (~16 deg) to redirect gas!
    def add_baffle_wall(y_center, thickness, angle_rad=0.28):
        # Upper & lower bore bridges around the 5.56mm bore (r=0.0034)
        for z_s in (-1.0, 1.0):
            add_box(bm, 0.0, y_center, z_s * 0.0052, 0.0074, thickness, 0.0040, bevel=0.0005)
        # Left & right angled gas-deflector vanes (swept toward +Y rear to counter recoil)
        for x_s in (-1.0, 1.0):
            add_box(
                bm,
                x_s * 0.0076,
                y_center + 0.0012,
                0.0,
                0.0092,
                thickness,
                0.0168,
                rot_euler=(0.0, 0.0, -x_s * angle_rad),
                bevel=0.0007,
            )

    # Rear blast wall
    add_baffle_wall(+0.0180, 0.0046, angle_rad=0.12)
    # Internal angled baffle walls 1 & 2
    add_baffle_wall(+0.0050, 0.0044, angle_rad=0.28)
    add_baffle_wall(-0.0095, 0.0044, angle_rad=0.28)
    # Thick front muzzle exit crown plate (-0.0340 to -0.0225)
    add_baffle_wall(-0.0278, 0.0085, angle_rad=0.14)

    # Front muzzle crown chamfered face ring (-0.0340 to -0.0300)
    add_hollow_lathe_y(
        bm,
        [(-0.0340, 0.0092), (-0.0320, 0.0108), (-0.0295, 0.0108)],
        [(-0.0340, 0.0038), (-0.0320, 0.0033), (-0.0295, 0.0033)],
        segments=24, center_xz=(0.0, 0.0)
    )

    create_mesh_object("Brake_MainBody", bm, mat_park, smooth_angle_deg=32.0)

    # 4. Machined Bright-Steel Bevel Accent Rings (front crown & crush washer edge)
    bm_acc = bmesh.new()
    add_hollow_lathe_y(
        bm_acc,
        [(-0.0342, 0.0056), (-0.0334, 0.0068)],
        [(-0.0342, 0.0036), (-0.0334, 0.0034)],
        segments=24, center_xz=(0.0, 0.0)
    )
    # Top gas-port compensator chamfer rings (3 ports along top +Z_bl spine)
    for py in (+0.0115, -0.0020, -0.0155):
        add_cyl_between(bm_acc, (0.0, py, 0.0098), (0.0, py, 0.0108), 0.0024, 0.0021, segments=14)
    create_mesh_object("Brake_MachinedAccents", bm_acc, mat_mach, smooth_angle_deg=35.0)

    # 5. Dark Carbon-Fouled Top Compensator Port Holes & Inner Bore Liner
    bm_dark = bmesh.new()
    for py in (+0.0115, -0.0020, -0.0155):
        add_cyl_between(bm_dark, (0.0, py, 0.0072), (0.0, py, 0.0109), 0.0014, 0.0014, segments=12)
    # Darkened bore throat inside rear socket
    add_cyl_between(bm_dark, (0.0, +0.020, 0.0), (0.0, +0.033, 0.0), 0.0034, 0.0034, segments=14)
    create_mesh_object("Brake_GasPorts", bm_dark, mat_port_dark, smooth_angle_deg=45.0)

    return export_glb_and_stats(out_path)


# =============================================================================
# 4. QD 5.56 Suppressor (~0.162m long)
# =============================================================================

def build_suppressor_qd556(out_path):
    reset_scene()

    # Cerakote Flat-Dark-Earth / Titanium-Gray matte high-temp finish
    mat_tube = make_pbr_mat(
        "Suppressor_CerakoteFDE_Ti",
        base_color=(0.26, 0.23, 0.19, 1.0),
        metallic=0.58,
        roughness=0.52,
    )
    # Subtle heat-affected TIG weld bead tint (warm bronze-titanium sheen)
    mat_weld = make_pbr_mat(
        "Suppressor_WeldHeatTint",
        base_color=(0.31, 0.25, 0.18, 1.0),
        metallic=0.76,
        roughness=0.38,
    )
    # Dark nitride steel QD locking collar & endcap core
    mat_collar = make_pbr_mat(
        "Suppressor_DarkSteel",
        base_color=(0.085, 0.088, 0.095, 1.0),
        metallic=0.86,
        roughness=0.42,
    )
    mat_bore = make_pbr_mat(
        "Suppressor_BoreDark",
        base_color=(0.022, 0.022, 0.024, 1.0),
        metallic=0.30,
        roughness=0.88,
    )

    # Length 0.162m: y_bl from -0.081 (front flash-hider tip / glTF +Z) to +0.081 (rear QD base / glTF -Z)
    bm_tube = bmesh.new()
    outer_prof = [
        (-0.0680, 0.0176),  # Front endcap bevel
        (-0.0645, 0.0192),  # Main tube front (38.4mm OD)
        (+0.0360, 0.0192),  # Main baffled tube
        (+0.0410, 0.0196),  # Blast chamber slight step
        (+0.0560, 0.0196),  # Rear weld shoulder
        (+0.0590, 0.0184),  # Transition to QD collar
    ]
    inner_prof = [
        (-0.0680, 0.0040),
        (-0.0620, 0.0040),
        (+0.0590, 0.0120),
    ]
    add_hollow_lathe_y(bm_tube, outer_prof, inner_prof, segments=36, center_xz=(0.0, 0.0))

    # Front Flash-Hider Endcap Prongs (4 sleek tapered scalloped prongs from y = -0.0680 to -0.0810)
    n_prongs = 4
    for p_i in range(n_prongs):
        ang = (2.0 * math.pi * p_i) / n_prongs + math.pi * 0.25
        # Curved tapered prong from base radius 0.0135 to tip radius 0.0128
        p_base = (math.cos(ang) * 0.0132, -0.0675, math.sin(ang) * 0.0132)
        p_tip = (math.cos(ang) * 0.0122, -0.0810, math.sin(ang) * 0.0122)
        add_cyl_between(bm_tube, p_base, p_tip, r0=0.0032, r1=0.0019, segments=10, cap_ends=True)
    # Recessed stepped front endcap collar around bore
    add_hollow_lathe_y(
        bm_tube,
        [(-0.0725, 0.0148), (-0.0705, 0.0160), (-0.0675, 0.0176)],
        [(-0.0725, 0.0040), (-0.0675, 0.0040)],
        segments=32, center_xz=(0.0, 0.0)
    )
    create_mesh_object("Suppressor_CerakoteTube", bm_tube, mat_tube, smooth_angle_deg=35.0)

    # --- Subtle Circumferential TIG Weld Beads (5 organic rippled rings along baffle seams) ---
    bm_weld = bmesh.new()
    weld_ys = [-0.048, -0.026, -0.004, +0.018, +0.0385]
    for w_idx, wy in enumerate(weld_ys):
        phase = w_idx * 1.37
        r_base = 0.01935 if wy < 0.037 else 0.01955

        def weld_mod(y_val, th, r_in, _wy=wy, _ph=phase, _rb=r_base):
            # Subtle TIG dime-stack ripple around circumference
            dy = abs(y_val - _wy)
            crown = max(0.0, 1.0 - (dy / 0.0018) ** 2)
            ripple = 0.00022 * math.sin(th * 26.0 + _ph) + 0.00010 * math.cos(th * 11.0 - _ph)
            rr = r_in + crown * (0.00055 + ripple)
            return rr, rr

        w_prof = [
            (wy - 0.0018, r_base - 0.0001),
            (wy - 0.0009, r_base),
            (wy,          r_base),
            (wy + 0.0009, r_base),
            (wy + 0.0018, r_base - 0.0001),
        ]
        add_lathe_y(
            bm_weld, w_prof, segments=40, center_xz=(0.0, 0.0),
            cap_start=False, cap_end=False, radius_mod=weld_mod
        )
    create_mesh_object("Suppressor_TIGWelds", bm_weld, mat_weld, smooth_angle_deg=55.0)

    # --- Rear Knurled QD Locking Collar & Ratchet Latch (+0.058 to +0.081) ---
    bm_qd = bmesh.new()
    # Knurled collar sleeve
    add_knurled_cyl_between(
        bm_qd, (0.0, +0.0585, 0.0), (0.0, +0.0755, 0.0),
        radius=0.0200, flutes=34, depth=0.00075, cap_ends=True
    )
    # Rear tapered mount shoulder (+0.0750 to +0.0810)
    add_hollow_lathe_y(
        bm_qd,
        [(+0.0748, 0.0188), (+0.0785, 0.0172), (+0.0810, 0.0156)],
        [(+0.0748, 0.0110), (+0.0810, 0.0115)],
        segments=32, center_xz=(0.0, 0.0)
    )
    # Spring-loaded QD locking lever / ratchet tab on shooter's right (-X)
    add_box(bm_qd, -0.0208, +0.0670, 0.0, 0.0046, 0.0135, 0.0085, bevel=0.0009)
    add_cyl_between(bm_qd, (-0.019, +0.0670, -0.0055), (-0.019, +0.0670, +0.0055), 0.0020, 0.0020, segments=10)
    create_mesh_object("Suppressor_QDCollar", bm_qd, mat_collar, smooth_angle_deg=32.0)

    # --- Darkened Bore Aperture Core ---
    bm_bore = bmesh.new()
    add_cyl_between(bm_bore, (0.0, -0.0695, 0.0), (0.0, -0.0550, 0.0), 0.0038, 0.0038, segments=16)
    add_cyl_between(bm_bore, (0.0, +0.0660, 0.0), (0.0, +0.0802, 0.0), 0.0108, 0.0108, segments=20)
    create_mesh_object("Suppressor_BoreCore", bm_bore, mat_bore, smooth_angle_deg=45.0)

    return export_glb_and_stats(out_path)


# =============================================================================
# 5. Stacked Woven Burlap Shooting Sandbags (~0.38m wide)
# =============================================================================

def generate_burlap_textures(size=512):
    """
    Deterministically synthesize seamless 512x512 woven jute/burlap albedo + tangent-space
    normal map PNGs via NumPy, then load into Blender images for clean WebP packing.
    """
    albedo_path = os.path.join(TEX_TMP_DIR, "burlap_albedo.png")
    normal_path = os.path.join(TEX_TMP_DIR, "burlap_normal.png")

    rng = np.random.default_rng(42)
    coords = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    u, v = np.meshgrid(coords, coords)  # shape (size, size)

    # Coarse burlap plain-weave frequency: 44 warp x 44 weft yarns per tile
    n_threads = 44.0
    tu = u * n_threads
    tv = v * n_threads

    # Thread index per pixel for per-yarn color & thickness variation
    iu = np.floor(tu).astype(np.int32) % int(n_threads)
    iv = np.floor(tv).astype(np.int32) % int(n_threads)
    warp_tint = rng.uniform(-0.075, 0.075, size=int(n_threads)).astype(np.float32)[iu]
    weft_tint = rng.uniform(-0.075, 0.075, size=int(n_threads)).astype(np.float32)[iv]

    # Fractional position across each yarn (-1..1)
    fu = (tu - np.floor(tu)) * 2.0 - 1.0
    fv = (tv - np.floor(tv)) * 2.0 - 1.0

    # Slight organic yarn wiggle
    wiggle_u = 0.09 * np.sin(2.0 * math.pi * v * 6.0 + iu * 0.9)
    wiggle_v = 0.09 * np.sin(2.0 * math.pi * u * 6.0 + iv * 1.1)
    fu_w = np.clip(fu + wiggle_u, -1.0, 1.0)
    fv_w = np.clip(fv + wiggle_v, -1.0, 1.0)

    # Rounded yarn cross-section profile (0 in gaps, 1 on yarn crest)
    prof_u = np.clip(1.0 - (fu_w / 0.86) ** 2, 0.0, 1.0) ** 0.72
    prof_v = np.clip(1.0 - (fv_w / 0.86) ** 2, 0.0, 1.0) ** 0.72

    # Plain weave over-under alternation
    parity = ((iu + iv) % 2).astype(np.float32)
    over_u = 0.55 + 0.45 * np.cos(math.pi * (fv_w * 0.5 + (1.0 - parity)))
    over_v = 0.55 + 0.45 * np.cos(math.pi * (fu_w * 0.5 + parity))

    h_u = prof_u * over_u
    h_v = prof_v * over_v
    use_u = h_u >= h_v
    height = np.maximum(h_u, h_v)

    # Fine jute fiber striations along yarn length
    fiber_u = 0.06 * np.sin(fu_w * 14.0 + v * 120.0) * prof_u
    fiber_v = 0.06 * np.sin(fv_w * 14.0 + u * 120.0) * prof_v
    fine_noise = rng.normal(0.0, 0.025, size=(size, size)).astype(np.float32)
    height = np.clip(height + np.where(use_u, fiber_u, fiber_v) + fine_noise, 0.0, 1.0)

    # Low-frequency natural desert-dust & canvas mottling
    mottle = (
        0.04 * np.sin(2.0 * math.pi * (u * 2.0 + v * 1.0))
        + 0.03 * np.cos(2.0 * math.pi * (u * 3.0 - v * 2.0))
    )

    # Warm woven jute/burlap base RGB (sRGB)
    yarn_var = np.where(use_u, warp_tint, weft_tint)
    ao = 0.36 + 0.64 * (height ** 0.85)  # deep dark gaps between coarse jute threads
    r = np.clip((0.62 + yarn_var + mottle) * ao, 0.08, 0.92)
    g = np.clip((0.50 + yarn_var * 0.88 + mottle * 0.85) * ao, 0.06, 0.85)
    b = np.clip((0.33 + yarn_var * 0.65 + mottle * 0.65) * ao, 0.04, 0.70)

    # Tangent-space normal map from heightfield via central differences (wrapping seamlessly)
    dh_du = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 3.2
    dh_dv = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 3.2
    nx = -dh_du
    ny = -dh_dv
    nz = np.ones_like(height)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    nx = nx * inv_len * 0.5 + 0.5
    ny = ny * inv_len * 0.5 + 0.5
    nz = nz * inv_len * 0.5 + 0.5

    def save_blender_img(name, r_ch, g_ch, b_ch, filepath, colorspace):
        img = bpy.data.images.new(name, width=size, height=size, alpha=False)
        rgba = np.ones((size, size, 4), dtype=np.float32)
        rgba[:, :, 0] = r_ch
        rgba[:, :, 1] = g_ch
        rgba[:, :, 2] = b_ch
        img.pixels.foreach_set(rgba.ravel())
        img.filepath_raw = filepath
        img.file_format = "PNG"
        img.save()
        img.colorspace_settings.name = colorspace
        img.pack()
        return img

    img_albedo = save_blender_img("Burlap_Albedo", r, g, b, albedo_path, "sRGB")
    img_normal = save_blender_img("Burlap_Normal", nx, ny, nz, normal_path, "Non-Color")
    return img_albedo, img_normal


def add_sculpted_sandbag(
    bm,
    bm_twine,
    center,
    length_x,
    width_y,
    height_z,
    rot_z_deg=0.0,
    slump_sag=0.0,
    seed=0.0,
    nu=30,
    nv=18,
    clamp_floor_z=0.0,
):
    """
    Sculpt an organically slumped burlap sandbag with tied-off stitched ears,
    hemp twine tie bands, and gentle multi-frequency fabric creases.
    """
    rot_m = Euler((0.0, 0.0, math.radians(rot_z_deg)), "XYZ").to_matrix()
    ctr = Vector(center)
    half_l = length_x * 0.5
    half_w = width_y * 0.5
    half_h = height_z * 0.5

    uv_layer = bm.loops.layers.uv.verify()
    grid = []

    for i in range(nu + 1):
        u_t = i / nu  # 0..1 along bag length (-X to +X)
        s = u_t * 2.0 - 1.0  # -1..+1
        abs_s = abs(s)

        # Tied-off ear profile: plump belly -> organic gathered neck around |s|=0.84 -> soft stitched ear
        if abs_s < 0.80:
            belly = math.cos((abs_s / 0.80) * (math.pi * 0.45)) ** 0.56
            r_w = half_w * (0.26 + 0.74 * belly)
            r_h = half_h * (0.24 + 0.76 * belly)
        elif abs_s < 0.89:
            # Gathered twine tie neck
            t = (abs_s - 0.80) / 0.09
            pinch = 1.0 - 0.48 * math.sin(t * math.pi)
            r_w = half_w * 0.30 * pinch
            r_h = half_h * 0.26 * pinch
        else:
            # Softly tapered stitched canvas ear tip (not rigid candy-wrapper)
            t = (abs_s - 0.89) / 0.11
            taper = max(0.08, math.cos(t * math.pi * 0.48))
            r_w = half_w * (0.14 + 0.16 * taper)
            r_h = half_h * (0.11 * (1.0 - 0.80 * t))

        x_local = s * half_l
        ring = []
        for j in range(nv):
            v_t = j / nv
            th = v_t * 2.0 * math.pi  # around cross section
            ct, st = math.cos(th), math.sin(th)

            # Gravity slump: flatten underside & slightly widen lower flanks
            y_local = ct * r_w * (1.0 + 0.14 * max(0.0, -st))
            if st < 0.0:
                # Gently flattened bottom contact patch
                z_local = -((-st) ** 0.72) * r_h * 0.84
            else:
                z_local = (st ** 0.88) * r_h * 1.06

            # Center saddle sag (for top bag draping across the two lower bags!)
            if slump_sag != 0.0:
                z_local -= slump_sag * (1.0 - s * s) * (0.65 + 0.35 * abs(ct))

            # Gentle sculptural fabric creases (stronger near pinched ears)
            ear_weight = 0.35 + 0.95 * (abs_s ** 2.2)
            crease = (
                0.0028 * math.sin(th * 5.0 + s * 6.5 + seed)
                + 0.0018 * math.cos(th * 3.0 - s * 11.0 + seed * 1.7)
                + 0.0012 * math.sin(th * 8.0 + s * 3.0 - seed * 0.8)
            ) * ear_weight
            # Subtle stitched side hem ridge along th = 0 and th = pi
            seam = 0.0016 * math.exp(-((abs(st)) / 0.14) ** 2) * (1.0 - 0.3 * abs_s)

            y_local += ct * (crease + seam)
            z_local += st * crease

            world_pt = ctr + (rot_m @ Vector((x_local, y_local, z_local)))
            if clamp_floor_z is not None and world_pt.z < clamp_floor_z:
                world_pt.z = clamp_floor_z + 0.0005 * (world_pt.z - clamp_floor_z)
            ring.append(bm.verts.new(world_pt))
        grid.append(ring)

    # Stitch quad grid with continuous burlap UVs
    for i in range(nu):
        u0 = (i / nu) * 2.4
        u1 = ((i + 1) / nu) * 2.4
        for j in range(nv):
            nj = (j + 1) % nv
            v0 = (j / nv) * 1.8
            v1 = ((j + 1) / nv) * 1.8
            f = bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][nj], grid[i][nj]))
            f.loops[0][uv_layer].uv = (u0, v0)
            f.loops[1][uv_layer].uv = (u1, v0)
            f.loops[2][uv_layer].uv = (u1, v1)
            f.loops[3][uv_layer].uv = (u0, v1)

    # Cap pinched ear tips cleanly
    for end_idx, rev in ((0, True), (nu, False)):
        ring = grid[end_idx]
        c_pt = sum((v.co for v in ring), Vector()) / len(ring)
        cv = bm.verts.new(c_pt)
        for j in range(nv):
            nj = (j + 1) % nv
            f = bm.faces.new((cv, ring[nj], ring[j]) if rev else (cv, ring[j], ring[nj]))
            for lp in f.loops:
                lp[uv_layer].uv = (0.5, 0.5)

    # Hemp twine tie bands wrapped tightly around both pinched ear necks (|s| = 0.825)
    for side_s in (-0.825, +0.825):
        x_neck = side_s * half_l
        tw_pts = []
        for k in range(18):
            th = (2.0 * math.pi * k) / 18.0
            rx = half_w * 0.175
            rz = half_h * 0.155
            p_loc = Vector((x_neck, math.cos(th) * rx, math.sin(th) * rz))
            p_w = ctr + (rot_m @ p_loc)
            if clamp_floor_z is not None:
                p_w.z = max(clamp_floor_z + 0.002, p_w.z)
            tw_pts.append(p_w)
        add_tube_path(bm_twine, tw_pts, radius=0.0026, segments=6, closed=True)


def build_burlap_sandbags(out_path):
    reset_scene()

    img_albedo, img_normal = generate_burlap_textures(size=512)

    mat_burlap = make_pbr_mat(
        "Sandbag_WovenBurlap",
        base_color=(1.0, 1.0, 1.0, 1.0),
        metallic=0.0,
        roughness=0.92,
        albedo_img=img_albedo,
        normal_img=img_normal,
        normal_strength=1.15,
    )
    mat_twine = make_pbr_mat(
        "Sandbag_HempTwine",
        base_color=(0.36, 0.27, 0.16, 1.0),
        metallic=0.0,
        roughness=0.88,
    )

    bm_bags = bmesh.new()
    bm_twine = bmesh.new()

    # Stack of 3 organically slumped sandbags (~0.38m wide across X, resting flat on z_bl = 0.0)
    # 1. Bottom-left bag
    add_sculpted_sandbag(
        bm_bags, bm_twine,
        center=(-0.082, +0.012, 0.048),
        length_x=0.212, width_y=0.168, height_z=0.110,
        rot_z_deg=+14.0, slump_sag=0.0, seed=1.2, clamp_floor_z=0.0,
    )
    # 2. Bottom-right bag
    add_sculpted_sandbag(
        bm_bags, bm_twine,
        center=(+0.084, -0.010, 0.048),
        length_x=0.208, width_y=0.166, height_z=0.108,
        rot_z_deg=-11.0, slump_sag=0.0, seed=3.7, clamp_floor_z=0.0,
    )
    # 3. Top cradled sandbag draped across the valley between the two bottom bags
    add_sculpted_sandbag(
        bm_bags, bm_twine,
        center=(-0.002, -0.002, 0.128),
        length_x=0.250, width_y=0.170, height_z=0.104,
        rot_z_deg=+5.0, slump_sag=0.018, seed=6.4, clamp_floor_z=0.0,
    )

    create_mesh_object(
        "Burlap_Sandbags_Stack", bm_bags, mat_burlap,
        smooth_angle_deg=None, keep_uvs=True
    )
    create_mesh_object(
        "Burlap_TwineTies", bm_twine, mat_twine,
        smooth_angle_deg=60.0
    )

    return export_glb_and_stats(out_path)


# =============================================================================
# 5-Asset Studio Contact-Sheet Proof Render
# =============================================================================

def render_proof_contact_sheet(asset_paths, proof_png_path):
    """
    Re-import all 5 exported GLB files into a clean studio scene and render a crisp
    1600x900 5-asset visual verification proof sheet.
    """
    reset_scene()
    scene = bpy.context.scene

    # Enable Cycles CPU rendering (100% deterministic headlessly on macOS)
    try:
        bpy.ops.preferences.addon_enable(module="cycles")
    except Exception:
        pass

    avail_engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    if "CYCLES" in avail_engines:
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = 28
        scene.cycles.use_denoising = True
    else:
        scene.render.engine = "BLENDER_EEVEE"

    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = proof_png_path

    # Studio cyclorama dark-slate backdrop so matte-black hardware & warm burlap both pop
    world = bpy.data.worlds.new("ProofWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.055, 0.062, 0.075, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    # Floor plane + subtle grid pedestals
    bm_floor = bmesh.new()
    add_box(bm_floor, 0.0, 0.0, -0.005, 4.0, 3.0, 0.010)
    mat_floor = make_pbr_mat(
        "ProofFloor", base_color=(0.11, 0.115, 0.125, 1.0), metallic=0.1, roughness=0.72
    )
    create_mesh_object("Proof_Floor", bm_floor, mat_floor, smooth_angle_deg=30.0)

    # Arrange 5 models in 2 crisp rows (normalized to ~0.34m display span so all details read clearly!)
    # Top row (y = +0.20): ACOG, CCO, 3-Chamber Brake
    # Bottom row (y = -0.22): QD Suppressor, Burlap Sandbags
    slots = [
        (-0.46, +0.20, 0.34, math.radians(-32)),  # 1. ACOG TA31
        ( 0.00, +0.20, 0.34, math.radians(-32)),  # 2. CCO M68
        (+0.46, +0.20, 0.30, math.radians(-38)),  # 3. 3-Chamber Brake
        (-0.24, -0.22, 0.42, math.radians(-26)),  # 4. QD 5.56 Suppressor
        (+0.26, -0.22, 0.42, math.radians(-22)),  # 5. Burlap Sandbags
    ]

    mat_plinth = make_pbr_mat(
        "ProofPlinth", base_color=(0.17, 0.18, 0.20, 1.0), metallic=0.15, roughness=0.55
    )

    for idx, (glb_path, (sx, sy, target_span, yaw)) in enumerate(zip(asset_paths, slots)):
        # Subtle pedestal disc
        bm_p = bmesh.new()
        add_cyl_between(bm_p, (sx, sy, 0.0), (sx, sy, 0.008), 0.19, 0.185, segments=32)
        create_mesh_object(f"Plinth_{idx}", bm_p, mat_plinth, smooth_angle_deg=35.0)

        before = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=glb_path)
        imported = [o for o in bpy.context.scene.objects if o not in before]

        # Parent imported root objects to an empty for clean scale/rotation/grounding
        root = bpy.data.objects.new(f"Slot_{idx}_{os.path.basename(glb_path)}", None)
        bpy.context.scene.collection.objects.link(root)
        for o in imported:
            if o.parent is None:
                o.parent = root

        # Compute bounding box of imported meshes in world space
        bpy.context.view_layer.update()
        min_v = Vector((1e9, 1e9, 1e9))
        max_v = Vector((-1e9, -1e9, -1e9))
        for o in imported:
            if o.type != "MESH":
                continue
            for corner in o.bound_box:
                wc = o.matrix_world @ Vector(corner)
                min_v.x = min(min_v.x, wc.x)
                min_v.y = min(min_v.y, wc.y)
                min_v.z = min(min_v.z, wc.z)
                max_v.x = max(max_v.x, wc.x)
                max_v.y = max(max_v.y, wc.y)
                max_v.z = max(max_v.z, wc.z)

        span = max(max_v.x - min_v.x, max_v.y - min_v.y, max_v.z - min_v.z, 1e-4)
        scale = target_span / span
        mid_x = 0.5 * (min_v.x + max_v.x)
        mid_y = 0.5 * (min_v.y + max_v.y)
        base_z = min_v.z

        # Shift children so object is centered in XY and resting on z=0 before rotating
        for o in imported:
            if o.parent == root:
                o.location.x -= mid_x
                o.location.y -= mid_y
                o.location.z -= base_z

        root.scale = (scale, scale, scale)
        root.rotation_euler = (0.0, 0.0, yaw)
        root.location = (sx, sy, 0.0085)

    # 3-Point Studio + Warm Maricopa Rim Lighting
    def add_area_light(name, loc, target, energy, size, color):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new(name, ldata)
        scene.collection.objects.link(lobj)
        lobj.location = loc
        direction = Vector(target) - Vector(loc)
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    add_area_light("KeyLight", (0.8, -1.1, 1.4), (0.0, 0.0, 0.08), energy=140.0, size=1.1, color=(1.0, 0.96, 0.90))
    add_area_light("FillLight", (-1.2, -0.7, 0.9), (0.0, 0.0, 0.08), energy=65.0, size=1.4, color=(0.78, 0.88, 1.0))
    add_area_light("RimLight", (0.0, +1.2, 0.85), (0.0, 0.0, 0.08), energy=110.0, size=1.3, color=(1.0, 0.86, 0.68))

    # Camera framed cleanly over all 5 pedestals (full margins around flip-up caps)
    cam_data = bpy.data.cameras.new("ProofCam")
    cam_data.lens = 48.0
    cam_obj = bpy.data.objects.new("ProofCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, -1.44, 1.14)
    cam_dir = Vector((0.0, 0.01, 0.06)) - cam_obj.location
    cam_obj.rotation_euler = cam_dir.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    bpy.ops.render.render(write_still=True)


# =============================================================================
# Main Entrypoint
# =============================================================================

def main():
    builders = [
        ("acog_ta31.glb", build_acog_ta31),
        ("cco_m68.glb", build_cco_m68),
        ("brake_3chamber.glb", build_brake_3chamber),
        ("suppressor_qd556.glb", build_suppressor_qd556),
        ("burlap_sandbags.glb", build_burlap_sandbags),
    ]

    results = []
    exported_paths = []
    for filename, fn in builders:
        out_path = os.path.join(OUT_DIR, filename)
        stats = fn(out_path)
        results.append(stats)
        exported_paths.append(out_path)
        print(
            f"[V4_HARDWARE] {stats['file']:22s} | "
            f"{stats['kb']:7.1f} KB | "
            f"verts={stats['verts']:6d} | "
            f"tris={stats['tris']:6d} | "
            f"glTF dims(X,Y,Z)={stats['dims_gltf_m']}"
        )

    print(f"[V4_HARDWARE] Rendering 5-asset proof contact sheet -> {PROOF_PNG}")
    render_proof_contact_sheet(exported_paths, PROOF_PNG)
    print(f"[V4_HARDWARE] Done! Proof size: {os.path.getsize(PROOF_PNG) / 1024.0:.1f} KB")


if __name__ == "__main__":
    main()
