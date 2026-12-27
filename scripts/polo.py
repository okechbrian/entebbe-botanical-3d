"""Build the authentic 2006 five-door VW Polo (9N3) 1.6 BTS Automatic from real OEM reference photos & blueprints.
Blueprint dimensions: Length 3916 mm, Width 1650 mm (excl. mirrors), Height 1467 mm, Wheelbase 2466 mm, Track 1434 mm.
Run with `py -3.13 scripts/polo.py` (pure-Python glTF 2.0 .glb export with crease-angle normal welding)
or `blender -b -P scripts/polo.py`.
Input axes match Three.js (X right, Y up, -Z forward, +Z rear).
"""
from math import copysign, sin, cos, pi, sqrt, exp
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rally_mesh as mesh
from rally_mesh import grid, tube, oval, seq, HAS_BPY

mesh.batches.clear()
mesh.prefix = 'Body'

root = Path(__file__).resolve().parents[1]
if HAS_BPY:
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)

palette = {
    'Onyx': 'c2c9d1', 'Glass': '26384c', 'Rubber': '101318', 'Chrome': 'dde3e8',
    'Trim': '1f2329', 'Rear': '7d0414', 'Stop': 'dc121c', 'BrakeBar': 'ee1c22',
    'Lens': 'd6e2ea', 'BeamL': 'fff9de', 'BeamR': 'fff9de',
    'SignalL': 'd4721c', 'SignalR': 'd4721c', 'Cloth': '454954', 'Leather': '232731',
    'Tyre': '1d1e21', 'Alloy': 'c8cfd7', 'Rotor': '7a7d82', 'Tread': '141518',
}


# 2006 VW Polo 9N3 5-door profile curves calibrated to real photos (polo_9n3_0..3.jpg)
def belt(z):
    # Rising wedge beltline from front fender (-1.78) to high C-pillar shoulder (+1.55)
    base = 0.892 + 0.044 * z
    front_drop = -0.145 * max(0.0, -z - 0.88) ** 1.25
    rear_tuck = -0.032 * max(0.0, z - 1.44)
    return base + front_drop + rear_tuck


def half_width(z):
    # 1650 mm max body width (0.825 m half-width) with gentle plan-view taper at nose & tail
    taper = 0.056 * (abs(z) / 1.82) ** 5.2
    arch_swell = 0.016 * (exp(-((z + 1.227) / 0.36) ** 2) + exp(-((z - 1.227) / 0.36) ** 2))
    return 0.822 - taper + arch_swell


def sill_floor(z):
    for ax in (-1.227, 1.227):
        dz = abs(z - ax)
        if dz <= 0.346:
            return 0.298 + sqrt(max(0.0, 0.346 ** 2 - dz ** 2))
    return 0.172 + 0.014 * max(0.0, abs(z) - 1.45)


def flank(s, z, t):
    h0 = sill_floor(z)
    h1 = belt(z)
    y = h0 + (h1 - h0) * t
    w = half_width(z)
    # Rolled lower sill tuck, sculpted mid-door fullness, crisp Tornado shoulder crease, and inward belt tumble
    lower_tuck = 0.056 * (1.0 - t) ** 5.5
    upper_tuck = 0.044 * t ** 5.0
    belly = 0.014 * sin(t * pi)
    # Rolled wheel-arch flare rings around front (-1.227) & rear (+1.227) hubs
    flare = 0.0
    for ax in (-1.227, 1.227):
        r = sqrt((z - ax) ** 2 + (y - 0.298) ** 2)
        flare += 0.022 * exp(-((r - 0.362) / 0.044) ** 2)
    # Crisp 9N3 shoulder character line running through door-handle level
    crease_y = 0.768 + 0.038 * z
    shoulder = 0.010 * exp(-((y - crease_y) / 0.042) ** 2)
    rocker = 0.013 * exp(-((y - 0.34) / 0.075) ** 2) * exp(-(z / 0.92) ** 6)
    x = w - lower_tuck - upper_tuck + belly + flare + (shoulder - rocker) * sin(pi * t)
    return (s * x, y, z)


levels = [0.0, 0.03, 0.07, 0.14, 0.25, 0.38, 0.52, 0.65, 0.76, 0.84, 0.90, 0.95, 0.98, 1.0]
zs_set = set(-1.76 + 3.52 * i / 64 for i in range(65))
for ax in (-1.227, 1.227):
    zs_set.update(ax + 0.346 * cos(t * pi) for t in seq(36))
    zs_set.update([ax - 0.348, ax + 0.348])
zs = sorted(zs_set)

