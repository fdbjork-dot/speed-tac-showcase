#!/usr/bin/env python3
"""
Blender 5.3 V4 Micro-PBR Hardware, Beveled Bench & Diegetic 5S Tray Sculptor
Generates 8 world-class, lightweight (< 450 KB each), game-ready Micro-PBR .glb assets into:
  assets/models/v4_hardware/
    1. acog_ta31.glb           (TA31 4x32 ACOG, 7075-T6 peened grain, 4X32·5.56 BDC stencil, ACOG_FiberOpticRed)
    2. cco_m68.glb             (M68 CCO / CompM4s, bead-blast anodize, QRP2 knurl, M68 CCO·2 MOA, CCO_RubyLens)
    3. brake_3chamber.glb      (3-Chamber Muzzle Brake, manganese-phosphate crystal normal + carbon ports + wrench flats)
    4. suppressor_qd556.glb    (QD 5.56 Suppressor, Inconel/Cerakote thermal heat-temper gradient + carbon soot prongs)
    5. burlap_sandbags.glb     (3 Stacked 2-Tone Olive/Tan Weathered Burlap Sandbags + caliche crease dust + twine)
    6. lpvo_1_6x24.glb         (1-6x24 FFP LPVO in skeletonized dark-earth/bronze 30mm cantilever mount + throw lever)
    7. machinist_kit.glb       (Mitutoyo-style digital calipers set to 0.104", brass pin-gauge block, T-handle driver, red rag)
    8. concrete_wood_bench.glb (1.10m x 0.09m x 1.38m chamfered poured-concrete + oiled-walnut shooting bench top slab)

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
    "d669f7ab-a29b-40b1-a015-eb3d2cae03e0/scratch/v4_micro_pbr_8asset_proof.png"
)

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TEX_TMP_DIR, exist_ok=True)
os.makedirs(os.path.dirname(PROOF_PNG), exist_ok=True)


# =============================================================================
# Pure-NumPy Micro-PBR Synthesis & Subpixel Laser-Stencil Rasterizer
# =============================================================================

# Vector-stroke technical DIN glyph definitions in normalized (0..1, 0..1) glyph box
# Coordinates: x in [0, 1] left-to-right, y in [0, 1] bottom-to-top
GLYPH_STROKES = {
    "0": [((0.15, 0.12), (0.15, 0.88)), ((0.85, 0.12), (0.85, 0.88)),
          ((0.15, 0.88), (0.85, 0.88)), ((0.15, 0.12), (0.85, 0.12)),
          ((0.22, 0.20), (0.78, 0.80))],
    "1": [((0.28, 0.74), (0.54, 0.90)), ((0.54, 0.90), (0.54, 0.10)), ((0.24, 0.10), (0.82, 0.10))],
    "2": [((0.16, 0.74), (0.32, 0.90)), ((0.32, 0.90), (0.74, 0.90)), ((0.74, 0.90), (0.86, 0.72)),
          ((0.86, 0.72), (0.15, 0.10)), ((0.15, 0.10), (0.88, 0.10))],
    "3": [((0.16, 0.88), (0.82, 0.88)), ((0.82, 0.88), (0.52, 0.54)), ((0.52, 0.54), (0.85, 0.36)),
          ((0.85, 0.36), (0.74, 0.12)), ((0.74, 0.12), (0.18, 0.12))],
    "4": [((0.72, 0.10), (0.72, 0.90)), ((0.72, 0.90), (0.12, 0.34)), ((0.12, 0.34), (0.90, 0.34))],
    "5": [((0.84, 0.88), (0.20, 0.88)), ((0.20, 0.88), (0.18, 0.54)), ((0.18, 0.54), (0.76, 0.54)),
          ((0.76, 0.54), (0.86, 0.28)), ((0.86, 0.28), (0.72, 0.12)), ((0.72, 0.12), (0.16, 0.12))],
    "6": [((0.78, 0.88), (0.26, 0.88)), ((0.26, 0.88), (0.15, 0.50)), ((0.15, 0.50), (0.15, 0.16)),
          ((0.15, 0.16), (0.82, 0.16)), ((0.82, 0.16), (0.82, 0.50)), ((0.82, 0.50), (0.15, 0.50))],
    "7": [((0.14, 0.88), (0.86, 0.88)), ((0.86, 0.88), (0.38, 0.10))],
    "8": [((0.20, 0.52), (0.80, 0.52)), ((0.20, 0.88), (0.80, 0.88)), ((0.20, 0.12), (0.80, 0.12)),
          ((0.16, 0.52), (0.16, 0.88)), ((0.84, 0.52), (0.84, 0.88)),
          ((0.14, 0.12), (0.14, 0.52)), ((0.86, 0.12), (0.86, 0.52))],
    "9": [((0.84, 0.50), (0.18, 0.50)), ((0.18, 0.50), (0.18, 0.88)), ((0.18, 0.88), (0.84, 0.88)),
          ((0.84, 0.88), (0.84, 0.12)), ((0.84, 0.12), (0.24, 0.12))],
    "A": [((0.12, 0.10), (0.50, 0.90)), ((0.50, 0.90), (0.88, 0.10)), ((0.26, 0.36), (0.74, 0.36))],
    "B": [((0.16, 0.10), (0.16, 0.90)), ((0.16, 0.90), (0.74, 0.90)), ((0.74, 0.90), (0.84, 0.70)),
          ((0.84, 0.70), (0.72, 0.52)), ((0.16, 0.52), (0.76, 0.52)), ((0.76, 0.52), (0.86, 0.28)),
          ((0.86, 0.28), (0.74, 0.10)), ((0.74, 0.10), (0.16, 0.10))],
    "C": [((0.84, 0.78), (0.70, 0.90)), ((0.70, 0.90), (0.26, 0.90)), ((0.26, 0.90), (0.14, 0.72)),
          ((0.14, 0.72), (0.14, 0.28)), ((0.14, 0.28), (0.26, 0.10)), ((0.26, 0.10), (0.70, 0.10)),
          ((0.70, 0.10), (0.84, 0.22))],
    "D": [((0.16, 0.10), (0.16, 0.90)), ((0.16, 0.90), (0.66, 0.90)), ((0.66, 0.90), (0.86, 0.68)),
          ((0.86, 0.68), (0.86, 0.32)), ((0.86, 0.32), (0.66, 0.10)), ((0.66, 0.10), (0.16, 0.10))],
    "E": [((0.18, 0.10), (0.18, 0.90)), ((0.18, 0.90), (0.84, 0.90)),
          ((0.18, 0.52), (0.72, 0.52)), ((0.18, 0.10), (0.84, 0.10))],
    "F": [((0.18, 0.10), (0.18, 0.90)), ((0.18, 0.90), (0.84, 0.90)), ((0.18, 0.52), (0.72, 0.52))],
    "G": [((0.84, 0.80), (0.68, 0.90)), ((0.68, 0.90), (0.24, 0.90)), ((0.24, 0.90), (0.14, 0.70)),
          ((0.14, 0.70), (0.14, 0.28)), ((0.14, 0.28), (0.26, 0.10)), ((0.26, 0.10), (0.82, 0.10)),
          ((0.82, 0.10), (0.82, 0.46)), ((0.82, 0.46), (0.52, 0.46))],
    "H": [((0.16, 0.10), (0.16, 0.90)), ((0.84, 0.10), (0.84, 0.90)), ((0.16, 0.50), (0.84, 0.50))],
    "I": [((0.26, 0.90), (0.74, 0.90)), ((0.50, 0.90), (0.50, 0.10)), ((0.26, 0.10), (0.74, 0.10))],
    "J": [((0.76, 0.90), (0.76, 0.24)), ((0.76, 0.24), (0.60, 0.10)), ((0.60, 0.10), (0.26, 0.10)),
          ((0.26, 0.10), (0.16, 0.26))],
    "K": [((0.18, 0.10), (0.18, 0.90)), ((0.84, 0.90), (0.22, 0.48)), ((0.36, 0.58), (0.86, 0.10))],
    "L": [((0.18, 0.90), (0.18, 0.10)), ((0.18, 0.10), (0.84, 0.10))],
    "M": [((0.12, 0.10), (0.12, 0.90)), ((0.12, 0.90), (0.50, 0.36)),
          ((0.50, 0.36), (0.88, 0.90)), ((0.88, 0.90), (0.88, 0.10))],
    "N": [((0.16, 0.10), (0.16, 0.90)), ((0.16, 0.90), (0.84, 0.10)), ((0.84, 0.10), (0.84, 0.90))],
    "O": [((0.26, 0.90), (0.74, 0.90)), ((0.74, 0.90), (0.86, 0.72)), ((0.86, 0.72), (0.86, 0.28)),
          ((0.86, 0.28), (0.74, 0.10)), ((0.74, 0.10), (0.26, 0.10)), ((0.26, 0.10), (0.14, 0.28)),
          ((0.14, 0.28), (0.14, 0.72)), ((0.14, 0.72), (0.26, 0.90))],
    "P": [((0.16, 0.10), (0.16, 0.90)), ((0.16, 0.90), (0.74, 0.90)), ((0.74, 0.90), (0.86, 0.70)),
          ((0.86, 0.70), (0.74, 0.50)), ((0.74, 0.50), (0.16, 0.50))],
    "Q": [((0.26, 0.90), (0.74, 0.90)), ((0.74, 0.90), (0.86, 0.72)), ((0.86, 0.72), (0.86, 0.28)),
          ((0.86, 0.28), (0.74, 0.10)), ((0.74, 0.10), (0.26, 0.10)), ((0.26, 0.10), (0.14, 0.28)),
          ((0.14, 0.28), (0.14, 0.72)), ((0.14, 0.72), (0.26, 0.90)), ((0.58, 0.30), (0.90, 0.04))],
    "R": [((0.16, 0.10), (0.16, 0.90)), ((0.16, 0.90), (0.74, 0.90)), ((0.74, 0.90), (0.86, 0.70)),
          ((0.86, 0.70), (0.74, 0.50)), ((0.74, 0.50), (0.16, 0.50)), ((0.54, 0.50), (0.86, 0.10))],
    "S": [((0.82, 0.80), (0.68, 0.90)), ((0.68, 0.90), (0.26, 0.90)), ((0.26, 0.90), (0.16, 0.70)),
          ((0.16, 0.70), (0.84, 0.32)), ((0.84, 0.32), (0.72, 0.10)), ((0.72, 0.10), (0.24, 0.10)),
          ((0.24, 0.10), (0.14, 0.22))],
    "T": [((0.10, 0.90), (0.90, 0.90)), ((0.50, 0.90), (0.50, 0.10))],
    "U": [((0.16, 0.90), (0.16, 0.26)), ((0.16, 0.26), (0.30, 0.10)), ((0.30, 0.10), (0.70, 0.10)),
          ((0.70, 0.10), (0.84, 0.26)), ((0.84, 0.26), (0.84, 0.90))],
    "V": [((0.12, 0.90), (0.50, 0.10)), ((0.50, 0.10), (0.88, 0.90))],
    "W": [((0.08, 0.90), (0.26, 0.10)), ((0.26, 0.10), (0.50, 0.62)),
          ((0.50, 0.62), (0.74, 0.10)), ((0.74, 0.10), (0.92, 0.90))],
    "X": [((0.14, 0.10), (0.86, 0.90)), ((0.14, 0.90), (0.86, 0.10))],
    "Y": [((0.14, 0.90), (0.50, 0.48)), ((0.86, 0.90), (0.50, 0.48)), ((0.50, 0.48), (0.50, 0.10))],
    "Z": [((0.14, 0.90), (0.86, 0.90)), ((0.86, 0.90), (0.14, 0.10)), ((0.14, 0.10), (0.86, 0.10))],
    ".": [((0.46, 0.10), (0.54, 0.18)), ((0.54, 0.10), (0.46, 0.18))],
    "·": [((0.44, 0.46), (0.56, 0.54)), ((0.56, 0.46), (0.44, 0.54))],
    "-": [((0.20, 0.50), (0.80, 0.50))],
    "/": [((0.18, 0.08), (0.82, 0.92))],
    "\"": [((0.32, 0.92), (0.28, 0.66)), ((0.68, 0.92), (0.64, 0.66))],
    ":": [((0.46, 0.68), (0.54, 0.74)), ((0.46, 0.24), (0.54, 0.30))],
}


def make_uv_grid(size=512):
    coords = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    return np.meshgrid(coords, coords)


def periodic_value_noise(size, cells, rng):
    """Smooth tileable bicubic/cosine-interpolated lattice noise on (size, size)."""
    grid = rng.uniform(-1.0, 1.0, size=(cells, cells)).astype(np.float32)
    idx = np.linspace(0.0, float(cells), size, endpoint=False, dtype=np.float32)
    gx, gy = np.meshgrid(idx, idx)
    ix0 = np.floor(gx).astype(np.int32) % cells
    iy0 = np.floor(gy).astype(np.int32) % cells
    ix1 = (ix0 + 1) % cells
    iy1 = (iy0 + 1) % cells
    fx = gx - np.floor(gx)
    fy = gy - np.floor(gy)
    sx = fx * fx * (3.0 - 2.0 * fx)
    sy = fy * fy * (3.0 - 2.0 * fy)
    v00 = grid[iy0, ix0]
    v10 = grid[iy0, ix1]
    v01 = grid[iy1, ix0]
    v11 = grid[iy1, ix1]
    vx0 = v00 + sx * (v10 - v00)
    vx1 = v01 + sx * (v11 - v01)
    return vx0 + sy * (vx1 - vx0)


def fbm_tileable(size, base_cells=8, octaves=5, seed=101, gain=0.52):
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    cells = base_cells
    for _ in range(octaves):
        acc += amp * periodic_value_noise(size, min(cells, size // 2), rng)
        norm += amp
        amp *= gain
        cells *= 2
    return acc / max(norm, 1e-6)


def peened_forged_grain(size=512, seed=77):
    """
    7075-T6 cast-forged & shot-peened micro-grain heightfield:
    high-frequency isotropic micro-dimples + subtle forged satin undulation (zero blotchy mottling).
    """
    rng = np.random.default_rng(seed)
    subtle_wave = fbm_tileable(size, base_cells=16, octaves=2, seed=seed)
    med = periodic_value_noise(size, 128, rng)
    fine = periodic_value_noise(size, 220, rng)
    speck = rng.normal(0.0, 0.14, size=(size, size)).astype(np.float32)
    dimples = 1.0 - np.abs(med)
    dimples2 = 1.0 - np.abs(fine)
    h = 0.14 * subtle_wave + 0.36 * dimples + 0.34 * dimples2 + 0.16 * speck
    h = (h - h.min()) / max(h.max() - h.min(), 1e-6)
    return h.astype(np.float32)


def bead_blast_grain(size=512, seed=202):
    """Uniform ultra-fine glass-bead-blasted Type III hard-coat anodized micro-grain."""
    rng = np.random.default_rng(seed)
    low = fbm_tileable(size, base_cells=18, octaves=2, seed=seed)
    f1 = periodic_value_noise(size, 160, rng)
    f2 = periodic_value_noise(size, 250, rng)
    speck = rng.normal(0.0, 0.18, size=(size, size)).astype(np.float32)
    h = 0.10 * low + 0.36 * f1 + 0.36 * f2 + 0.18 * speck
    h = (h - h.min()) / max(h.max() - h.min(), 1e-6)
    return h.astype(np.float32)


def crystalline_parkerized_grain(size=512, seed=303):
    """Fine manganese-phosphate crystalline parkerized steel micro-facets."""
    rng = np.random.default_rng(seed)
    c1 = np.abs(periodic_value_noise(size, 150, rng))
    c2 = np.abs(periodic_value_noise(size, 240, rng))
    mottle = fbm_tileable(size, base_cells=20, octaves=2, seed=seed)
    grit = rng.normal(0.0, 0.15, size=(size, size)).astype(np.float32)
    h = 0.38 * (1.0 - c1) + 0.36 * (1.0 - c2) + 0.12 * mottle + 0.14 * grit
    h = (h - h.min()) / max(h.max() - h.min(), 1e-6)
    return h.astype(np.float32)


def diamond_knurl_field(u, v, freq_u=64.0, freq_v=64.0):
    """Crisp 45-degree diamond cross-knurling pyramid heightfield in [0, 1]."""
    d1 = np.abs(((u * freq_u + v * freq_v) % 1.0) * 2.0 - 1.0)
    d2 = np.abs(((u * freq_u - v * freq_v) % 1.0) * 2.0 - 1.0)
    pyramids = (1.0 - np.maximum(d1, d2))
    return np.clip(pyramids * 1.15, 0.0, 1.0).astype(np.float32)


def height_to_normal(height, strength=2.6):
    """Convert [0,1] heightfield into tangent-space normal RGB channels in [0,1]."""
    dh_du = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    dh_dv = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    nx = -dh_du
    ny = -dh_dv
    nz = np.ones_like(height, dtype=np.float32)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    return (
        (nx * inv * 0.5 + 0.5).astype(np.float32),
        (ny * inv * 0.5 + 0.5).astype(np.float32),
        (nz * inv * 0.5 + 0.5).astype(np.float32),
    )


def draw_segment_aa(mask, u, v, p0, p1, radius_uv, feather_uv=0.0018):
    """Rasterize an anti-aliased capsule segment onto a float32 UV mask (bbox-accelerated)."""
    x0, y0 = p0
    x1, y1 = p1
    pad = radius_uv + feather_uv * 2.0
    size = mask.shape[0]
    c_min = max(0, int((min(x0, x1) - pad) * size))
    c_max = min(size, int(math.ceil((max(x0, x1) + pad) * size)) + 1)
    r_min = max(0, int((min(y0, y1) - pad) * size))
    r_max = min(size, int(math.ceil((max(y0, y1) + pad) * size)) + 1)
    if c_min >= c_max or r_min >= r_max:
        return

    uu = u[r_min:r_max, c_min:c_max]
    vv = v[r_min:r_max, c_min:c_max]
    dx = x1 - x0
    dy = y1 - y0
    seg_len2 = dx * dx + dy * dy
    if seg_len2 < 1e-10:
        dist = np.sqrt((uu - x0) ** 2 + (vv - y0) ** 2)
    else:
        t = np.clip(((uu - x0) * dx + (vv - y0) * dy) / seg_len2, 0.0, 1.0)
        px = x0 + t * dx
        py = y0 + t * dy
        dist = np.sqrt((uu - px) ** 2 + (vv - py) ** 2)

    alpha = np.clip((radius_uv + feather_uv - dist) / max(feather_uv * 2.0, 1e-6), 0.0, 1.0)
    mask[r_min:r_max, c_min:c_max] = np.maximum(mask[r_min:r_max, c_min:c_max], alpha)


def draw_text_uv(mask, u, v, text, center_u, center_v, char_w, char_h, stroke_r, tracking=1.32):
    """Draw centered technical DIN stencil string onto mask in UV coordinates."""
    text_up = text.upper()
    step = char_w * tracking
    total_w = max(0.0, (len(text_up) - 1) * step + char_w)
    start_u = center_u - total_w * 0.5
    base_v = center_v - char_h * 0.5
    feather = max(0.0014, stroke_r * 0.45)

    for idx, ch in enumerate(text_up):
        cu = start_u + idx * step
        if ch == " ":
            continue
        segs = GLYPH_STROKES.get(ch, [])
        for (ax, ay), (bx, by) in segs:
            p0 = (cu + ax * char_w, base_v + ay * char_h)
            p1 = (cu + bx * char_w, base_v + by * char_h)
            draw_segment_aa(mask, u, v, p0, p1, stroke_r, feather_uv=feather)


def draw_7seg_digit(mask, u, v, x0, y0, w, h, active_segs, stroke_r):
    """Render crisp 7-segment LCD numeral ('a'..'g') for digital caliper screen."""
    xm0, xm1 = x0 + w * 0.10, x0 + w * 0.90
    yb, ym, yt = y0 + h * 0.08, y0 + h * 0.50, y0 + h * 0.92
    seg_map = {
        "a": ((xm0, yt), (xm1, yt)),
        "b": ((xm1, ym), (xm1, yt)),
        "c": ((xm1, yb), (xm1, ym)),
        "d": ((xm0, yb), (xm1, yb)),
        "e": ((xm0, yb), (xm0, ym)),
        "f": ((xm0, ym), (xm0, yt)),
        "g": ((xm0, ym), (xm1, ym)),
    }
    for s in active_segs:
        p0, p1 = seg_map[s]
        draw_segment_aa(mask, u, v, p0, p1, stroke_r, feather_uv=0.0013)


def save_blender_img(name, r_ch, g_ch, b_ch, filepath, colorspace):
    size_h, size_w = r_ch.shape
    img = bpy.data.images.new(name, width=size_w, height=size_h, alpha=False)
    rgba = np.ones((size_h, size_w, 4), dtype=np.float32)
    rgba[:, :, 0] = np.clip(r_ch, 0.0, 1.0)
    rgba[:, :, 1] = np.clip(g_ch, 0.0, 1.0)
    rgba[:, :, 2] = np.clip(b_ch, 0.0, 1.0)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = filepath
    img.file_format = "PNG"
    img.save()
    img.colorspace_settings.name = colorspace
    img.pack()
    return img


def save_pbr_trio(prefix, r, g, b, rough, metal, height, normal_strength=2.8):
    """Save and pack 512x512 Albedo + ORM (G=Roughness, B=Metallic) + Tangent Normal."""
    nx, ny, nz = height_to_normal(height, strength=normal_strength)
    ones = np.ones_like(rough, dtype=np.float32)
    img_alb = save_blender_img(
        f"{prefix}_Albedo", r, g, b,
        os.path.join(TEX_TMP_DIR, f"{prefix}_albedo.png"), "sRGB"
    )
    img_orm = save_blender_img(
        f"{prefix}_ORM", ones, rough, metal,
        os.path.join(TEX_TMP_DIR, f"{prefix}_orm.png"), "Non-Color"
    )
    img_nrm = save_blender_img(
        f"{prefix}_Normal", nx, ny, nz,
        os.path.join(TEX_TMP_DIR, f"{prefix}_normal.png"), "Non-Color"
    )
    return img_alb, img_orm, img_nrm


# =============================================================================
# Scene, Shader & Mesh Helpers
# =============================================================================

def reset_scene():
    """Clear all objects, meshes, materials, and images for a clean deterministic build."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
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
    orm_img=None,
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
    out.location = (440, 0)

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (100, 0)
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
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"

    if albedo_img is not None:
        tex_a = nt.nodes.new("ShaderNodeTexImage")
        tex_a.location = (-360, 220)
        tex_a.image = albedo_img
        nt.links.new(tex_a.outputs["Color"], bsdf.inputs["Base Color"])

    if orm_img is not None:
        tex_o = nt.nodes.new("ShaderNodeTexImage")
        tex_o.location = (-440, -10)
        tex_o.image = orm_img
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        sep.location = (-160, -10)
        sep.mode = "RGB"
        nt.links.new(tex_o.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    if normal_img is not None:
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.location = (-440, -260)
        tex_n.image = normal_img
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.location = (-160, -260)
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def assign_box_uvs_in_band(bm, scale=2.2, v_band=(0.04, 0.52), wear_v_band=None, locked_faces=None):
    """
    Assign smooth, spatially continuous triplanar box UVs inside v_band=(v_lo, v_hi)
    so neighboring faces across curved tubes share seamless UVs (zero quad patchwork!),
    while beveled chamfer strips map into wear_v_band for authentic edge-wear sheen.
    """
    uv_layer = bm.loops.layers.uv.verify()
    v_lo, v_hi = v_band
    v_mid = 0.5 * (v_lo + v_hi)
    v_half = 0.46 * (v_hi - v_lo)
    locked = locked_faces or set()

    for f in bm.faces:
        if f in locked:
            continue
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)

        is_bevel = False
        if wear_v_band is not None:
            sorted_a = sorted((ax, ay, az))
            if sorted_a[2] < 0.85 and sorted_a[1] > 0.36 and f.calc_area() < 0.00018:
                is_bevel = True

        w_mid = 0.5 * (wear_v_band[0] + wear_v_band[1]) if is_bevel else v_mid
        w_half = 0.45 * (wear_v_band[1] - wear_v_band[0]) if is_bevel else v_half
        lo_lim, hi_lim = wear_v_band if is_bevel else (v_lo, v_hi)

        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                ru, rv = co.x * scale, co.y * scale
            elif ax >= ay and ax >= az:
                ru, rv = co.y * scale, co.z * scale
            else:
                ru, rv = co.x * scale, co.z * scale

            # Smooth triangle-wave mapping keeps continuous UVs strictly inside bounds without seams!
            tu = abs(((ru + 0.5) % 2.0) - 1.0)
            tv = abs(((rv + 0.5) % 2.0) - 1.0) * 2.0 - 1.0
            u_fin = 0.04 + tu * 0.92
            v_fin = min(hi_lim, max(lo_lim, w_mid + tv * w_half))
            loop[uv_layer].uv = (u_fin, v_fin)


