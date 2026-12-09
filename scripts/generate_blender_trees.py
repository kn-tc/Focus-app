import math
import os
import random
import bpy
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Vector

OUT_MODELS_DIR = r"c:\Chuyên ngành\Python\Focus app\public\models"
QA_RENDER_PATH = (
    r"C:\Users\knguy\.gemini\antigravity\brain\8d20c113-5468-4b47-99e5-807836f37c0d\blender_trees_qa.png"
)

os.makedirs(OUT_MODELS_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def hex_to_rgb01(hex_str):
    s = hex_str.lstrip("#")
    return tuple(int(s[i : i + 2], 16) / 255.0 for i in (0, 2, 4))


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(hex_str, a=1.0):
    r, g, b = hex_to_rgb01(hex_str)
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), a)


def array_to_blender_image(name, rgba_float, colorspace="sRGB"):
    h, w, _ = rgba_float.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True)
    img.colorspace_settings.name = colorspace
    # Flip vertically for Blender bottom-left image origin
    flipped = np.flipud(np.clip(rgba_float, 0.0, 1.0)).reshape(-1)
    img.pixels.foreach_set(flipped.tolist())
    img.pack()
    return img


# ============================================================================
# Painterly 512x512 Bark Normal/Albedo & Alpha-Cutout Foliage Sprite Synthesis
# ============================================================================

def make_bark_images(tag, dark_hex, mid_hex, moss_hex, seed=101, size=512):
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size
    u = xx * 2.0 * np.pi
    v = yy * 2.0 * np.pi

    # Multi-octave organic vertical bark furrows with gentle spiral twist
    warp = 0.22 * np.sin(v * 2.0 + np.cos(u * 3.0))
    h1 = np.sin(u * 10.0 + warp * 4.0) * 0.45
    h2 = np.sin(u * 23.0 - v * 3.0 + np.sin(u * 7.0 + v * 5.0)) * 0.28
    h3 = np.cos(u * 41.0 + v * 9.0 + seed) * 0.16
    knot = np.exp(-((xx - 0.5) ** 2 + (yy - 0.55) ** 2) * 34.0) * 0.35
    height = (h1 + h2 + h3 + knot + 1.0) * 0.5
    height = np.clip(height, 0.0, 1.0)

    # Tangent-space Normal map via finite differences
    gx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    gy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    strength = 4.2
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(height)
    norm_len = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    n_rgba = np.stack(
        [
            (nx / norm_len) * 0.5 + 0.5,
            (ny / norm_len) * 0.5 + 0.5,
            (nz / norm_len) * 0.5 + 0.5,
            np.ones_like(height),
        ],
        axis=-1,
    )

    c_dark = np.array(hex_to_rgb01(dark_hex), dtype=np.float32)
    c_mid = np.array(hex_to_rgb01(mid_hex), dtype=np.float32)
    c_moss = np.array(hex_to_rgb01(moss_hex), dtype=np.float32)

    albedo = c_dark[None, None, :] * (1.0 - height[..., None]) + c_mid[None, None, :] * height[..., None]
    moss_mask = np.clip(np.sin(u * 2.0 + v * 3.0) * np.cos(u * 5.0 - v * 2.0), 0.0, 1.0) ** 2.2
    albedo = albedo * (1.0 - 0.42 * moss_mask[..., None]) + c_moss[None, None, :] * (0.42 * moss_mask[..., None])
    a_rgba = np.concatenate([albedo, np.ones((size, size, 1), dtype=np.float32)], axis=-1)

    img_albedo = array_to_blender_image(f"Bark_{tag}_Albedo", a_rgba, "sRGB")
    img_normal = array_to_blender_image(f"Bark_{tag}_Normal", n_rgba, "Non-Color")
    return img_albedo, img_normal


def stamp_ellipse(canvas, cx, cy, rx, ry, angle, rgb, alpha=1.0, point_tip=0.0):
    h, w, _ = canvas.shape
    pad = int(max(rx, ry) * 1.6) + 3
    x0 = max(0, int(cx - pad))
    x1 = min(w, int(cx + pad + 1))
    y0 = max(0, int(cy - pad))
    y1 = min(h, int(cy + pad + 1))
    if x1 <= x0 or y1 <= y0:
        return

    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    dx = xx - cx
    dy = yy - cy
    ca = math.cos(angle)
    sa = math.sin(angle)
    lx = dx * ca + dy * sa
    ly = -dx * sa + dy * ca

    if point_tip > 0.0:
        t = np.clip((lx / max(rx, 1e-4) + 1.0) * 0.5, 0.0, 1.0)
        taper = (1.0 - point_tip * (t ** 1.7)) * (0.55 + 0.45 * np.sin(t * np.pi))
        eff_ry = np.maximum(ry * taper, 1.0)
        dist = np.sqrt((lx / rx) ** 2 + (ly / eff_ry) ** 2)
    else:
        dist = np.sqrt((lx / rx) ** 2 + (ly / ry) ** 2)

    mask = np.clip(1.0 - (dist - 0.86) / 0.16, 0.0, 1.0) * alpha
    if np.max(mask) <= 0.001:
        return

    # Subtle internal gradient (midrib / highlight toward tip)
    tint = 0.88 + 0.22 * np.clip(lx / max(rx, 1e-4), -0.5, 0.8)
    col = np.clip(np.array(rgb, dtype=np.float32)[None, None, :] * tint[..., None], 0.0, 1.0)

    sub = canvas[y0:y1, x0:x1]
    out_a = mask + sub[..., 3] * (1.0 - mask)
    safe_a = np.maximum(out_a, 1e-5)
    sub[..., :3] = (col * mask[..., None] + sub[..., :3] * sub[..., 3:4] * (1.0 - mask[..., None])) / safe_a[..., None]
    sub[..., 3] = out_a


def stamp_line(canvas, x0, y0, x1, y1, thickness, rgb):
    steps = max(4, int(math.hypot(x1 - x0, y1 - y0) * 1.5))
    ang = math.atan2(y1 - y0, x1 - x0)
    seg_len = max(thickness, math.hypot(x1 - x0, y1 - y0) / steps * 1.35)
    for i in range(steps + 1):
        t = i / steps
        px = x0 + (x1 - x0) * t
        py = y0 + (y1 - y0) * t
        stamp_ellipse(canvas, px, py, seg_len, thickness, ang, rgb, alpha=1.0)