for s in (-1, 1):
    grid('Onyx', zs, levels, lambda z, t: flank(s, z, t), s > 0)

    # Closed dark wheelhouse inner liners + rolled arch lip (no hollow daylight behind wheels!)
    for ax in (-1.227, 1.227):
        arch = [flank(s, ax + 0.346 * cos(t * pi), 0.0) for t in seq(36)]
        tube('Onyx', arch, 0.012, 10)
        # Deep outer-to-inner wheel arch tub + inner splash wall at x = 0.46 * s
        grid('Rubber', range(len(arch)), [0.0, 0.5, 1.0],
             lambda i, k: (arch[i][0] * (1.0 - 0.44 * k), arch[i][1] - 0.015 * k, arch[i][2]), s < 0)
        grid('Rubber', seq(18), [0.0, 1.0],
             lambda u, v: (
                 s * 0.455,
                 0.298 + (0.04 + 0.31 * v) * sin(u * pi),
                 ax + (0.04 + 0.31 * v) * cos(u * pi),
             ), s > 0)

    # Five-door shutlines (front fender/door -0.84, B-pillar +0.14, rear door +0.99)
    for z_door in (-0.84, 0.14, 0.99):
        tube('Rubber', [
            (x + s * 0.0018, y, Z)
            for x, y, Z in (
                flank(s, z_door - (0.21 * (1.0 - t) ** 2.2 if z_door > 0.8 else 0.024 * sin(t * pi)), t)
                for t in levels
            )
        ], 0.0032, 6)

    # Real 2006 9N3 black protective side door rub-strip (polo_9n3_1.jpg)
    strip_zs = [-0.80 + 1.68 * q for q in seq(20)]
    def side_strip(z, v):
        ang = (v - 0.5) * pi
        bx, by, _ = flank(s, z, 0.36)
        return (bx + s * 0.011 * cos(ang), by + 0.017 * sin(ang), z)
    grid('Trim', strip_zs, seq(6), side_strip, s > 0)

    # Body-colored pull door handles with recessed dark finger cups (front & rear doors)
    for z_h in (-0.03, 0.83):
        hx, hy, _ = flank(s, z_h, 0.78)
        oval('Trim', (hx + s * 0.002, hy, z_h), (0.008, 0.028, 0.076), power=0.45)
        oval('Onyx', (hx + s * 0.016, hy + 0.004, z_h), (0.014, 0.014, 0.082), power=0.42)

# Right-rear circular fuel-filler flap shutline (polo_9n3_1.jpg & polo_9n3_3.jpg)
fx, fy, _ = flank(1, 1.25, 0.74)
tube('Rubber', [
    (fx + 0.002, fy + 0.068 * sin(t * 2 * pi), 1.25 + 0.068 * cos(t * 2 * pi))
    for t in seq(24)
], 0.0024, 6)

# Underbody chassis floor pan (prevents seeing up through bottom of car)
oval('Rubber', (0.0, 0.205, 0.0), (0.71, 0.055, 1.82), power=0.22)


# Sculpted 9N3 Front Nose (-Z) & Stepped Rear Bumper / Tailgate (+Z)
us = [sin(pi * (u - 0.5)) for u in seq(48)]


def nose_surface(u, t):
    # Joins seamlessly with flank(|u|, -1.76, t) at |u| = 1!
    x1, y1, z1 = flank(1, -1.76, t)
    plan_curve = max(0.0, 1.0 - abs(u) ** 3.4) ** 0.48
    profile = 0.225 - 0.048 * (1.0 - t) ** 4.5 - 0.026 * t ** 5.0 + 0.018 * exp(-((t - 0.44) / 0.14) ** 2)
    v_prow = 0.018 * exp(-(u / 0.42) ** 2) * sin(t * pi)
    # Real 3D stamped headlamp + circular teardrop recess pocket in the upper outer nose (|u| in 0.47..0.90, t > 0.60)
    au = abs(u)
    in_u = 1.0 / (1.0 + exp(-(au - 0.48) / 0.025)) * (1.0 / (1.0 + exp((au - 0.90) / 0.028)))
    in_t = 1.0 / (1.0 + exp(-(t - 0.65) / 0.032))
    teardrop_lobe = exp(-(((au - 0.75) / 0.11) ** 2 + ((t - 0.62) / 0.10) ** 2))
    lamp_pocket = 0.072 * max(in_u * in_t, 0.85 * teardrop_lobe)
    y_crown = 0.028 * t ** 3 * (1.0 - u * u)
    return (u * x1, y1 + y_crown, z1 - max(0.015, (profile + v_prow) * plan_curve - lamp_pocket))