def create_mesh_object(
    name,
    bm,
    mat,
    smooth_angle_deg=35.0,
    box_uv_scale=2.6,
    keep_uvs=False,
    uv_band=None,
    wear_v_band=None,
    locked_faces=None,
):
    """Finalize bmesh into a Blender object with crisp hard/smooth normals and UVs."""
    locked = locked_faces or set()
    # Only recalculate normals on procedural manifold faces so explicit oriented decal quads never flip!
    non_locked = [f for f in bm.faces if f not in locked]
    if non_locked:
        bmesh.ops.recalc_face_normals(bm, faces=non_locked)

    if not keep_uvs:
        if uv_band is not None:
            assign_box_uvs_in_band(
                bm, scale=box_uv_scale, v_band=uv_band,
                wear_v_band=wear_v_band, locked_faces=locked_faces
            )
        else:
            uv_layer = bm.loops.layers.uv.verify()
            locked = locked_faces or set()
            for f in bm.faces:
                if f in locked:
                    continue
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

def add_oriented_uv_quad(bm, center, normal_out, up_hint, width, height, uv_rect):
    """
    Create a right-side-up, non-mirrored planar quad facing normal_out with exact uv_rect=(u0,v0,u1,v1).
    Returns the created BMFace so callers can lock its UVs.
    """
    uv_layer = bm.loops.layers.uv.verify()
    c = Vector(center)
    n = Vector(normal_out).normalized()
    up_raw = Vector(up_hint)
    up = (up_raw - n * up_raw.dot(n)).normalized()
    right = up.cross(n).normalized()  # right.cross(up) == +n (outward normal!)

    hw, hh = width * 0.5, height * 0.5
    v_bl = bm.verts.new(c - right * hw - up * hh)
    v_br = bm.verts.new(c + right * hw - up * hh)
    v_tr = bm.verts.new(c + right * hw + up * hh)
    v_tl = bm.verts.new(c - right * hw + up * hh)
    f = bm.faces.new((v_bl, v_br, v_tr, v_tl))
    u0, v0, u1, v1 = uv_rect
    f.loops[0][uv_layer].uv = (u0, v0)
    f.loops[1][uv_layer].uv = (u1, v0)
    f.loops[2][uv_layer].uv = (u1, v1)
    f.loops[3][uv_layer].uv = (u0, v1)
    return f


def add_cyl_stencil_arc(bm, axis_p0, axis_p1, radius, theta_start, theta_end, segs, uv_rect):
    """
    Create a conformally curved cylindrical decal arc around axis_p0 -> axis_p1 (up along axis)
    mapped cleanly to uv_rect=(u0,v0,u1,v1). Returns list of created faces.
    """
    uv_layer = bm.loops.layers.uv.verify()
    p0 = Vector(axis_p0)
    p1 = Vector(axis_p1)
    up_dir = (p1 - p0).normalized()
    ref = Vector((0.0, -1.0, 0.0)) if abs(up_dir.y) < 0.9 else Vector((1.0, 0.0, 0.0))
    x_dir = ref.cross(up_dir).normalized()
    y_dir = up_dir.cross(x_dir).normalized()

    u0, v0, u1, v1 = uv_rect
    faces = []
    ring_bot, ring_top = [], []
    for i in range(segs + 1):
        t = i / segs
        th = theta_start + (theta_end - theta_start) * t
        rad = x_dir * math.cos(th) + y_dir * math.sin(th)
        ring_bot.append(bm.verts.new(p0 + rad * radius))
        ring_top.append(bm.verts.new(p1 + rad * radius))

    for i in range(segs):
        t0, t1 = i / segs, (i + 1) / segs
        ua = u0 + (u1 - u0) * t0
        ub = u0 + (u1 - u0) * t1
        # Check outward normal winding
        va, vb, vc, vd = ring_bot[i], ring_bot[i + 1], ring_top[i + 1], ring_top[i]
        mid_rad = ((va.co - p0) + (vb.co - p0)) * 0.5
        cross_n = (vb.co - va.co).cross(vd.co - va.co)
        if cross_n.dot(mid_rad) >= 0.0:
            f = bm.faces.new((va, vb, vc, vd))
            f.loops[0][uv_layer].uv = (ua, v0)
            f.loops[1][uv_layer].uv = (ub, v0)
            f.loops[2][uv_layer].uv = (ub, v1)
            f.loops[3][uv_layer].uv = (ua, v1)
        else:
            f = bm.faces.new((vb, va, vd, vc))
            f.loops[0][uv_layer].uv = (ua, v0)
            f.loops[1][uv_layer].uv = (ub, v0)
            f.loops[2][uv_layer].uv = (ub, v1)
            f.loops[3][uv_layer].uv = (ua, v1)
        faces.append(f)
    return faces


def add_lathe_y(
    bm,
    profile,
    segments=32,
    center_xz=(0.0, 0.0),
    cap_start=True,
    cap_end=True,
    radius_mod=None,
    axial_uv=None,
):
    """
    Revolve (y, radius) points around a line parallel to Blender Y passing through (cx, *, cz).
    axial_uv: optional (y_min, y_max, u_lo, u_hi, v_lo, v_hi) for continuous axial+circumferential UVs.
    """
    cx, cz = center_xz
    uv_layer = bm.loops.layers.uv.verify() if axial_uv is not None else None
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

    created_faces = []
    for r_idx in range(len(rings) - 1):
        r0 = rings[r_idx]
        r1 = rings[r_idx + 1]
        y0 = profile[r_idx][0]
        y1 = profile[r_idx + 1][0]
        for i in range(segments):
            ni = (i + 1) % segments
            try:
                f = bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
                created_faces.append(f)
                if axial_uv is not None:
                    ymin, ymax, ulo, uhi, vlo, vhi = axial_uv
                    ty0 = np.clip((y0 - ymin) / max(ymax - ymin, 1e-6), 0.0, 1.0)
                    ty1 = np.clip((y1 - ymin) / max(ymax - ymin, 1e-6), 0.0, 1.0)
                    u_a = ulo + ty0 * (uhi - ulo)
                    u_b = ulo + ty1 * (uhi - ulo)
                    v_a = vlo + (i / segments) * (vhi - vlo)
                    v_b = vlo + ((i + 1) / segments) * (vhi - vlo)
                    f.loops[0][uv_layer].uv = (u_a, v_a)
                    f.loops[1][uv_layer].uv = (u_a, v_b)
                    f.loops[2][uv_layer].uv = (u_b, v_b)
                    f.loops[3][uv_layer].uv = (u_b, v_a)
            except ValueError:
                pass

    if cap_start and rings and profile[0][1] > 1e-6:
        try:
            f = bm.faces.new(list(reversed(rings[0])))
            created_faces.append(f)
            if axial_uv is not None:
                _, _, ulo, _, vlo, vhi = axial_uv
                vm = 0.5 * (vlo + vhi)
                for lp in f.loops:
                    lp[uv_layer].uv = (ulo, vm)
        except ValueError:
            pass
    if cap_end and rings and profile[-1][1] > 1e-6:
        try:
            f = bm.faces.new(rings[-1])
            created_faces.append(f)
            if axial_uv is not None:
                _, _, _, uhi, vlo, vhi = axial_uv
                vm = 0.5 * (vlo + vhi)
                for lp in f.loops:
                    lp[uv_layer].uv = (uhi, vm)
        except ValueError:
            pass
    return rings, created_faces


def add_hollow_lathe_y(bm, outer_prof, inner_prof, segments=32, center_xz=(0.0, 0.0), axial_uv=None):
    """Create a thick-walled hollow tube/bell with closed front & rear annular rims."""
    uv_layer = bm.loops.layers.uv.verify() if axial_uv is not None else None
    outer_rings, f_out = add_lathe_y(
        bm, outer_prof, segments=segments, center_xz=center_xz,
        cap_start=False, cap_end=False, axial_uv=axial_uv
    )
    inner_rings, f_in = add_lathe_y(
        bm, list(reversed(inner_prof)), segments=segments, center_xz=center_xz,
        cap_start=False, cap_end=False, axial_uv=axial_uv
    )
    all_faces = list(f_out) + list(f_in)
    for i in range(segments):
        ni = (i + 1) % segments
        try:
            f0 = bm.faces.new((outer_rings[0][ni], outer_rings[0][i], inner_rings[-1][i], inner_rings[-1][ni]))
            all_faces.append(f0)
            if axial_uv is not None:
                ymin, ymax, ulo, uhi, vlo, vhi = axial_uv
                ty = np.clip((outer_prof[0][0] - ymin) / max(ymax - ymin, 1e-6), 0.0, 1.0)
                uu = ulo + ty * (uhi - ulo)
                va = vlo + (i / segments) * (vhi - vlo)
                vb = vlo + ((i + 1) / segments) * (vhi - vlo)
                f0.loops[0][uv_layer].uv = (uu, vb)
                f0.loops[1][uv_layer].uv = (uu, va)
                f0.loops[2][uv_layer].uv = (uu, va)
                f0.loops[3][uv_layer].uv = (uu, vb)
        except ValueError:
            pass
        try:
            f1 = bm.faces.new((outer_rings[-1][i], outer_rings[-1][ni], inner_rings[0][ni], inner_rings[0][i]))
            all_faces.append(f1)
            if axial_uv is not None:
                ymin, ymax, ulo, uhi, vlo, vhi = axial_uv
                ty = np.clip((outer_prof[-1][0] - ymin) / max(ymax - ymin, 1e-6), 0.0, 1.0)
                uu = ulo + ty * (uhi - ulo)
                va = vlo + (i / segments) * (vhi - vlo)
                vb = vlo + ((i + 1) / segments) * (vhi - vlo)
                f1.loops[0][uv_layer].uv = (uu, va)
                f1.loops[1][uv_layer].uv = (uu, vb)
                f1.loops[2][uv_layer].uv = (uu, vb)
                f1.loops[3][uv_layer].uv = (uu, va)
        except ValueError:
            pass
    return all_faces


def add_box(bm, cx, cy, cz, sx, sy, sz, rot_euler=(0.0, 0.0, 0.0), bevel=0.0, bevel_segs=2):
    """Add a centered box with optional chamfer bevel; returns created faces."""
    before_faces = set(bm.faces)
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
            bm, geom=edges, offset=bevel, segments=bevel_segs, affect="EDGES", clamp_overlap=True
        )
    return [f for f in bm.faces if f not in before_faces]


def add_cyl_between(bm, p0, p1, r0, r1=None, segments=20, cap_ends=True, uv_rect=None):
    """Add a cylinder or frustum between 3D points p0 and p1."""
    if r1 is None:
        r1 = r0
    v0 = Vector(p0)
    v1 = Vector(p1)
    axis = v1 - v0
    length = axis.length
    if length < 1e-7:
        return []
    z_dir = axis.normalized()
    up = Vector((0.0, 0.0, 1.0)) if abs(z_dir.z) < 0.95 else Vector((1.0, 0.0, 0.0))
    x_dir = up.cross(z_dir).normalized()
    y_dir = z_dir.cross(x_dir).normalized()
    uv_layer = bm.loops.layers.uv.verify() if uv_rect is not None else None

    ring0, ring1 = [], []
    for i in range(segments):
        th = (2.0 * math.pi * i) / segments
        radial = x_dir * math.cos(th) + y_dir * math.sin(th)
        ring0.append(bm.verts.new(v0 + radial * r0))
        ring1.append(bm.verts.new(v1 + radial * r1))

    created = []
    for i in range(segments):
        ni = (i + 1) % segments
        try:
            f = bm.faces.new((ring0[i], ring0[ni], ring1[ni], ring1[i]))
            created.append(f)
            if uv_rect is not None:
                u0, v_lo, u1, v_hi = uv_rect
                ua = u0 + (i / segments) * (u1 - u0)
                ub = u0 + ((i + 1) / segments) * (u1 - u0)
                f.loops[0][uv_layer].uv = (ua, v_lo)
                f.loops[1][uv_layer].uv = (ub, v_lo)
                f.loops[2][uv_layer].uv = (ub, v_hi)
                f.loops[3][uv_layer].uv = (ua, v_hi)
        except ValueError:
            pass
    if cap_ends:
        try:
            fa = bm.faces.new(list(reversed(ring0)))
            fb = bm.faces.new(ring1)
            created.extend([fa, fb])
            if uv_rect is not None:
                u0, v_lo, u1, v_hi = uv_rect
                um, vm = 0.5 * (u0 + u1), 0.5 * (v_lo + v_hi)
                for lp in fa.loops:
                    lp[uv_layer].uv = (um, vm)
                for lp in fb.loops:
                    lp[uv_layer].uv = (um, vm)
        except ValueError:
            pass
    return created


def add_knurled_cyl_between(bm, p0, p1, radius, flutes=28, depth=0.0006, cap_ends=True, uv_rect=None):
    """Add a cylinder with real geometric radial knurling ridges + optional knurl UV band."""
    v0 = Vector(p0)
    v1 = Vector(p1)
    axis = v1 - v0
    if axis.length < 1e-7:
        return []
    z_dir = axis.normalized()
    up = Vector((0.0, 0.0, 1.0)) if abs(z_dir.z) < 0.95 else Vector((1.0, 0.0, 0.0))
    x_dir = up.cross(z_dir).normalized()
    y_dir = z_dir.cross(x_dir).normalized()
    uv_layer = bm.loops.layers.uv.verify() if uv_rect is not None else None

    segs = flutes * 2
    e0 = v0 + z_dir * min(0.0008, axis.length * 0.12)
    e1 = v1 - z_dir * min(0.0008, axis.length * 0.12)
    stations = [
        (v0, radius - depth * 1.1, False, 0.0),
        (e0, radius, True, 0.12),
        (e1, radius, True, 0.88),
        (v1, radius - depth * 1.1, False, 1.0),
    ]
    rings = []
    for pt, r_base, is_knurled, _ in stations:
        ring = []
        for i in range(segs):
            th = (2.0 * math.pi * i) / segs
            r = r_base + (depth if (is_knurled and i % 2 == 0) else 0.0)
            radial = x_dir * math.cos(th) + y_dir * math.sin(th)
            ring.append(bm.verts.new(pt + radial * r))
        rings.append(ring)

    created = []
    for k in range(len(rings) - 1):
        t0 = stations[k][3]
        t1 = stations[k + 1][3]
        for i in range(segs):
            ni = (i + 1) % segs
            try:
                f = bm.faces.new((rings[k][i], rings[k][ni], rings[k + 1][ni], rings[k + 1][i]))
                created.append(f)
                if uv_rect is not None:
                    u0, vlo, u1, vhi = uv_rect
                    ua = u0 + (i / segs) * (u1 - u0)
                    ub = u0 + ((i + 1) / segs) * (u1 - u0)
                    va = vlo + t0 * (vhi - vlo)
                    vb = vlo + t1 * (vhi - vlo)
                    f.loops[0][uv_layer].uv = (ua, va)
                    f.loops[1][uv_layer].uv = (ub, va)
                    f.loops[2][uv_layer].uv = (ub, vb)
                    f.loops[3][uv_layer].uv = (ua, vb)
            except ValueError:
                pass
    if cap_ends:
        try:
            fa = bm.faces.new(list(reversed(rings[0])))
            fb = bm.faces.new(rings[-1])
            created.extend([fa, fb])
            if uv_rect is not None:
                u0, vlo, u1, vhi = uv_rect
                um, vm = 0.5 * (u0 + u1), 0.5 * (vlo + vhi)
                for lp in fa.loops:
                    lp[uv_layer].uv = (um, vm)
                for lp in fb.loops:
                    lp[uv_layer].uv = (um, vm)
        except ValueError:
            pass
    return created


def add_tube_path(bm, points, radius, segments=10, closed=False, uv_rect=None):
    """Sweep a circular tube along a 3D polyline."""
    pts = [Vector(p) for p in points]
    n_pts = len(pts)
    if n_pts < 2:
        return []
    uv_layer = bm.loops.layers.uv.verify() if uv_rect is not None else None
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
            x_dir = prev_x - tangent * prev_x.dot(tangent)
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

    created = []
    count = n_pts if closed else n_pts - 1
    for k in range(count):
        r0 = rings[k]
        r1 = rings[(k + 1) % n_pts]
        for i in range(segments):
            ni = (i + 1) % segments
            try:
                f = bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
                created.append(f)
                if uv_rect is not None:
                    u0, vlo, u1, vhi = uv_rect
                    ua = u0 + (k / max(count, 1)) * (u1 - u0)
                    ub = u0 + ((k + 1) / max(count, 1)) * (u1 - u0)
                    va = vlo + (i / segments) * (vhi - vlo)
                    vb = vlo + ((i + 1) / segments) * (vhi - vlo)
                    f.loops[0][uv_layer].uv = (ua, va)
                    f.loops[1][uv_layer].uv = (ua, vb)
                    f.loops[2][uv_layer].uv = (ub, vb)
                    f.loops[3][uv_layer].uv = (ub, va)
            except ValueError:
                pass
    if not closed:
        try:
            fa = bm.faces.new(list(reversed(rings[0])))
            fb = bm.faces.new(rings[-1])
            created.extend([fa, fb])
            if uv_rect is not None:
                u0, vlo, u1, vhi = uv_rect
                um, vm = 0.5 * (u0 + u1), 0.5 * (vlo + vhi)
                for lp in fa.loops:
                    lp[uv_layer].uv = (um, vm)
                for lp in fb.loops:
                    lp[uv_layer].uv = (um, vm)
        except ValueError:
            pass
    return created