def stamp_blossom(canvas, cx, cy, radius, rot, c_outer, c_inner, c_stamen):
    for p in range(5):
        ang = rot + (p / 5.0) * 2.0 * math.pi
        px = cx + math.cos(ang) * radius * 0.56
        py = cy + math.sin(ang) * radius * 0.56
        col = tuple(c_outer[k] * 0.65 + c_inner[k] * 0.35 for k in range(3))
        stamp_ellipse(canvas, px, py, radius * 0.52, radius * 0.36, ang, col, alpha=0.98)
    stamp_ellipse(canvas, cx, cy, radius * 0.26, radius * 0.26, 0.0, c_inner, alpha=0.96)
    stamp_ellipse(canvas, cx, cy, radius * 0.14, radius * 0.14, 0.0, c_stamen, alpha=1.0)


def stamp_lobed_leaf(canvas, cx, cy, size, ang, rgb_base, rgb_hi):
    stamp_ellipse(canvas, cx, cy, size * 1.05, size * 0.58, ang, rgb_base, alpha=0.98, point_tip=0.28)
    # 2 side oak lobes
    for side in (-1, 1):
        sa = ang + side * 0.55
        lx = cx + math.cos(ang - side * 0.3) * size * 0.28
        ly = cy + math.sin(ang - side * 0.3) * size * 0.28
        stamp_ellipse(canvas, lx, ly, size * 0.58, size * 0.36, sa, rgb_hi, alpha=0.95)
    # Central pale vein
    vx0 = cx - math.cos(ang) * size * 0.65
    vy0 = cy - math.sin(ang) * size * 0.65
    vx1 = cx + math.cos(ang) * size * 0.72
    vy1 = cy + math.sin(ang) * size * 0.72
    stamp_line(canvas, vx0, vy0, vx1, vy1, max(1.4, size * 0.06), rgb_hi)


def stamp_ginkgo_leaf(canvas, cx, cy, size, ang, rgb_dark, rgb_lit):
    for lobe in (-0.32, 0.32):
        la = ang + lobe
        lx = cx + math.cos(la) * size * 0.42
        ly = cy + math.sin(la) * size * 0.42
        stamp_ellipse(canvas, lx, ly, size * 0.55, size * 0.38, la + 0.12 * lobe, rgb_lit, alpha=0.98)
    stamp_ellipse(canvas, cx, cy, size * 0.32, size * 0.24, ang, rgb_dark, alpha=0.96)


def make_foliage_sprite(species_id, size=512):
    rng = random.Random(hash(species_id) & 0xFFFFFFFF)
    c = np.zeros((size, size, 4), dtype=np.float32)

    if species_id == "sakura":
        # Central dark cherry twig + forked sprigs
        twig = hex_to_rgb01("#422B29")
        stamp_line(c, 256, 465, 256, 220, 6.5, twig)
        stamp_line(c, 256, 340, 145, 200, 4.2, twig)
        stamp_line(c, 256, 300, 368, 175, 4.2, twig)
        stamp_line(c, 256, 240, 210, 115, 3.2, twig)
        stamp_line(c, 256, 235, 315, 118, 3.2, twig)

        pinks = [hex_to_rgb01(h) for h in ("#F5A4BE", "#F9C4D6", "#FFF0F5", "#EDA0BA")]
        stamen = hex_to_rgb01("#F5CA78")
        inner = hex_to_rgb01("#FFF7FA")
        for i in range(42):
            ang = rng.uniform(0, math.tau)
            rad = (rng.random() ** 0.58) * 185.0
            bx = 256 + math.cos(ang) * rad
            by = 235 + math.sin(ang) * rad * 0.92
            br = rng.uniform(28, 48) * (1.08 - 0.35 * (rad / 195.0))
            stamp_blossom(c, bx, by, br, rng.uniform(0, math.tau), pinks[i % len(pinks)], inner, stamen)

    elif species_id == "oak":
        twig = hex_to_rgb01("#4B3624")
        stamp_line(c, 256, 460, 256, 175, 7.0, twig)
        stamp_line(c, 256, 330, 150, 215, 4.5, twig)
        stamp_line(c, 256, 310, 365, 200, 4.5, twig)

        dark_g = [hex_to_rgb01(h) for h in ("#3E6937", "#4D7E42", "#5D924B", "#73AA56")]
        hi_g = hex_to_rgb01("#A4D46E")
        for i in range(44):
            ang = rng.uniform(0, math.tau)
            rad = (rng.random() ** 0.56) * 182.0
            lx = 256 + math.cos(ang) * rad
            ly = 238 + math.sin(ang) * rad * 0.92
            ls = rng.uniform(32, 54) * (1.1 - 0.28 * (rad / 190.0))
            la = ang + rng.uniform(-0.6, 0.6)
            stamp_lobed_leaf(c, lx, ly, ls, la, dark_g[i % len(dark_g)], hi_g)

    elif species_id == "pine":
        twig = hex_to_rgb01("#593B28")
        stamp_line(c, 256, 450, 256, 165, 6.5, twig)
        stamp_line(c, 256, 335, 148, 225, 4.5, twig)
        stamp_line(c, 256, 325, 365, 220, 4.5, twig)

        needles = [hex_to_rgb01(h) for h in ("#274F37", "#366848", "#4A8458", "#65A16A")]
        hubs = [(256, 195), (165, 240), (345, 235), (210, 310), (305, 315), (256, 130)]
        for hx, hy in hubs:
            for j in range(28):
                ang = (j / 28.0) * math.tau + rng.uniform(-0.12, 0.12)
                nlen = rng.uniform(44, 82)
                col = needles[(j + hx) % len(needles)]
                px = hx + math.cos(ang) * nlen * 0.5
                py = hy + math.sin(ang) * nlen * 0.5
                stamp_ellipse(c, px, py, nlen * 0.56, 4.6, ang, col, alpha=0.96, point_tip=0.45)

    elif species_id == "ginkgo":
        twig = hex_to_rgb01("#664F37")
        stamp_line(c, 256, 465, 256, 185, 6.0, twig)
        stamp_line(c, 256, 335, 152, 210, 4.0, twig)
        stamp_line(c, 256, 320, 362, 200, 4.0, twig)

        dark_a = [hex_to_rgb01(h) for h in ("#C98524", "#DDA132", "#EAB942")]
        lit_a = hex_to_rgb01("#FFE36E")
        for i in range(36):
            ang = rng.uniform(0, math.tau)
            rad = (rng.random() ** 0.56) * 180.0
            gx = 256 + math.cos(ang) * rad
            gy = 235 + math.sin(ang) * rad * 0.92
            gs = rng.uniform(32, 50)
            stamp_ginkgo_leaf(c, gx, gy, gs, ang + rng.uniform(-0.5, 0.5), dark_a[i % 3], lit_a)

    elif species_id == "willow":
        # Long graceful cascading weeping strands with sage willow leaves & pale blossom accents
        stem_col = hex_to_rgb01("#4A5D3A")
        leaf_cols = [hex_to_rgb01(h) for h in ("#5E8C52", "#78A962", "#95C379", "#A8D48A")]
        accent_bloom = hex_to_rgb01("#D5C4F7")  # subtle wisteria/willow highlight
        strand_xs = [125, 195, 256, 320, 388]
        for sx_base in strand_xs:
            y_end = rng.randint(435, 495)
            stamp_line(c, sx_base, 24, sx_base + rng.randint(-12, 12), y_end, 3.0, stem_col)
            count = 16
            for k in range(count):
                t = k / (count - 1)
                ly = 36 + t * (y_end - 44)
                lx = sx_base + math.sin(t * 4.0 + sx_base) * 8.0 + (12 if k % 2 == 0 else -12)
                la = (math.pi * 0.5) + (0.35 if k % 2 == 0 else -0.35)
                l_len = 28.0 * (1.1 - 0.45 * t)
                stamp_ellipse(c, lx, ly, l_len, 7.5, la, leaf_cols[k % len(leaf_cols)], alpha=0.97, point_tip=0.55)
                if k % 4 == 1 and sx_base in (195, 256, 320):
                    stamp_ellipse(c, lx * 0.98 + sx_base * 0.02, ly + 4, 8.5, 6.5, la, accent_bloom, alpha=0.88)

    elif species_id == "bamboo":
        twig = hex_to_rgb01("#4E7844")
        stamp_line(c, 256, 465, 256, 175, 5.0, twig)
        stamp_line(c, 256, 325, 155, 200, 3.6, twig)
        stamp_line(c, 256, 305, 360, 190, 3.6, twig)

        leaf_cols = [hex_to_rgb01(h) for h in ("#487F43", "#64A055", "#86BE6B", "#A6D686")]
        fan_pts = [(256, 155), (158, 210), (355, 205), (210, 290), (305, 285), (256, 240)]
        for fx, fy in fan_pts:
            for b in range(7):
                ang = -math.pi * 0.1 + (b / 6.0) * math.pi * 1.2 + rng.uniform(-0.15, 0.15)
                blen = rng.uniform(52, 82)
                px = fx + math.cos(ang) * blen * 0.5
                py = fy + math.sin(ang) * blen * 0.5
                stamp_ellipse(c, px, py, blen * 0.55, 9.5, ang, leaf_cols[b % len(leaf_cols)], alpha=0.98, point_tip=0.6)

    # Pre-clean very faint edge alpha fringes so alpha-clip edges are crisp
    c[..., 3] = np.where(c[..., 3] < 0.08, 0.0, c[..., 3])
    return array_to_blender_image(f"Foliage_{species_id}", c, "sRGB")