def rear_end_surface(u, t):
    # Joins seamlessly with flank(|u|, +1.76, t) at |u| = 1!
    # Real 9N3 rear has a distinct stepped bumper shelf at t ≈ 0.52 (y ≈ 0.56 m) below the smooth tailgate!
    x1, y1, z1 = flank(1, 1.76, t)
    plan_curve = max(0.0, 1.0 - abs(u) ** 3.8) ** 0.44
    bumper_step = 0.052 / (1.0 + exp((t - 0.53) / 0.035))
    lower_tuck = -0.058 * (1.0 - t) ** 4.2
    tailgate_arch = 0.148 + bumper_step + lower_tuck
    y_crown = 0.022 * t ** 2 * (1.0 - u * u)
    return (u * x1, y1 + y_crown, z1 + tailgate_arch * plan_curve)


grid('Onyx', us, levels, nose_surface, True)
grid('Onyx', us, levels, rear_end_surface, False)


# Sculpted 9N3 V-Crease Bonnet (s = -1) & Rear Tailgate Upper Shoulder Deck (s = +1)
def bonnet_surface(u, v):
    # v = 0 welds 1:1 to nose_surface(u, 1.0) with ZERO height step; v = 1 joins windshield cowl base (z = -0.96)
    nx, ny, nz = nose_surface(u, 1.0)
    Z = -1.76 * (1.0 - v) + (-0.96) * v
    X, Y, _ = flank(1, Z, 1.0)
    arch_v = sin(v * pi)
    crown = (1.0 - u * u) * (0.042 * arch_v + 0.026 * v)
    # Signature 2006 9N3 twin V-creases sweeping from A-pillars (-0.96, |u|=0.81) to upper grille corners (|u|=0.46)
    v_line = 0.46 + 0.35 * v
    v_ridge = 0.020 * exp(-((abs(u) - v_line) / 0.072) ** 2) * (arch_v ** 0.65)
    center_dome = 0.009 * max(0.0, 1.0 - (abs(u) / max(0.08, v_line)) ** 2) * arch_v
    x = nx * (1.0 - v) + (u * X) * v
    y = ny * (1.0 - v) + Y * v + crown + v_ridge + center_dome
    z = nz * (1.0 - v) + (Z - 0.038 * (1.0 - u * u)) * v
    return (x, y, z)


grid('Onyx', us, seq(22), bonnet_surface, True)
for s in (-1, 1):
    # Crisp bonnet side shutlines along the 9N3 V-seam
    tube('Rubber', [bonnet_surface(s * (0.47 + 0.34 * t), t) for t in seq(20)], 0.0028, 6)

# Black windshield cowl plenum & twin parked front aero wipers (polo_9n3_1.jpg)
grid('Rubber', us, [0.0, 1.0],
     lambda u, v: (
         bonnet_surface(u, 1.0)[0] * (0.98 - 0.03 * v),
         bonnet_surface(u, 1.0)[1] - 0.006 * v,
         bonnet_surface(u, 1.0)[2] + 0.055 * v,
     ), True)
for pivot_x, tip_x in [(-0.44, 0.14), (0.08, 0.62)]:
    tube('Trim', [
        (pivot_x + (tip_x - pivot_x) * t, 0.905 + 0.016 * sin(t * pi), -0.955 - 0.025 * sin(t * pi))
        for t in seq(10)
    ], 0.0055, 6)


# Tapered 5-Door Greenhouse (3 Side Windows per Side!), Arched Roof & Tailgate Glass
def roof_rail_y(z):
    # Peaks at 1.448 m (1.467 m at roof centerline crown) over B-pillar, gently curving fore & aft
    return 1.422 - 0.056 * ((z - 0.16) / 1.18) ** 2


def cabin_side(s, z, t):
    bx, by, _ = flank(1, max(-1.76, min(1.76, z)), 1.0)
    ry = roof_rail_y(z)
    rx = 0.625 - 0.026 * ((z - 0.18) / 1.25) ** 2
    y = by * (1.0 - t) + ry * t
    # Authentic curved side-glass tumblehome
    x = bx * (1.0 - t) + rx * t + 0.024 * sin(pi * t)
    return (s * x, y, z)


def glass_ends(t):
    # Authentic compact supermini 5-door hatchback greenhouse (polo_9n3_1.jpg):
    # Front windshield slopes from z = -0.96 up to z = -0.28; Rear C-pillar rakes from z = +1.64 beltline to z = +1.14 roof spoiler!
    z_front = -0.96 + 0.68 * t - 0.024 * sin(pi * t)
    z_rear = 1.64 - 0.50 * t + 0.024 * sin(pi * t)
    return z_front, z_rear