def add_curved_lens_disk(bm, y_center, z_axis, radius, bulge=0.0022, segments=28, rings=4, face_neg_y=True):
    """Create a subtly convex optical lens disk facing -Y (objective) or +Y (ocular) with radial UVs."""
    uv_layer = bm.loops.layers.uv.verify()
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

    def set_radial_uv(f):
        for lp in f.loops:
            vx = lp.vert.co.x / max(radius, 1e-6)
            vz = (lp.vert.co.z - z_axis) / max(radius, 1e-6)
            lp[uv_layer].uv = (0.5 + 0.46 * vx, 0.5 + 0.46 * vz)

    for s in range(segments):
        ns = (s + 1) % segments
        f = bm.faces.new(
            (center_v, ring_verts[0][ns], ring_verts[0][s])
            if face_neg_y
            else (center_v, ring_verts[0][s], ring_verts[0][ns])
        )
        set_radial_uv(f)

    for r_i in range(rings - 1):
        r0 = ring_verts[r_i]
        r1 = ring_verts[r_i + 1]
        for s in range(segments):
            ns = (s + 1) % segments
            f = bm.faces.new(
                (r0[s], r0[ns], r1[ns], r1[s])
                if face_neg_y
                else (r0[ns], r0[s], r1[s], r1[ns])
            )
            set_radial_uv(f)


def export_glb_and_stats(out_path):
    """Export current scene to GLB with packed WebP PBR textures and return statistics."""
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
        export_image_quality=78,
    )
    size_bytes = os.path.getsize(out_path)
    dims = max_pt - min_pt
    center = 0.5 * (min_pt + max_pt)
    if size_bytes >= 450 * 1024:
        raise RuntimeError(
            f"Asset {os.path.basename(out_path)} exceeded 450 KB budget: {size_bytes / 1024.0:.1f} KB"
        )
    return {
        "file": os.path.basename(out_path),
        "path": out_path,
        "bytes": size_bytes,
        "kb": size_bytes / 1024.0,
        "verts": total_verts,
        "tris": total_tris,
        "dims_gltf_m": (round(dims.x, 4), round(dims.y, 4), round(dims.z, 4)),
        "center_gltf_m": (round(center.x, 4), round(center.y, 4), round(center.z, 4)),
    }


# =============================================================================
# 1. TA31 4x32 ACOG (~0.148m long, 7075-T6 Peened Grain + 4X32·5.56 BDC Stencil)
# =============================================================================

def generate_acog_textures(size=512):
    u, v = make_uv_grid(size)
    peen = peened_forged_grain(size, seed=71)
    mottle = fbm_tileable(size, base_cells=6, octaves=4, seed=72)
    knurl = diamond_knurl_field(u, v, freq_u=72.0, freq_v=72.0)

    # Base Type III hard-coat forged 7075-T6 charcoal-black with fine shot-peen satin sheen
    r = 0.052 + 0.012 * peen + 0.004 * mottle
    g = 0.055 + 0.012 * peen + 0.004 * mottle
    b = 0.062 + 0.014 * peen + 0.005 * mottle
    rough = 0.52 - 0.12 * peen + 0.03 * mottle
    metal = np.full_like(u, 0.76)
    height = peen * 0.65 + 0.08 * mottle

    # Curvature / bevel edge-wear band: v in [0.50, 0.62] -> subtle burnished satin gunmetal edges
    wear_w = np.exp(-((v - 0.56) / 0.045) ** 2)
    r = r * (1.0 - 0.42 * wear_w) + (0.135 + 0.02 * peen) * (0.42 * wear_w)
    g = g * (1.0 - 0.42 * wear_w) + (0.142 + 0.02 * peen) * (0.42 * wear_w)
    b = b * (1.0 - 0.42 * wear_w) + (0.155 + 0.02 * peen) * (0.42 * wear_w)
    rough = rough * (1.0 - 0.55 * wear_w) + 0.27 * (0.55 * wear_w)
    metal = metal * (1.0 - 0.55 * wear_w) + 0.89 * (0.55 * wear_w)

    # Parkerized steel + knurled thumb-nut band: v in [0.64, 0.79]
    steel_mask = ((v >= 0.64) & (v <= 0.79)).astype(np.float32)
    r = np.where(steel_mask > 0.5, 0.095 + 0.045 * knurl, r)
    g = np.where(steel_mask > 0.5, 0.100 + 0.048 * knurl, g)
    b = np.where(steel_mask > 0.5, 0.110 + 0.052 * knurl, b)
    rough = np.where(steel_mask > 0.5, 0.44 - 0.14 * knurl, rough)
    metal = np.where(steel_mask > 0.5, 0.89, metal)
    height = np.where(steel_mask > 0.5, 0.25 * peen + 0.75 * knurl, height)

    # Laser-etched white housing stencil reserve strip: v in [0.81, 0.98]
    stencil = np.zeros_like(u)
    draw_text_uv(stencil, u, v, "4X32 · 5.56 BDC", 0.50, 0.915, 0.036, 0.052, 0.0040, tracking=1.30)
    draw_text_uv(stencil, u, v, "TA31 FORGED 7075", 0.50, 0.845, 0.025, 0.034, 0.0028, tracking=1.34)
    r = r * (1.0 - stencil) + 0.84 * stencil
    g = g * (1.0 - stencil) + 0.86 * stencil
    b = b * (1.0 - stencil) + 0.89 * stencil
    rough = rough * (1.0 - stencil) + 0.66 * stencil
    metal = metal * (1.0 - stencil) + 0.18 * stencil
    height = height - 0.22 * stencil

    return save_pbr_trio("ACOG_7075", r, g, b, rough, metal, height, normal_strength=1.55)


def build_acog_ta31(out_path):
    reset_scene()
    img_alb, img_orm, img_nrm = generate_acog_textures(512)

    mat_body = make_pbr_mat(
        "ACOG_AnodizedBlack",
        base_color=(1.0, 1.0, 1.0, 1.0),
        metallic=0.80,
        roughness=0.44,
        albedo_img=img_alb,
        orm_img=img_orm,
        normal_img=img_nrm,
        normal_strength=0.68,
    )
    mat_rubber = make_pbr_mat(
        "ACOG_RubberMatte", base_color=(0.030, 0.032, 0.036, 1.0),
        metallic=0.04, roughness=0.86
    )
    mat_brass = make_pbr_mat(
        "ACOG_BrassLanyard", base_color=(0.80, 0.60, 0.24, 1.0),
        metallic=0.94, roughness=0.26
    )
    # Multi-coated emerald-cyan objective & ocular glass
    mat_lens = make_pbr_mat(
        "ACOG_LensGlass",
        base_color=(0.03, 0.34, 0.30, 1.0),
        metallic=0.42,
        roughness=0.04,
        emission=(0.01, 0.08, 0.07),
        emission_strength=0.22,
        coat=1.0,
        ior=1.56,
    )
    # Preserved exact material name for Three.js Maricopa sunlight modulation!
    mat_fiber_red = make_pbr_mat(
        "ACOG_FiberOpticRed",
        base_color=(1.0, 0.025, 0.008, 1.0),
        metallic=0.02,
        roughness=0.10,
        emission=(1.0, 0.04, 0.010),
        emission_strength=5.4,
        coat=0.92,
    )
    mat_fiber_housing = make_pbr_mat(
        "ACOG_FiberOpticHousing",
        base_color=(1.0, 0.24, 0.16, 0.18),
        metallic=0.0,
        roughness=0.05,
        alpha=0.18,
        coat=0.9,
    )

    z_opt = 0.0385
    bm_body = bmesh.new()
    locked_faces = set()

    outer_profile = [
        (-0.0740, 0.0218),
        (-0.0720, 0.0228),
        (-0.0470, 0.0226),
        (-0.0420, 0.0215),
        (-0.0300, 0.0178),
        (-0.0180, 0.0188),
        (+0.0140, 0.0188),
        (+0.0240, 0.0168),
        (+0.0380, 0.0156),
        (+0.0450, 0.0176),
        (+0.0700, 0.0182),
        (+0.0725, 0.0172),
    ]
    inner_profile = [
        (-0.0740, 0.0182),
        (-0.0580, 0.0172),
        (-0.0560, 0.0160),
        (+0.0580, 0.0142),
        (+0.0725, 0.0154),
    ]
    add_hollow_lathe_y(bm_body, outer_profile, inner_profile, segments=32, center_xz=(0.0, z_opt))

    # Forged ACOG lower saddle & angled prism ribs
    add_box(bm_body, 0.0, -0.004, 0.0225, 0.024, 0.068, 0.020, bevel=0.0022)
    for side in (-1.0, 1.0):
        add_box(
            bm_body, side * 0.0165, -0.006, z_opt - 0.004, 0.007, 0.038, 0.016,
            rot_euler=(0.0, side * 0.25, 0.0), bevel=0.0014
        )
        add_cyl_between(
            bm_body,
            (side * 0.017, 0.006, z_opt - 0.008),
            (side * 0.022, 0.006, z_opt - 0.008),
            0.0028, 0.0024, segments=12
        )

    # Laser-etched side housing plaques ("4X32 · 5.56 BDC") mounted cleanly outside the +X/-X prism ribs!
    locked_faces.add(add_oriented_uv_quad(
        bm_body,
        center=(+0.0212, -0.006, z_opt - 0.0035),
        normal_out=(+1.0, 0.0, 0.24),
        up_hint=(-0.24, 0.0, 1.0),
        width=0.035, height=0.0110,
        uv_rect=(0.10, 0.81, 0.90, 0.97),
    ))
    locked_faces.add(add_oriented_uv_quad(
        bm_body,
        center=(-0.0212, -0.006, z_opt - 0.0035),
        normal_out=(-1.0, 0.0, 0.24),
        up_hint=(+0.24, 0.0, 1.0),
        width=0.035, height=0.0110,
        uv_rect=(0.10, 0.81, 0.90, 0.97),
    ))

    # Top forged spine cradle + emergency BUIS iron sights
    add_box(bm_body, 0.0, -0.020, z_opt + 0.0200, 0.0135, 0.064, 0.0075, bevel=0.0015)
    add_box(bm_body, 0.0, -0.051, z_opt + 0.0235, 0.0145, 0.008, 0.011, bevel=0.0012)
    add_box(bm_body, 0.0, +0.014, z_opt + 0.0220, 0.0140, 0.008, 0.009, bevel=0.0012)
    add_box(bm_body, 0.0, -0.067, z_opt + 0.0245, 0.0032, 0.005, 0.0075, bevel=0.0005)
    for side in (-1.0, 1.0):
        add_box(bm_body, side * 0.0048, +0.015, z_opt + 0.0278, 0.0028, 0.005, 0.0048, bevel=0.0005)

    # Turret bosses & knurled caps (mapped to knurl UV strip)
    add_cyl_between(bm_body, (0.0, +0.026, z_opt + 0.013), (0.0, +0.026, z_opt + 0.025), 0.0095, 0.0088, segments=20)
    add_cyl_between(bm_body, (-0.013, +0.002, z_opt), (-0.025, +0.002, z_opt), 0.0095, 0.0088, segments=20)
    locked_faces.update(add_knurled_cyl_between(
        bm_body, (0.0, +0.026, z_opt + 0.0235), (0.0, +0.026, z_opt + 0.0325),
        radius=0.0086, flutes=20, depth=0.00045, uv_rect=(0.05, 0.65, 0.95, 0.78)
    ))
    locked_faces.update(add_knurled_cyl_between(
        bm_body, (-0.0235, +0.002, z_opt), (-0.0325, +0.002, z_opt),
        radius=0.0086, flutes=20, depth=0.00045, uv_rect=(0.05, 0.65, 0.95, 0.78)
    ))

    # TA51 Picatinny Rail Mount & Knurled Thumb-Screw Nuts (merged onto same PBR atlas!)
    add_box(bm_body, 0.0, -0.004, 0.0085, 0.0275, 0.074, 0.014, bevel=0.0014)
    for side in (-1.0, 1.0):
        add_box(bm_body, side * 0.0132, -0.004, 0.0032, 0.0048, 0.074, 0.0064, bevel=0.0008)
    for ly in (-0.024, +0.016):
        add_box(bm_body, 0.0, ly, 0.0018, 0.021, 0.0048, 0.0036, bevel=0.0004)
    add_box(bm_body, +0.0158, -0.004, 0.0068, 0.0042, 0.064, 0.0095, bevel=0.0009)
    for ny in (-0.022, +0.014):
        locked_faces.update(add_cyl_between(
            bm_body, (-0.015, ny, 0.0072), (+0.021, ny, 0.0072),
            0.0032, 0.0032, segments=14, uv_rect=(0.10, 0.65, 0.90, 0.78)
        ))
        locked_faces.update(add_knurled_cyl_between(
            bm_body, (+0.0175, ny, 0.0072), (+0.0258, ny, 0.0072),
            radius=0.0074, flutes=22, depth=0.00055, uv_rect=(0.05, 0.65, 0.95, 0.78)
        ))
        locked_faces.update(add_cyl_between(
            bm_body, (-0.014, ny, 0.0072), (-0.0168, ny, 0.0072),
            0.0050, 0.0046, segments=16, uv_rect=(0.10, 0.65, 0.90, 0.78)
        ))

    create_mesh_object(
        "ACOG_MainBody", bm_body, mat_body, smooth_angle_deg=34.0,
        box_uv_scale=2.8, uv_band=(0.04, 0.48), wear_v_band=(0.51, 0.60),
        locked_faces=locked_faces
    )

    # Rubber Eyecup Rim
    bm_rub = bmesh.new()
    add_hollow_lathe_y(
        bm_rub,
        [(0.069, 0.0188), (0.0740, 0.0185)],
        [(0.069, 0.0156), (0.0740, 0.0160)],
        segments=28, center_xz=(0.0, z_opt)
    )
    create_mesh_object("ACOG_EyepieceRubber", bm_rub, mat_rubber, smooth_angle_deg=45.0)

    # Brass Turret Retention Lanyards
    bm_brass = bmesh.new()
    elev_pts = [
        (0.0, +0.026, z_opt + 0.0328),
        (-0.007, +0.025, z_opt + 0.0335),
        (-0.017, +0.022, z_opt + 0.0260),
        (-0.022, +0.016, z_opt + 0.0140),
        (-0.020, +0.008, z_opt - 0.0065),
    ]
    add_tube_path(bm_brass, elev_pts, radius=0.00078, segments=8)
    wind_pts = [
        (-0.0328, +0.002, z_opt),
        (-0.0345, +0.004, z_opt - 0.006),
        (-0.0290, +0.007, z_opt - 0.012),
        (-0.0210, +0.007, z_opt - 0.008),
    ]
    add_tube_path(bm_brass, wind_pts, radius=0.00078, segments=8)
    add_cyl_between(bm_brass, (0.0, +0.026, z_opt + 0.0322), (0.0, +0.026, z_opt + 0.0339), 0.0023, 0.0020, segments=12)
    add_cyl_between(bm_brass, (-0.0322, +0.002, z_opt), (-0.0339, +0.002, z_opt), 0.0023, 0.0020, segments=12)
    create_mesh_object("ACOG_BrassLanyards", bm_brass, mat_brass, smooth_angle_deg=50.0)

    # Glowing Red Fiber-Optic Collector Tube (Preserved Named Material: ACOG_FiberOpticRed)
    bm_fiber = bmesh.new()
    add_cyl_between(
        bm_fiber,
        (0.0, -0.0485, z_opt + 0.0255),
        (0.0, +0.0115, z_opt + 0.0255),
        0.0024, 0.0024, segments=18
    )
    create_mesh_object("ACOG_FiberOpticTube", bm_fiber, mat_fiber_red, smooth_angle_deg=50.0)

    bm_fh = bmesh.new()
    add_cyl_between(
        bm_fh,
        (0.0, -0.0470, z_opt + 0.0255),
        (0.0, +0.0100, z_opt + 0.0255),
        0.0042, 0.0042, segments=18
    )
    create_mesh_object("ACOG_FiberOpticSleeve", bm_fh, mat_fiber_housing, smooth_angle_deg=50.0)

    # Multi-Coated Emerald-Cyan Objective & Ocular Lenses
    bm_lens = bmesh.new()
    add_curved_lens_disk(bm_lens, y_center=-0.0615, z_axis=z_opt, radius=0.0170, bulge=0.0025, face_neg_y=True)
    add_curved_lens_disk(bm_lens, y_center=+0.0640, z_axis=z_opt, radius=0.0145, bulge=0.0018, face_neg_y=False)
    create_mesh_object("ACOG_Lenses", bm_lens, mat_lens, smooth_angle_deg=60.0, keep_uvs=True)

    return export_glb_and_stats(out_path)


# =============================================================================
# 2. M68 CCO / CompM4s (~0.135m long, Bead-Blast Anodize + QRP2 Knurl + Stencil)
# =============================================================================

def generate_cco_textures(size=512):
    u, v = make_uv_grid(size)
    blast = bead_blast_grain(size, seed=118)
    mottle = fbm_tileable(size, base_cells=8, octaves=3, seed=119)
    knurl = diamond_knurl_field(u, v, freq_u=84.0, freq_v=84.0)

    # Matte hard-coat Type III bead-blast black
    r = 0.042 + 0.010 * blast + 0.004 * mottle
    g = 0.044 + 0.011 * blast + 0.004 * mottle
    b = 0.050 + 0.012 * blast + 0.004 * mottle
    rough = 0.56 - 0.10 * blast + 0.03 * mottle
    metal = np.full_like(u, 0.74)
    height = blast * 0.58 + 0.08 * mottle

    # Anodized edge-wear band: v in [0.49, 0.60]
    wear_w = np.exp(-((v - 0.545) / 0.04) ** 2)
    r = r * (1.0 - 0.40 * wear_w) + 0.135 * (0.40 * wear_w)
    g = g * (1.0 - 0.40 * wear_w) + 0.140 * (0.40 * wear_w)
    b = b * (1.0 - 0.40 * wear_w) + 0.155 * (0.40 * wear_w)
    rough = rough * (1.0 - 0.55 * wear_w) + 0.28 * (0.55 * wear_w)
    metal = metal * (1.0 - 0.55 * wear_w) + 0.88 * (0.55 * wear_w)

    # QRP2 torque knob & turret knurl band: v in [0.62, 0.79]
    kn_mask = ((v >= 0.62) & (v <= 0.79)).astype(np.float32)
    r = np.where(kn_mask > 0.5, 0.082 + 0.055 * knurl, r)
    g = np.where(kn_mask > 0.5, 0.086 + 0.058 * knurl, g)
    b = np.where(kn_mask > 0.5, 0.095 + 0.064 * knurl, b)
    rough = np.where(kn_mask > 0.5, 0.45 - 0.17 * knurl, rough)
    metal = np.where(kn_mask > 0.5, 0.90, metal)
    height = np.where(kn_mask > 0.5, 0.18 * blast + 0.82 * knurl, height)

    # White laser-etched "M68 CCO · 2 MOA" side marking strip: v in [0.81, 0.98]
    stencil = np.zeros_like(u)
    draw_text_uv(stencil, u, v, "M68 CCO · 2 MOA", 0.50, 0.910, 0.036, 0.052, 0.0040, tracking=1.30)
    draw_text_uv(stencil, u, v, "AIMPOINT COMPM4S", 0.50, 0.842, 0.024, 0.033, 0.0027, tracking=1.34)
    r = r * (1.0 - stencil) + 0.86 * stencil
    g = g * (1.0 - stencil) + 0.88 * stencil
    b = b * (1.0 - stencil) + 0.90 * stencil
    rough = rough * (1.0 - stencil) + 0.65 * stencil
    metal = metal * (1.0 - stencil) + 0.16 * stencil
    height = height - 0.20 * stencil

    return save_pbr_trio("CCO_M68", r, g, b, rough, metal, height, normal_strength=1.55)