# ============================================================================
# BMesh Tapered Spline Trunks, Root Flares & Cupped Radial-Normal Foliage Cards
# ============================================================================

def eval_catmull_rom(pts, samples_per_seg=6):
    if len(pts) < 2:
        return [Vector(p) for p in pts]
    vpts = [Vector(p) for p in pts]
    padded = [vpts[0] + (vpts[0] - vpts[1])] + vpts + [vpts[-1] + (vpts[-1] - vpts[-2])]
    out = []
    for i in range(1, len(padded) - 2):
        p0, p1, p2, p3 = padded[i - 1], padded[i], padded[i + 1], padded[i + 2]
        for s in range(samples_per_seg):
            t = s / samples_per_seg
            t2 = t * t
            t3 = t2 * t
            pos = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(pos)
    out.append(vpts[-1])
    return out


def add_tapered_tube(bm, uv_layer, col_layer, ctrl_pts, r_start, r_end, radial_segs=9, samples=6, twist=0.8, ridge=0.05, ao_bottom=0.45):
    pts = eval_catmull_rom(ctrl_pts, samples)
    n = len(pts)
    if n < 2:
        return

    rings = []
    prev_up = Vector((0, 0, 1))
    for i, p in enumerate(pts):
        t = i / (n - 1)
        r = r_start * (1.0 - t) + r_end * t
        if i < n - 1:
            tangent = (pts[i + 1] - p).normalized()
        else:
            tangent = (p - pts[i - 1]).normalized()
        if abs(tangent.dot(Vector((1, 0, 0)))) > 0.92:
            ref = Vector((0, 1, 0))
        else:
            ref = Vector((1, 0, 0))
        side = tangent.cross(ref).normalized()
        up = side.cross(tangent).normalized()
        prev_up = up

        ring = []
        v_coord = t * 3.0
        ao = ao_bottom + (1.0 - ao_bottom) * min(1.0, t * 2.2)
        for s in range(radial_segs):
            frac = s / radial_segs
            ang = frac * math.tau + t * twist
            flute = 1.0 + ridge * math.sin(frac * 5.0 * math.pi + t * 4.0)
            offset = (side * math.cos(ang) + prev_up * math.sin(ang)) * (r * flute)
            v = bm.verts.new(p + offset)
            ring.append((v, frac * 2.0, v_coord, ao))
        rings.append(ring)

    for i in range(n - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(radial_segs):
            ns = (s + 1) % radial_segs
            v00, u00, v_00, ao0 = r0[s]
            v01, u01, v_01, _ = r0[ns]
            v11, u11, v_11, ao1 = r1[ns]
            v10, u10, v_10, _ = r1[s]
            try:
                f = bm.faces.new((v00, v01, v11, v10))
                f.smooth = True
                uvs = [(u00, v_00), (u00 + 2.0 / radial_segs, v_01), (u10 + 2.0 / radial_segs, v_11), (u10, v_10)]
                aos = [ao0, ao0, ao1, ao1]
                for idx_l, loop in enumerate(f.loops):
                    loop[uv_layer].uv = uvs[idx_l]
                    a = aos[idx_l]
                    loop[col_layer] = (a, a, a, 1.0)
            except ValueError:
                pass


def add_curved_card(bm, uv_layer, col_layer, center, normal_dir, up_hint, width, height, cup_depth, color_linear, vert_cluster_map, cluster_center):
    n = normal_dir.normalized()
    if abs(n.dot(up_hint)) > 0.94:
        up_hint = Vector((1, 0, 0))
    right = up_hint.cross(n).normalized()
    up = n.cross(right).normalized()

    # 3x2 slightly cupped quad (6 verts -> 2 quads) for soft volumetric silhouette
    cols = [-0.5, 0.0, 0.5]
    rows = [-0.5, 0.5]
    grid = []
    for ry in rows:
        row_v = []
        for cx in cols:
            local = right * (cx * width) + up * (ry * height) - n * (cup_depth * (cx * cx * 2.4 + ry * ry * 0.8))
            v = bm.verts.new(center + local)
            vert_cluster_map.append((v, cluster_center))
            row_v.append((v, cx + 0.5, ry + 0.5))
        grid.append(row_v)

    for c_idx in range(2):
        v00, u00, v_00 = grid[0][c_idx]
        v01, u01, v_01 = grid[0][c_idx + 1]
        v11, u11, v_11 = grid[1][c_idx + 1]
        v10, u10, v_10 = grid[1][c_idx]
        f = bm.faces.new((v00, v01, v11, v10))
        f.smooth = True
        uvs = [(u00, v_00), (u01, v_01), (u11, v_11), (u10, v_10)]
        for idx_l, loop in enumerate(f.loops):
            loop[uv_layer].uv = uvs[idx_l]
            loop[col_layer] = color_linear


def populate_foliage_cluster(bm, uv_layer, col_layer, cluster_center, radii, card_count, card_size, col_dark, col_mid, col_lit, rng, vert_cluster_map, vertical_ribbons=False):
    cc = Vector(cluster_center)
    rx, ry, rz = radii
    golden_angle = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(card_count):
        frac = (i + 0.5) / card_count
        z_unit = 1.0 - 2.0 * frac
        r_xy = math.sqrt(max(0.0, 1.0 - z_unit * z_unit))
        theta = i * golden_angle + rng.uniform(-0.25, 0.25)
        dir_vec = Vector((math.cos(theta) * r_xy, math.sin(theta) * r_xy, z_unit))

        shell = 0.42 + 0.58 * (rng.random() ** 0.55)
        pos = cc + Vector((dir_vec.x * rx * shell, dir_vec.y * ry * shell, dir_vec.z * rz * shell))

        # Height & radial depth tint (inner AO dark -> outer upper sunlit bright)
        sun_t = max(0.0, min(1.0, (dir_vec.z * 0.45 + 0.5) * 0.65 + (shell - 0.3) * 0.55))
        if sun_t < 0.5:
            k = sun_t * 2.0
            col = tuple(col_dark[m] * (1.0 - k) + col_mid[m] * k for m in range(4))
        else:
            k = (sun_t - 0.5) * 2.0
            col = tuple(col_mid[m] * (1.0 - k) + col_lit[m] * k for m in range(4))

        cs = card_size * rng.uniform(0.84, 1.18)
        if vertical_ribbons:
            # Hanging curtain strands angled tangentially outward
            out_dir = Vector((dir_vec.x, dir_vec.y, 0.12)).normalized()
            add_curved_card(
                bm, uv_layer, col_layer, pos, out_dir, Vector((0, 0, 1)),
                cs * 0.72, cs * 1.48, cs * 0.14, col, vert_cluster_map, cc
            )
            # Crossed perpendicular ribbon so zero edge-on gaps when orbiting
            side_dir = out_dir.cross(Vector((0, 0, 1))).normalized()
            add_curved_card(
                bm, uv_layer, col_layer, pos, side_dir, Vector((0, 0, 1)),
                cs * 0.68, cs * 1.45, cs * 0.12, col, vert_cluster_map, cc
            )
        else:
            # Two orthogonal tilted cupped cards per sprig cluster center -> puffy volumetric look from 360 deg
            n1 = (dir_vec + Vector((rng.uniform(-0.35, 0.35), rng.uniform(-0.35, 0.35), 0.25))).normalized()
            add_curved_card(
                bm, uv_layer, col_layer, pos, n1, Vector((0, 0, 1)),
                cs, cs, cs * 0.16, col, vert_cluster_map, cc
            )
            tangent_up = Vector((-n1.y, n1.x, 0.4)).normalized()
            n2 = n1.cross(tangent_up).normalized()
            add_curved_card(
                bm, uv_layer, col_layer, pos, n2, tangent_up,
                cs * 0.92, cs * 0.92, cs * 0.15, col, vert_cluster_map, cc
            )


# ============================================================================
# Material Builder (Principled BSDF + Packed Textures + Vertex Color AO Blend)
# ============================================================================

def make_bark_material(name, img_albedo, img_normal):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.88
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.14

    tex_col = nt.nodes.new("ShaderNodeTexImage")
    tex_col.image = img_albedo

    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Color"

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 0.85

    tex_norm = nt.nodes.new("ShaderNodeTexImage")
    tex_norm.image = img_normal

    norm_map = nt.nodes.new("ShaderNodeNormalMap")
    norm_map.inputs["Strength"].default_value = 0.75

    nt.links.new(tex_col.outputs["Color"], mix.inputs[6])
    nt.links.new(vcol.outputs["Color"], mix.inputs[7])
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    nt.links.new(tex_norm.outputs["Color"], norm_map.inputs["Color"])
    nt.links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_foliage_material(name, img_sprite):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    if hasattr(mat, "alpha_threshold"):
        mat.alpha_threshold = 0.42
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.76
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.08
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.35

    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img_sprite

    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Color"

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0

    nt.links.new(tex.outputs["Color"], mix.inputs[6])
    nt.links.new(vcol.outputs["Color"], mix.inputs[7])
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_emissive_material(name, hex_color, strength=2.6):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    rgba = hex_to_linear_rgba(hex_color, 1.0)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Emission Color"].default_value = rgba
    bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def build_mesh_obj(name, bm, mat, vert_cluster_map=None):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    if vert_cluster_map:
        normals = [Vector((0, 0, 1))] * len(mesh.vertices)
        for v_idx_pair in vert_cluster_map:
            v_idx, cc = v_idx_pair
            if 0 <= v_idx < len(mesh.vertices):
                co = mesh.vertices[v_idx].co
                d = (co - cc) + Vector((0, 0, 0.25))
                normals[v_idx] = d.normalized() if d.length > 1e-4 else Vector((0, 0, 1))
        mesh.normals_split_custom_set_from_vertices(normals)

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def finalize_bmesh_and_get_indices(bm):
    bm.verts.ensure_lookup_table()
    return {v: v.index for v in bm.verts}


# ============================================================================
# 6 Distinct Hero Species Sculptors (Sakura, Oak, Pine, Willow, Ginkgo, Bamboo)
# ============================================================================

def build_sakura(rng):
    bark_alb, bark_norm = make_bark_images("sakura", "#2E2020", "#573C3A", "#3D4B37", seed=11)
    fol_img = make_foliage_sprite("sakura")
    mat_bark = make_bark_material("Bark_sakura", bark_alb, bark_norm)
    mat_fol = make_foliage_material("Foliage_sakura", fol_img)

    bm_w = bmesh.new()
    uv_w = bm_w.loops.layers.uv.new("UVMap")
    col_w = bm_w.loops.layers.color.new("Color")

    # Sweeping main trunk + secondary sister bough
    add_tapered_tube(bm_w, uv_w, col_w, [(0, 0, -0.05), (0.04, -0.02, 0.55), (-0.12, 0.08, 1.25), (-0.04, 0.14, 1.95)], 0.24, 0.11, 10, 6)
    # Spreading buttress roots
    for r in range(5):
        ang = (r / 5.0) * math.tau + 0.3
        add_tapered_tube(
            bm_w, uv_w, col_w,
            [(math.cos(ang) * 0.08, math.sin(ang) * 0.08, 0.38),
             (math.cos(ang) * 0.28, math.sin(ang) * 0.28, 0.09),
             (math.cos(ang) * 0.58, math.sin(ang) * 0.58, -0.05)],
            0.095, 0.025, 7, 4
        )
    # 5 Sweeping cherry boughs reaching sub-crowns
    boughs = [
        ([(-0.06, 0.06, 1.1), (-0.42, 0.25, 1.55), (-0.88, 0.35, 1.95)], (0.095, 0.032), (-0.95, 0.38, 2.15), (0.85, 0.8, 0.65), 26),
        ([(-0.02, 0.05, 1.2), (0.38, -0.22, 1.68), (0.85, -0.35, 2.08)], (0.095, 0.032), (0.92, -0.38, 2.26), (0.88, 0.85, 0.66), 28),
        ([(0.02, 0.04, 1.35), (0.18, 0.45, 1.85), (0.28, 0.82, 2.15)], (0.08, 0.028), (0.32, 0.86, 2.28), (0.78, 0.78, 0.62), 24),
        ([(-0.08, 0.04, 1.45), (-0.25, -0.45, 1.92), (-0.42, -0.8, 2.24)], (0.08, 0.028), (-0.46, -0.84, 2.38), (0.78, 0.78, 0.62), 24),
        ([(-0.04, 0.14, 1.78), (0.04, 0.08, 2.35), (0.08, 0.02, 2.75)], (0.085, 0.025), (0.04, 0.02, 2.95), (1.05, 1.02, 0.82), 34),
    ]

    bm_f = bmesh.new()
    uv_f = bm_f.loops.layers.uv.new("UVMap")
    col_f = bm_f.loops.layers.color.new("Color")
    v_pairs = []

    c_dark = hex_to_linear_rgba("#C25A82", 1.0)
    c_mid = hex_to_linear_rgba("#F59BB9", 1.0)
    c_lit = hex_to_linear_rgba("#FFF2F7", 1.0)

    for b_pts, (r0, r1), cc, radii, n_cards in boughs:
        add_tapered_tube(bm_w, uv_w, col_w, b_pts, r0, r1, 7, 5)
        sub_bm_tmp = []
        populate_foliage_cluster(bm_f, uv_f, col_f, cc, radii, n_cards, 0.72, c_dark, c_mid, c_lit, rng, sub_bm_tmp)
        for v, ccenter in sub_bm_tmp:
            v_pairs.append((v, ccenter))

    # Extra wispy overhang blossoms around outer arms
    extra_clusters = [((-0.55, -0.25, 2.55), (0.68, 0.65, 0.55), 18), ((0.52, 0.35, 2.62), (0.68, 0.65, 0.55), 18)]
    for cc, radii, n_cards in extra_clusters:
        populate_foliage_cluster(bm_f, uv_f, col_f, cc, radii, n_cards, 0.68, c_dark, c_mid, c_lit, rng, v_pairs)

    bm_f.verts.ensure_lookup_table()
    indexed_pairs = [(v.index, cc) for v, cc in v_pairs]

    wood_obj = build_mesh_obj("Sakura_Wood", bm_w, mat_bark)
    fol_obj = build_mesh_obj("Sakura_Foliage", bm_f, mat_fol, indexed_pairs)
    return [wood_obj, fol_obj]


def build_oak(rng):
    bark_alb, bark_norm = make_bark_images("oak", "#332318", "#64442E", "#486135", seed=22)
    fol_img = make_foliage_sprite("oak")
    mat_bark = make_bark_material("Bark_oak", bark_alb, bark_norm)
    mat_fol = make_foliage_material("Foliage_oak", fol_img)
    mat_bell = make_emissive_material("Emissive_oak_bell", "#FFE08A", strength=2.4)

    bm_w = bmesh.new()
    uv_w = bm_w.loops.layers.uv.new("UVMap")
    col_w = bm_w.loops.layers.color.new("Color")

    # Gnarled wide Ancient Oak trunk
    add_tapered_tube(bm_w, uv_w, col_w, [(0, 0, -0.05), (0.06, -0.03, 0.52), (-0.05, 0.04, 1.18), (0.02, 0.0, 1.85)], 0.34, 0.16, 12, 6, twist=1.1, ridge=0.08)
    for r in range(6):
        ang = (r / 6.0) * math.tau + 0.2
        add_tapered_tube(
            bm_w, uv_w, col_w,
            [(math.cos(ang) * 0.14, math.sin(ang) * 0.14, 0.45),
             (math.cos(ang) * 0.42, math.sin(ang) * 0.42, 0.12),
             (math.cos(ang) * 0.78, math.sin(ang) * 0.78, -0.06)],
            0.13, 0.03, 8, 5, ridge=0.06
        )

    boughs = [
        ([(-0.04, 0.02, 1.15), (-0.48, 0.18, 1.55), (-0.98, 0.28, 1.92)], (0.12, 0.04), (-1.05, 0.3, 2.18), (0.88, 0.85, 0.7), 28),
        ([(0.02, 0.0, 1.22), (0.48, -0.18, 1.62), (0.98, -0.3, 1.98)], (0.12, 0.04), (1.02, -0.32, 2.22), (0.88, 0.85, 0.7), 28),
        ([(0.0, 0.04, 1.3), (0.15, 0.52, 1.78), (0.24, 0.92, 2.1)], (0.1, 0.035), (0.28, 0.95, 2.3), (0.84, 0.82, 0.68), 26),
        ([(-0.02, 0.02, 1.35), (-0.22, -0.5, 1.8), (-0.36, -0.88, 2.15)], (0.1, 0.035), (-0.38, -0.92, 2.35), (0.84, 0.82, 0.68), 26),
        ([(0.02, 0.0, 1.72), (0.04, 0.05, 2.32), (0.0, 0.02, 2.75)], (0.11, 0.035), (0.0, 0.02, 2.98), (1.12, 1.08, 0.86), 36),
    ]

    bm_f = bmesh.new()
    uv_f = bm_f.loops.layers.uv.new("UVMap")
    col_f = bm_f.loops.layers.color.new("Color")
    v_pairs = []

    c_dark = hex_to_linear_rgba("#385930", 1.0)
    c_mid = hex_to_linear_rgba("#5C904B", 1.0)
    c_lit = hex_to_linear_rgba("#A2D46A", 1.0)

    for b_pts, (r0, r1), cc, radii, n_cards in boughs:
        add_tapered_tube(bm_w, uv_w, col_w, b_pts, r0, r1, 8, 5)
        populate_foliage_cluster(bm_f, uv_f, col_f, cc, radii, n_cards, 0.74, c_dark, c_mid, c_lit, rng, v_pairs)

    populate_foliage_cluster(bm_f, uv_f, col_f, (-0.52, -0.35, 2.65), (0.74, 0.7, 0.6), 20, 0.7, c_dark, c_mid, c_lit, rng, v_pairs)
    populate_foliage_cluster(bm_f, uv_f, col_f, (0.5, 0.42, 2.68), (0.74, 0.7, 0.6), 20, 0.7, c_dark, c_mid, c_lit, rng, v_pairs)

    # Hanging lantern cords + glowing lotus/bell lanterns beneath boughs
    bm_bells = bmesh.new()
    bell_anchors = [(-0.82, 0.25, 1.82), (0.84, -0.25, 1.86), (0.2, 0.78, 1.98), (-0.3, -0.74, 2.02)]
    for bx, by, bz in bell_anchors:
        add_tapered_tube(bm_w, uv_w, col_w, [(bx, by, bz), (bx, by, bz - 0.34)], 0.008, 0.006, 4, 2)
        bmesh.ops.create_cone(
            bm_bells, cap_ends=True, segments=6,
            radius1=0.075, radius2=0.025, depth=0.13,
            matrix=Matrix.Translation((bx, by, bz - 0.40))
        )

    bm_f.verts.ensure_lookup_table()
    indexed_pairs = [(v.index, cc) for v, cc in v_pairs]
    return [
        build_mesh_obj("Oak_Wood", bm_w, mat_bark),
        build_mesh_obj("Oak_Foliage", bm_f, mat_fol, indexed_pairs),
        build_mesh_obj("Oak_Bells", bm_bells, mat_bell),
    ]


def build_pine(rng):
    bark_alb, bark_norm = make_bark_images("pine", "#3B261C", "#6E4834", "#445435", seed=33)
    fol_img = make_foliage_sprite("pine")
    mat_bark = make_bark_material("Bark_pine", bark_alb, bark_norm)
    mat_fol = make_foliage_material("Foliage_pine", fol_img)

    bm_w = bmesh.new()
    uv_w = bm_w.loops.layers.uv.new("UVMap")
    col_w = bm_w.loops.layers.color.new("Color")

    add_tapered_tube(bm_w, uv_w, col_w, [(0, 0, -0.05), (0.02, -0.01, 1.1), (-0.02, 0.02, 2.4), (0.0, 0.0, 3.45)], 0.22, 0.03, 9, 6)
    for r in range(5):
        ang = (r / 5.0) * math.tau
        add_tapered_tube(
            bm_w, uv_w, col_w,
            [(0, 0, 0.32), (math.cos(ang) * 0.26, math.sin(ang) * 0.26, 0.08), (math.cos(ang) * 0.52, math.sin(ang) * 0.52, -0.05)],
            0.09, 0.022, 6, 4
        )

    bm_f = bmesh.new()
    uv_f = bm_f.loops.layers.uv.new("UVMap")
    col_f = bm_f.loops.layers.color.new("Color")
    v_pairs = []

    c_dark = hex_to_linear_rgba("#284F37", 1.0)
    c_mid = hex_to_linear_rgba("#468255", 1.0)
    c_lit = hex_to_linear_rgba("#7DC278", 1.0)

    # 5 Whorls of horizontal drooping evergreen boughs
    tiers = [
        (0.95, 1.18, 7, 14),
        (1.48, 0.96, 6, 13),
        (2.02, 0.74, 6, 12),
        (2.55, 0.52, 5, 10),
        (3.05, 0.32, 4, 9),
    ]
    for tz, spread, n_boughs, cards_per in tiers:
        for b in range(n_boughs):
            ang = (b / n_boughs) * math.tau + tz * 0.9 + rng.uniform(-0.15, 0.15)
            bx = math.cos(ang) * spread
            by = math.sin(ang) * spread
            add_tapered_tube(
                bm_w, uv_w, col_w,
                [(0, 0, tz + 0.08), (bx * 0.55, by * 0.55, tz - 0.06), (bx, by, tz - 0.18)],
                0.055 * (spread + 0.3), 0.015, 5, 3
            )
            populate_foliage_cluster(
                bm_f, uv_f, col_f, (bx * 0.82, by * 0.82, tz - 0.08),
                (spread * 0.56, spread * 0.56, 0.36), cards_per, 0.62,
                c_dark, c_mid, c_lit, rng, v_pairs
            )

    # Crown spire needle tuft
    populate_foliage_cluster(bm_f, uv_f, col_f, (0, 0, 3.45), (0.36, 0.36, 0.42), 16, 0.54, c_dark, c_mid, c_lit, rng, v_pairs)

    bm_f.verts.ensure_lookup_table()
    indexed_pairs = [(v.index, cc) for v, cc in v_pairs]
    return [
        build_mesh_obj("Pine_Wood", bm_w, mat_bark),
        build_mesh_obj("Pine_Foliage", bm_f, mat_fol, indexed_pairs),
    ]


def build_willow(rng):
    bark_alb, bark_norm = make_bark_images("willow", "#3C322A", "#6D5A4B", "#4F6B43", seed=44)
    fol_img = make_foliage_sprite("willow")
    mat_bark = make_bark_material("Bark_willow", bark_alb, bark_norm)
    mat_fol = make_foliage_material("Foliage_willow", fol_img)

    bm_w = bmesh.new()
    uv_w = bm_w.loops.layers.uv.new("UVMap")
    col_w = bm_w.loops.layers.color.new("Color")

    add_tapered_tube(bm_w, uv_w, col_w, [(0, 0, -0.05), (-0.08, 0.02, 0.65), (0.04, -0.05, 1.45), (0.12, 0.02, 2.2)], 0.27, 0.11, 10, 6)
    for r in range(5):
        ang = (r / 5.0) * math.tau + 0.1
        add_tapered_tube(
            bm_w, uv_w, col_w,
            [(0, 0, 0.4), (math.cos(ang) * 0.32, math.sin(ang) * 0.32, 0.1), (math.cos(ang) * 0.62, math.sin(ang) * 0.62, -0.05)],
            0.1, 0.025, 7, 4
        )

    arch_tips = []
    for a in range(6):
        ang = (a / 6.0) * math.tau + 0.3
        r_out = 1.15 if a % 2 == 0 else 0.95
        b_pts = [
            (0.05, 0.0, 1.55 + (a % 2) * 0.18),
            (math.cos(ang) * r_out * 0.55, math.sin(ang) * r_out * 0.55, 2.38),
            (math.cos(ang) * r_out, math.sin(ang) * r_out, 2.02),
        ]
        add_tapered_tube(bm_w, uv_w, col_w, b_pts, 0.085, 0.024, 6, 4)
        arch_tips.append(b_pts[2])
        arch_tips.append(b_pts[1])

    bm_f = bmesh.new()
    uv_f = bm_f.loops.layers.uv.new("UVMap")
    col_f = bm_f.loops.layers.color.new("Color")
    v_pairs = []

    c_dark = hex_to_linear_rgba("#4E7C44", 1.0)
    c_mid = hex_to_linear_rgba("#82B86A", 1.0)
    c_lit = hex_to_linear_rgba("#CBE8A2", 1.0)

    # Rounded leafy umbrella crown (using oak-style tilted cards) + cascading weeping curtain strands
    oak_crown_img = make_foliage_sprite("oak")
    mat_crown = make_foliage_material("Foliage_willow_cap", oak_crown_img)
    bm_cap = bmesh.new()
    uv_cap = bm_cap.loops.layers.uv.new("UVMap")
    col_cap = bm_cap.loops.layers.color.new("Color")
    cap_pairs = []
    populate_foliage_cluster(bm_cap, uv_cap, col_cap, (0.08, 0.0, 2.48), (1.02, 1.02, 0.48), 26, 0.72, c_dark, c_mid, c_lit, rng, cap_pairs, vertical_ribbons=False)
    bm_cap.verts.ensure_lookup_table()
    cap_indexed = [(v.index, cc) for v, cc in cap_pairs]

    for tip in arch_tips:
        cc = (tip[0], tip[1], tip[2] - 0.38)
        populate_foliage_cluster(bm_f, uv_f, col_f, cc, (0.58, 0.58, 0.72), 14, 0.74, c_dark, c_mid, c_lit, rng, v_pairs, vertical_ribbons=True)

    bm_f.verts.ensure_lookup_table()
    indexed_pairs = [(v.index, cc) for v, cc in v_pairs]
    return [
        build_mesh_obj("Willow_Wood", bm_w, mat_bark),
        build_mesh_obj("Willow_Cap", bm_cap, mat_crown, cap_indexed),
        build_mesh_obj("Willow_Foliage", bm_f, mat_fol, indexed_pairs),
    ]


def build_ginkgo(rng):
    bark_alb, bark_norm = make_bark_images("ginkgo", "#4F4032", "#8E755B", "#667042", seed=55)
    fol_img = make_foliage_sprite("ginkgo")
    mat_bark = make_bark_material("Bark_ginkgo", bark_alb, bark_norm)
    mat_fol = make_foliage_material("Foliage_ginkgo", fol_img)

    bm_w = bmesh.new()
    uv_w = bm_w.loops.layers.uv.new("UVMap")
    col_w = bm_w.loops.layers.color.new("Color")

    add_tapered_tube(bm_w, uv_w, col_w, [(0, 0, -0.05), (-0.03, 0.02, 0.72), (0.04, -0.02, 1.48), (0.0, 0.0, 2.2)], 0.21, 0.08, 9, 6)
    for r in range(4):
        ang = (r / 4.0) * math.tau + 0.4
        add_tapered_tube(
            bm_w, uv_w, col_w,
            [(0, 0, 0.35), (math.cos(ang) * 0.25, math.sin(ang) * 0.25, 0.08), (math.cos(ang) * 0.48, math.sin(ang) * 0.48, -0.05)],
            0.085, 0.02, 6, 4
        )

    boughs = [
        ([(0, 0, 1.35), (-0.38, 0.28, 1.88), (-0.7, 0.45, 2.35)], (-0.75, 0.48, 2.45), (0.72, 0.7, 0.56), 24),
        ([(0, 0, 1.42), (0.4, -0.25, 1.95), (0.72, -0.42, 2.42)], (0.75, -0.45, 2.52), (0.72, 0.7, 0.56), 24),
        ([(0, 0, 1.55), (0.18, 0.48, 2.15), (0.3, 0.82, 2.65)], (0.32, 0.85, 2.75), (0.7, 0.68, 0.56), 22),
        ([(0, 0, 1.6), (-0.2, -0.46, 2.18), (-0.34, -0.78, 2.68)], (-0.35, -0.8, 2.78), (0.7, 0.68, 0.56), 22),
        ([(0, 0, 2.05), (0.02, 0.02, 2.65), (0.0, 0.0, 3.05)], (0.0, 0.0, 3.2), (0.94, 0.92, 0.74), 32),
    ]

    bm_f = bmesh.new()
    uv_f = bm_f.loops.layers.uv.new("UVMap")
    col_f = bm_f.loops.layers.color.new("Color")
    v_pairs = []

    c_dark = hex_to_linear_rgba("#BD7616", 1.0)
    c_mid = hex_to_linear_rgba("#EDB22B", 1.0)
    c_lit = hex_to_linear_rgba("#FFEA75", 1.0)

    for b_pts, cc, radii, n_cards in boughs:
        add_tapered_tube(bm_w, uv_w, col_w, b_pts, 0.075, 0.022, 6, 4)
        populate_foliage_cluster(bm_f, uv_f, col_f, cc, radii, n_cards, 0.68, c_dark, c_mid, c_lit, rng, v_pairs)

    bm_f.verts.ensure_lookup_table()
    indexed_pairs = [(v.index, cc) for v, cc in v_pairs]
    return [
        build_mesh_obj("Ginkgo_Wood", bm_w, mat_bark),
        build_mesh_obj("Ginkgo_Foliage", bm_f, mat_fol, indexed_pairs),
    ]


def build_bamboo(rng):
    bark_alb, bark_norm = make_bark_images("bamboo", "#3E6B3C", "#689F5C", "#8CC474", seed=66)
    fol_img = make_foliage_sprite("bamboo")
    mat_bark = make_bark_material("Bark_bamboo", bark_alb, bark_norm)
    mat_fol = make_foliage_material("Foliage_bamboo", fol_img)

    bm_w = bmesh.new()
    uv_w = bm_w.loops.layers.uv.new("UVMap")
    col_w = bm_w.loops.layers.color.new("Color")

    bm_f = bmesh.new()
    uv_f = bm_f.loops.layers.uv.new("UVMap")
    col_f = bm_f.loops.layers.color.new("Color")
    v_pairs = []

    c_dark = hex_to_linear_rgba("#3D7039", 1.0)
    c_mid = hex_to_linear_rgba("#6EB05A", 1.0)
    c_lit = hex_to_linear_rgba("#B4E288", 1.0)

    stalk_specs = [
        (0.0, 0.0, 3.25, 0.065),
        (-0.34, 0.18, 2.95, 0.056),
        (0.32, -0.22, 3.05, 0.058),
        (-0.26, -0.32, 2.65, 0.052),
        (0.35, 0.28, 2.85, 0.055),
        (0.05, 0.42, 2.55, 0.048),
        (-0.46, -0.05, 2.4, 0.046),
        (0.14, -0.45, 2.75, 0.05),
    ]

    for idx, (bx, by, h, r) in enumerate(stalk_specs):
        lean_x = math.cos(idx * 1.7) * 0.22
        lean_y = math.sin(idx * 1.7) * 0.22
        pts = [
            (bx, by, -0.04),
            (bx + lean_x * 0.25, by + lean_y * 0.25, h * 0.35),
            (bx + lean_x * 0.68, by + lean_y * 0.68, h * 0.72),
            (bx + lean_x, by + lean_y, h),
        ]
        add_tapered_tube(bm_w, uv_w, col_w, pts, r, r * 0.62, 7, 5, twist=0.0, ridge=0.0, ao_bottom=0.65)

        # Raised bamboo nodal collars along upper 2/3
        for seg in range(1, 5):
            st = seg / 5.0
            nx = bx + lean_x * (st * st)
            ny = by + lean_y * (st * st)
            nz = h * st
            bmesh.ops.create_cone(
                bm_w, cap_ends=False, segments=8,
                radius1=r * 1.18, radius2=r * 1.18, depth=0.032,
                matrix=Matrix.Translation((nx, ny, nz))
            )

        # Airy lance-leaf foliage clusters in upper canopy
        for tier_frac, c_num in ((0.72, 10), (0.98, 14)):
            tx = bx + lean_x * tier_frac
            ty = by + lean_y * tier_frac
            tz = h * tier_frac
            populate_foliage_cluster(
                bm_f, uv_f, col_f, (tx, ty, tz), (0.48, 0.48, 0.34), c_num, 0.62,
                c_dark, c_mid, c_lit, rng, v_pairs
            )

    bm_f.verts.ensure_lookup_table()
    indexed_pairs = [(v.index, cc) for v, cc in v_pairs]
    return [
        build_mesh_obj("Bamboo_Wood", bm_w, mat_bark),
        build_mesh_obj("Bamboo_Foliage", bm_f, mat_fol, indexed_pairs),
    ]


SPECIES_BUILDERS = [
    ("sakura", build_sakura),
    ("oak", build_oak),
    ("pine", build_pine),
    ("willow", build_willow),
    ("ginkgo", build_ginkgo),
    ("bamboo", build_bamboo),
]


def export_all_models():
    rng = random.Random(2026)
    exported_paths = []
    for idx, (sp_id, builder) in enumerate(SPECIES_BUILDERS):
        clear_scene()
        objs = builder(random.Random(1000 + idx * 77))
        for o in bpy.data.objects:
            o.select_set(o in objs)
        out_path = os.path.join(OUT_MODELS_DIR, f"tree_{sp_id}.glb")
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format="GLB",
            use_selection=True,
            export_normals=True,
            export_texcoords=True,
            export_vertex_color="ACTIVE",
            export_materials="EXPORT",
            export_draco_mesh_compression_enable=False,
            export_draco_mesh_compression_level=6,
        )
        size_kb = os.path.getsize(out_path) / 1024.0
        print(f"EXPORTED {out_path} ({size_kb:.1f} KB)")
        exported_paths.append(out_path)
    return exported_paths