def end_pane(s, u, t):
    z_base = glass_ends(t)[s > 0]
    if s > 0:
        rx, ry, rz = rear_end_surface(u, 1.0)
        tx, ty, tz = cabin_side(1, z_base, t)
        # Smooth blend from rear tailgate beltline up into raked rear glass + roof spoiler header
        x = rx * (1.0 - t) + (tx * u) * t
        # Signature 9N3 rear-window lower center smile dip around rear wiper pivot (polo_9n3_0.jpg)
        wiper_dip = -0.026 * exp(-(u / 0.36) ** 2) * max(0.0, 1.0 - abs(t - 0.12) / 0.12)
        y = ry * (1.0 - t) + ty * t + (0.036 + 0.012 * t) * (1.0 - u * u) + wiper_dip
        z = rz * (1.0 - t) + (tz + (1.0 - u * u) * (0.048 + 0.042 * sin(t * pi))) * t
        return (x, y, z)
    else:
        bx, by, bz = bonnet_surface(u, 1.0)
        tx, ty, tz = cabin_side(1, z_base, t)
        x = bx * (1.0 - t) + (tx * u) * t
        y = by * (1.0 - t) + ty * t + (0.034 + 0.014 * t) * (1.0 - u * u)
        z = bz * (1.0 - t) + (tz - (1.0 - u * u) * (0.045 + 0.055 * sin(t * pi))) * t
        return (x, y, z)


# Front Windshield & Rear Tailgate Window with Black Ceramic-Frit Surrounds
for s in (-1, 1):
    bands = (
        [(0.0, 0.055, 'Onyx'), (0.055, 0.095, 'Rubber'), (0.095, 0.90, 'Glass'), (0.90, 0.935, 'Rubber'), (0.935, 1.0, 'Onyx')]
        if s < 0 else
        [(0.0, 0.11, 'Onyx'), (0.11, 0.16, 'Rubber'), (0.16, 0.89, 'Glass'), (0.89, 0.93, 'Rubber'), (0.93, 1.0, 'Onyx')]
    )
    for a, b, mat in bands:
        ts = [a + (b - a) * i for i in seq(14 if mat == 'Glass' else 3)]
        for lo, hi, finish in [
            (-1.0, -0.92, 'Onyx'),
            (-0.92, -0.87, 'Rubber'),
            (-0.87, 0.87, mat),
            (0.87, 0.92, 'Rubber'),
            (0.92, 1.0, 'Onyx'),
        ]:
            u_seg = [lo + (hi - lo) * q for q in seq(26 if hi - lo > 1.0 else 2)]
            grid(finish, u_seg, ts, lambda u, t: end_pane(s, u, t), s < 0)

    # True 5-Door 3-Pane Side Greenhouse:
    # A-pillar -> Front Window -> Gloss-Black B-pillar -> Rear Window -> Divider -> 3rd Quarter Glass -> C-pillar!
    def side_splits(t):
        f, r = glass_ends(t)
        return [
            f,
            f + 0.088,                  # Painted A-pillar
            f + 0.112,                  # Front window rubber
            0.085 - 0.025 * t,          # Front door glass
            0.168 - 0.025 * t,          # Gloss-black B-pillar
            0.785 - 0.095 * t,          # Rear door glass
            0.835 - 0.095 * t,          # Gloss-black quarter divider bar
            1.085 - 0.155 * t,          # 3rd C-pillar quarter-light glass (polo_9n3_0.jpg & polo_9n3_1.jpg!)
            1.115 - 0.155 * t,          # Quarter glass rear rubber seal
            r,                          # Body-colored C-pillar
        ]

    col_mats = ['Onyx', 'Rubber', 'Glass', 'Trim', 'Glass', 'Trim', 'Glass', 'Rubber', 'Onyx']
    for idx_c, c_mat in enumerate(col_mats):
        for a, b, row_mat in [
            (0.0, 0.055, 'Onyx'),
            (0.055, 0.092, 'Rubber'),
            (0.092, 0.895, c_mat),
            (0.895, 0.93, 'Rubber'),
            (0.93, 1.0, 'Onyx'),
        ]:
            def side_pt(u, t, i_col=idx_c):
                sp = side_splits(t)
                z_val = sp[i_col] + (sp[i_col + 1] - sp[i_col]) * u
                return cabin_side(s, z_val, t)
            nu = 10 if c_mat == 'Glass' else 3
            nv = 10 if (b - a) > 0.5 else 2
            grid(row_mat, seq(nu), [a + (b - a) * q for q in seq(nv)], side_pt, s > 0)

    # Smooth A-pillar & C-pillar rain-gutter transitions
    tube('Onyx', [cabin_side(s, glass_ends(t)[0], t) for t in seq(16)], 0.017, 8)
    tube('Onyx', [cabin_side(s, glass_ends(t)[1], t) for t in seq(16)], 0.019, 8)

    # 2006 9N3 Aerodynamic Wing Mirrors with Lower-Outer LED Turn-Signal Strip (polo_9n3_2.jpg)
    sig_mat = 'SignalL' if s < 0 else 'SignalR'
    # Matte-black A-pillar mirror triangle base
    oval('Trim', (s * 0.725, 0.945, -0.745), (0.025, 0.048, 0.075), power=0.45)
    tube('Trim', [(s * 0.735, 0.945, -0.735), (s * 0.835, 0.975, -0.700)], 0.024, 8)
    # Body-colored sculpted mirror cap
    oval('Onyx', (s * 0.892, 0.996, -0.704), (0.104, 0.054, 0.068), power=0.52)
    oval('Trim', (s * 0.892, 0.954, -0.702), (0.096, 0.015, 0.060), power=0.45)
    # Flush clear/amber blinker strip wrapping the lower leading outer edge
    tube(sig_mat, [
        (s * 0.822, 0.966, -0.760),
        (s * 0.905, 0.968, -0.772),
        (s * 0.985, 0.970, -0.736),
        (s * 0.996, 0.972, -0.692),
    ], 0.007, 8)
    tube('Lens', [
        (s * 0.825, 0.966, -0.765),
        (s * 0.908, 0.968, -0.777),
        (s * 0.990, 0.970, -0.740),
        (s * 1.001, 0.972, -0.694),
    ], 0.005, 8)
    oval('Lens', (s * 0.896, 0.996, -0.648), (0.086, 0.042, 0.016), power=0.55)