def build_cco_m68(out_path):
    reset_scene()
    img_alb, img_orm, img_nrm = generate_cco_textures(512)

    mat_body = make_pbr_mat(
        "CCO_AnodizedBlack",
        base_color=(1.0, 1.0, 1.0, 1.0),
        metallic=0.78,
        roughness=0.46,
        albedo_img=img_alb,
        orm_img=img_orm,
        normal_img=img_nrm,
        normal_strength=0.68,
    )
    mat_polymer = make_pbr_mat(
        "CCO_PolymerBlack", base_color=(0.038, 0.040, 0.045, 1.0),
        metallic=0.05, roughness=0.64,
        normal_img=img_nrm, normal_strength=0.45
    )
    mat_rubber = make_pbr_mat(
        "CCO_RubberMatte", base_color=(0.028, 0.030, 0.033, 1.0),
        metallic=0.04, roughness=0.86
    )
    # Preserved Named Ruby Anti-Reflective Objective Lens material!
    mat_ruby = make_pbr_mat(
        "CCO_RubyLens",
        base_color=(0.68, 0.045, 0.095, 1.0),
        metallic=0.44,
        roughness=0.04,
        emission=(0.26, 0.018, 0.035),
        emission_strength=0.24,
        coat=1.0,
        ior=1.56,
    )
    mat_ocular = make_pbr_mat(
        "CCO_OcularGlass",
        base_color=(0.04, 0.15, 0.18, 1.0),
        metallic=0.28,
        roughness=0.05,
        coat=0.95,
        ior=1.52,
    )

    z_opt = 0.0390
    bm_body = bmesh.new()
    locked = set()

    outer_prof = [
        (-0.0640, 0.0202),
        (-0.0620, 0.0212),
        (-0.0380, 0.0212),
        (-0.0340, 0.0196),
        (-0.0220, 0.0196),
        (-0.0180, 0.0215),
        (+0.0200, 0.0215),
        (+0.0240, 0.0194),
        (+0.0580, 0.0194),
        (+0.0620, 0.0204),
        (+0.0640, 0.0196),
    ]
    inner_prof = [
        (-0.0640, 0.0168),
        (-0.0460, 0.0158),
        (+0.0480, 0.0152),
        (+0.0640, 0.0164),
    ]
    add_hollow_lathe_y(bm_body, outer_prof, inner_prof, segments=32, center_xz=(0.0, z_opt))
    add_box(bm_body, 0.0, 0.001, z_opt - 0.006, 0.038, 0.036, 0.028, bevel=0.0030)

    # Laser-etched "M68 CCO · 2 MOA" plaques on left (+X) & right (-X) saddle sides
    locked.add(add_oriented_uv_quad(
        bm_body,
        center=(+0.0218, 0.001, z_opt + 0.001),
        normal_out=(+1.0, 0.0, 0.0),
        up_hint=(0.0, 0.0, 1.0),
        width=0.034, height=0.0095,
        uv_rect=(0.10, 0.81, 0.90, 0.97),
    ))
    locked.add(add_oriented_uv_quad(
        bm_body,
        center=(-0.0218, 0.001, z_opt - 0.005),
        normal_out=(-1.0, 0.0, 0.0),
        up_hint=(0.0, 0.0, 1.0),
        width=0.032, height=0.0088,
        uv_rect=(0.10, 0.81, 0.90, 0.97),
    ))

    # CompM4s Lower-Right AA Battery Compartment
    batt_x, batt_z = -0.0235, z_opt - 0.0165
    add_cyl_between(bm_body, (batt_x, -0.042, batt_z), (batt_x, +0.018, batt_z), 0.0092, 0.0092, segments=22)
    add_box(bm_body, -0.0155, -0.006, batt_z + 0.0045, 0.013, 0.044, 0.012, bevel=0.0020)
    locked.update(add_knurled_cyl_between(
        bm_body, (batt_x, -0.041, batt_z), (batt_x, -0.051, batt_z),
        radius=0.0096, flutes=24, depth=0.00050, uv_rect=(0.05, 0.63, 0.95, 0.78)
    ))

    # Rotary Intensity Switch + Knurled Turret Caps
    rot_dir = Vector((-0.72, 0.0, 0.69)).normalized()
    p_sw0 = Vector((0.0, +0.024, z_opt)) + rot_dir * 0.016
    p_sw1 = Vector((0.0, +0.024, z_opt)) + rot_dir * 0.027
    add_cyl_between(bm_body, p_sw0, p_sw1, 0.0088, 0.0084, segments=20)
    locked.update(add_knurled_cyl_between(
        bm_body, p_sw1 - rot_dir * 0.001, p_sw1 + rot_dir * 0.0085,
        radius=0.0092, flutes=18, depth=0.00065, uv_rect=(0.05, 0.63, 0.95, 0.78)
    ))
    locked.update(add_knurled_cyl_between(
        bm_body, (0.0, -0.004, z_opt + 0.019), (0.0, -0.004, z_opt + 0.0265),
        radius=0.0072, flutes=18, depth=0.0004, uv_rect=(0.05, 0.63, 0.95, 0.78)
    ))
    locked.update(add_knurled_cyl_between(
        bm_body, (-0.019, -0.004, z_opt + 0.003), (-0.0265, -0.004, z_opt + 0.003),
        radius=0.0072, flutes=18, depth=0.0004, uv_rect=(0.05, 0.63, 0.95, 0.78)
    ))

    # QRP2 Torque-Limiting Picatinny Mount + Diamond-Knurled Knob
    add_box(bm_body, 0.0, 0.000, 0.0068, 0.0285, 0.056, 0.0115, bevel=0.0014)
    for side in (-1.0, 1.0):
        add_box(bm_body, side * 0.0135, 0.000, 0.0028, 0.0045, 0.056, 0.0056, bevel=0.0007)
    add_box(bm_body, 0.0, 0.000, 0.0018, 0.021, 0.0050, 0.0036, bevel=0.0004)
    add_box(bm_body, 0.0, 0.000, 0.0165, 0.0245, 0.044, 0.0115, bevel=0.0015)
    add_box(bm_body, +0.0160, 0.000, 0.0070, 0.0048, 0.048, 0.0096, bevel=0.0010)
    locked.update(add_cyl_between(
        bm_body, (-0.0155, 0.0, 0.0072), (+0.022, 0.0, 0.0072),
        0.0042, 0.0042, segments=16, uv_rect=(0.10, 0.63, 0.90, 0.78)
    ))
    locked.update(add_knurled_cyl_between(
        bm_body, (+0.0195, 0.0, 0.0072), (+0.0345, 0.0, 0.0072),
        radius=0.0108, flutes=26, depth=0.00085, uv_rect=(0.02, 0.63, 0.98, 0.78)
    ))
    locked.update(add_cyl_between(
        bm_body, (+0.0342, 0.0, 0.0072), (+0.0365, 0.0, 0.0072),
        0.0085, 0.0072, segments=20, uv_rect=(0.20, 0.63, 0.80, 0.78)
    ))

    create_mesh_object(
        "CCO_MainBody", bm_body, mat_body, smooth_angle_deg=34.0,
        box_uv_scale=2.8, uv_band=(0.04, 0.46), wear_v_band=(0.50, 0.59),
        locked_faces=locked
    )

    # Open Front & Rear Flip-Up Lens Caps
    bm_caps = bmesh.new()
    add_hollow_lathe_y(
        bm_caps, [(-0.0675, 0.0226), (-0.0565, 0.0226)],
        [(-0.0675, 0.0205), (-0.0565, 0.0205)], segments=28, center_xz=(0.0, z_opt)
    )
    add_cyl_between(bm_caps, (-0.007, -0.0635, z_opt + 0.0242), (+0.007, -0.0635, z_opt + 0.0242), 0.0028, 0.0028, segments=12)
    f_pivot = Vector((0.0, -0.0635, z_opt + 0.0245))
    f_ang = math.radians(112.0)
    f_up = Vector((0.0, -math.cos(f_ang), math.sin(f_ang)))
    f_norm = Vector((0.0, -math.sin(f_ang), -math.cos(f_ang)))
    f_center = f_pivot + f_up * 0.0225
    add_cyl_between(bm_caps, f_center - f_norm * 0.0022, f_center + f_norm * 0.0022, 0.0218, 0.0210, segments=26)
    add_cyl_between(bm_caps, f_center + f_norm * 0.0018, f_center + f_norm * 0.0046, 0.0212, 0.0205, segments=26)

    add_hollow_lathe_y(
        bm_caps, [(+0.0565, 0.0218), (+0.0675, 0.0218)],
        [(+0.0565, 0.0196), (+0.0675, 0.0196)], segments=28, center_xz=(0.0, z_opt)
    )
    add_cyl_between(bm_caps, (-0.007, +0.0635, z_opt + 0.0235), (+0.007, +0.0635, z_opt + 0.0235), 0.0028, 0.0028, segments=12)
    r_pivot = Vector((0.0, +0.0635, z_opt + 0.0238))
    r_ang = math.radians(115.0)
    r_up = Vector((0.0, math.cos(r_ang), math.sin(r_ang)))
    r_norm = Vector((0.0, math.sin(r_ang), -math.cos(r_ang)))
    r_center = r_pivot + r_up * 0.0215
    add_cyl_between(bm_caps, r_center - r_norm * 0.0022, r_center + r_norm * 0.0022, 0.0208, 0.0200, segments=26)
    add_cyl_between(bm_caps, r_center + r_norm * 0.0018, r_center + r_norm * 0.0044, 0.0202, 0.0195, segments=26)

    create_mesh_object(
        "CCO_FlipLensCaps", bm_caps, mat_polymer, smooth_angle_deg=35.0,
        box_uv_scale=2.5, uv_band=(0.05, 0.45)
    )

    bm_rub = bmesh.new()
    strap_pts = [
        (0.0, -0.004, z_opt + 0.0268),
        (-0.012, -0.004, z_opt + 0.0245),
        (-0.022, -0.004, z_opt + 0.0155),
        (-0.0268, -0.004, z_opt + 0.003),
    ]
    add_tube_path(bm_rub, strap_pts, radius=0.0011, segments=8)
    create_mesh_object("CCO_RubberStraps", bm_rub, mat_rubber, smooth_angle_deg=50.0)

    bm_ruby = bmesh.new()
    add_curved_lens_disk(bm_ruby, y_center=-0.0510, z_axis=z_opt, radius=0.0160, bulge=0.0026, face_neg_y=True)
    create_mesh_object("CCO_RubyObjectiveLens", bm_ruby, mat_ruby, smooth_angle_deg=60.0, keep_uvs=True)

    bm_oc = bmesh.new()
    add_curved_lens_disk(bm_oc, y_center=+0.0530, z_axis=z_opt, radius=0.0154, bulge=0.0016, face_neg_y=False)
    create_mesh_object("CCO_OcularLens", bm_oc, mat_ocular, smooth_angle_deg=60.0, keep_uvs=True)

    return export_glb_and_stats(out_path)


# =============================================================================
# 3. 3-Chamber Competition Muzzle Brake (~0.068m, Parkerized + Carbon + Flats)
# =============================================================================

def generate_brake_textures(size=512):
    u, v = make_uv_grid(size)
    cryst = crystalline_parkerized_grain(size, seed=311)
    mottle = fbm_tileable(size, base_cells=8, octaves=4, seed=312)
    rng = np.random.default_rng(313)

    # Manganese-phosphate parkerized crystalline steel (v in [0.02, 0.48])
    r = 0.068 + 0.015 * cryst + 0.005 * mottle
    g = 0.071 + 0.016 * cryst + 0.005 * mottle
    b = 0.076 + 0.018 * cryst + 0.006 * mottle
    rough = 0.50 - 0.11 * cryst + 0.03 * mottle
    metal = np.full_like(u, 0.86)
    height = 0.65 * cryst + 0.08 * mottle

    # Satin steel bevel edge-wear band (v in [0.49, 0.59])
    wear_w = np.exp(-((v - 0.54) / 0.038) ** 2)
    r = r * (1.0 - 0.50 * wear_w) + 0.19 * (0.50 * wear_w)
    g = g * (1.0 - 0.50 * wear_w) + 0.20 * (0.50 * wear_w)
    b = b * (1.0 - 0.50 * wear_w) + 0.22 * (0.50 * wear_w)
    rough = rough * (1.0 - 0.60 * wear_w) + 0.25 * (0.60 * wear_w)
    metal = metal * (1.0 - 0.60 * wear_w) + 0.93 * (0.60 * wear_w)

    # Carbon-darkened baffle ports & blast faces (v in [0.61, 0.79])
    soot_noise = 0.5 + 0.5 * fbm_tileable(size, base_cells=18, octaves=4, seed=314)
    soot_mask = ((v >= 0.61) & (v <= 0.79)).astype(np.float32)
    r = np.where(soot_mask > 0.5, 0.022 + 0.020 * soot_noise, r)
    g = np.where(soot_mask > 0.5, 0.021 + 0.018 * soot_noise, g)
    b = np.where(soot_mask > 0.5, 0.023 + 0.018 * soot_noise, b)
    rough = np.where(soot_mask > 0.5, 0.84 + 0.11 * soot_noise, rough)
    metal = np.where(soot_mask > 0.5, 0.18 + 0.12 * (1.0 - soot_noise), metal)
    height = np.where(soot_mask > 0.5, 0.45 * soot_noise + 0.35 * cryst, height)

    # CNC machined spanner wrench flats & bright crown chamfers (v in [0.81, 0.98])
    tool_marks = 0.5 + 0.5 * np.sin(2.0 * math.pi * (u * 130.0 + 0.06 * np.sin(v * 28.0)))
    fine_brush = rng.normal(0.0, 0.05, size=(size, size)).astype(np.float32)
    mach_mask = ((v >= 0.81) & (v <= 0.98)).astype(np.float32)
    r = np.where(mach_mask > 0.5, 0.22 + 0.05 * tool_marks, r)
    g = np.where(mach_mask > 0.5, 0.23 + 0.05 * tool_marks, g)
    b = np.where(mach_mask > 0.5, 0.25 + 0.05 * tool_marks, b)
    rough = np.where(mach_mask > 0.5, 0.24 + 0.07 * (1.0 - tool_marks), rough)
    metal = np.where(mach_mask > 0.5, 0.95, metal)
    height = np.where(mach_mask > 0.5, 0.55 * tool_marks + fine_brush + 0.20, height)

    return save_pbr_trio("Brake_3Ch", r, g, b, rough, metal, height, normal_strength=1.65)


def build_brake_3chamber(out_path):
    reset_scene()
    img_alb, img_orm, img_nrm = generate_brake_textures(512)

    mat_brake = make_pbr_mat(
        "Brake_ParkerizedSteel",
        base_color=(1.0, 1.0, 1.0, 1.0),
        metallic=0.88,
        roughness=0.46,
        albedo_img=img_alb,
        orm_img=img_orm,
        normal_img=img_nrm,
        normal_strength=0.72,
    )

    bm = bmesh.new()
    locked = set()

    # 1. Rear Crush-Washer & Threaded Collar
    add_hollow_lathe_y(
        bm,
        [
            (+0.0195, 0.0114),
            (+0.0210, 0.0118),
            (+0.0285, 0.0118),
            (+0.0298, 0.0108),
            (+0.0305, 0.0112),
            (+0.0340, 0.0098),
        ],
        [
            (+0.0195, 0.0036),
            (+0.0340, 0.0062),
        ],
        segments=28, center_xz=(0.0, 0.0)
    )
    # Machined spanner wrench flats on left & right of rear collar (mapped to CNC wrench-flat band!)
    wrench_faces = add_box(bm, 0.0, +0.0248, 0.0, 0.0226, 0.0076, 0.0168, bevel=0.0009)
    uv_layer = bm.loops.layers.uv.verify()
    for wf in wrench_faces:
        if abs(wf.normal.x) > 0.72:
            locked.add(wf)
            for lp in wf.loops:
                u_c = 0.5 + (lp.vert.co.y - 0.0248) * 40.0
                v_c = 0.895 + lp.vert.co.z * 4.2
                lp[uv_layer].uv = (min(0.95, max(0.05, u_c)), min(0.97, max(0.82, v_c)))

    # 2. Top & Bottom Longitudinal Spine Bridges
    for z_sign in (-1.0, 1.0):
        add_box(bm, 0.0, -0.0065, z_sign * 0.0082, 0.0226, 0.0530, 0.0046, bevel=0.0016)

    # 3. Four Machined Baffle Walls forming 3 Angled Gas-Baffle Chambers (blast faces carbon-darkened!)
    def add_baffle_wall(y_center, thickness, angle_rad=0.28, carbon_blast=True):
        w_faces = []
        for z_s in (-1.0, 1.0):
            w_faces.extend(add_box(bm, 0.0, y_center, z_s * 0.0052, 0.0074, thickness, 0.0040, bevel=0.0005))
        for x_s in (-1.0, 1.0):
            w_faces.extend(add_box(
                bm, x_s * 0.0076, y_center + 0.0012, 0.0,
                0.0092, thickness, 0.0168,
                rot_euler=(0.0, 0.0, -x_s * angle_rad),
                bevel=0.0007,
            ))
        if carbon_blast:
            for bf in w_faces:
                # Interior chamber blast faces (facing +Y or -Y inside ports) get carbon soot UV band!
                if abs(bf.normal.y) > 0.55 and abs(bf.calc_center_median().x) < 0.0105:
                    locked.add(bf)
                    for lp in bf.loops:
                        u_c = 0.5 + lp.vert.co.x * 28.0
                        v_c = 0.70 + lp.vert.co.z * 4.5
                        lp[uv_layer].uv = (min(0.95, max(0.05, u_c)), min(0.78, max(0.62, v_c)))

    add_baffle_wall(+0.0180, 0.0046, angle_rad=0.12, carbon_blast=True)
    add_baffle_wall(+0.0050, 0.0044, angle_rad=0.28, carbon_blast=True)
    add_baffle_wall(-0.0095, 0.0044, angle_rad=0.28, carbon_blast=True)
    add_baffle_wall(-0.0278, 0.0085, angle_rad=0.14, carbon_blast=True)

    # Front muzzle crown chamfered face ring
    add_hollow_lathe_y(
        bm,
        [(-0.0340, 0.0092), (-0.0320, 0.0108), (-0.0295, 0.0108)],
        [(-0.0340, 0.0038), (-0.0320, 0.0033), (-0.0295, 0.0033)],
        segments=24, center_xz=(0.0, 0.0)
    )

    # Bright CNC-machined crown bevel & top compensator port chamfer rings
    crown_faces = add_hollow_lathe_y(
        bm,
        [(-0.0342, 0.0056), (-0.0334, 0.0069)],
        [(-0.0342, 0.0036), (-0.0334, 0.0034)],
        segments=24, center_xz=(0.0, 0.0),
        axial_uv=(-0.0342, -0.0334, 0.15, 0.85, 0.83, 0.96)
    )
    locked.update(crown_faces)
    for py in (+0.0115, -0.0020, -0.0155):
        locked.update(add_cyl_between(
            bm, (0.0, py, 0.0098), (0.0, py, 0.0108), 0.0024, 0.0021, segments=14,
            uv_rect=(0.15, 0.83, 0.85, 0.96)
        ))
        # Carbon-blackened compensator port interiors
        locked.update(add_cyl_between(
            bm, (0.0, py, 0.0072), (0.0, py, 0.0109), 0.0014, 0.0014, segments=12,
            uv_rect=(0.15, 0.63, 0.85, 0.77)
        ))
    locked.update(add_cyl_between(
        bm, (0.0, +0.020, 0.0), (0.0, +0.033, 0.0), 0.0034, 0.0034, segments=14,
        uv_rect=(0.15, 0.63, 0.85, 0.77)
    ))

    create_mesh_object(
        "Brake_MainBody", bm, mat_brake, smooth_angle_deg=32.0,
        box_uv_scale=4.5, uv_band=(0.04, 0.46), wear_v_band=(0.50, 0.58),
        locked_faces=locked
    )
    return export_glb_and_stats(out_path)


# =============================================================================
# 4. QD 5.56 Suppressor (~0.162m, Inconel/Cerakote Heat-Temper + Carbon Prongs)
# =============================================================================

def generate_suppressor_textures(size=512):
    """
    Axial u in [0, 1] maps from front flash-hider prong tips (y=-0.081, u=0.02)
    through mid-baffle Inconel/Cerakote heat-temper zone (u=0.35..0.68)
    to rear QD collar (y=+0.081, u=0.98).
    """
    u, v = make_uv_grid(size)
    cerakote_grain = bead_blast_grain(size, seed=401)
    mottle = fbm_tileable(size, base_cells=10, octaves=4, seed=402)
    soot_fbm = 0.5 + 0.5 * fbm_tileable(size, base_cells=16, octaves=4, seed=403)
    knurl = diamond_knurl_field(u, v, freq_u=96.0, freq_v=48.0)

    # Base FDE / Burnt Titanium matte high-temp Cerakote
    r = 0.285 + 0.030 * cerakote_grain + 0.018 * mottle
    g = 0.245 + 0.026 * cerakote_grain + 0.015 * mottle
    b = 0.195 + 0.022 * cerakote_grain + 0.012 * mottle
    rough = 0.54 - 0.10 * cerakote_grain + 0.05 * mottle
    metal = np.full_like(u, 0.54)
    height = 0.58 * cerakote_grain + 0.14 * mottle

    # Inconel / Titanium thermal heat-temper gradient across mid-baffles (u ~ 0.30..0.72)!
    # Warm golden-straw -> bronze-amber -> subtle violet-plum core at peak baffle pressure
    w_straw = np.exp(-((u - 0.50) / 0.19) ** 2)
    w_violet = np.exp(-((u - 0.46) / 0.085) ** 2) * (0.82 + 0.18 * mottle)
    r = r * (1.0 - 0.52 * w_straw) + (0.42 + 0.04 * mottle) * (0.52 * w_straw)
    g = g * (1.0 - 0.52 * w_straw) + (0.29 + 0.03 * mottle) * (0.52 * w_straw)
    b = b * (1.0 - 0.52 * w_straw) + (0.17 + 0.03 * mottle) * (0.52 * w_straw)
    # Subtle iridescent plum/violet-bronze temper shift at peak baffle heat
    r = r * (1.0 - 0.34 * w_violet) + 0.30 * (0.34 * w_violet)
    g = g * (1.0 - 0.34 * w_violet) + 0.21 * (0.34 * w_violet)
    b = b * (1.0 - 0.34 * w_violet) + 0.29 * (0.34 * w_violet)
    rough = rough - 0.15 * w_straw - 0.04 * w_violet
    metal = metal + 0.24 * w_straw + 0.06 * w_violet

    # 5 TIG weld heat-affected dime-stack bands along axial baffle positions
    weld_us = [0.220, 0.352, 0.484, 0.616, 0.740]
    for idx_w, wu in enumerate(weld_us):
        halo = np.exp(-((u - wu) / 0.016) ** 2)
        dime = 0.5 + 0.5 * np.sin(2.0 * math.pi * v * 42.0 + idx_w * 1.4)
        bead = np.exp(-((u - wu) / 0.007) ** 2) * dime
        r = r * (1.0 - 0.40 * halo) + 0.36 * (0.40 * halo)
        g = g * (1.0 - 0.40 * halo) + 0.27 * (0.40 * halo)
        b = b * (1.0 - 0.40 * halo) + 0.22 * (0.40 * halo)
        rough = rough - 0.12 * bead
        metal = np.clip(metal + 0.22 * halo, 0.0, 0.96)
        height = height + 0.28 * bead

    # Heavy dark carbon soot fouling on front 4 flash-hider prongs & endcap (u < 0.20)!
    soot_w = np.clip((0.205 - u) / 0.145, 0.0, 1.0) ** 0.82
    soot_w = np.clip(soot_w * (0.82 + 0.32 * soot_fbm), 0.0, 1.0)
    r = r * (1.0 - soot_w) + (0.024 + 0.018 * soot_fbm) * soot_w
    g = g * (1.0 - soot_w) + (0.023 + 0.016 * soot_fbm) * soot_w
    b = b * (1.0 - soot_w) + (0.025 + 0.016 * soot_fbm) * soot_w
    rough = rough * (1.0 - soot_w) + (0.86 + 0.10 * soot_fbm) * soot_w
    metal = metal * (1.0 - soot_w) + 0.16 * soot_w
    height = height * (1.0 - 0.5 * soot_w) + (0.55 * soot_fbm) * (0.5 * soot_w)

    # Rear Knurled Nitride Steel QD Collar band: v in [0.68, 0.96]
    qd_mask = ((v >= 0.68) & (v <= 0.96)).astype(np.float32)
    kn_zone = ((u >= 0.20) & (u <= 0.80)).astype(np.float32) * qd_mask
    r = np.where(qd_mask > 0.5, 0.082 + 0.048 * knurl * kn_zone, r)
    g = np.where(qd_mask > 0.5, 0.086 + 0.050 * knurl * kn_zone, g)
    b = np.where(qd_mask > 0.5, 0.094 + 0.055 * knurl * kn_zone, b)
    rough = np.where(qd_mask > 0.5, 0.44 - 0.15 * knurl * kn_zone, rough)
    metal = np.where(qd_mask > 0.5, 0.88, metal)
    height = np.where(qd_mask > 0.5, 0.20 * cerakote_grain + 0.80 * knurl * kn_zone, height)

    # Serial / Caliber laser-etch stencil strip at v in [0.56, 0.65], u in [0.28, 0.72]
    stencil = np.zeros_like(u)
    draw_text_uv(stencil, u, v, "QD-556 · INCONEL 718", 0.50, 0.605, 0.022, 0.032, 0.0024, tracking=1.32)
    r = r * (1.0 - 0.65 * stencil) + 0.72 * (0.65 * stencil)
    g = g * (1.0 - 0.65 * stencil) + 0.68 * (0.65 * stencil)
    b = b * (1.0 - 0.65 * stencil) + 0.60 * (0.65 * stencil)
    rough = rough * (1.0 - stencil) + 0.64 * stencil
    height = height - 0.16 * stencil

    return save_pbr_trio("Supp_QD556", r, g, b, rough, metal, height, normal_strength=2.8)