def render_qa_showcase(glb_paths):
    clear_scene()
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 680
    scene.render.filepath = QA_RENDER_PATH

    # Warm sunlight world background
    world = bpy.data.worlds.new("QA_World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.48, 0.62, 0.78, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    sun = bpy.data.lights.new("Sun", type="SUN")
    sun.energy = 3.2
    sun_obj = bpy.data.objects.new("Sun", sun)
    scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = Euler((0.72, 0.25, -0.55), "XYZ")

    # Studio ground plane
    bpy.ops.mesh.primitive_plane_add(size=36, location=(0, 0, -0.02))
    ground = bpy.context.active_object
    gmat = bpy.data.materials.new("QA_Ground")
    gmat.use_nodes = True
    gmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = hex_to_linear_rgba("#5F8450", 1.0)
    ground.data.materials.append(gmat)

    # Import all 6 GLBs side-by-side
    spacing = 3.4
    start_x = -spacing * 2.5
    for idx, p in enumerate(glb_paths):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=p)
        imported = [o for o in bpy.data.objects if o not in before]
        tx = start_x + idx * spacing
        for o in imported:
            if o.parent is None:
                o.location.x += tx

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 30
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = Vector((0.0, -21.5, 3.6))
    direction = Vector((0.0, 0.0, 1.7)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    bpy.ops.render.render(write_still=True)
    print(f"RENDERED QA PREVIEW: {QA_RENDER_PATH}")


if __name__ == "__main__":
    paths = export_all_models()
    render_qa_showcase(paths)