# Crowned Roof Panel, Integrated Rear Roof Spoiler, High-Level 3rd Brake Light & Rear Wiper
def roof_surface(u, v):
    f, r = glass_ends(1.0)
    z_base = f + (r - f) * v
    rx, ry, _ = cabin_side(1, z_base, 1.0)
    crown = 0.045 * (1.0 - u * u) * (0.88 + 0.12 * sin(v * pi))
    z_bow = 0.036 * (2.0 * v - 1.0) * (1.0 - u * u)
    return (u * rx, ry + crown, z_base + z_bow)


grid('Onyx', us, seq(26), roof_surface, True)

# Roof bee-sting aerial (polo_9n3_0.jpg)
oval('Rubber', (0.0, 1.438, 0.94), (0.026, 0.018, 0.045))
tube('Rubber', [(0.0, 1.445, 0.945), (0.0, 1.625, 1.10)], 0.005, 6)

# Integrated 9N3 tailgate roof spoiler + red high-level brake bar (polo_9n3_0.jpg)
oval('Onyx', (0.0, 1.404, 1.195), (0.585, 0.026, 0.074), power=0.45)
oval('BrakeBar', (0.0, 1.401, 1.268), (0.195, 0.011, 0.008), power=0.40)

# 3D Rear Windshield Wiper resting right from center pivot (polo_9n3_0.jpg & polo_9n3_3.jpg)
oval('Rubber', (0.0, 0.992, 1.645), (0.024, 0.020, 0.022))
tube('Rubber', [
    (0.0 + 0.36 * t, 0.994 + 0.012 * t, 1.649 - 0.028 * t * t)
    for t in seq(10)
], 0.007, 6)


# Cabin Interior Silhouette Visible Through Tinted Glass (RHD steering wheel, seats, headrests)
oval('Leather', (0.0, 0.84, -0.72), (0.68, 0.10, 0.24), power=0.42)
oval('Leather', (0.0, 0.91, 1.44), (0.62, 0.06, 0.25), power=0.42)
oval('Leather', (0.0, 0.62, 0.42), (0.66, 0.19, 0.96), power=0.34)
for s in (-1, 1):
    for z_seat in (0.22, 1.10):
        oval('Leather', (s * 0.34, 0.82, z_seat), (0.24, 0.24, 0.09), power=0.56)
        oval('Cloth', (s * 0.34, 1.14, z_seat + 0.025), (0.135, 0.095, 0.072), power=0.58)
        for x_post in (0.285, 0.395):
            tube('Chrome', [(s * x_post, 1.00, z_seat), (s * x_post, 1.12, z_seat + 0.02)], 0.007, 6)
# RHD Steering wheel ring (right side x = +0.34)
tube('Leather', [
    (0.34 + 0.17 * cos(t * 2 * pi), 0.98 + 0.155 * sin(t * 2 * pi), -0.44 - 0.068 * sin(t * 2 * pi))
    for t in seq(32)
], 0.017, 8)


# ==============================================================================
# FRONT FASCIA DETAILS (polo_9n3_1.jpg & polo_9n3_2.jpg)
# ==============================================================================

# 1. Upper Trapezoidal 3-Slat Black Radiator Grille (projected cleanly outward in -Z ahead of nose_surface!)
def grille_pt(u, v):
    # u in [-1, 1], v in [0 (bottom), 1 (top)]
    w = 0.295 + 0.070 * v
    y = 0.545 + 0.175 * v
    _, _, nz = nose_surface(u * w / 0.78, 0.70 + 0.24 * v)
    return (u * w, y, nz - 0.010)