def build_suppressor_qd556(out_path):
    reset_scene()
    img_alb, img_orm, img_nrm = generate_suppressor_textures(512)

    mat_supp = make_pbr_mat(
        "Suppressor_CerakoteFDE_Ti",
        base_color=(1.0, 1.0, 1.0, 1.0),
        metallic=0.62,
        roughness=0.48,
        albedo_img=img_alb,
        orm_img=img_orm,
        normal_img=img_nrm,
        normal_strength=1.12,
    )
    mat_bore = make_pbr_mat(
        "Suppressor_BoreDark",
        base_color=(0.020, 0.020, 0.022, 1.0),
        metallic=0.22,
        roughness=0.92,
    )

    y_min, y_max = -0.0810, +0.0810
    bm_tube = bmesh.new()
    locked = set()

    outer_prof = [
        (-0.0680, 0.0176),
        (-0.0645, 0.0192),
        (+0.0360, 0.0192),
        (+0.0410, 0.0196),
        (+0.0560, 0.0196),
        (+0.0590, 0.0184),
    ]
    inner_prof = [
        (-0.0680, 0.0040),
        (-0.0620, 0.0040),
        (+0.0590, 0.0120),
    ]
    locked.update(add_hollow_lathe_y(
        bm_tube, outer_prof, inner_prof, segments=36, center_xz=(0.0, 0.0),
        axial_uv=(y_min, y_max, 0.02, 0.98, 0.04, 0.52)
    ))

    # Curved laser-etched "QD-556 · INCONEL 718" arc along side of blast chamber
    locked.update(add_cyl_stencil_arc(
        bm_tube,
        axis_p0=(0.0, +0.038, 0.0),
        axis_p1=(0.0, -0.012, 0.0),
        radius=0.01945,
        theta_start=-0.20,
        theta_end=+0.20,
        segs=8,
        uv_rect=(0.24, 0.56, 0.76, 0.65),
    ))

    # 4 Front Flash-Hider Endcap Prongs (mapped into carbon soot fouling zone u in [0.02, 0.14]!)
    n_prongs = 4
    for p_i in range(n_prongs):
        ang = (2.0 * math.pi * p_i) / n_prongs + math.pi * 0.25
        p_base = (math.cos(ang) * 0.0132, -0.0675, math.sin(ang) * 0.0132)
        p_tip = (math.cos(ang) * 0.0122, -0.0810, math.sin(ang) * 0.0122)
        locked.update(add_cyl_between(
            bm_tube, p_tip, p_base, r0=0.0019, r1=0.0032, segments=10, cap_ends=True,
            uv_rect=(0.02, 0.06, 0.13, 0.48)
        ))
    locked.update(add_hollow_lathe_y(
        bm_tube,
        [(-0.0725, 0.0148), (-0.0705, 0.0160), (-0.0675, 0.0176)],
        [(-0.0725, 0.0040), (-0.0675, 0.0040)],
        segments=32, center_xz=(0.0, 0.0),
        axial_uv=(y_min, y_max, 0.02, 0.98, 0.04, 0.52)
    ))

    # 5 Circumferential TIG Weld Beads (mapped directly across axial thermal gradient!)
    weld_ys = [-0.048, -0.026, -0.004, +0.018, +0.0385]
    for w_idx, wy in enumerate(weld_ys):
        phase = w_idx * 1.37
        r_base = 0.01935 if wy < 0.037 else 0.01955

        def weld_mod(y_val, th, r_in, _wy=wy, _ph=phase):
            dy = abs(y_val - _wy)
            crown = max(0.0, 1.0 - (dy / 0.0018) ** 2)
            ripple = 0.00024 * math.sin(th * 28.0 + _ph) + 0.00010 * math.cos(th * 11.0 - _ph)
            rr = r_in + crown * (0.00060 + ripple)
            return rr, rr

        w_prof = [
            (wy - 0.0018, r_base - 0.0001),
            (wy - 0.0009, r_base),
            (wy,          r_base),
            (wy + 0.0009, r_base),
            (wy + 0.0018, r_base - 0.0001),
        ]
        _, wf = add_lathe_y(
            bm_tube, w_prof, segments=40, center_xz=(0.0, 0.0),
            cap_start=False, cap_end=False, radius_mod=weld_mod,
            axial_uv=(y_min, y_max, 0.02, 0.98, 0.04, 0.52)
        )
        locked.update(wf)

    # Rear Knurled QD Locking Collar & Ratchet Latch (mapped into QD Nitride Knurl band v in [0.69, 0.95]!)
    locked.update(add_knurled_cyl_between(
        bm_tube, (0.0, +0.0585, 0.0), (0.0, +0.0755, 0.0),
        radius=0.0200, flutes=34, depth=0.00075, cap_ends=True,
        uv_rect=(0.22, 0.70, 0.78, 0.94)
    ))
    locked.update(add_hollow_lathe_y(
        bm_tube,
        [(+0.0748, 0.0188), (+0.0785, 0.0172), (+0.0810, 0.0156)],
        [(+0.0748, 0.0110), (+0.0810, 0.0115)],
        segments=32, center_xz=(0.0, 0.0),
        axial_uv=(+0.0748, +0.0810, 0.04, 0.18, 0.70, 0.94)
    ))
    latch_faces = add_box(bm_tube, -0.0208, +0.0670, 0.0, 0.0046, 0.0135, 0.0085, bevel=0.0009)
    uv_layer = bm_tube.loops.layers.uv.verify()
    for lf in latch_faces:
        locked.add(lf)
        for lp in lf.loops:
            lp[uv_layer].uv = (0.10, 0.82)
    locked.update(add_cyl_between(
        bm_tube, (-0.019, +0.0670, -0.0055), (-0.019, +0.0670, +0.0055),
        0.0020, 0.0020, segments=10, uv_rect=(0.06, 0.72, 0.16, 0.90)
    ))

    create_mesh_object(
        "Suppressor_CerakoteTube", bm_tube, mat_supp, smooth_angle_deg=35.0,
        keep_uvs=True
    )

    bm_bore = bmesh.new()
    add_cyl_between(bm_bore, (0.0, -0.0695, 0.0), (0.0, -0.0550, 0.0), 0.0038, 0.0038, segments=16)
    add_cyl_between(bm_bore, (0.0, +0.0660, 0.0), (0.0, +0.0802, 0.0), 0.0108, 0.0108, segments=20)
    create_mesh_object("Suppressor_BoreCore", bm_bore, mat_bore, smooth_angle_deg=45.0)

    return export_glb_and_stats(out_path)


# =============================================================================
# 5. Stacked 2-Tone Olive/Tan Weathered Burlap Sandbags (~0.38m wide)
# =============================================================================

def generate_burlap_textures(size=512):
    """
    2-tone field-weathered burlap atlas:
      v in [0.00, 0.46]: Sun-bleached Desert Tan / Khaki Jute + caliche crease dust
      v in [0.48, 0.88]: Field-weathered Olive-Drab / Sage Hessian + caliche dust
      v in [0.89, 1.00]: Twisted 3-ply Hemp Twine & heavy seam stitching
    """
    rng = np.random.default_rng(42)
    u, v = make_uv_grid(size)

    n_threads = 46.0
    tu = u * n_threads
    tv = v * n_threads
    iu = np.floor(tu).astype(np.int32) % int(n_threads)
    iv = np.floor(tv).astype(np.int32) % int(n_threads)
    warp_tint = rng.uniform(-0.08, 0.08, size=int(n_threads)).astype(np.float32)[iu]
    weft_tint = rng.uniform(-0.08, 0.08, size=int(n_threads)).astype(np.float32)[iv]

    fu = (tu - np.floor(tu)) * 2.0 - 1.0
    fv = (tv - np.floor(tv)) * 2.0 - 1.0
    wiggle_u = 0.09 * np.sin(2.0 * math.pi * v * 6.0 + iu * 0.9)
    wiggle_v = 0.09 * np.sin(2.0 * math.pi * u * 6.0 + iv * 1.1)
    fu_w = np.clip(fu + wiggle_u, -1.0, 1.0)
    fv_w = np.clip(fv + wiggle_v, -1.0, 1.0)

    prof_u = np.clip(1.0 - (fu_w / 0.86) ** 2, 0.0, 1.0) ** 0.70
    prof_v = np.clip(1.0 - (fv_w / 0.86) ** 2, 0.0, 1.0) ** 0.70
    parity = ((iu + iv) % 2).astype(np.float32)
    over_u = 0.55 + 0.45 * np.cos(math.pi * (fv_w * 0.5 + (1.0 - parity)))
    over_v = 0.55 + 0.45 * np.cos(math.pi * (fu_w * 0.5 + parity))

    h_u = prof_u * over_u
    h_v = prof_v * over_v
    use_u = h_u >= h_v
    weave_h = np.maximum(h_u, h_v)

    fiber_u = 0.07 * np.sin(fu_w * 15.0 + v * 130.0) * prof_u
    fiber_v = 0.07 * np.sin(fv_w * 15.0 + u * 130.0) * prof_v
    fine_noise = rng.normal(0.0, 0.025, size=(size, size)).astype(np.float32)
    height = np.clip(weave_h + np.where(use_u, fiber_u, fiber_v) + fine_noise, 0.0, 1.0)

    mottle = 0.5 + 0.5 * fbm_tileable(size, base_cells=6, octaves=4, seed=44)
    dust_patch = np.clip(fbm_tileable(size, base_cells=10, octaves=4, seed=45) * 1.1 + 0.25, 0.0, 1.0)
    yarn_var = np.where(use_u, warp_tint, weft_tint)
    ao = 0.34 + 0.66 * (height ** 0.82)

    # Zone 1: Weathered Desert Tan / Khaki Burlap (v < 0.47)
    r_tan = (0.63 + yarn_var + 0.06 * (mottle - 0.5)) * ao
    g_tan = (0.51 + yarn_var * 0.88 + 0.05 * (mottle - 0.5)) * ao
    b_tan = (0.34 + yarn_var * 0.65 + 0.04 * (mottle - 0.5)) * ao

    # Zone 2: Field-Weathered Military Olive-Drab Burlap (0.47 <= v < 0.88)
    r_od = (0.36 + yarn_var * 0.70 + 0.07 * (mottle - 0.5)) * ao
    g_od = (0.38 + yarn_var * 0.78 + 0.07 * (mottle - 0.5)) * ao
    b_od = (0.24 + yarn_var * 0.55 + 0.05 * (mottle - 0.5)) * ao

    is_olive = np.clip((v - 0.46) / 0.03, 0.0, 1.0)
    r = r_tan * (1.0 - is_olive) + r_od * is_olive
    g = g_tan * (1.0 - is_olive) + g_od * is_olive
    b = b_tan * (1.0 - is_olive) + b_od * is_olive

    # Caliche desert dust accumulation in weave interstices & gather-crease u-edges (u near 0.1 / 0.9)
    ear_crease = np.exp(-((u - 0.14) / 0.09) ** 2) + np.exp(-((u - 0.86) / 0.09) ** 2)
    crevice_dust = np.clip((1.0 - weave_h) * 0.55 + 0.42 * ear_crease * dust_patch + 0.22 * dust_patch, 0.0, 0.78)
    r = r * (1.0 - 0.48 * crevice_dust) + 0.74 * (0.48 * crevice_dust)
    g = g * (1.0 - 0.48 * crevice_dust) + 0.66 * (0.48 * crevice_dust)
    b = b * (1.0 - 0.48 * crevice_dust) + 0.51 * (0.48 * crevice_dust)
    rough = np.clip(0.89 + 0.08 * crevice_dust - 0.04 * weave_h, 0.78, 0.99)
    metal = np.zeros_like(u)

    # Zone 3: Twisted Hemp Twine & Heavy Seam Thread (v >= 0.89)
    twine_mask = (v >= 0.89).astype(np.float32)
    ply = 0.5 + 0.5 * np.sin(2.0 * math.pi * (u * 38.0 + v * 90.0))
    r = np.where(twine_mask > 0.5, 0.44 + 0.14 * ply, r)
    g = np.where(twine_mask > 0.5, 0.34 + 0.11 * ply, g)
    b = np.where(twine_mask > 0.5, 0.20 + 0.08 * ply, b)
    rough = np.where(twine_mask > 0.5, 0.90, rough)
    height = np.where(twine_mask > 0.5, 0.35 + 0.60 * ply, height)

    return save_pbr_trio("Burlap_2Tone", r, g, b, rough, metal, height, normal_strength=3.2)


def add_sculpted_sandbag(
    bm,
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
    v_zone=(0.03, 0.43),
):
    """Sculpt an organically slumped burlap sandbag with stitched ears & hemp twine ties."""
    rot_m = Euler((0.0, 0.0, math.radians(rot_z_deg)), "XYZ").to_matrix()
    ctr = Vector(center)
    half_l = length_x * 0.5
    half_w = width_y * 0.5
    half_h = height_z * 0.5

    uv_layer = bm.loops.layers.uv.verify()
    grid = []

    for i in range(nu + 1):
        u_t = i / nu
        s = u_t * 2.0 - 1.0
        abs_s = abs(s)

        if abs_s < 0.80:
            belly = math.cos((abs_s / 0.80) * (math.pi * 0.45)) ** 0.56
            r_w = half_w * (0.26 + 0.74 * belly)
            r_h = half_h * (0.24 + 0.76 * belly)
        elif abs_s < 0.89:
            t = (abs_s - 0.80) / 0.09
            pinch = 1.0 - 0.48 * math.sin(t * math.pi)
            r_w = half_w * 0.30 * pinch
            r_h = half_h * 0.26 * pinch
        else:
            t = (abs_s - 0.89) / 0.11
            taper = max(0.08, math.cos(t * math.pi * 0.48))
            r_w = half_w * (0.14 + 0.16 * taper)
            r_h = half_h * (0.11 * (1.0 - 0.80 * t))

        x_local = s * half_l
        ring = []
        for j in range(nv):
            v_t = j / nv
            th = v_t * 2.0 * math.pi
            ct, st = math.cos(th), math.sin(th)

            y_local = ct * r_w * (1.0 + 0.14 * max(0.0, -st))
            if st < 0.0:
                z_local = -((-st) ** 0.72) * r_h * 0.84
            else:
                z_local = (st ** 0.88) * r_h * 1.06

            if slump_sag != 0.0:
                z_local -= slump_sag * (1.0 - s * s) * (0.65 + 0.35 * abs(ct))

            ear_weight = 0.35 + 0.95 * (abs_s ** 2.2)
            crease = (
                0.0029 * math.sin(th * 5.0 + s * 6.5 + seed)
                + 0.0019 * math.cos(th * 3.0 - s * 11.0 + seed * 1.7)
                + 0.0013 * math.sin(th * 8.0 + s * 3.0 - seed * 0.8)
            ) * ear_weight
            seam = 0.0018 * math.exp(-((abs(st)) / 0.14) ** 2) * (1.0 - 0.3 * abs_s)

            y_local += ct * (crease + seam)
            z_local += st * crease

            world_pt = ctr + (rot_m @ Vector((x_local, y_local, z_local)))
            if clamp_floor_z is not None and world_pt.z < clamp_floor_z:
                world_pt.z = clamp_floor_z + 0.0005 * (world_pt.z - clamp_floor_z)
            ring.append(bm.verts.new(world_pt))
        grid.append(ring)

    v_lo, v_hi = v_zone
    for i in range(nu):
        u0 = 0.03 + (i / nu) * 0.94
        u1 = 0.03 + ((i + 1) / nu) * 0.94
        for j in range(nv):
            nj = (j + 1) % nv
            # Triangle-wave wrap inside v_zone so weave stays seamless across j=nv->0!
            t0 = 1.0 - abs((j / nv) * 2.0 - 1.0)
            t1 = 1.0 - abs(((j + 1) / nv) * 2.0 - 1.0)
            v0 = v_lo + t0 * (v_hi - v_lo)
            v1 = v_lo + t1 * (v_hi - v_lo)
            f = bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][nj], grid[i][nj]))
            f.loops[0][uv_layer].uv = (u0, v0)
            f.loops[1][uv_layer].uv = (u1, v0)
            f.loops[2][uv_layer].uv = (u1, v1)
            f.loops[3][uv_layer].uv = (u0, v1)

    for end_idx, rev in ((0, True), (nu, False)):
        ring = grid[end_idx]
        c_pt = sum((v.co for v in ring), Vector()) / len(ring)
        cv = bm.verts.new(c_pt)
        u_end = 0.05 if end_idx == 0 else 0.95
        v_mid = 0.5 * (v_lo + v_hi)
        for j in range(nv):
            nj = (j + 1) % nv
            f = bm.faces.new((cv, ring[nj], ring[j]) if rev else (cv, ring[j], ring[nj]))
            for lp in f.loops:
                lp[uv_layer].uv = (u_end, v_mid)

    # Double-wrapped twisted hemp twine around both pinched ear necks + stitched ear hem cord!
    for side_s in (-0.825, +0.825):
        for wrap_off in (-0.003, +0.003):
            x_neck = side_s * half_l + wrap_off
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
            add_tube_path(bm, tw_pts, radius=0.0022, segments=6, closed=True, uv_rect=(0.05, 0.90, 0.95, 0.98))

        # Stitched ear lockstitch ridge across ear tip
        x_tip = (1.0 if side_s > 0 else -1.0) * half_l * 0.97
        stitch_pts = []
        for st_i in range(7):
            frac = (st_i / 6.0) * 2.0 - 1.0
            p_loc = Vector((x_tip, frac * half_w * 0.16, 0.002 * math.sin(st_i * 2.2)))
            p_w = ctr + (rot_m @ p_loc)
            if clamp_floor_z is not None:
                p_w.z = max(clamp_floor_z + 0.003, p_w.z)
            stitch_pts.append(p_w)
        add_tube_path(bm, stitch_pts, radius=0.0014, segments=5, closed=False, uv_rect=(0.10, 0.91, 0.90, 0.98))


