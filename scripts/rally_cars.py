"""Generate the three competition rally/GT cars with High Pass-grade welded Class-A surfacing:
- Cobalt RS (0): Wide-arch WRC Turbo Saloon (hood scoop, roof vent, gold 12-spoke tarmac/gravel wheels, WRC box wing)
- Ember GT  (1): Alpine / 930 Wide-Haunch Fastback Coupé (recessed oval GT lamps, muscular rear haunches, whale-tail spoiler, deep-dish 5-spoke alloys)
- Ivory 16V (2): Group-A Box-Flared Rally Legend (angular box flares, quad round headlamps + rally pod, bonnet louvers, tilted roof-edge wing, 8-spoke alloys)
Runs with `py -3.13 scripts/rally_cars.py` (pure-Python glTF 2.0 .glb export) or `blender -b -P scripts/rally_cars.py`.
"""
import sys
from math import copysign, sin, cos, sqrt, exp, pi
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'scripts'))
import rally_mesh as mesh
from rally_mesh import grid, tube, oval, seq, HAS_BPY

if HAS_BPY:
    import bpy

# Front axle -1.36, rear axle +1.32. Positive Z points towards the rear.
specs = [
    # idx, name, paint, stripe, rim, roof_h, windshield_base, windshield_top, rear_base, rear_top, spokes
    ('cobalt', '124bdb', 'ffda32', 'eaa53b', 1.445, -1.08, -0.34, 1.66, 0.94, 12),
    ('ember',  'e93321', 'fff4da', 'cdd3dc', 1.308, -1.14, -0.30, 1.78, 0.48, 5),
    ('ivory',  'fff8dc', '058469', 'd4d8de', 1.418, -0.96, -0.20, 1.84, 1.18, 8),
]

base_palette = dict(
    Glass='25384d', Trim='20242a', Rubber='101318', Lens='d4e0e8', Chrome='dce2e8',
    Stop='dc121a', Rear='780511', BrakeBar='ff2a1a', BeamL='fffade', BeamR='fffade',
    Leather='222730', Rotor='7a7c80', Tyre='1e1f22', Tread='141518',
)