grid('Rubber', [q * 2.0 - 1.0 for q in seq(20)], seq(8), grille_pt, True)
# Sleek dark grille surround + bright lower chrome U-lip & 3 crisp horizontal slats
for s in (-1, 1):
    tube('Trim', [grille_pt(s, v) for v in seq(10)], 0.009, 8)
tube('Trim', [grille_pt(q * 2.0 - 1.0, 1.0) for q in seq(16)], 0.009, 8)
tube('Chrome', [grille_pt(q * 2.0 - 1.0, 0.0) for q in seq(16)], 0.008, 8)
for row_v in (0.25, 0.50, 0.75):
    for s in (-1, 1):
        tube('Chrome' if row_v == 0.50 else 'Trim',
             [(x_g, y_g, z_g - 0.007) for x_g, y_g, z_g in (grille_pt(s * (0.23 + 0.74 * q), row_v) for q in seq(10))],
             0.0065, 8)

# 2. Prominent Matte-Black Front Bumper Corner Protective Rub-Strips (outward normal flip = s > 0!)
for s in (-1, 1):
    f_strip = [s * (0.42 + 0.54 * q) for q in seq(18)]
    def front_rub(u, v):
        ang = (v - 0.5) * pi
        nx, ny, nz = nose_surface(u, 0.48)
        out = 0.017 * cos(ang)
        return (nx + s * out * (abs(u) ** 1.2), ny + 0.019 * sin(ang), nz - out * (1.0 - 0.35 * abs(u)))
    grid('Trim', f_strip, seq(6), front_rub, s > 0)

# 3. 3-Part Lower Slatted Bumper Air Dam (projected cleanly ahead of lower nose_surface!)
oval('Rubber', (0.0, 0.278, -1.978), (0.310, 0.056, 0.018), power=0.26)
for row_i in (-1, 0, 1):
    y_slat = 0.278 + row_i * 0.021
    tube('Trim', [
        (0.298 * (q * 2.0 - 1.0), y_slat, -1.996 + 0.018 * (q * 2.0 - 1.0) ** 2)
        for q in seq(14)
    ], 0.005, 6)

# Front licence-plate mounting plinth on the painted center V-nose
oval('Trim', (0.0, 0.438, -2.008), (0.262, 0.058, 0.009), power=0.25)

for s in (-1, 1):
    signal = 'SignalL' if s < 0 else 'SignalR'
    beam = 'BeamL' if s < 0 else 'BeamR'

    # Outer lower 3-slat bumper vent / fog grille (following curved nose corner cleanly!)
    def fog_vent_pt(q, v_h):
        u_f = s * (0.43 + 0.36 * q)
        nx, _, nz = nose_surface(u_f, 0.20 + 0.14 * v_h)
        return (nx, 0.242 + 0.082 * v_h, nz - 0.009)
    grid('Rubber', seq(10), [0.0, 1.0], fog_vent_pt, s > 0)
    for row_v in (0.22, 0.50, 0.78):
        tube('Trim', [
            (fx, fy, fz - 0.005) for fx, fy, fz in (fog_vent_pt(q, row_v) for q in seq(10))
        ], 0.0045, 6)

    # 4. Signature 2006 9N3 "Figure-8" Twin-Circle Clear-Lens Headlamps seated inside the 3D nose_surface pocket!
    oval('Rubber', (s * 0.548, 0.654, -1.878), (0.184, 0.084, 0.036), slope=0.46 * s, power=0.40)
    oval('Chrome', (s * 0.548, 0.654, -1.886), (0.176, 0.078, 0.034), slope=0.46 * s, power=0.42)
    # Signature circular lower outer teardrop lobe dipping into bumper above the black rub-strip
    oval('Rubber', (s * 0.605, 0.618, -1.868), (0.088, 0.084, 0.032), slope=0.46 * s, power=0.92)
    oval('Chrome', (s * 0.605, 0.618, -1.876), (0.081, 0.078, 0.030), slope=0.46 * s, power=0.92)

    # Twin joined circular chrome reflector bowls (large outer H7 low-beam + smaller inner high-beam, proud inside pocket!)
    for cx, cy, cr in [(0.602, 0.630, 0.074), (0.456, 0.646, 0.054)]:
        z_bowl = -1.946 + (cx - 0.48) * 0.46
        for sc, recess, m_name in [
            (0.98, 0.018, 'Trim'),
            (0.90, 0.014, 'Chrome'),
            (0.76, 0.010, 'Chrome'),
            (0.56, 0.006, beam),
            (0.26, 0.002, 'Chrome'),
        ]:
            oval(m_name, (s * cx, cy, z_bowl + recess), (cr * sc, cr * sc, 0.009), slope=0.46 * s)

    # Upper-outer amber turn-signal jewel inside headlamp corner
    oval(signal, (s * 0.682, 0.690, -1.848), (0.026, 0.034, 0.009), slope=0.46 * s, power=0.48)

    # Flush crystal-clear outer polycarbonate headlamp lens cover spanning across the pocket opening
    oval('Lens', (s * 0.548, 0.654, -1.926), (0.184, 0.084, 0.034), slope=0.46 * s, power=0.42)
    oval('Lens', (s * 0.605, 0.619, -1.912), (0.086, 0.081, 0.028), slope=0.46 * s, power=0.90)