def build_burlap_sandbags(out_path):
    reset_scene()
    img_alb, img_orm, img_nrm = generate_burlap_textures(512)

    mat_burlap = make_pbr_mat(
        "Sandbag_WovenBurlap",
        base_color=(1.0, 1.0, 1.0, 1.0),
        metallic=0.0,
        roughness=0.92,
        albedo_img=img_alb,
        orm_img=img_orm,
        normal_img=img_nrm,
        normal_strength=1.22,
    )

    bm = bmesh.new()
    # Bottom-left bag: Sun-bleached Desert Tan burlap
    add_sculpted_sandbag(
        bm, center=(-0.082, +0.012, 0.048),
        length_x=0.212, width_y=0.168, height_z=0.110,
        rot_z_deg=+14.0, slump_sag=0.0, seed=1.2, clamp_floor_z=0.0,
        v_zone=(0.03, 0.43),
    )
    # Bottom-right bag: Field-weathered Military Olive-Drab burlap
    add_sculpted_sandbag(
        bm, center=(+0.084, -0.010, 0.048),
        length_x=0.208, width_y=0.166, height_z=0.108,
        rot_z_deg=-11.0, slump_sag=0.0, seed=3.7, clamp_floor_z=0.0,
        v_zone=(0.50, 0.86),
    )
    # Top cradled bag: Desert Tan burlap with caliche saddle dust
    add_sculpted_sandbag(
        bm, center=(-0.002, -0.002, 0.128),
        length_x=0.250, width_y=0.170, height_z=0.104,
        rot_z_deg=+5.0, slump_sag=0.018, seed=6.4, clamp_floor_z=0.0,
        v_zone=(0.03, 0.43),
    )

    create_mesh_object("Burlap_Sandbags_Stack", bm, mat_burlap, smooth_angle_deg=None, keep_uvs=True)
    return export_glb_and_stats(out_path)


# =============================================================================
# 6. NEW: 1-6x24 FFP LPVO in Skeletonized Dark-Earth/Bronze Cantilever Mount
# =============================================================================