def make(idx, name, base, accent, rim, height, front_glass, roof_a, back_glass, roof_c, spokes):
    if HAS_BPY:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    mesh.batches.clear()
    mesh.prefix = 'Body'
    palette = dict(base_palette, Paint=base, Stripe=accent, Alloy=rim)

    def pod(mat, x, y, z, w, h, l, p=0.46, sl=0.0):
        oval(mat, (x, y, z), (w, h, l), 18, 10, sl, p)

    def axle(z):
        return z - 1.32 if z > 0 else z + 1.36

    def belt(z):
        base_b = (0.895 if idx == 1 else 0.935) + 0.036 * z
        nose_drop = -(0.095 if idx == 1 else 0.068) * max(0.0, -z - 1.02) ** 1.2
        tail_tuck = -0.038 * max(0.0, z - 1.48)
        haunch_rise = 0.028 * exp(-((z - 1.28) / 0.52) ** 2) if idx == 1 else 0.0
        return base_b + nose_drop + tail_tuck + haunch_rise

    def width(z):
        # Distinct planform character:
        # idx=0 (Cobalt WRC): balanced wide front & rear rally blister fenders
        # idx=1 (Ember Coupé): pinched waist + muscular wide 930-style rear haunches
        # idx=2 (Ivory Group-A): squared-off Lancia Integrale box-flared fenders
        if idx == 1:
            flare_f = 0.052 * exp(-((z + 1.36) / 0.48) ** 2)
            flare_r = 0.092 * exp(-((z - 1.28) / 0.58) ** 2)
            waist = -0.024 * exp(-((z + 0.15) / 0.65) ** 2)
            return 0.945 + flare_f + flare_r + waist - 0.072 * (abs(z) / 2.08) ** 6
        elif idx == 2:
            box_f = 0.078 * exp(-((z + 1.36) / 0.52) ** 6)
            box_r = 0.078 * exp(-((z - 1.32) / 0.52) ** 6)
            return 0.942 + box_f + box_r - 0.048 * (abs(z) / 2.06) ** 8
        else:
            blister = 0.072 * (exp(-((z + 1.36) / 0.52) ** 4) + exp(-((z - 1.32) / 0.52) ** 4))
            return 0.955 + blister - 0.060 * (abs(z) / 2.06) ** 7

    def side(s, z, t):
        d = abs(axle(z))
        floor = 0.382 + sqrt(max(0.0, 0.442 ** 2 - d * d)) if d < 0.44201 else 0.188
        y = floor + (belt(z) - floor) * t
        w = width(z)
        lower_tuck = 0.048 * (1.0 - t) ** 5.5
        upper_tuck = (0.095 if idx == 1 else 0.068) * t ** 5.5
        arch_lip = 0.0
        for ax in (-1.36, 1.32):
            r = sqrt((z - ax) ** 2 + (y - 0.382) ** 2)
            arch_lip += 0.022 * exp(-((r - 0.455) / 0.048) ** 2)
        crease = 0.014 * exp(-((t - 0.72) / 0.08) ** 2)
        x = w - lower_tuck - upper_tuck + 0.016 * sin(pi * t) + arch_lip + crease
        return (s * x, y, z)

    z_end_f = -2.02
    z_end_r = 1.94 if idx == 2 else 2.02
    zs_set = set(z_end_f + (z_end_r - z_end_f) * u for u in seq(60))
    for center in (-1.36, 1.32):
        zs_set.update(center + 0.442 * cos(pi * u) for u in seq(30))
        zs_set.update([center - 0.444, center + 0.444])
    zs = sorted(zs_set)
    heights = [0.0, 0.035, 0.09, 0.18, 0.32, 0.48, 0.63, 0.76, 0.85, 0.92, 0.96, 1.0]
    us = [sin((u - 0.5) * pi) for u in seq(40)]

    for s in (-1, 1):
        grid('Paint', zs, heights, lambda z, t: side(s, z, t), s > 0)

        # Closed dark wheelhouse inner tubs + rally mudflaps (no daylight gaps behind wheels!)
        for wheel_z in (-1.36, 1.32):
            path = [side(s, wheel_z + 0.442 * cos(pi * u), 0.0) for u in seq(30)]
            tube('Paint', path, 0.020, 10)
            grid('Rubber', range(len(path)), [0.0, 0.5, 1.0],
                 lambda i, k: (path[i][0] * (1.0 - 0.42 * k), path[i][1] - 0.012 * k, path[i][2]), s < 0)
            grid('Rubber', seq(16), [0.0, 1.0],
                 lambda u, v: (
                     s * 0.54,
                     0.382 + (0.05 + 0.38 * v) * sin(u * pi),
                     wheel_z + (0.05 + 0.38 * v) * cos(u * pi),
                 ), s > 0)
            # Flexible rally mudflaps behind tyres on Cobalt RS & Ivory 16V
            if idx != 1:
                pod('Rubber', s * 0.91, 0.255, wheel_z + 0.462, 0.125, 0.145, 0.014, 0.32)

        # Sculpted aerodynamic side skirts
        pod('Trim', s * 0.945, 0.205, -0.02, 0.052, 0.038, 0.92, 0.35)

        # Side livery stripes hugging the sculpted quarter panels
        for lo, hi in [(0.18, 0.27), (0.30, 0.32)]:
            def stripe(z, u):
                x, y, _ = side(s, z, min(0.96, u + 0.085 * (z + 0.2) ** 2))
                return (x + s * 0.004, y, z)
            grid('Stripe', [-0.92 + 1.80 * v for v in seq(26)], [lo, hi], stripe, s > 0)

        # Door shutlines & flush handles
        for z_d in ([-0.84, 0.12, 0.86] if idx != 1 else [-0.84, 0.56]):
            tube('Rubber', [
                (x + s * 0.002, y, Z)
                for x, y, Z in (side(s, z_d + 0.035 * (1.0 - t), t) for t in heights)
            ], 0.0035, 6)
        for z_h in ([0.02, 0.76] if idx != 1 else [0.42]):
            hx, hy, _ = side(s, z_h, 0.76)
            pod('Trim', hx + s * 0.010, hy, z_h, 0.016, 0.020, 0.080, 0.42)

        # Streamlined competition wing mirrors
        tube('Trim', [(s * 0.79, 0.95, -0.74), (s * 0.96, 1.00, -0.69)], 0.024, 8)
        pod('Paint', s * 1.02, 1.015, -0.70, 0.115, 0.058, 0.074, 0.58)
        pod('Lens', s * 1.025, 1.015, -0.642, 0.096, 0.046, 0.020, 0.55)

    # Seamless welded Front Nose & Rear Fascia
    def end_front(u, t):
        x1, y1, z1 = side(1, z_end_f, t)
        curve = max(0.0, 1.0 - abs(u) ** 3.8) ** 0.46
        proj = (0.215 if idx == 1 else 0.195) - 0.052 * t ** 6 - 0.025 * (1.0 - t) ** 5
        return (u * x1, y1 + 0.038 * t ** 4 * (1.0 - u * u), z1 - proj * curve)

    def end_rear(u, t):
        x1, y1, z1 = side(1, z_end_r, t)
        curve = max(0.0, 1.0 - abs(u) ** 4.2) ** 0.42
        bumper_step = 0.042 / (1.0 + exp((t - 0.48) / 0.04))
        proj = (0.145 if idx == 2 else 0.175) + bumper_step - 0.045 * (1.0 - t) ** 4
        return (u * x1, y1 + 0.032 * t ** 3 * (1.0 - u * u), z1 + proj * curve)

    grid('Paint', us, heights, end_front, True)
    grid('Paint', us, heights, end_rear, False)

    # Bonnet & Rear Deck / Bootlid (welded directly to end_front / end_rear)
    def bonnet(u, v):
        nx, ny, nz = end_front(u, 1.0)
        Z = z_end_f * (1.0 - v) + front_glass * v
        X, Y, _ = side(1, Z, 1.0)
        # Sculpted center hood bulge (Cobalt/Ivory) or 930-style sunken center trunk trough between wide fenders (Ember)
        character = (
            -0.018 * (1.0 - (min(1.0, abs(u) / 0.65)) ** 2) * sin(pi * v)
            if idx == 1 else
            0.020 * max(0.0, 1.0 - (abs(u) / 0.52) ** 2) * sin(pi * v)
        )
        crown = (1.0 - u * u) * 0.040 + character
        return (
            nx * (1.0 - v) + (u * X) * v,
            ny * (1.0 - v) + Y * v + crown,
            nz * (1.0 - v) + (Z - 0.042 * (1.0 - u * u)) * v,
        )

    def rear_deck(u, v):
        rx, ry, rz = end_rear(u, 1.0)
        Z = z_end_r * (1.0 - v) + back_glass * v
        X, Y, _ = side(1, max(z_end_f, min(z_end_r, Z)), 1.0)
        crown = (1.0 - u * u) * 0.032 + 0.016 * sin(pi * v) * (1.0 - u ** 4)
        return (
            rx * (1.0 - v) + (u * X) * v,
            ry * (1.0 - v) + Y * v + crown,
            rz * (1.0 - v) + (Z + 0.038 * (1.0 - u * u)) * v,
        )

    grid('Paint', us, seq(20), bonnet, True)
    grid('Paint', us, seq(14), rear_deck, False)

    for sign in (-1, 1):
        tube('Trim', [bonnet(sign * (0.62 + 0.16 * t), t) for t in seq(18)], 0.0035, 6)
        # Bonnet extractor louvers on Cobalt RS & Ivory 16V
        if idx != 1:
            for n in range(4):
                bx, by, bz = bonnet(0.44 * sign, 0.36 + n * 0.085)
                pod('Rubber', bx, by + 0.005, bz, 0.115, 0.008, 0.016, 0.35)
        if idx != 0:
            grid('Stripe', [sign * 0.075, sign * 0.195], seq(18),
                 lambda u, v: (bonnet(u, v)[0], bonnet(u, v)[1] + 0.0035, bonnet(u, v)[2]), sign > 0)

    # Front chin splitter & rear lower diffuser lip
    tube('Rubber', [end_front(u, 0.025) for u in us], 0.034, 8)
    tube('Stripe', [end_front(u, 0.115) for u in us], 0.011, 8)
    tube('Rubber', [end_rear(u, 0.025) for u in us], 0.030, 8)
    pod('Rubber', 0.0, 0.22, 0.0, 0.78, 0.065, 1.94, 0.24)

    # Greenhouse, Pillars, Roll Cage & Roof
    def rail(z):
        return height - 0.052 - 0.072 * ((z - 0.22) / 1.15) ** 2

    def bounds(t):
        return (
            front_glass + (roof_a - front_glass) * t - 0.028 * sin(t * pi),
            back_glass + (roof_c - back_glass) * t + 0.038 * sin(t * pi),
        )

    def edge(z, t):
        zc = max(z_end_f, min(z_end_r, z))
        bx, by, _ = side(1, zc, 1.0)
        rx = (0.645 if idx == 1 else 0.695) - 0.036 * ((z - 0.25) / 1.2) ** 2
        return (
            bx * (1.0 - t) + rx * t + 0.024 * sin(pi * t),
            by * (1.0 - t) + rail(z) * t,
            z,
        )

    def screen(s, u, t):
        x, y, z = edge(bounds(t)[s > 0], t)
        return (
            u * x,
            y + (0.042 + 0.012 * t) * (1.0 - u * u),
            z + s * (0.044 + 0.052 * sin(pi * t)) * (1.0 - u * u),
        )

    for s in (-1, 1):
        for low, high, mat in [(0.0, 0.08, 'Trim'), (0.08, 0.91, 'Glass'), (0.91, 0.945, 'Rubber'), (0.945, 1.0, 'Paint')]:
            ts = [low + (high - low) * t for t in seq(12 if mat == 'Glass' else 2)]
            grid(mat, us, ts, lambda u, t: screen(s, u, t), s < 0)

            def pane(u, t, j_idx=0):
                f, r = bounds(t)
                pillar = 0.16 if idx != 1 else 0.44 - 0.12 * t
                posts = [f, f + 0.098, pillar, pillar + 0.068, r - 0.21, r]
                x, y, z = edge(posts[j_idx] * (1.0 - u) + posts[j_idx + 1] * u, t)
                return (s * x, y, z)

            for j_col, mat2 in enumerate(['Paint', mat, 'Trim', mat, 'Paint']):
                grid(mat2, seq(9), ts, lambda u, t, jc=j_col: pane(u, t, jc), s > 0)

        for k in (-1, 1):
            tube('Paint', [screen(s, k, t) for t in seq(14)], 0.024, 8)

        # Visible FIA roll cage & bucket seats under glass
        tube('Chrome', [(s * 0.69, 0.83, 1.18), (-s * 0.61, height - 0.125, 0.66)], 0.020, 8)
        tube('Trim', [(s * 0.74, 0.85, 0.40), (s * 0.59, height - 0.095, 0.40)], 0.028, 8)
        pod('Leather', s * 0.38, 0.86, 0.24, 0.24, 0.24, 0.096, 0.55)
        pod('Leather', s * 0.38, height - 0.26, 0.28, 0.145, 0.11, 0.072, 0.58)

    def roof_panel(u, v):
        x, y, z = edge(roof_a + (roof_c - roof_a) * v, 1.0)
        return (u * x, y + 0.052 * (1.0 - u * u), z + 0.042 * (2.0 * v - 1.0) * (1.0 - u * u))

    grid('Paint', us, seq(22), roof_panel, True)
    tube('Trim', [(0.0, height, 0.40), (0.0, height + 0.21, 0.64)], 0.006, 6)

    # Cobalt RS WRC intercooler hood scoop & roof snorkel vent
    if idx == 0:
        pod('Paint', 0.0, 0.935, -1.46, 0.26, 0.055, 0.21, 0.42)
        pod('Rubber', 0.0, 0.935, -1.635, 0.218, 0.032, 0.036, 0.35)
        pod('Paint', 0.0, height + 0.02, 0.04, 0.235, 0.042, 0.155, 0.42)
        pod('Trim', 0.0, height + 0.015, -0.085, 0.20, 0.026, 0.040, 0.35)

    pod('Rubber', 0.0, 0.855, -0.82, 0.75, 0.08, 0.20, 0.40)

    # Front Intakes, Recessed Projector Headlamps, Rear Diffuser & Tail Lamps
    z_nose_tip = end_front(0.0, 0.35)[2]
    pod('Rubber', 0.0, 0.345, z_nose_tip + 0.028, 0.49, 0.118, 0.030, 0.32)
    for k in range(5):
        pod('Trim', 0.0, 0.268 + k * 0.038, z_nose_tip + 0.004, 0.46, 0.0055, 0.007, 0.30)

    if idx == 0:
        pod('Trim', 0.0, 0.668, z_nose_tip + 0.038, 0.38, 0.088, 0.038, 0.35)
        for k in range(3):
            pod('Rubber', 0.0, 0.618 + k * 0.048, z_nose_tip + 0.008, 0.36, 0.012, 0.009)
        pod('Stripe', 0.0, 0.668, z_nose_tip - 0.004, 0.065, 0.028, 0.008, 0.85)
    elif idx == 1:
        pod('Rubber', 0.0, 0.575, z_nose_tip + 0.035, 0.41, 0.036, 0.024, 0.35)
        pod('Chrome', 0.0, 0.575, z_nose_tip + 0.012, 0.36, 0.007, 0.007)
    else:
        # Ivory 16V classic slatted Lancia-style radiator grille with chrome surround
        pod('Chrome', 0.0, 0.678, z_nose_tip + 0.040, 0.40, 0.098, 0.036, 0.30)
        pod('Rubber', 0.0, 0.678, z_nose_tip + 0.026, 0.375, 0.082, 0.030, 0.30)
        for k in range(-2, 3):
            pod('Trim', 0.0, 0.678 + k * 0.028, z_nose_tip + 0.008, 0.365, 0.005, 0.008, 0.30)

    # Front & rear plate plinths
    pod('Trim', 0.0, 0.478, -2.212, 0.285, 0.058, 0.009, 0.30)
    z_tail_tip = end_rear(0.0, 0.35)[2]
    for j in range(5):
        pod('Trim', j * 0.175 - 0.35, 0.275, z_tail_tip - 0.01, 0.011, 0.082, 0.044, 0.30)
    pod('Trim', 0.0, 0.325, z_tail_tip - 0.032, 0.76, 0.088, 0.036, 0.32)
    pod('Rubber', 0.0, 0.585, 2.196, 0.30, 0.078, 0.018, 0.30)
    pod('BrakeBar', 0.0, height - 0.065 if idx == 2 else 0.885, 1.54 if idx == 2 else z_tail_tip - 0.03, 0.20, 0.013, 0.010, 0.35)

    for s in (-1, 1):
        beam = 'BeamL' if s < 0 else 'BeamR'
        pod('Rubber', s * 0.685, 0.355, z_nose_tip + 0.065, 0.148, 0.088, 0.040, 0.45, s * 0.24)
        if idx == 1:
            # Ember GT: sculpted recessed GT twin-oval headlamps behind flush clear covers
            pod('Trim', s * 0.648, 0.645, -2.125, 0.235, 0.084, 0.046, 0.46, s * 0.28)
            for cx, r_b in [(0.565, 0.056), (0.715, 0.068)]:
                zl = -2.172 + (cx - 0.64) * 0.28
                pod('Chrome', s * cx, 0.648, zl + 0.018, r_b, r_b, 0.012, 1.0, s * 0.28)
                pod(beam, s * cx, 0.648, zl + 0.010, r_b * 0.72, r_b * 0.72, 0.010, 1.0, s * 0.28)
            pod('Lens', s * 0.652, 0.648, -2.176, 0.232, 0.080, 0.032, 0.50, s * 0.28)
        elif idx == 2:
            # Ivory 16V: iconic Lancia Integrale quad round headlamps + central twin rally light pod!
            pod('Rubber', s * 0.645, 0.682, -2.135, 0.245, 0.098, 0.038, 0.32, s * 0.22)
            for cx, r_b in [(0.535, 0.072), (0.732, 0.078)]:
                zl = -2.172 + (cx - 0.63) * 0.22
                pod('Chrome', s * cx, 0.682, zl + 0.016, r_b, r_b, 0.014, 1.0, s * 0.22)
                pod(beam, s * cx, 0.682, zl + 0.009, r_b * 0.76, r_b * 0.76, 0.010, 1.0, s * 0.22)
                pod('Lens', s * cx, 0.682, zl - 0.002, r_b * 0.94, r_b * 0.94, 0.014, 1.0, s * 0.22)
            # Twin rally auxiliary fog lamps mounted ahead of the grille
            for aux_x in (0.155, 0.385):
                pod('Trim', s * aux_x, 0.695, -2.235, 0.105, 0.105, 0.056, 1.0)
                pod('Chrome', s * aux_x, 0.695, -2.275, 0.092, 0.092, 0.016, 1.0)
                pod(beam, s * aux_x, 0.695, -2.286, 0.074, 0.074, 0.010, 1.0)
                pod('Lens', s * aux_x, 0.695, -2.294, 0.088, 0.088, 0.012, 1.0)
        else:
            # Cobalt RS: recessed dual-projector WRC headlamp assembly + bumper fog spotlight
            pod('Chrome', s * 0.685, 0.355, z_nose_tip + 0.025, 0.072, 0.072, 0.014, 1.0, s * 0.24)
            pod('Lens', s * 0.685, 0.355, z_nose_tip + 0.014, 0.064, 0.064, 0.012, 1.0, s * 0.24)
            pod('Trim', s * 0.652, 0.678, -2.132, 0.248, 0.102, 0.048, 0.48, s * 0.27)
            for cx in (0.548, 0.748):
                zl = -2.174 + (cx - 0.65) * 0.27
                for rad, rec, m_n in [(0.086, 0.022, 'Chrome'), (0.070, 0.016, 'Trim'), (0.056, 0.010, beam), (0.030, 0.005, 'Chrome')]:
                    pod(m_n, s * cx, 0.678, zl + rec, rad, rad, 0.012, 1.0, s * 0.27)
            pod('Lens', s * 0.652, 0.678, -2.172, 0.244, 0.098, 0.044, 0.52, s * 0.27)

        # Crisp Sculpted Rear Tail-Lamp Clusters
        pod('Rear', s * 0.648, 0.742, z_tail_tip - 0.045, 0.255, 0.108, 0.056, 0.42, -s * 0.23)
        if idx == 1:
            for cx in (0.545, 0.752):
                pod('Chrome', s * cx, 0.746, z_tail_tip + 0.006 - (cx - 0.65) * 0.23, 0.082, 0.082, 0.014, 1.0, -s * 0.23)
                pod('Stop', s * cx, 0.746, z_tail_tip + 0.012 - (cx - 0.65) * 0.23, 0.070, 0.070, 0.014, 1.0, -s * 0.23)
        else:
            for k in range(2):
                pod('Stop', s * 0.648, 0.720 + k * 0.052, z_tail_tip + 0.010, 0.222, 0.020, 0.010, 0.36, -s * 0.23)
            pod('Lens', s * 0.648, 0.668, z_tail_tip + 0.010, 0.218, 0.020, 0.010, 0.36, -s * 0.23)

        # Twin Chrome Exhaust Tailpipes
        pod('Chrome', s * 0.595, 0.248, z_tail_tip - 0.01, 0.068, 0.056, 0.068, 1.0)
        pod('Rubber', s * 0.595, 0.248, z_tail_tip + 0.048, 0.054, 0.044, 0.012, 1.0)

        # Signature Rear Wings:
        # idx=0: High WRC box wing | idx=1: 930 whale-tail wing | idx=2: Lancia tilted roof-edge rally wing
        if idx == 2:
            wing_y, wing_z = height + 0.045, roof_c + 0.14
            tube('Trim', [(s * 0.56, height - 0.03, roof_c + 0.04), (s * 0.58, wing_y, wing_z)], 0.024, 6)
        else:
            wing_y = 1.255 if idx == 0 else 1.055
            wing_z = 2.01
            tube('Trim', [(s * 0.63, 0.91, 1.88), (s * 0.66, wing_y, wing_z)], 0.036, 8)
            if idx == 0:
                pod('Paint', s * 0.92, wing_y, wing_z + 0.01, 0.018, 0.105, 0.165, 0.35)

    wing_y_main = (height + 0.048) if idx == 2 else (1.255 if idx == 0 else 1.055)
    wing_z_main = (roof_c + 0.14) if idx == 2 else 2.01
    pod('Paint', 0.0, wing_y_main, wing_z_main, 0.68 if idx == 2 else 0.92, 0.028, 0.145, 0.42)
    pod('Stripe', 0.0, wing_y_main + 0.004, wing_z_main + 0.135, 0.66 if idx == 2 else 0.90, 0.012, 0.009)

    # Competition Wheel, Tyre Tread, Ventilated Brake Rotor & Brake Caliper
    mesh.prefix = 'Wheel'

    def lathe(mat, points):
        grid(mat, seq(48), range(len(points)),
             lambda t, i: (points[i][0], points[i][1] * cos(2 * pi * t), points[i][1] * sin(2 * pi * t)))

    lathe('Tyre', [
        (-0.108, 0.228), (-0.128, 0.278), (-0.120, 0.365), (-0.096, 0.383),
        (0.096, 0.383), (0.120, 0.365), (0.128, 0.278), (0.108, 0.228),
    ])
    lathe('Alloy', [(-0.104, 0.226), (0.102, 0.226), (0.124, 0.244), (0.131, 0.228), (0.106, 0.212)])
    lathe('Rotor', [(0.046, 0.055), (0.046, 0.184), (0.068, 0.184), (0.068, 0.055)])
    # Competition 4-piston brake caliper hugging the rotor
    pod('Rear' if idx != 1 else 'Stripe', 0.062, 0.105, -0.115, 0.028, 0.058, 0.042, 0.36)
    lathe('Alloy', [(0.060, 0.001), (0.094, 0.072), (0.124, 0.066), (0.129, 0.001)])

    for k in range(spokes):
        angle = k * 2 * pi / spokes
        def spoke(u, t, ang0=angle):
            r = 0.046 + 0.184 * t
            a = ang0 + (0.06 if spokes == 5 else 0.10) * t
            w = (0.015 if spokes > 8 else 0.022 if spokes == 8 else 0.032) * (1.0 + 0.22 * cos(2 * pi * t)) * sin(2 * pi * u)
            dish = 0.106 - (0.014 * t if idx == 1 else 0.0) + 0.015 * cos(2 * pi * u)
            return (dish, r * cos(a) - w * sin(a), r * sin(a) + w * cos(a))
        grid('Alloy', seq(10), seq(6), spoke)

    for k in range(5):
        a = 2 * pi * k / 5
        pod('Trim', 0.129, 0.045 * cos(a), 0.045 * sin(a), 0.008, 0.009, 0.009)
    for r_g in (0.272, 0.352):
        tube('Tread', [(0.124, r_g * cos(t * 2 * pi), r_g * sin(t * 2 * pi)) for t in seq(48)], 0.0035, 5)
    for k in range(42):
        a = k * 2 * pi / 42
        for h in (-1, 1):
            grid('Tread', [0.0, 1.0], [0.0, 1.0],
                 lambda u, v: (
                     h * (0.008 + 0.090 * u),
                     0.386 * cos(a + 0.066 * v + 0.058 * u),
                     0.386 * sin(a + 0.066 * v + 0.058 * u),
                 ))

    mesh.build(palette)
    out = root / 'public' / 'rally'
    out.mkdir(parents=True, exist_ok=True)
    mesh.export_glb(out / f'{name}.glb', palette)

    if HAS_BPY:
        for obj in list(bpy.context.scene.objects):
            if obj.name.startswith('Wheel_'):
                for i_w, (side_s, z_w) in enumerate([(1, -1.36), (-1, -1.36), (1, 1.32), (-1, 1.32)]):
                    wheel = obj.copy() if i_w else obj
                    if i_w:
                        bpy.context.collection.objects.link(wheel)
                    wheel.location = (side_s * 0.91, -z_w, 0.386)
                    wheel.scale.x = side_s
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(root / 'scripts' / f'{name}.blend'), compress=True)


for i, spec in enumerate(specs):
    make(i, *spec)