# ==============================================================================
# REAR TAILGATE, ICONIC 9N3 TAIL LAMPS & STEPPED REAR BUMPER (polo_9n3_0.jpg & polo_9n3_3.jpg)
# ==============================================================================

# 1. Tailgate Shutlines & Body-Colored Oval Tailgate Release Handle (below VW emblem!)
for s in (-1, 1):
    tube('Rubber', [
        (s * 0.495, 0.96, 1.855),
        (s * 0.482, 0.585, 1.898),
        (s * 0.44, 0.562, 1.906),
        (0.0, 0.562, 1.912),
    ], 0.0038, 6)

# Recessed oval body-colored tailgate pull handle directly under the rear VW roundel (polo_9n3_0.jpg!)
oval('Trim', (0.0, 0.718, 1.904), (0.072, 0.026, 0.010), power=0.45)
oval('Onyx', (0.0, 0.722, 1.911), (0.066, 0.019, 0.010), power=0.45)

# 2. Continuous Wrap-Around Black Rear Bumper Protective Rub-Strip (y ≈ 0.505 m, polo_9n3_0.jpg!)
rear_strip_us = [sin(pi * (q - 0.5)) * 0.98 for q in seq(36)]
def rear_rub_pt(u, v):
    ang = (v - 0.5) * pi
    rx, ry, rz = rear_end_surface(u, 0.44)
    return (rx + 0.008 * u * cos(ang), ry + 0.017 * sin(ang), rz + 0.012 * cos(ang))
grid('Trim', rear_strip_us, seq(6), rear_rub_pt, False)
for s in (-1, 1):
    # Side wrap of rear bumper rub-strip toward rear wheel arch
    grid('Trim', [1.46 + 0.30 * q for q in seq(8)], seq(6),
         lambda z_s, v: (
             flank(s, z_s, 0.44)[0] + s * 0.010 * cos((v - 0.5) * pi),
             flank(s, z_s, 0.44)[1] + 0.017 * sin((v - 0.5) * pi),
             z_s,
         ), s > 0)

# 3. Recessed Rear Bumper Licence-Plate Pocket BELOW the Black Rub-Strip (y ≈ 0.355 m, polo_9n3_0.jpg!)
oval('Trim', (0.0, 0.355, 1.946), (0.282, 0.068, 0.012), power=0.26)
# Matte-black lower rear bumper valence skirt (y ≈ 0.195 m, polo_9n3_0.jpg)
grid('Rubber', rear_strip_us, [0.0, 1.0],
     lambda u, v: (
         rear_end_surface(u, 0.02 + 0.09 * v)[0],
         rear_end_surface(u, 0.02 + 0.09 * v)[1],
         rear_end_surface(u, 0.02 + 0.09 * v)[2] + 0.003,
     ), False)
# Subtle tucked left exhaust tip under the lower valence (not a sticking-out cannon!)
oval('Chrome', (-0.45, 0.168, 1.885), (0.032, 0.024, 0.045))

# 4. Authentic 2006 9N3 Flush Tail-Lamp Clusters:
#    Upper 74%: Dark cherry-red frame + bright silver-chrome circle + glowing red brake ring & bullseye
#    Lower 26%: Crystal-clear / silver horizontal fluted indicator & reverse lens strip!
for s in (-1, 1):
    signal = 'SignalL' if s < 0 else 'SignalR'
    # Flush dark cherry-red upper/main housing seated cleanly into C-pillar corner
    oval('Rear', (s * 0.618, 0.795, 1.862), (0.128, 0.168, 0.044), slope=-s * 0.35, power=0.32)

    # Signature large circular 9N3 upper reflector (chrome outer ring + glowing Stop ring + inner bullseye)
    for rad, dz, m_name in [
        (0.088, 0.000, 'Chrome'),
        (0.078, 0.004, 'Stop'),
        (0.048, 0.008, 'Rear'),
        (0.036, 0.011, 'Stop'),
        (0.018, 0.013, 'Chrome'),
    ]:
        oval(m_name, (s * 0.616, 0.822, 1.898 + dz), (rad, rad, 0.008), slope=-s * 0.35)

    # Signature clear/silver horizontal bottom lens bar (lower 26% of tail lamp, polo_9n3_0.jpg & polo_9n3_3.jpg!)
    oval('Chrome', (s * 0.618, 0.652, 1.892), (0.122, 0.034, 0.012), slope=-s * 0.35, power=0.28)
    oval(signal, (s * 0.662, 0.652, 1.899), (0.052, 0.024, 0.008), slope=-s * 0.35, power=0.35)
    oval('Lens', (s * 0.618, 0.652, 1.904), (0.125, 0.036, 0.012), slope=-s * 0.35, power=0.28)
    for rib in (-1, 0, 1):
        y_rib = 0.652 + rib * 0.011
        tube('Chrome', [
            (s * x_r, y_rib, 1.912 - 0.35 * (x_r - 0.618))
            for x_r in (0.505, 0.725)
        ], 0.0016, 5)