def generate_lpvo_textures(size=512):
    """
    Single 512x512 multi-zone PBR atlas for 1-6x24 LPVO + DDC Bronze Mount:
      v in [0.02, 0.34]: Matte Stealth Black/Charcoal anodized 30mm optic body + bevel wear
      v in [0.36, 0.62]: Skeletonized Dark-Earth / DDC Anodized Bronze cantilever mount + edge wear
      v in [0.64, 0.77]: Deep axial/diamond knurling (throw-lever ring & turret caps)
      v in [0.79, 0.88]: White laser-etched turret MIL hash scale + magnification 1X..6X ring
      v in [0.89, 0.98]: White laser-etched "1-6X24 · FFP" saddle stencil
    """
    u, v = make_uv_grid(size)
    blast = bead_blast_grain(size, seed=601)
    mottle = fbm_tileable(size, base_cells=8, octaves=4, seed=602)
    knurl = diamond_knurl_field(u, v, freq_u=90.0, freq_v=60.0)

    # Zone 1: Matte Stealth Anodized Optic Tube (v in [0.02, 0.34])
    r = 0.046 + 0.010 * blast + 0.004 * mottle
    g = 0.045 + 0.010 * blast + 0.004 * mottle
    b = 0.050 + 0.011 * blast + 0.004 * mottle
    rough = 0.45 - 0.09 * blast + 0.03 * mottle
    metal = np.full_like(u, 0.80)
    height = 0.52 * blast + 0.08 * mottle

    # Zone 2: Skeletonized DDC / Dark-Earth Bronze Cantilever Mount (v in [0.36, 0.62])
    ddc_mask = ((v >= 0.35) & (v <= 0.63)).astype(np.float32)
    ddc_wear = np.exp(-((v - 0.60) / 0.025) ** 2)
    r_ddc = 0.39 + 0.024 * blast + 0.012 * mottle + 0.11 * ddc_wear
    g_ddc = 0.285 + 0.019 * blast + 0.009 * mottle + 0.10 * ddc_wear
    b_ddc = 0.165 + 0.013 * blast + 0.006 * mottle + 0.08 * ddc_wear
    r = np.where(ddc_mask > 0.5, r_ddc, r)
    g = np.where(ddc_mask > 0.5, g_ddc, g)
    b = np.where(ddc_mask > 0.5, b_ddc, b)
    rough = np.where(ddc_mask > 0.5, 0.36 - 0.08 * blast - 0.09 * ddc_wear, rough)
    metal = np.where(ddc_mask > 0.5, 0.87 + 0.05 * ddc_wear, metal)

    # Zone 3: Knurled Throw-Lever & Turret Cap Grip Band (v in [0.64, 0.77])
    kn_mask = ((v >= 0.64) & (v <= 0.77)).astype(np.float32)
    r = np.where(kn_mask > 0.5, 0.070 + 0.052 * knurl, r)
    g = np.where(kn_mask > 0.5, 0.068 + 0.050 * knurl, g)
    b = np.where(kn_mask > 0.5, 0.075 + 0.054 * knurl, b)
    rough = np.where(kn_mask > 0.5, 0.42 - 0.16 * knurl, rough)
    metal = np.where(kn_mask > 0.5, 0.88, metal)
    height = np.where(kn_mask > 0.5, 0.18 * blast + 0.82 * knurl, height)

    # Zone 4: Capped Tactical Turret MIL Hash Marks & Power Ring Scale (v in [0.79, 0.88])
    ticks = np.zeros_like(u)
    n_ticks = 24
    for ti in range(n_ticks):
        tu_pos = 0.03 + (ti / n_ticks) * 0.94
        major = (ti % 4 == 0)
        th_top = 0.845 if major else 0.828
        draw_segment_aa(ticks, u, v, (tu_pos, 0.795), (tu_pos, th_top), 0.0022 if major else 0.0015)
        if major and ti < 20:
            lbl = str((ti // 4) * 2)
            draw_text_uv(ticks, u, v, lbl, tu_pos, 0.865, 0.015, 0.022, 0.0018)

    # Zone 5: Saddle Stencil "1-6X24 · FFP" + Power Ring "1X  2  3  4  6X" (v in [0.89, 0.98])
    stencil = np.zeros_like(u)
    draw_text_uv(stencil, u, v, "1-6X24 · FFP", 0.30, 0.938, 0.028, 0.044, 0.0032, tracking=1.28)
    draw_text_uv(stencil, u, v, "1X  2  3  4  6X", 0.76, 0.938, 0.020, 0.034, 0.0026, tracking=1.25)

    mark = np.maximum(ticks, stencil)
    r = r * (1.0 - mark) + 0.88 * mark
    g = g * (1.0 - mark) + 0.89 * mark
    b = b * (1.0 - mark) + 0.91 * mark
    rough = rough * (1.0 - mark) + 0.62 * mark
    metal = metal * (1.0 - mark) + 0.15 * mark
    height = height - 0.20 * mark

    return save_pbr_trio("LPVO_1_6x24", r, g, b, rough, metal, height, normal_strength=1.55)


def build_lpvo_1_6x24(out_path):
    """
    ~0.265m long 1-6x24 LPVO (y_bl from -0.134 front objective to +0.131 rear eyepiece),
    origin (0,0,0) at bottom-center of the skeletonized Dark-Earth/Bronze 30mm cantilever Picatinny mount!
    """
    reset_scene()
    img_alb, img_orm, img_nrm = generate_lpvo_textures(512)

    mat_lpvo = make_pbr_mat(
        "LPVO_MainPBR",
        base_color=(1.0, 1.0, 1.0, 1.0),
        metallic=0.82,
        roughness=0.42,
        albedo_img=img_alb,
        orm_img=img_orm,
        normal_img=img_nrm,
        normal_strength=0.68,
    )
    mat_lens = make_pbr_mat(
        "LPVO_RubyEmeraldLens",
        base_color=(0.12, 0.42, 0.28, 1.0),
        metallic=0.48,
        roughness=0.035,
        emission=(0.14, 0.05, 0.06),
        emission_strength=0.22,
        coat=1.0,
        ior=1.58,
    )

    z_opt = 0.0390  # 1.54" standard AR-15 cantilever centerline height above Picatinny rail
    bm_scope = bmesh.new()
    locked_s = set()

    # 1. 30mm Main Tube + 24mm Objective Sunshade Bezel (-0.134) + Flared Ocular Bell (+0.131) => 0.265m total!
    outer_prof = [
        (-0.1340, 0.0156),  # Front objective sunshade lip
        (-0.1315, 0.0162),  # Reinforced objective rim
        (-0.0980, 0.0158),  # Taper down to 30mm main tube (r=0.0150)
        (-0.0920, 0.0150),  # 30mm front mounting section
        (-0.0400, 0.0150),
        (-0.0360, 0.0182),  # Spherical erector turret saddle block
        (-0.0140, 0.0182),
        (-0.0100, 0.0150),  # 30mm rear mounting section
        (+0.0520, 0.0150),
        (+0.0600, 0.0195),  # Magnification ring shoulder
        (+0.0800, 0.0195),  # Power ring rear
        (+0.0850, 0.0216),  # Flared ocular bell
        (+0.1210, 0.0218),  # Fast-focus diopter barrel
        (+0.1250, 0.0224),  # Knurled diopter ring
        (+0.1310, 0.0214),  # Rear ocular bevel
    ]
    inner_prof = [
        (-0.1340, 0.0128),  # 24mm clear objective aperture
        (-0.1160, 0.0122),
        (+0.1150, 0.0172),
        (+0.1310, 0.0184),  # Wide FOV LPVO ocular eye-box
    ]
    add_hollow_lathe_y(bm_scope, outer_prof, inner_prof, segments=32, center_xz=(0.0, z_opt))

    # Central machined turret saddle cube
    add_box(bm_scope, 0.0, -0.0250, z_opt, 0.0345, 0.026, 0.0345, bevel=0.0028)

    # 2. Knurled Magnification Throw-Lever Ring (+0.061 to +0.079) + Integrated Throw-Lever Fin!
    locked_s.update(add_knurled_cyl_between(
        bm_scope, (0.0, +0.0615, z_opt), (0.0, +0.0785, z_opt),
        radius=0.0205, flutes=28, depth=0.00065, uv_rect=(0.04, 0.65, 0.96, 0.76)
    ))
    # Magnification scale band ("1X 2 3 4 6X") right behind knurled ring
    locked_s.update(add_cyl_stencil_arc(
        bm_scope,
        axis_p0=(0.0, +0.0802, z_opt),
        axis_p1=(0.0, +0.0852, z_opt),
        radius=0.0218,
        theta_start=0.55,
        theta_end=2.55,
        segs=10,
        uv_rect=(0.56, 0.89, 0.96, 0.98),
    ))
    # Machined Cat-Tail Throw Lever Fin angled at 135 deg (+X / +Z upper-left)
    tl_ang = math.radians(135.0)
    tl_dir = Vector((math.cos(tl_ang), 0.0, math.sin(tl_ang)))
    tl_p0 = Vector((0.0, +0.0700, z_opt)) + tl_dir * 0.0195
    tl_p1 = Vector((0.0, +0.0700, z_opt)) + tl_dir * 0.0345
    add_cyl_between(bm_scope, tl_p0, tl_p1, 0.0048, 0.0035, segments=12)
    add_cyl_between(
        bm_scope,
        tl_p1 - Vector((0.0, 0.0035, 0.0)),
        tl_p1 + Vector((0.0, 0.0035, 0.0)),
        0.0038, 0.0038, segments=12
    )

    # Fast-focus diopter knurling at rear (+0.123 to +0.1295)
    locked_s.update(add_knurled_cyl_between(
        bm_scope, (0.0, +0.1225, z_opt), (0.0, +0.1295, z_opt),
        radius=0.0225, flutes=32, depth=0.00045, uv_rect=(0.04, 0.65, 0.96, 0.76)
    ))

    # 3. Three Low-Profile Capped Tactical Turrets with White MIL Hash Marks!
    #    Top Elevation (+Z), Right Windage (-X), Left Illumination Dial (+X)
    turrets = [
        # (base_pt, tip_pt, radius)
        ((0.0, -0.0250, z_opt + 0.0165), (0.0, -0.0250, z_opt + 0.0315), 0.0132),
        ((-0.0165, -0.0250, z_opt), (-0.0315, -0.0250, z_opt), 0.0132),
        ((+0.0165, -0.0250, z_opt), (+0.0305, -0.0250, z_opt), 0.0126),
    ]
    for p_base, p_tip, t_rad in turrets:
        vb = Vector(p_base)
        vt = Vector(p_tip)
        vmid = vb.lerp(vt, 0.44)
        # Turret skirt with white laser-etched MIL hash marks!
        locked_s.update(add_cyl_between(
            bm_scope, vb, vmid, t_rad, t_rad, segments=24, cap_ends=False,
            uv_rect=(0.03, 0.79, 0.97, 0.88)
        ))
        # Knurled tactical turret cap
        locked_s.update(add_knurled_cyl_between(
            bm_scope, vmid - (vt - vb) * 0.04, vt,
            radius=t_rad * 1.03, flutes=24, depth=0.00055,
            uv_rect=(0.04, 0.65, 0.96, 0.76)
        ))

    # Saddle bottom/oblique stencil "1-6X24 · FFP" along upper-front tube
    locked_s.update(add_cyl_stencil_arc(
        bm_scope,
        axis_p0=(0.0, -0.100, z_opt),
        axis_p1=(0.0, -0.128, z_opt),
        radius=0.0160,
        theta_start=0.25,
        theta_end=1.25,
        segs=8,
        uv_rect=(0.06, 0.89, 0.54, 0.98),
    ))

    create_mesh_object(
        "LPVO_ScopeBody", bm_scope, mat_lpvo, smooth_angle_deg=34.0,
        box_uv_scale=2.4, uv_band=(0.03, 0.31), locked_faces=locked_s
    )

    # 4. Skeletonized Dark-Earth / DDC Bronze 30mm Cantilever Mount (Origin (0,0,0) at bottom-center of rail clamp!)
    bm_mnt = bmesh.new()
    locked_m = set()

    # Picatinny Rail Clamp Base centered at (0, 0, 0) spanning y_bl in [-0.040, +0.040], resting flat on z_bl = 0.0!
    add_box(bm_mnt, 0.0, 0.000, 0.0062, 0.0280, 0.080, 0.0104, bevel=0.0012)
    for side in (-1.0, 1.0):
        add_box(bm_mnt, side * 0.0135, 0.000, 0.0028, 0.0046, 0.080, 0.0056, bevel=0.0007)
    # 3 Integral recoil shear lugs on bottom (z_bl = 0.0..0.003)
    for ly in (-0.026, 0.000, +0.026):
        add_box(bm_mnt, 0.0, ly, 0.0015, 0.0210, 0.0048, 0.0030, bevel=0.0004)
    # Left-side (+X) clamp bar + 2 hex cross-bolt clamp nuts (mapped to dark steel knurl strip)
    add_box(bm_mnt, +0.0156, 0.000, 0.0064, 0.0042, 0.072, 0.0088, bevel=0.0008)
    for by in (-0.024, +0.024):
        locked_m.update(add_cyl_between(
            bm_mnt, (-0.0155, by, 0.0065), (+0.0225, by, 0.0065),
            0.0032, 0.0032, segments=12, uv_rect=(0.10, 0.65, 0.90, 0.76)
        ))
        locked_m.update(add_cyl_between(
            bm_mnt, (+0.0175, by, 0.0065), (+0.0222, by, 0.0065),
            0.0062, 0.0060, segments=6, uv_rect=(0.10, 0.65, 0.90, 0.76)  # 6-sided hex nut!
        ))

    # Skeletonized Forward-Swept Cantilever Truss Beams!
    # Connects base [-0.040..+0.040] forward (-Y) up to front ring (y=-0.068) & rear ring (y=+0.016)
    # Using upper & lower chords + 4 diagonal truss struts -> genuine open through-pocket skeletonization!
    add_box(
        bm_mnt, 0.0, -0.024, 0.0195, 0.0165, 0.098, 0.0052,
        rot_euler=(math.radians(-7.5), 0.0, 0.0), bevel=0.0010
    )
    struts = [
        # (p0, p1, sx, sz)
        ((0.0, +0.034, 0.009), (0.0, +0.016, 0.024), 0.0175, 0.0065),
        ((0.0, +0.004, 0.009), (0.0, +0.016, 0.024), 0.0155, 0.0055),
        ((0.0, -0.004, 0.009), (0.0, -0.032, 0.021), 0.0155, 0.0055),
        ((0.0, -0.035, 0.009), (0.0, -0.068, 0.024), 0.0175, 0.0068),
    ]
    for sp0, sp1, sw, sh in struts:
        vp0, vp1 = Vector(sp0), Vector(sp1)
        mid = 0.5 * (vp0 + vp1)
        d = vp1 - vp0
        pitch = math.atan2(d.z, -d.y)
        add_box(
            bm_mnt, mid.x, mid.y, mid.z, sw, d.length + 0.004, sh,
            rot_euler=(-pitch, 0.0, 0.0), bevel=0.0009
        )

    # Front (y=-0.068) & Rear (y=+0.016) 30mm Split Scope Rings + Torx Ring Cap Ears!
    for ry in (-0.0680, +0.0160):
        add_hollow_lathe_y(
            bm_mnt,
            [(ry - 0.0095, 0.0192), (ry + 0.0095, 0.0192)],
            [(ry - 0.0095, 0.01505), (ry + 0.0095, 0.01505)],
            segments=28, center_xz=(0.0, z_opt)
        )
        # Lower saddle cradle block under ring
        add_box(bm_mnt, 0.0, ry, z_opt - 0.0165, 0.024, 0.0185, 0.009, bevel=0.0012)
        # Split horizontal clamping ears on left (+X) & right (-X) + 2 Torx cap screws per side
        for side in (-1.0, 1.0):
            add_box(bm_mnt, side * 0.0198, ry, z_opt + 0.001, 0.0085, 0.0185, 0.0075, bevel=0.0009)
            for sy_off in (-0.0052, +0.0052):
                locked_m.update(add_cyl_between(
                    bm_mnt,
                    (side * 0.0205, ry + sy_off, z_opt + 0.0048),
                    (side * 0.0205, ry + sy_off, z_opt + 0.0062),
                    0.0020, 0.0019, segments=10, uv_rect=(0.10, 0.65, 0.90, 0.76)
                ))

    create_mesh_object(
        "LPVO_CantileverMount_DDC", bm_mnt, mat_lpvo, smooth_angle_deg=34.0,
        box_uv_scale=3.0, uv_band=(0.38, 0.56), wear_v_band=(0.57, 0.62),
        locked_faces=locked_m
    )

    # 5. Ruby-Emerald Multi-Coated Objective & Ocular Lenses
    bm_lens = bmesh.new()
    add_curved_lens_disk(bm_lens, y_center=-0.1200, z_axis=z_opt, radius=0.0124, bulge=0.0020, face_neg_y=True)
    add_curved_lens_disk(bm_lens, y_center=+0.1235, z_axis=z_opt, radius=0.0180, bulge=0.0022, face_neg_y=False)
    create_mesh_object("LPVO_Lenses", bm_lens, mat_lens, smooth_angle_deg=60.0, keep_uvs=True)

    return export_glb_and_stats(out_path)


# =============================================================================
# 7. NEW: Bay 02 Machinist Kit (~0.32m wide, 0.104" Digital Calipers, Pin Block,
#         T-Handle Torque Driver & Folded Red Shop Rag)
# =============================================================================

def generate_machinist_textures(size=512):
    """
    Single 512x512 multi-prop PBR atlas for Bay 02 Machinist Kit:
      v in [0.00, 0.30]: Woven Red Cotton Shop Rag + gun-oil / CLP grease smudges
      v in [0.32, 0.50]: Brushed 420J2 Stainless Steel + engraved caliper inch/mm scale (v in [0.42, 0.50])
      v in [0.52, 0.68]: Machined C360 Billet Brass + ".062-.104 PORT" stencil (v in [0.60, 0.68])
      v in [0.70, 0.82]: Matte Charcoal Polymer / T-Handle grip + Gold "65 IN-LB" collar
      v in [0.84, 0.99]: Mitutoyo-style Digital Caliper Faceplate & 7-Segment LCD reading "0.104\""!
    """
    u, v = make_uv_grid(size)
    rng = np.random.default_rng(707)
    mottle = 0.5 + 0.5 * fbm_tileable(size, base_cells=8, octaves=4, seed=708)
    grease = np.clip(fbm_tileable(size, base_cells=6, octaves=4, seed=709) * 1.2 + 0.15, 0.0, 1.0)

    # Zone 1: Woven Red Cotton Twill Shop Rag (v in [0.00, 0.30])
    twill = 0.5 + 0.5 * np.sin(2.0 * math.pi * (u * 95.0 + v * 95.0))
    warp = 0.5 + 0.5 * np.sin(2.0 * math.pi * u * 140.0)
    rag_h = 0.55 * twill + 0.25 * warp + 0.20 * mottle
    smudge = np.clip((grease - 0.52) * 2.2, 0.0, 0.72)
    r = (0.60 + 0.08 * twill - 0.06 * mottle) * (1.0 - 0.72 * smudge) + 0.09 * (0.72 * smudge)
    g = (0.095 + 0.020 * twill) * (1.0 - 0.65 * smudge) + 0.075 * (0.65 * smudge)
    b = (0.090 + 0.018 * twill) * (1.0 - 0.65 * smudge) + 0.070 * (0.65 * smudge)
    rough = 0.91 - 0.16 * smudge + 0.04 * twill
    metal = np.zeros_like(u)
    height = rag_h

    # Zone 2: Brushed Hardened Stainless Steel + Laser-Etched Vernier Scale (v in [0.32, 0.50])
    st_mask = ((v >= 0.31) & (v <= 0.51)).astype(np.float32)
    brush = 0.5 + 0.5 * np.sin(2.0 * math.pi * (v * 210.0 + 0.08 * periodic_value_noise(size, 32, rng)))
    r = np.where(st_mask > 0.5, 0.68 + 0.07 * brush, r)
    g = np.where(st_mask > 0.5, 0.70 + 0.07 * brush, g)
    b = np.where(st_mask > 0.5, 0.73 + 0.07 * brush, b)
    rough = np.where(st_mask > 0.5, 0.23 + 0.07 * (1.0 - brush), rough)
    metal = np.where(st_mask > 0.5, 0.94, metal)
    height = np.where(st_mask > 0.5, 0.45 + 0.35 * brush, height)

    # Caliper beam ruler graduations in v in [0.42, 0.50]
    ruler = np.zeros_like(u)
    for tick_i in range(61):
        tu_p = 0.04 + (tick_i / 60.0) * 0.92
        is_inch = (tick_i % 10 == 0)
        is_half = (tick_i % 5 == 0)
        t_len = 0.036 if is_inch else (0.024 if is_half else 0.015)
        draw_segment_aa(ruler, u, v, (tu_p, 0.422), (tu_p, 0.422 + t_len), 0.0014 if is_inch else 0.0010)
        if is_inch and tick_i <= 50:
            draw_text_uv(ruler, u, v, str(tick_i // 10), tu_p + 0.012, 0.478, 0.014, 0.022, 0.0016)
    r = r * (1.0 - 0.82 * ruler) + 0.08 * (0.82 * ruler)
    g = g * (1.0 - 0.82 * ruler) + 0.08 * (0.82 * ruler)
    b = b * (1.0 - 0.82 * ruler) + 0.09 * (0.82 * ruler)
    rough = np.where(ruler > 0.2, 0.58, rough)
    height = height - 0.16 * ruler

    # Zone 3: C360 Machined Brass Pin-Gauge Block + ".062-.104 PORT" Stencil (v in [0.52, 0.68])
    br_mask = ((v >= 0.52) & (v <= 0.69)).astype(np.float32)
    flycut = 0.5 + 0.5 * np.sin(2.0 * math.pi * np.sqrt((u - 0.25) ** 2 + (v - 0.60) ** 2) * 95.0)
    r = np.where(br_mask > 0.5, 0.82 + 0.06 * flycut - 0.04 * mottle, r)
    g = np.where(br_mask > 0.5, 0.63 + 0.05 * flycut - 0.03 * mottle, g)
    b = np.where(br_mask > 0.5, 0.24 + 0.03 * flycut, b)
    rough = np.where(br_mask > 0.5, 0.27 + 0.08 * (1.0 - flycut), rough)
    metal = np.where(br_mask > 0.5, 0.93, metal)
    height = np.where(br_mask > 0.5, 0.48 + 0.30 * flycut, height)

    br_txt = np.zeros_like(u)
    draw_text_uv(br_txt, u, v, ".062 - .104 PORT", 0.50, 0.642, 0.026, 0.036, 0.0028, tracking=1.26)
    r = r * (1.0 - 0.80 * br_txt) + 0.12 * (0.80 * br_txt)
    g = g * (1.0 - 0.80 * br_txt) + 0.09 * (0.80 * br_txt)
    b = b * (1.0 - 0.80 * br_txt) + 0.05 * (0.80 * br_txt)
    rough = np.where(br_txt > 0.2, 0.64, rough)
    height = height - 0.18 * br_txt

    # Zone 4: Matte Charcoal Grip (u < 0.62) + Gold Anodized "65 IN-LB" Torque Collar (u >= 0.62) in v [0.70, 0.82]
    poly_mask = ((v >= 0.70) & (v <= 0.83) & (u < 0.62)).astype(np.float32)
    gold_mask = ((v >= 0.70) & (v <= 0.83) & (u >= 0.62)).astype(np.float32)
    kn = diamond_knurl_field(u, v, freq_u=76.0, freq_v=76.0)
    r = np.where(poly_mask > 0.5, 0.065 + 0.025 * kn, r)
    g = np.where(poly_mask > 0.5, 0.068 + 0.025 * kn, g)
    b = np.where(poly_mask > 0.5, 0.076 + 0.028 * kn, b)
    rough = np.where(poly_mask > 0.5, 0.66 - 0.10 * kn, rough)
    metal = np.where(poly_mask > 0.5, 0.10, metal)
    height = np.where(poly_mask > 0.5, 0.35 + 0.50 * kn, height)

    r = np.where(gold_mask > 0.5, 0.78 + 0.06 * kn, r)
    g = np.where(gold_mask > 0.5, 0.55 + 0.05 * kn, g)
    b = np.where(gold_mask > 0.5, 0.15 + 0.03 * kn, b)
    rough = np.where(gold_mask > 0.5, 0.30, rough)
    metal = np.where(gold_mask > 0.5, 0.88, metal)
    tq_txt = np.zeros_like(u)
    draw_text_uv(tq_txt, u, v, "65 IN-LB", 0.80, 0.765, 0.022, 0.036, 0.0026, tracking=1.24)
    r = r * (1.0 - tq_txt) + 0.94 * tq_txt
    g = g * (1.0 - tq_txt) + 0.94 * tq_txt
    b = b * (1.0 - tq_txt) + 0.94 * tq_txt

    # Zone 5: Mitutoyo Digital Caliper Housing & LCD Readout Window ("0.104\"") in v in [0.84, 0.99]!
    lcd_bg = ((v >= 0.84) & (v <= 0.99)).astype(np.float32)
    # Dark bezel + yellow Mitutoyo pinstripe + pale olive-silver reflective LCD glass [u in 0.16..0.84, v in 0.865..0.968]
    r = np.where(lcd_bg > 0.5, 0.075, r)
    g = np.where(lcd_bg > 0.5, 0.080, g)
    b = np.where(lcd_bg > 0.5, 0.088, b)
    rough = np.where(lcd_bg > 0.5, 0.42, rough)
    metal = np.where(lcd_bg > 0.5, 0.12, metal)
    height = np.where(lcd_bg > 0.5, 0.50, height)

    # Yellow bezel accent frame around LCD
    yel_frame = (
        ((u >= 0.13) & (u <= 0.87) & (v >= 0.855) & (v <= 0.978))
        & ~((u >= 0.155) & (u <= 0.845) & (v >= 0.867) & (v <= 0.966))
    )
    r = np.where(yel_frame, 0.86, r)
    g = np.where(yel_frame, 0.64, g)
    b = np.where(yel_frame, 0.10, b)

    # Pale reflective LCD screen window
    scr = (u >= 0.155) & (u <= 0.845) & (v >= 0.867) & (v <= 0.966)
    r = np.where(scr, 0.62, r)
    g = np.where(scr, 0.67, g)
    b = np.where(scr, 0.58, b)
    rough = np.where(scr, 0.14, rough)
    metal = np.where(scr, 0.08, metal)

    # Crisp 7-Segment "0.104" + "in" indicator on LCD!
    lcd_ink = np.zeros_like(u)
    digits_spec = [
        (0.22, "abcdef"),    # 0
        (0.36, "bc"),        # 1
        (0.49, "abcdef"),    # 0
        (0.62, "bcfg"),      # 4
    ]
    for dx, segs in digits_spec:
        draw_7seg_digit(lcd_ink, u, v, dx, 0.878, 0.088, 0.076, segs, stroke_r=0.0042)
    # Decimal point between first '0' and '1' -> "0.104"
    draw_segment_aa(lcd_ink, u, v, (0.335, 0.883), (0.340, 0.888), 0.0055)
    # Inch quote / "IN" mark at right of "0.104"
    draw_text_uv(lcd_ink, u, v, "IN", 0.785, 0.935, 0.022, 0.028, 0.0024, tracking=1.25)

    r = r * (1.0 - 0.90 * lcd_ink) + 0.05 * (0.90 * lcd_ink)
    g = g * (1.0 - 0.90 * lcd_ink) + 0.06 * (0.90 * lcd_ink)
    b = b * (1.0 - 0.90 * lcd_ink) + 0.06 * (0.90 * lcd_ink)

    return save_pbr_trio("Machinist_Kit", r, g, b, rough, metal, height, normal_strength=2.4)


def add_folded_shop_rag(bm, center, rx=0.088, ry=0.070, thickness=0.011):
    """Sculpt a multi-layered folded red mechanic's shop cloth resting on z_bl = 0.0."""
    uv_layer = bm.loops.layers.uv.verify()
    cx, cy, cz = center
    nu, nv = 22, 18
    rot_m = Euler((0.0, 0.0, math.radians(-18.0)), "XYZ").to_matrix()

    # Build top + bottom draped surfaces + folded edge wrap as a closed pillowed cloth slab
    top_grid, bot_grid = [], []
    for i in range(nu + 1):
        su = (i / nu) * 2.0 - 1.0
        t_row, b_row = [], []
        for j in range(nv + 1):
            sv = (j / nv) * 2.0 - 1.0
            edge_soft = (1.0 - 0.08 * (su ** 4)) * (1.0 - 0.08 * (sv ** 4))
            xl = su * rx * edge_soft + 0.005 * math.sin(sv * 3.2)
            yl = sv * ry * edge_soft + 0.004 * math.cos(su * 2.7)
            # Soft multi-fold cloth loft + crease valleys
            dome = max(0.0, (1.0 - su ** 6) * (1.0 - sv ** 6)) ** 0.38
            fold_wave = (
                0.0022 * math.sin(su * 5.2 + sv * 1.8)
                + 0.0015 * math.cos(sv * 6.4 - su * 2.0)
                - 0.0020 * math.exp(-((su + 0.15) / 0.16) ** 2)  # center fold crease!
            )
            zt = max(0.0018, cz + (thickness + fold_wave) * dome)
            zb = cz + 0.0004 * (1.0 - dome)
            pw_t = Vector((cx, cy, 0.0)) + (rot_m @ Vector((xl, yl, zt)))
            pw_b = Vector((cx, cy, 0.0)) + (rot_m @ Vector((xl, yl, zb)))
            pw_b.z = max(0.0, pw_b.z)
            pw_t.z = max(pw_b.z + 0.0015, pw_t.z)
            t_row.append(bm.verts.new(pw_t))
            b_row.append(bm.verts.new(pw_b))
        top_grid.append(t_row)
        bot_grid.append(b_row)

    faces = []
    for i in range(nu):
        u0, u1 = 0.04 + (i / nu) * 0.92, 0.04 + ((i + 1) / nu) * 0.92
        for j in range(nv):
            v0, v1 = 0.02 + (j / nv) * 0.26, 0.02 + ((j + 1) / nv) * 0.26
            ft = bm.faces.new((top_grid[i][j], top_grid[i + 1][j], top_grid[i + 1][j + 1], top_grid[i][j + 1]))
            ft.loops[0][uv_layer].uv = (u0, v0)
            ft.loops[1][uv_layer].uv = (u1, v0)
            ft.loops[2][uv_layer].uv = (u1, v1)
            ft.loops[3][uv_layer].uv = (u0, v1)
            fb = bm.faces.new((bot_grid[i][j + 1], bot_grid[i + 1][j + 1], bot_grid[i + 1][j], bot_grid[i][j]))
            for lp in fb.loops:
                lp[uv_layer].uv = (0.5, 0.14)
            faces.extend([ft, fb])

    # Stitch perimeter rolled cloth edges cleanly
    perim_t = (
        [top_grid[i][0] for i in range(nu)]
        + [top_grid[nu][j] for j in range(nv)]
        + [top_grid[nu - i][nv] for i in range(nu)]
        + [top_grid[0][nv - j] for j in range(nv)]
    )
    perim_b = (
        [bot_grid[i][0] for i in range(nu)]
        + [bot_grid[nu][j] for j in range(nv)]
        + [bot_grid[nu - i][nv] for i in range(nu)]
        + [bot_grid[0][nv - j] for j in range(nv)]
    )
    n_p = len(perim_t)
    for k in range(n_p):
        nk = (k + 1) % n_p
        fe = bm.faces.new((perim_b[k], perim_b[nk], perim_t[nk], perim_t[k]))
        for lp in fe.loops:
            lp[uv_layer].uv = (0.25, 0.12)
        faces.append(fe)
    return faces


def build_machinist_kit(out_path):
    """
    ~0.32m wide Maricopa Bay 02 Machinist Storytelling Kit resting on bench (z_bl = 0.0):
      1. Folded Red Cotton Shop Rag
      2. Digital Stainless-Steel Vernier Calipers (physical jaw gap + LCD set right at 0.104" = 2.64mm!)
      3. Machined Brass Go/No-Go Pin-Gauge Block (.062" - .104" stepped pins)
      4. T-Handle 65 IN-LB Torque Driver with Torx bit
    """
    reset_scene()
    img_alb, img_orm, img_nrm = generate_machinist_textures(512)

    mat_kit = make_pbr_mat(
        "Machinist_PBRAtlas",
        base_color=(1.0, 1.0, 1.0, 1.0),
        metallic=0.50,
        roughness=0.45,
        albedo_img=img_alb,
        orm_img=img_orm,
        normal_img=img_nrm,
        normal_strength=1.05,
    )

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    locked = set()

    def map_faces_planar(faces, uv_rect, proj_axes="XY"):
        u0, v0, u1, v1 = uv_rect
        pts = [lp.vert.co for f in faces for lp in f.loops]
        if not pts:
            return
        if proj_axes == "XY":
            xs = [p.x for p in pts]
            ys = [p.y for p in pts]
        elif proj_axes == "XZ":
            xs = [p.x for p in pts]
            ys = [p.z for p in pts]
        else:
            xs = [p.y for p in pts]
            ys = [p.z for p in pts]
        xmin, xmax = min(xs), max(xs)
        ymin, ymax = min(ys), max(ys)
        sx = max(xmax - xmin, 1e-5)
        sy = max(ymax - ymin, 1e-5)
        for f in faces:
            locked.add(f)
            for lp in f.loops:
                p = lp.vert.co
                px = p.x if proj_axes in ("XY", "XZ") else p.y
                py = p.y if proj_axes == "XY" else p.z
                lp[uv_layer].uv = (
                    u0 + ((px - xmin) / sx) * (u1 - u0),
                    v0 + ((py - ymin) / sy) * (v1 - v0),
                )

    # 1. Folded Red Cotton Shop Rag (back-right quadrant, ~0.18m x 0.14m)
    locked.update(add_folded_shop_rag(bm, center=(+0.055, +0.025, 0.0), rx=0.092, ry=0.068, thickness=0.0115))

    # 2. Digital Stainless-Steel Mitutoyo-Style Vernier Calipers (jaws set open at EXACT 0.104" = 0.00264m!)
    # Build in local caliper coords along X, then transform to rest diagonally across bench & edge of rag!
    cal_bm = bmesh.new()
    cal_uv = cal_bm.loops.layers.uv.verify()
    jaw_gap = 0.0026416  # 0.104 inches in meters!

    # Main hardened stainless beam (232mm long x 16mm wide x 3.4mm thick)
    beam_faces = add_box(cal_bm, 0.012, 0.004, 0.0038, 0.232, 0.016, 0.0034, bevel=0.0004)
    # Fixed external lower jaw (left end x = -0.104..-0.090, reaching y = -0.038)
    j_fix_out = add_box(cal_bm, -0.098, -0.018, 0.0038, 0.012, 0.042, 0.0034, bevel=0.0004)
    # Tapered tip relief on fixed lower jaw
    j_fix_tip = add_box(cal_bm, -0.095, -0.036, 0.0038, 0.006, 0.014, 0.0028, rot_euler=(0.0, 0.0, 0.28), bevel=0.0003)
    # Fixed internal upper nib jaw (reaching y = +0.024)
    j_fix_in = add_box(cal_bm, -0.095, +0.018, 0.0038, 0.006, 0.018, 0.0030, bevel=0.0003)

    # Sliding jaw carriage shifted +X by jaw_gap (0.00264m) so precision measuring faces sit 0.104" apart!
    s_off = jaw_gap
    j_sld_out = add_box(cal_bm, -0.086 + s_off, -0.018, 0.0038, 0.012, 0.042, 0.0034, bevel=0.0004)
    j_sld_tip = add_box(cal_bm, -0.089 + s_off, -0.036, 0.0038, 0.006, 0.014, 0.0028, rot_euler=(0.0, 0.0, -0.28), bevel=0.0003)
    j_sld_in = add_box(cal_bm, -0.089 + s_off, +0.018, 0.0038, 0.006, 0.018, 0.0030, bevel=0.0003)
    # Slider metal frame + rear depth-rod blade protruding 0.104" (0.00264m) out the right end!
    sld_frame = add_box(cal_bm, -0.052 + s_off, 0.002, 0.0052, 0.068, 0.025, 0.0068, bevel=0.0008)
    depth_rod = add_box(cal_bm, +0.128 + s_off * 0.5, 0.004, 0.0038, 0.006 + s_off, 0.0035, 0.0016, bevel=0.0002)
    # Knurled locking thumbscrew on top (+Y) & thumb roller wheel on bottom (-Y)
    lock_screw = add_knurled_cyl_between(
        cal_bm, (-0.046 + s_off, +0.0145, 0.0055), (-0.046 + s_off, +0.0215, 0.0055),
        radius=0.0034, flutes=16, depth=0.0003
    )
    thumb_wheel = add_knurled_cyl_between(
        cal_bm, (-0.020 + s_off, -0.0135, 0.0022), (-0.020 + s_off, -0.0135, 0.0078),
        radius=0.0055, flutes=20, depth=0.00035
    )

    # Map all stainless caliper metal faces to brushed stainless zone [0.33, 0.41], and top of beam to ruler [0.42, 0.50]!
    for f in (beam_faces + j_fix_out + j_fix_tip + j_fix_in + j_sld_out + j_sld_tip + j_sld_in + sld_frame + depth_rod + lock_screw + thumb_wheel):
        is_beam_top = (f in beam_faces and f.normal.z > 0.85)
        for lp in f.loops:
            u_c = min(0.96, max(0.04, (lp.vert.co.x + 0.115) / 0.245))
            if is_beam_top:
                v_c = 0.422 + min(0.075, max(0.0, (lp.vert.co.y + 0.004) / 0.016 * 0.075))
            else:
                v_c = 0.34 + min(0.06, max(0.0, (lp.vert.co.y + 0.042) * 0.8))
            lp[cal_uv].uv = (u_c, v_c)

    # Digital Polycarbonate Readout Module Housing + Crisp "0.104\"" LCD Top Face!
    mod_faces = add_box(cal_bm, -0.050 + s_off, 0.001, 0.0098, 0.064, 0.028, 0.0062, bevel=0.0010)
    for mf in mod_faces:
        for lp in mf.loops:
            lp[cal_uv].uv = (0.25, 0.76)
    # Raised 0.35mm closed manifold LCD bezel block on top of slider so normal NEVER flips!
    lcd_box = add_box(cal_bm, -0.046 + s_off, +0.0022, 0.0131, 0.048, 0.0185, 0.0007, bevel=0.0)
    for lf in lcd_box:
        if lf.normal.z > 0.85:
            for lp in lf.loops:
                u_l = 0.12 + ((lp.vert.co.x - (-0.046 + s_off - 0.024)) / 0.048) * 0.76
                v_l = 0.85 + ((lp.vert.co.y - (0.0022 - 0.00925)) / 0.0185) * 0.135
                lp[cal_uv].uv = (min(0.88, max(0.12, u_l)), min(0.985, max(0.85, v_l)))
        else:
            for lp in lf.loops:
                lp[cal_uv].uv = (0.25, 0.76)

    # Tactile ZERO/ABS & ORIGIN buttons
    btn1 = add_box(cal_bm, -0.074 + s_off, -0.008, 0.0132, 0.0060, 0.0042, 0.0016, bevel=0.0004)
    btn2 = add_box(cal_bm, -0.064 + s_off, -0.008, 0.0132, 0.0060, 0.0042, 0.0016, bevel=0.0004)
    for bf in btn1:
        for lp in bf.loops:
            lp[cal_uv].uv = (0.75, 0.76)
    for bf in btn2:
        for lp in bf.loops:
            lp[cal_uv].uv = (0.25, 0.76)

    # Transform caliper into scene: slightly pitched resting across bench (-X) and edge of folded rag (+X)!
    cal_xform = (
        Matrix.Translation((-0.022, -0.026, 0.0045))
        @ Euler((math.radians(2.0), math.radians(-2.6), math.radians(15.0)), "XYZ").to_matrix().to_4x4()
    )
    bmesh.ops.transform(cal_bm, matrix=cal_xform, verts=cal_bm.verts)
    # Merge cal_bm into main bm while preserving UVs!
    tmp_me = bpy.data.meshes.new("_tmp_cal")
    cal_bm.to_mesh(tmp_me)
    cal_bm.free()
    before_f = set(bm.faces)
    bm.from_mesh(tmp_me)
    bpy.data.meshes.remove(tmp_me)
    locked.update(f for f in bm.faces if f not in before_f)

    # 3. Machined Brass Pin-Gauge Block (.062" - .104" Gas Port / Armorer Pin Gauges) at Front-Left (-X, +Y)
    blk_bm = bmesh.new()
    blk_uv = blk_bm.loops.layers.uv.verify()
    blk_faces = add_box(blk_bm, 0.0, 0.0, 0.0105, 0.082, 0.034, 0.021, bevel=0.0022)
    for bf in blk_faces:
        for lp in bf.loops:
            lp[blk_uv].uv = (
                0.10 + min(0.80, max(0.0, (lp.vert.co.x + 0.042) * 9.0)),
                0.53 + min(0.055, max(0.0, (lp.vert.co.y + 0.018) * 1.4)),
            )
    # Front stencil plaque ".062 - .104 PORT" facing -Y (front camera!)
    add_oriented_uv_quad(
        blk_bm,
        center=(0.0, -0.01715, 0.0105),
        normal_out=(0.0, -1.0, 0.0),
        up_hint=(0.0, 0.0, 1.0),
        width=0.070, height=0.012,
        uv_rect=(0.08, 0.605, 0.92, 0.680),
    )
    # 5 Precision Stepped Hardened Steel & Gold TiN Gauge Pins standing in chamfered sockets
    pin_radii = [0.0016, 0.0019, 0.0022, 0.0025, 0.0028]
    for pi, pr in enumerate(pin_radii):
        px = -0.028 + pi * 0.014
        # Dark recessed bore collar
        col_f = add_cyl_between(blk_bm, (px, 0.0, 0.0208), (px, 0.0, 0.0216), pr + 0.0012, pr + 0.0009, segments=14)
        for cf in col_f:
            for lp in cf.loops:
                lp[blk_uv].uv = (0.20, 0.76)
        # Precision ground gauge pin (5th pin = 0.104" gold TiN reference pin!)
        pin_h = 0.036 + pi * 0.0022
        pf = add_cyl_between(blk_bm, (px, 0.0, 0.018), (px, 0.0, pin_h), pr, pr * 0.96, segments=14)
        is_tin = (pi == 4)
        for f_p in pf:
            for lp in f_p.loops:
                lp[blk_uv].uv = (0.45, 0.56) if is_tin else (0.45, 0.36)

    blk_xform = (
        Matrix.Translation((-0.098, +0.052, 0.0))
        @ Euler((0.0, 0.0, math.radians(-22.0)), "XYZ").to_matrix().to_4x4()
    )
    bmesh.ops.transform(blk_bm, matrix=blk_xform, verts=blk_bm.verts)
    tmp_me2 = bpy.data.meshes.new("_tmp_blk")
    blk_bm.to_mesh(tmp_me2)
    blk_bm.free()
    before_f2 = set(bm.faces)
    bm.from_mesh(tmp_me2)
    bpy.data.meshes.remove(tmp_me2)
    locked.update(f for f in bm.faces if f not in before_f2)

    # 4. Armorer's T-Handle 65 IN-LB Torque Driver (front-right quadrant)
    drv_bm = bmesh.new()
    drv_uv = drv_bm.loops.layers.uv.verify()
    # Molded ergonomic T-handle cross-bar (resting flat on z = 0.0095)
    th_bar = add_box(drv_bm, 0.0, +0.048, 0.0095, 0.088, 0.019, 0.019, bevel=0.0045)
    th_hub = add_cyl_between(drv_bm, (0.0, +0.048, 0.0095), (0.0, +0.022, 0.0095), 0.0105, 0.0098, segments=18)
    for f in (th_bar + th_hub):
        for lp in f.loops:
            lp[drv_uv].uv = (0.30, 0.76)
    # Gold-anodized "65 IN-LB" torque-limiting knurled collar
    add_cyl_between(
        drv_bm, (0.0, +0.022, 0.0095), (0.0, +0.002, 0.0095),
        0.0096, 0.0092, segments=20, uv_rect=(0.64, 0.71, 0.96, 0.82)
    )
    # Brushed chrome hex shaft + dark bit socket + Torx bit tip pointing toward -Y
    add_cyl_between(
        drv_bm, (0.0, +0.002, 0.0095), (0.0, -0.056, 0.0095),
        0.0038, 0.0038, segments=6, uv_rect=(0.20, 0.34, 0.80, 0.40)
    )
    add_knurled_cyl_between(
        drv_bm, (0.0, -0.056, 0.0095), (0.0, -0.072, 0.0095),
        radius=0.0054, flutes=16, depth=0.00035, uv_rect=(0.15, 0.72, 0.55, 0.81)
    )
    add_cyl_between(
        drv_bm, (0.0, -0.072, 0.0095), (0.0, -0.086, 0.0095),
        0.0026, 0.0018, segments=6, uv_rect=(0.20, 0.54, 0.50, 0.58)
    )

    drv_xform = (
        Matrix.Translation((+0.102, -0.012, 0.0))
        @ Euler((math.radians(-4.2), 0.0, math.radians(28.0)), "XYZ").to_matrix().to_4x4()
    )
    bmesh.ops.transform(drv_bm, matrix=drv_xform, verts=drv_bm.verts)
    # Clamp any tiny sub-zero vertex to z >= 0.0 so entire kit rests cleanly on bench plane!
    for v in drv_bm.verts:
        if v.co.z < 0.0:
            v.co.z = 0.0
    tmp_me3 = bpy.data.meshes.new("_tmp_drv")
    drv_bm.to_mesh(tmp_me3)
    drv_bm.free()
    before_f3 = set(bm.faces)
    bm.from_mesh(tmp_me3)
    bpy.data.meshes.remove(tmp_me3)
    locked.update(f for f in bm.faces if f not in before_f3)

    create_mesh_object("Machinist_Bay02_Kit", bm, mat_kit, smooth_angle_deg=36.0, keep_uvs=True)
    return export_glb_and_stats(out_path)


# =============================================================================
# 8. NEW: Chamfered Poured-Concrete / Oiled-Hardwood Bench Top Slab
#         (1.10m x 0.09m x 1.38m, 12mm Bevels, Origin (0,0,0) Matching Bench Top)
# =============================================================================

def generate_bench_slab_textures(size=512):
    """
    Single 512x512 architectural PBR atlas for composite range shooting bench slab:
      v in [0.02, 0.55]: 6-plank laminated oiled American Walnut / Hardwood deck + wood pores + range wear
      v in [0.58, 0.90]: Board-formed poured Sonoran caliche concrete + aggregate speckle + micro-voids
      v in [0.91, 0.99]: Black-oxide countersunk steel anchor bolts
    """
    u, v = make_uv_grid(size)
    rng = np.random.default_rng(808)
    fbm1 = fbm_tileable(size, base_cells=6, octaves=4, seed=809)
    fbm2 = fbm_tileable(size, base_cells=18, octaves=4, seed=810)

    # Zone 1: 6-Plank Oiled American Walnut / Hardwood Butcher-Block Deck (v in [0.00, 0.56])
    n_planks = 6.0
    pu = u * n_planks
    p_idx = np.floor(pu).astype(np.int32) % int(n_planks)
    p_frac = pu - np.floor(pu)
    plank_tint = np.array([-0.045, +0.030, -0.020, +0.042, -0.032, +0.018], dtype=np.float32)[p_idx]
    plank_phase = np.array([0.0, 1.7, 3.1, 0.8, 2.4, 4.2], dtype=np.float32)[p_idx]

    # Cathedral growth rings + fine vessel pores along length (v-axis in plank UV!)
    ring_coord = (p_frac - 0.5) * 3.4 + 0.55 * np.sin(v * 6.2 + plank_phase) + 0.35 * fbm1
    rings = 0.5 + 0.5 * np.sin(ring_coord * 22.0)
    rings_sharp = rings ** 1.6
    pores = np.clip(periodic_value_noise(size, 180, rng) * 0.5 + 0.5, 0.0, 1.0)
    seam_groove = np.exp(-((np.minimum(p_frac, 1.0 - p_frac)) / 0.018) ** 2)

    # Deep rich oiled American Black Walnut RGB + satin range-wear polish
    wear_pol = np.exp(-((u - 0.50) / 0.32) ** 2) * np.exp(-((v - 0.28) / 0.18) ** 2)
    ao_seam = 1.0 - 0.62 * seam_groove
    r = (0.26 + plank_tint * 0.85 + 0.105 * rings_sharp + 0.025 * fbm2 + 0.03 * wear_pol) * ao_seam
    g = (0.155 + plank_tint * 0.55 + 0.068 * rings_sharp + 0.018 * fbm2 + 0.02 * wear_pol) * ao_seam
    b = (0.085 + plank_tint * 0.35 + 0.038 * rings_sharp + 0.010 * fbm2 + 0.01 * wear_pol) * ao_seam
    rough = 0.44 + 0.16 * (1.0 - rings_sharp) + 0.08 * (1.0 - pores) - 0.14 * wear_pol + 0.28 * seam_groove
    metal = np.full_like(u, 0.02)
    height = 0.58 + 0.20 * rings_sharp - 0.15 * (1.0 - pores) - 0.46 * seam_groove

    # Zone 2: Poured Architectural Caliche Concrete Base/Curb (v in [0.57, 0.90])
    conc_mask = ((v >= 0.57) & (v <= 0.90)).astype(np.float32)
    agg_fine = periodic_value_noise(size, 144, rng)
    agg_med = periodic_value_noise(size, 52, rng)
    bug_holes = np.clip((-periodic_value_noise(size, 96, rng) - 0.58) * 3.2, 0.0, 1.0)
    board_lines = 0.035 * np.sin(2.0 * math.pi * v * 36.0)

    c_base = 0.46 + 0.06 * fbm1 + 0.05 * agg_med + 0.035 * agg_fine - 0.24 * bug_holes + board_lines
    r = np.where(conc_mask > 0.5, c_base * 1.03, r)
    g = np.where(conc_mask > 0.5, c_base * 0.99, g)
    b = np.where(conc_mask > 0.5, c_base * 0.91, b)
    rough = np.where(conc_mask > 0.5, np.clip(0.84 + 0.08 * agg_fine + 0.08 * bug_holes, 0.70, 0.98), rough)
    metal = np.where(conc_mask > 0.5, 0.03, metal)
    height = np.where(conc_mask > 0.5, 0.52 + 0.22 * agg_fine + 0.16 * agg_med - 0.45 * bug_holes + board_lines, height)

    # Zone 3: Blackened-Steel Countersunk Tie Bolts (v in [0.91, 1.00])
    bolt_mask = (v >= 0.91).astype(np.float32)
    r = np.where(bolt_mask > 0.5, 0.11 + 0.03 * agg_fine, r)
    g = np.where(bolt_mask > 0.5, 0.12 + 0.03 * agg_fine, g)
    b = np.where(bolt_mask > 0.5, 0.13 + 0.03 * agg_fine, b)
    rough = np.where(bolt_mask > 0.5, 0.36, rough)
    metal = np.where(bolt_mask > 0.5, 0.88, metal)
    height = np.where(bolt_mask > 0.5, 0.50 + 0.10 * agg_fine, height)

    return save_pbr_trio("Bench_ConcWood", r, g, b, rough, metal, height, normal_strength=2.6)


def build_concrete_wood_bench(out_path):
    """
    1.10m (X) x 0.09m (Y_gltf / Z_bl) x 1.38m (Z_gltf / Y_bl) composite range shooting bench top slab!
    Origin (0, 0, 0) at geometric center of the 1.10 x 0.09 x 1.38 slab (exact 1:1 match with
    THREE.BoxGeometry(1.10, 0.09, 1.38) in js/world.js:2020!).
    Features generous 12mm (0.012m) multi-segment chamfered edges, poured architectural concrete
    lower cradle slab, laminated oiled American walnut upper shooting deck, shadow drip reveal,
    and 6 flush countersunk steel tie-down bolts.
    """
    reset_scene()
    img_alb, img_orm, img_nrm = generate_bench_slab_textures(512)

    mat_bench = make_pbr_mat(
        "Bench_ConcreteWalnutPBR",
        base_color=(1.0, 1.0, 1.0, 1.0),
        metallic=0.05,
        roughness=0.65,
        albedo_img=img_alb,
        orm_img=img_orm,
        normal_img=img_nrm,
        normal_strength=1.12,
    )

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    # Exact outer bounds: X in [-0.55, +0.55] (1.10m), Y_bl in [-0.69, +0.69] (1.38m), Z_bl in [-0.045, +0.045] (0.09m)
    # 1. Lower Poured-Concrete Cradle Slab: Z_bl from -0.045 to +0.011 (height 0.056m), 12mm (0.012m) beveled edges!
    conc_faces = add_box(
        bm, cx=0.0, cy=0.0, cz=-0.0170,
        sx=1.1000, sy=1.3800, sz=0.0560,
        bevel=0.0120, bevel_segs=3
    )
    for cf in conc_faces:
        n = cf.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for lp in cf.loops:
            co = lp.vert.co
            if az >= ax and az >= ay:
                u_c = (co.x + 0.55) / 1.10
                v_c = 0.59 + ((co.y + 0.69) / 1.38) * 0.29
            elif ax >= ay and ax >= az:
                u_c = (co.y + 0.69) / 1.38
                v_c = 0.68 + ((co.z + 0.045) / 0.09) * 0.16
            else:
                u_c = (co.x + 0.55) / 1.10
                v_c = 0.68 + ((co.z + 0.045) / 0.09) * 0.16
            lp[uv_layer].uv = (min(0.98, max(0.02, u_c)), min(0.89, max(0.58, v_c)))

    # 2. Upper Laminated Oiled American Walnut Deck: Z_bl from +0.005 to +0.045 (height 0.040m), 12mm (0.012m) bevels!
    #    Inset by 36mm per side (1.028m x 1.308m) so a crisp 36mm poured-concrete perimeter curb frames the walnut deck!
    wood_faces = add_box(
        bm, cx=0.0, cy=0.0, cz=+0.0250,
        sx=1.0280, sy=1.3080, sz=0.0400,
        bevel=0.0120, bevel_segs=3
    )
    for wf in wood_faces:
        n = wf.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for lp in wf.loops:
            co = lp.vert.co
            u_w = (co.x + 0.514) / 1.028
            if az >= 0.45:
                v_w = 0.03 + ((co.y + 0.654) / 1.308) * 0.50
            elif ay > ax:
                v_w = 0.06 + ((co.z - 0.005) / 0.040) * 0.18
            else:
                u_w = 0.03 if co.x < 0 else 0.97
                v_w = 0.03 + ((co.y + 0.654) / 1.308) * 0.50
            lp[uv_layer].uv = (min(0.985, max(0.015, u_w)), min(0.54, max(0.02, v_w)))

    # 3. Six Flush Countersunk Black-Oxide Steel Tie-Down Anchor Bolts along Left/Right Plank Margins
    for bx in (-0.39, +0.39):
        for by in (-0.45, 0.00, +0.45):
            w_f = add_cyl_between(bm, (bx, by, 0.0435), (bx, by, 0.0449), 0.0125, 0.0115, segments=16)
            h_f = add_cyl_between(bm, (bx, by, 0.0435), (bx, by, 0.0447), 0.0068, 0.0064, segments=6)
            for f_b in (w_f + h_f):
                for lp in f_b.loops:
                    lp[uv_layer].uv = (0.50, 0.95)

    create_mesh_object("ConcreteWood_BenchSlab", bm, mat_bench, smooth_angle_deg=38.0, keep_uvs=True)
    return export_glb_and_stats(out_path)


# =============================================================================
# 8-Asset Studio Cycles Contact-Sheet Proof Render
# =============================================================================

def render_proof_contact_sheet(asset_paths, proof_png_path):
    """
    Re-import all 8 exported GLB files into a clean studio scene and render a crisp
    1920x1080 4x2 Cycles visual verification contact sheet.
    """
    reset_scene()
    scene = bpy.context.scene

    try:
        bpy.ops.preferences.addon_enable(module="cycles")
    except Exception:
        pass

    avail_engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    if "CYCLES" in avail_engines:
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = 40
        scene.cycles.use_denoising = True
    else:
        scene.render.engine = "BLENDER_EEVEE"

    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = proof_png_path

    # Crisp studio tone mapping
    if hasattr(scene.view_settings, "exposure"):
        scene.view_settings.exposure = 0.05

    world = bpy.data.worlds.new("ProofWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.028, 0.033, 0.042, 1.0)
        bg.inputs["Strength"].default_value = 0.75

    bm_floor = bmesh.new()
    add_box(bm_floor, 0.0, 0.0, -0.005, 5.5, 4.0, 0.010)
    mat_floor = make_pbr_mat(
        "ProofFloor", base_color=(0.032, 0.036, 0.044, 1.0), metallic=0.14, roughness=0.68
    )
    create_mesh_object("Proof_Floor", bm_floor, mat_floor, smooth_angle_deg=30.0)

    # 4 columns x 2 rows layout (yaw=+36 deg aims front -Y objective lens AND -X side stencil toward camera!):
    # Top Row (y = +0.25): 1. ACOG TA31 | 2. CCO M68 | 3. 1-6x24 LPVO | 4. QD 5.56 Suppressor
    # Bot Row (y = -0.26): 5. 3-Ch Brake | 6. Burlap Sandbags | 7. Machinist Kit | 8. Concrete/Wood Bench
    slots = [
        (-0.66, +0.25, 0.33, math.radians(+38), math.radians(4)),   # 1. acog_ta31.glb (emerald lens + 4X32 stencil + red fiber!)
        (-0.22, +0.25, 0.33, math.radians(-38), math.radians(4)),   # 2. cco_m68.glb (ruby lens + QRP2 knob + M68 stencil!)
        (+0.22, +0.25, 0.38, math.radians(+40), math.radians(4)),   # 3. lpvo_1_6x24.glb (ruby-emerald lens + DDC mount + turrets!)
        (+0.66, +0.25, 0.36, math.radians(-48), math.radians(6)),   # 4. suppressor_qd556.glb (heat-temper + soot prongs + QD!)
        (-0.66, -0.26, 0.30, math.radians(-42), math.radians(8)),   # 5. brake_3chamber.glb (3 carbon ports + CNC wrench flats!)
        (-0.22, -0.26, 0.36, math.radians(-22), math.radians(4)),   # 6. burlap_sandbags.glb (2-tone olive/tan + caliche dust!)
        (+0.22, -0.26, 0.38, math.radians(-8),  math.radians(24)),  # 7. machinist_kit.glb (0.104" LCD + brass pin block + rag!)
        (+0.66, -0.26, 0.36, math.radians(-32), math.radians(16)),  # 8. concrete_wood_bench.glb (walnut planks + concrete curb!)
    ]

    mat_plinth = make_pbr_mat(
        "ProofPlinth", base_color=(0.068, 0.075, 0.088, 1.0), metallic=0.22, roughness=0.46
    )

    for idx, (glb_path, (sx, sy, target_span, yaw, tilt_x)) in enumerate(zip(asset_paths, slots)):
        bm_p = bmesh.new()
        add_cyl_between(bm_p, (sx, sy, 0.0), (sx, sy, 0.008), 0.192, 0.186, segments=36)
        create_mesh_object(f"Plinth_{idx}", bm_p, mat_plinth, smooth_angle_deg=35.0)

        before = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=glb_path)
        imported = [o for o in bpy.context.scene.objects if o not in before]

        root = bpy.data.objects.new(f"Slot_{idx}_{os.path.basename(glb_path)}", None)
        bpy.context.scene.collection.objects.link(root)
        for o in imported:
            if o.parent is None:
                o.parent = root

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

        for o in imported:
            if o.parent == root:
                o.location.x -= mid_x
                o.location.y -= mid_y
                o.location.z -= base_z

        root.scale = (scale, scale, scale)
        root.rotation_euler = (tilt_x, 0.0, yaw)
        root.location = (sx, sy, 0.012 + 0.055 * math.sin(abs(tilt_x)))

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

    # Grazing multi-angle studio lighting to showcase micro-grain normal maps & edge-wear roughness!
    add_area_light("KeyLight", (1.20, -1.45, 1.55), (0.0, 0.0, 0.06), energy=165.0, size=1.25, color=(1.0, 0.96, 0.90))
    add_area_light("FillLight", (-1.50, -1.00, 1.05), (0.0, 0.0, 0.06), energy=85.0, size=1.60, color=(0.78, 0.88, 1.0))
    add_area_light("RimLight", (0.0, +1.50, 0.95), (0.0, 0.0, 0.06), energy=135.0, size=1.65, color=(1.0, 0.86, 0.68))
    add_area_light("SpecGrazing", (-0.15, -1.75, 0.52), (0.0, 0.0, 0.08), energy=65.0, size=1.80, color=(0.95, 0.97, 1.0))

    cam_data = bpy.data.cameras.new("ProofCam")
    cam_data.lens = 37.0
    cam_obj = bpy.data.objects.new("ProofCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, -1.78, 1.34)
    cam_dir = Vector((0.0, -0.02, 0.04)) - cam_obj.location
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
        ("lpvo_1_6x24.glb", build_lpvo_1_6x24),
        ("suppressor_qd556.glb", build_suppressor_qd556),
        ("brake_3chamber.glb", build_brake_3chamber),
        ("burlap_sandbags.glb", build_burlap_sandbags),
        ("machinist_kit.glb", build_machinist_kit),
        ("concrete_wood_bench.glb", build_concrete_wood_bench),
    ]

    results = []
    exported_paths = []
    for filename, fn in builders:
        out_path = os.path.join(OUT_DIR, filename)
        stats = fn(out_path)
        results.append(stats)
        exported_paths.append(out_path)
        print(
            f"[V4_MICRO_PBR] {stats['file']:24s} | "
            f"{stats['kb']:7.1f} KB | "
            f"verts={stats['verts']:6d} | "
            f"tris={stats['tris']:6d} | "
            f"glTF dims(X,Y,Z)={stats['dims_gltf_m']} | "
            f"center={stats['center_gltf_m']}"
        )

    print(f"[V4_MICRO_PBR] Rendering 8-asset Cycles proof contact sheet -> {PROOF_PNG}")
    render_proof_contact_sheet(exported_paths, PROOF_PNG)
    print(f"[V4_MICRO_PBR] Done! Proof size: {os.path.getsize(PROOF_PNG) / 1024.0:.1f} KB")


if __name__ == "__main__":
    main()