# ==============================================================================
# OEM 15-INCH VW ALLOY WHEEL, TYRE TREAD, VENTILATED ROTOR & BRAKE CALIPER
# ==============================================================================
mesh.prefix = 'Wheel'


def lathe(mat, profile, n=48):
    def pt(t, i):
        x, r = profile[i]
        return x, r * cos(t * 2 * pi), r * sin(t * 2 * pi)
    grid(mat, seq(n), range(len(profile)), pt)


lathe('Tyre', [
    (-0.086, 0.188), (-0.100, 0.215), (-0.104, 0.252), (-0.098, 0.282), (-0.085, 0.293),
    (-0.066, 0.2975), (0.066, 0.2975), (0.085, 0.293), (0.098, 0.282), (0.104, 0.252), (0.100, 0.215), (0.086, 0.188),
])
for i in range(42):
    a = i * 2 * pi / 42
    for h in (-1, 1):
        grid(
            'Tread',
            [0.0, 0.5, 1.0],
            [0.0, 1.0],
            lambda u, v: (
                h * (0.008 + 0.076 * u),
                (0.298 - 0.005 * u ** 4) * cos(a + 0.065 * v + 0.062 * u),
                (0.298 - 0.005 * u ** 4) * sin(a + 0.065 * v + 0.062 * u),
            ),
        )
# Deep rim barrel, outer lip flange, ventilated steel brake rotor & brake caliper
lathe('Alloy', [(-0.084, 0.190), (0.076, 0.190), (0.098, 0.201), (0.104, 0.195), (0.098, 0.184), (0.070, 0.178)])
lathe('Rotor', [(0.032, 0.045), (0.032, 0.148), (0.052, 0.148), (0.052, 0.045)])
# Brake caliper housing hugging the upper-front rotor quadrant
oval('Trim', (0.048, 0.082, -0.095), (0.024, 0.048, 0.034), power=0.38)
# Sculpted center hub dish + 9-spoke / twin-5-spoke VW alloy face
lathe('Alloy', [(0.058, 0.001), (0.068, 0.060), (0.098, 0.064), (0.108, 0.045), (0.109, 0.001)])
for i in range(5):
    a = i * 0.4 * pi
    # 5 dark recessed wheel bolt holes
    oval('Rubber', (0.107, 0.042 * cos(a), 0.042 * sin(a)), (0.005, 0.0075, 0.0075), 10, 6)
    for h in (-1, 1):
        def spoke(t, u):
            ang = a + h * (0.105 + u * 0.096)
            r = 0.050 + 0.141 * u
            b = 0.019 - 0.005 * u + 0.004 * u ** 4
            lateral = b * copysign(abs(cos(t * 2 * pi)) ** 0.55, cos(t * 2 * pi))
            depth_x = 0.085 + 0.011 * sin(u * pi) + 0.012 * sin(t * pi * 2)
            return (depth_x, r * cos(ang) - lateral * sin(ang), r * sin(ang) + lateral * cos(ang))
        grid('Alloy', seq(12), seq(7), spoke)
for r_groove in (0.226, 0.270):
    tube('Tread', [(0.103, r_groove * cos(t * 2 * pi), r_groove * sin(t * 2 * pi)) for t in seq(48)], 0.002)
# Center VW hub cap
oval('Trim', (0.110, 0.0, 0.0), (0.005, 0.025, 0.025))
oval('Chrome', (0.112, 0.0, 0.0), (0.004, 0.017, 0.017))

mesh.build(palette)
out = root / 'public' / 'rally'
out.mkdir(exist_ok=True, parents=True)
mesh.export_glb(out / 'polo-9n3.glb', palette)

if HAS_BPY:
    for obj in list(bpy.context.scene.objects):
        if obj.name.startswith('Wheel_'):
            for i, (side_s, z) in enumerate([(1, -1.227), (-1, -1.227), (1, 1.227), (-1, 1.227)]):
                wheel = obj.copy() if i else obj
                if i:
                    bpy.context.collection.objects.link(wheel)
                wheel.location = (side_s * 0.72, -z, 0.298)
                wheel.scale.x = side_s
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(root / 'scripts' / 'Polo9N3.blend'), compress=True)
