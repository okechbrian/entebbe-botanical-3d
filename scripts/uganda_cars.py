"""Build the 5 real Ugandan road vehicles in Class-A welded glTF 2.0 (.glb) format,
calibrated to real Wikimedia Commons reference photos and OEM dimensions:
  1. Toyota Premio 1.8X (NZT260, ~2008)      -> public/rally/premio-t260.glb
  2. Subaru Forester XT (SG5, ~2005)         -> public/rally/forester-sg5.glb
  3. Toyota Harrier 240G (XU30, ~2006)       -> public/rally/harrier-xu30.glb
  4. Toyota HiAce Super GL / Taxi (H200)     -> public/rally/hiace-h200.glb
  5. Toyota Land Cruiser Prado TX (J120)     -> public/rally/prado-j120.glb

Run with: py -3.13 scripts/uganda_cars.py
Input axes match Three.js (X right, Y up, -Z forward, +Z rear).
"""
import sys
from math import sin, cos, sqrt, exp, pi
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'scripts'))
import rally_mesh as mesh
from rally_mesh import grid, tube, oval, seq, HAS_BPY

if HAS_BPY:
    import bpy

BASE_PALETTE = dict(
    Glass='223244',
    Trim='1d2127',
    Rubber='0e1116',
    Lens='d4e2ea',
    Chrome='dfe5eb',
    Stop='dc121c',
    Rear='7d0614',
    BrakeBar='ee2022',
    BeamL='fffade',
    BeamR='fffade',
    SignalL='d87a1c',
    SignalR='d87a1c',
    Leather='242830',
    Rotor='7a7d82',
    Tyre='1d1e21',
    Tread='141518',
)


def pod(mat, x, y, z, w, h, l, p=0.46, sl=0.0):
    oval(mat, (x, y, z), (w, h, l), 16, 10, sl, p)


def build_wheel(radius, width, spokes, hub_r=0.068):
    """Build a single right-side wheel (mirrored in Three.js via wheel.scale.x = side)."""
    mesh.prefix = 'Wheel'
    w_half = width * 0.5
    inner_r = radius * 0.625
    tyre_profile = [
        (-w_half, inner_r),
        (-w_half * 1.06, inner_r + (radius - inner_r) * 0.45),
        (-w_half * 0.92, radius),
        (-w_half * 0.45, radius * 1.008),
        (w_half * 0.45, radius * 1.008),
        (w_half * 0.92, radius),
        (w_half * 1.06, inner_r + (radius - inner_r) * 0.45),
        (w_half, inner_r),
    ]
    grid(
        'Tyre',
        seq(32),
        range(len(tyre_profile)),
        lambda u, i: (
            tyre_profile[i][0],
            tyre_profile[i][1] * cos(u * 2 * pi),
            tyre_profile[i][1] * sin(u * 2 * pi),
        ),
    )
    # Tread ribs
    for x_off in (-w_half * 0.56, 0.0, w_half * 0.56):
        grid(
            'Tread',
            seq(28),
            [-0.014, 0.014],
            lambda u, dx: (
                x_off + dx,
                (radius * 1.012) * cos(u * 2 * pi),
                (radius * 1.012) * sin(u * 2 * pi),
            ),
        )
    # Alloy barrel & outer lip
    rim_profile = [
        (-w_half * 0.85, inner_r * 0.94),
        (w_half * 0.65, inner_r * 0.94),
        (w_half * 0.88, inner_r * 1.02),
        (w_half * 0.96, inner_r * 0.98),
        (w_half * 0.80, inner_r * 0.86),
    ]
    grid(
        'Alloy',
        seq(28),
        range(len(rim_profile)),
        lambda u, i: (
            rim_profile[i][0],
            rim_profile[i][1] * cos(u * 2 * pi),
            rim_profile[i][1] * sin(u * 2 * pi),
        ),
    )
    # Center hub cap + lug bolts
    pod('Alloy', w_half * 0.62, 0.0, 0.0, 0.036, hub_r, hub_r, 0.5)
    pod('Trim', w_half * 0.86, 0.0, 0.0, 0.012, hub_r * 0.48, hub_r * 0.48, 0.45)
    for k in range(5):
        ang = k * 2 * pi / 5
        pod('Chrome', w_half * 0.78, hub_r * 0.65 * cos(ang), hub_r * 0.65 * sin(ang), 0.010, 0.011, 0.011, 0.4)
    # Spokes
    for k in range(spokes):
        ang = k * 2 * pi / spokes
        tube(
            'Alloy',
            [
                (w_half * 0.66, hub_r * 0.85 * cos(ang), hub_r * 0.85 * sin(ang)),
                (w_half * 0.84, inner_r * 0.58 * cos(ang), inner_r * 0.58 * sin(ang)),
                (w_half * 0.80, inner_r * 0.95 * cos(ang), inner_r * 0.95 * sin(ang)),
            ],
            0.0165 if spokes <= 6 else 0.0125,
            8,
        )
    # Brake rotor + caliper (using Trim so Stop remains strictly the 2 tail brake lamps)
    rotor_r = inner_r * 0.76
    grid(
        'Rotor',
        seq(22),
        [0.0, 1.0],
        lambda u, v: (
            w_half * 0.22,
            (0.05 + (rotor_r - 0.05) * v) * cos(u * 2 * pi),
            (0.05 + (rotor_r - 0.05) * v) * sin(u * 2 * pi),
        ),
    )
    pod('Trim', w_half * 0.26, rotor_r * 0.32, -rotor_r * 0.68, 0.036, 0.068, 0.044, 0.35)


def build_vehicle(spec):
    if HAS_BPY:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    mesh.batches.clear()
    mesh.prefix = 'Body'
    palette = dict(BASE_PALETTE, Paint=spec['paint'], Stripe=spec['stripe'], Alloy=spec['rim'])

    kind = spec['kind']
    ax_f = -spec['front']
    ax_r = spec['rear']
    w_rad = spec['radius']
    arch_r = w_rad + (0.058 if kind in ('prado', 'forester', 'harrier') else 0.048)
    z_f = spec['z_f']
    z_r = spec['z_r']
    half_w = spec['half_w']
    sill_y = spec['sill_y']
    belt_base = spec['belt_base']
    roof_h = spec['roof_h']
    ws_base = spec['ws_base']
    roof_f = spec['roof_f']
    roof_b = spec['roof_b']
    rear_base = spec['rear_base']

    def belt(z):
        if kind == 'hiace':
            # Cab-over van: flat high beltline, slight drop right at front nose below windshield
            nose_drop = -0.055 * max(0.0, -z - 1.75) ** 1.3
            return belt_base + 0.008 * z + nose_drop
        elif kind == 'prado':
            # Tall upright SUV beltline with horizontal bonnet
            nose_drop = -0.055 * max(0.0, -z - 1.55) ** 1.25
            return belt_base + 0.015 * z + nose_drop
        elif kind == 'forester':
            # Boxy wagon: almost flat horizontal beltline, crisp nose slope
            nose_drop = -0.078 * max(0.0, -z - 1.28) ** 1.2
            return belt_base + 0.014 * z + nose_drop
        elif kind == 'harrier':
            # Rising crossover wedge beltline
            nose_drop = -0.105 * max(0.0, -z - 1.25) ** 1.22
            rear_tuck = -0.025 * max(0.0, z - 1.85)
            return belt_base + 0.032 * z + nose_drop + rear_tuck
        else:  # premio saloon
            nose_drop = -0.115 * max(0.0, -z - 1.25) ** 1.25
            rear_tuck = -0.028 * max(0.0, z - 1.85)
            return belt_base + 0.024 * z + nose_drop + rear_tuck

    def width(z):
        span = max(abs(z_f), abs(z_r)) + 0.06
        if kind == 'hiace':
            taper = 0.036 * (abs(z) / span) ** 8.0
            return half_w - taper
        elif kind == 'prado':
            flare = 0.044 * (
                exp(-((z - ax_f) / 0.44) ** 4) + exp(-((z - ax_r) / 0.44) ** 4)
            )
            taper = 0.055 * (abs(z) / span) ** 6.0
            return half_w - 0.025 + flare - taper
        elif kind == 'harrier':
            flare = 0.028 * (
                exp(-((z - ax_f) / 0.42) ** 2) + exp(-((z - ax_r) / 0.42) ** 2)
            )
            taper = 0.068 * (abs(z) / span) ** 5.2
            return half_w + flare - taper
        elif kind == 'forester':
            flare = 0.022 * (
                exp(-((z - ax_f) / 0.39) ** 2) + exp(-((z - ax_r) / 0.39) ** 2)
            )
            taper = 0.048 * (abs(z) / span) ** 6.0
            return half_w + flare - taper
        else:  # premio
            flare = 0.016 * (
                exp(-((z - ax_f) / 0.38) ** 2) + exp(-((z - ax_r) / 0.38) ** 2)
            )
            taper = 0.062 * (abs(z) / span) ** 5.2
            return half_w + flare - taper

    def sill_floor(z):
        for ax in (ax_f, ax_r):
            dz = abs(z - ax)
            if dz <= arch_r:
                return w_rad + sqrt(max(0.0, arch_r * arch_r - dz * dz))
        end_lift = 0.028 * max(0.0, abs(z) - (abs(ax_f) + 0.32))
        return sill_y + end_lift

    def flank(s, z, t):
        h0 = sill_floor(z)
        h1 = belt(z)
        y = h0 + (h1 - h0) * t
        w = width(z)
        lower_tuck = (0.032 if kind == 'hiace' else 0.054) * (1.0 - t) ** 5.0
        upper_tuck = (0.028 if kind in ('hiace', 'prado') else 0.048) * t ** 4.8
        belly = (0.008 if kind == 'hiace' else 0.018) * sin(t * pi)
        arch_lip = 0.0
        lip_amp = 0.032 if kind == 'prado' else 0.020 if kind in ('harrier', 'forester') else 0.015
        for ax in (ax_f, ax_r):
            r = sqrt((z - ax) ** 2 + (y - w_rad) ** 2)
            arch_lip += lip_amp * exp(-((r - (arch_r + 0.016)) / 0.046) ** 2)
        crease = 0.010 * exp(-((t - 0.76) / 0.08) ** 2)
        x = w - lower_tuck - upper_tuck + belly + arch_lip + crease
        return (s * x, y, z)

    zs_set = set(z_f + (z_r - z_f) * u for u in seq(64))
    for ax in (ax_f, ax_r):
        zs_set.update(ax + arch_r * cos(pi * u) for u in seq(32))
        zs_set.update([ax - arch_r - 0.002, ax + arch_r + 0.002])
    zs = sorted(zs_set)
    levels = [0.0, 0.03, 0.08, 0.16, 0.28, 0.42, 0.56, 0.69, 0.80, 0.88, 0.94, 0.98, 1.0]
    us = [sin((u - 0.5) * pi) for u in seq(44)]

    # 1. Body flanks + enclosed wheelhouses + doors + side features
    for s in (-1, 1):
        grid('Paint', zs, levels, lambda z, t: flank(s, z, t), s > 0)

        for ax in (ax_f, ax_r):
            arch = [flank(s, ax + arch_r * cos(pi * u), 0.0) for u in seq(32)]
            tube('Paint', arch, 0.014 if kind != 'prado' else 0.022, 10)
            grid(
                'Rubber',
                range(len(arch)),
                [0.0, 0.5, 1.0],
                lambda i, k: (arch[i][0] * (1.0 - 0.44 * k), arch[i][1] - 0.014 * k, arch[i][2]),
                s < 0,
            )
            inner_x = half_w * 0.55
            grid(
                'Rubber',
                seq(16),
                [0.0, 1.0],
                lambda u, v: (
                    s * inner_x,
                    w_rad + (0.04 + (arch_r - 0.03) * v) * sin(u * pi),
                    ax + (0.04 + (arch_r - 0.03) * v) * cos(u * pi),
                ),
                s > 0,
            )

        # Lower cladding / Ugandan Taxi stripe / Prado running boards
        if kind == 'hiace':
            # Iconic mid-body belt band: Stripe material (blue Ugandan Matatu Taxi belt OR clean body tone)
            stripe_zs = [z_f + 0.14 + (z_r - z_f - 0.28) * u for u in seq(36)]
            grid(
                'Stripe',
                stripe_zs,
                [0.54, 0.66],
                lambda z, t: (flank(s, z, t)[0] + s * 0.0045, flank(s, z, t)[1], z),
                s > 0,
            )
            # Sliding-door horizontal track groove on rear flank (hiace_rear.jpg)
            track_zs = [0.20 + (z_r - 0.24) * u for u in seq(20)]
            tube('Rubber', [(flank(s, z, 0.84)[0] + s * 0.003, flank(s, z, 0.84)[1], z) for z in track_zs], 0.007, 6)
        elif kind == 'harrier':
            # Classic XU30 lower cladding band
            clad_zs = [ax_f + arch_r + 0.02 + (ax_r - ax_f - 2 * arch_r - 0.04) * u for u in seq(22)]
            grid(
                'Stripe',
                clad_zs,
                [0.02, 0.29],
                lambda z, t: (flank(s, z, t)[0] + s * 0.005, flank(s, z, t)[1], z),
                s > 0,
            )
        elif kind == 'prado':
            # Full-length side running boards (prado_front.jpg)
            step_len = (ax_r - ax_f) * 0.5 - arch_r - 0.02
            pod('Trim', s * (half_w + 0.032), sill_y + 0.015, 0.5 * (ax_f + ax_r), 0.088, 0.028, step_len, 0.25)
            pod('Chrome', s * (half_w + 0.112), sill_y + 0.015, 0.5 * (ax_f + ax_r), 0.010, 0.016, step_len * 0.97, 0.3)
            # Rear mudflaps
            pod('Rubber', s * (half_w - 0.08), sill_y - 0.05, ax_r + arch_r + 0.02, 0.125, 0.115, 0.014, 0.3)
        elif kind == 'forester':
            # Lower door protective cladding (forester_front.jpg)
            clad_zs = [ax_f + arch_r + 0.03 + (ax_r - ax_f - 2 * arch_r - 0.06) * u for u in seq(20)]
            grid(
                'Stripe',
                clad_zs,
                [0.04, 0.26],
                lambda z, t: (flank(s, z, t)[0] + s * 0.006, flank(s, z, t)[1], z),
                s > 0,
            )
        else:  # premio
            # Chrome side molding strip (premio_rear.jpg)
            m_zs = [ax_f + arch_r + 0.06 + (ax_r - ax_f - 2 * arch_r - 0.12) * u for u in seq(20)]
            tube('Chrome', [(flank(s, z, 0.28)[0] + s * 0.005, flank(s, z, 0.28)[1], z) for z in m_zs], 0.006, 6)

        # Door shutlines & handles
        door_zs = spec['door_zs']
        for z_d in door_zs:
            tube(
                'Rubber',
                [(flank(s, z_d, t)[0] + s * 0.002, flank(s, z_d, t)[1], z_d) for t in levels],
                0.0032,
                6,
            )
        for z_h in spec['handle_zs']:
            hx, hy, _ = flank(s, z_h, 0.80 if kind != 'hiace' else 0.72)
            h_mat = 'Chrome' if kind in ('premio', 'hiace') else 'Paint' if kind in ('harrier', 'prado') else 'Trim'
            pod('Trim', hx + s * 0.002, hy, z_h, 0.008, 0.026, 0.072, 0.45)
            pod(h_mat, hx + s * 0.016, hy + 0.003, z_h, 0.014, 0.015, 0.078, 0.42)

        # Wing mirrors
        mz = ws_base + (0.05 if kind == 'hiace' else 0.18)
        mx, my, _ = flank(s, mz, 0.98)
        m_mat = 'Chrome' if kind == 'hiace' else 'Paint'
        tube('Trim', [(mx - s * 0.02, my + 0.03, mz), (mx + s * 0.11, my + 0.07, mz + 0.03)], 0.022, 8)
        pod(m_mat, mx + s * 0.15, my + 0.09, mz + 0.03, 0.092, 0.068 if kind in ('hiace', 'prado') else 0.056, 0.058, 0.48)
        pod('Lens', mx + s * 0.155, my + 0.09, mz + 0.078, 0.075, 0.050, 0.014, 0.45)

    # Underbody floor pan
    oval('Rubber', (0.0, sill_y + 0.05, 0.5 * (z_f + z_r)), (half_w * 0.84, 0.06, (z_r - z_f) * 0.47), 16, 8, 0.0, 0.25)

    # 2. Front Nose (-Z) & Rear End (+Z) welded seamlessly at |u| = 1
    nose_depth = spec['nose_depth']
    tail_depth = spec['tail_depth']

    def nose_surface(u, t):
        x1, y1, z1 = flank(1, z_f, t)
        plan_pow = 5.5 if kind in ('hiace', 'prado') else 3.6
        plan_curve = max(0.0, 1.0 - abs(u) ** plan_pow) ** 0.45
        bump_shelf = 0.028 * exp(-((t - 0.36) / 0.16) ** 2)
        prof = nose_depth - 0.038 * (1.0 - t) ** 4.5 - 0.028 * t ** 4.5 + bump_shelf
        # Recessed 3D headlamp pockets in outer upper nose
        au = abs(u)
        lu_lo = 0.50 if kind == 'prado' else 0.54 if kind == 'hiace' else 0.52
        in_u = (1.0 / (1.0 + exp(-(au - lu_lo) / 0.024))) * (1.0 / (1.0 + exp((au - 0.93) / 0.024)))
        in_t = 1.0 / (1.0 + exp(-(t - 0.64) / 0.030))
        pocket = 0.058 * in_u * in_t
        y_crown = (0.018 if kind == 'hiace' else 0.030) * (t ** 2.6) * (1.0 - u * u)
        return (u * x1, y1 + y_crown, z1 - max(0.012, prof * plan_curve - pocket))

    def rear_surface(u, t):
        x1, y1, z1 = flank(1, z_r, t)
        plan_pow = 6.2 if kind in ('hiace', 'prado') else 3.8
        plan_curve = max(0.0, 1.0 - abs(u) ** plan_pow) ** 0.45
        step_shelf = 0.045 * (1.0 / (1.0 + exp((t - 0.46) / 0.055)))
        prof = tail_depth + step_shelf - 0.032 * (1.0 - t) ** 4.5 - 0.018 * t ** 4.5
        y_crown = 0.020 * (t ** 2.6) * (1.0 - u * u)
        return (u * x1, y1 + y_crown, z1 + prof * plan_curve)

    grid('Paint', us, levels, nose_surface, False)
    grid('Paint', us, levels, rear_surface, True)

    # 3. Seamless Welded Bonnet (bonnet(u, 0) === nose_surface(u, 1.0) identically!)
    def bonnet_pt(u, v):
        nx, ny, nz = nose_surface(u, 1.0)
        z = nz + (ws_base - nz) * v
        bw = width(z) - (0.028 if kind in ('hiace', 'prado') else 0.048)
        x = u * (nx + (bw - nx) * v)
        y_end = belt(ws_base) + (0.042 if kind != 'hiace' else 0.022) * (1.0 - u * u)
        crown = (0.032 if kind != 'hiace' else 0.014) * sin(v * pi) * (1.0 - u * u)
        y = ny + (y_end - ny) * v + crown
        # Subaru Forester XT functional intercooler bonnet scoop!
        if kind == 'forester':
            sc_u = exp(-(u / 0.24) ** 4)
            sc_v = exp(-((v - 0.48) / 0.22) ** 4)
            y += 0.072 * sc_u * sc_v
        return (x, y, z)

    grid('Paint', us, seq(16), bonnet_pt, True)

    if kind == 'forester':
        # Dark intake mouth of the XT intercooler scoop
        sx, sy, sz = bonnet_pt(0.0, 0.30)
        pod('Rubber', 0.0, sy + 0.024, sz - 0.03, 0.22, 0.028, 0.038, 0.35)
        pod('Trim', 0.0, sy + 0.028, sz - 0.01, 0.24, 0.034, 0.048, 0.35)

    # 4. Rear Deck / Trunk (Premio saloon only) or Direct Tailgate (SUVs/Wagon/Van)
    if kind == 'premio':
        def deck_pt(u, v):
            rx, ry, rz = rear_surface(u, 1.0)
            z = rear_base + (rz - rear_base) * v
            bw = width(z) - 0.048
            x = u * (bw + (rx - bw) * v)
            y0 = belt(rear_base) + 0.038 * (1.0 - u * u)
            y = y0 + (ry - y0) * v + 0.016 * sin(v * pi) * (1.0 - u * u)
            return (x, y, z)
        grid('Paint', us, seq(10), deck_pt, True)

    # 5. Greenhouse: Roof, Windshield, Rear Window, Side Windows & Pillars
    roof_w = half_w * spec['roof_w_ratio']

    def roof_pt(u, v):
        z = roof_f + (roof_b - roof_f) * v
        taper = 0.028 * (2 * v - 1) ** 2
        x = u * (roof_w - taper)
        arch = (0.042 if kind != 'hiace' else 0.055) * (1.0 - u * u)
        curve = (0.024 if kind != 'hiace' else 0.018) * sin(v * pi)
        return (x, roof_h + arch + curve, z)

    grid('Paint', us, seq(16), roof_pt, True)

    # Windshield (seamless join from bonnet(u, 1) to roof_pt(u, 0))
    def ws_pt(u, v):
        x0, y0, z0 = bonnet_pt(u, 1.0)
        x1, y1, z1 = roof_pt(u, 0.0)
        bulge = (0.032 if kind == 'hiace' else 0.045) * sin(v * pi) * (1.0 - u * u)
        return (x0 + (x1 - x0) * v, y0 + (y1 - y0) * v, z0 + (z1 - z0) * v - bulge)

    grid('Glass', us, seq(10), ws_pt, False)

    # Rear Window (joins roof_pt(u, 1) to trunk/tailgate)
    def rw_pt(u, v):
        x0, y0, z0 = roof_pt(u, 1.0)
        if kind == 'premio':
            x1, y1, z1 = (u * (width(rear_base) - 0.048), belt(rear_base) + 0.038 * (1.0 - u * u), rear_base)
        else:
            x1, y1, z1 = rear_surface(u, 1.0)
        bulge = 0.026 * sin(v * pi) * (1.0 - u * u)
        return (x0 + (x1 - x0) * v, y0 + (y1 - y0) * v, z0 + (z1 - z0) * v + bulge)

    grid('Glass', us, seq(10), rw_pt, True)

    # Side Greenhouse Glass + A/B/C/D Pillars
    for s in (-1, 1):
        # Continuous dark-tinted side greenhouse plane recessed 1.4 cm inside pillars
        def side_win(u, v):
            z_lo = ws_base + (rear_base - ws_base) * u
            z_hi = roof_f + (roof_b - roof_f) * u
            z = z_lo + (z_hi - z_lo) * v
            bx, by, _ = flank(s, max(z_f, min(z_r, z_lo)), 1.0)
            rx, ry, _ = roof_pt(s, u)
            # HiAce front-door dipped window belt
            y_lo = by + (0.015 if kind != 'hiace' else -0.045 * exp(-((u - 0.08) / 0.10) ** 2))
            x = bx + (rx - bx) * v - s * 0.014
            y = y_lo + (ry - y_lo) * v
            return (x, y, z)

        grid('Glass', seq(24), seq(6), side_win, s > 0)

        # Body-colored A-pillar, roof cantrail, and D/C pillar framing
        a_path = [ws_pt(s * 0.99, v) for v in seq(8)]
        tube('Paint', a_path, 0.034 if kind != 'hiace' else 0.040, 8)
        cant_path = [roof_pt(s * 0.99, v) for v in seq(12)]
        tube('Paint', cant_path, 0.032, 8)
        d_path = [rw_pt(s * 0.99, v) for v in seq(8)]
        tube('Paint', d_path, 0.042 if kind in ('harrier', 'prado') else 0.036, 8)

        # Gloss-black B-pillar & C-pillar window dividers (plus signature forward-swept painted Harrier C-pillar!)
        for u_p, p_mat, p_rad in spec['pillars']:
            p_path = [side_win(u_p, v) for v in seq(6)]
            p_path = [(px + s * 0.012, py, pz) for px, py, pz in p_path]
            tube(p_mat, p_path, p_rad, 8)

        # Harrier signature thick body-colored forward-swept C-pillar panel
        if kind == 'harrier':
            grid(
                'Paint',
                [0.64, 0.77],
                seq(6),
                lambda u, v: (
                    side_win(u - 0.06 * v, v)[0] + s * 0.016,
                    side_win(u - 0.06 * v, v)[1],
                    side_win(u - 0.06 * v, v)[2],
                ),
                s > 0,
            )

        # Roof rails on Forester XT & Land Cruiser Prado (forester_front.jpg, prado_front.jpg)
        if kind in ('forester', 'prado'):
            rail_r = 0.018 if kind == 'prado' else 0.014
            rail_h = 0.052 if kind == 'prado' else 0.038
            r_pts = []
            for v in seq(14):
                rx, ry, rz = roof_pt(s * 0.88, 0.08 + 0.84 * v)
                lift = rail_h * sin(v * pi) ** 0.35
                r_pts.append((rx, ry + lift, rz))
            tube('Trim', r_pts, rail_r, 8)

    # Rear roof spoiler + third BrakeBar on Forester, Harrier, Prado, HiAce
    if kind in ('forester', 'harrier', 'prado', 'hiace'):
        sp_z = roof_b + 0.055
        sp_y = roof_h + 0.025
        pod('Paint', 0.0, sp_y, sp_z, roof_w * 0.90, 0.032, 0.095 if kind != 'hiace' else 0.055, 0.42)
        pod('BrakeBar', 0.0, sp_y - 0.012, sp_z + 0.072, 0.16, 0.014, 0.016, 0.35)
    else:  # premio saloon rear parcel-shelf third brake bar
        pod('BrakeBar', 0.0, belt(rear_base) + 0.055, rear_base - 0.08, 0.17, 0.016, 0.018, 0.35)

    # Interior seats & dashboard silhouette visible subtly through glass
    pod('Leather', 0.0, belt_base - 0.08, ws_base + 0.25, half_w * 0.72, 0.16, 0.24, 0.35)
    for sx in (-0.34, 0.34):
        pod('Leather', sx, belt_base + 0.04, ws_base + 0.92, 0.20, 0.32, 0.14, 0.48)
        pod('Leather', sx, belt_base + 0.36, ws_base + 0.98, 0.11, 0.11, 0.08, 0.6)

    # 6. Front Grille, Recessed Headlamps, Indicators & Lower Air Dams (Real Photo Details!)
    gx, gy, gz = nose_surface(0.0, 0.74)
    gr_w = half_w * spec['grille_w']
    gr_h = spec['grille_h']
    # Grille dark cavity + chrome surround
    pod('Rubber', 0.0, gy, gz + 0.008, gr_w, gr_h, 0.036, 0.28)
    pod('Chrome', 0.0, gy + gr_h * 0.94, gz - 0.008, gr_w * 1.02, 0.016, 0.022, 0.35)
    pod('Chrome', 0.0, gy - gr_h * 0.94, gz - 0.004, gr_w * 0.92, 0.013, 0.018, 0.35)
    if kind in ('prado', 'harrier'):
        # Signature vertical chrome tooth slats (Land Cruiser Prado J120 & Harrier XU30!)
        n_bars = 7 if kind == 'prado' else 9
        for i in range(n_bars):
            u_b = -0.82 + 1.64 * i / (n_bars - 1)
            pod('Chrome', u_b * gr_w, gy, gz - 0.006, 0.015 if kind == 'prado' else 0.010, gr_h * 0.88, 0.020, 0.35)
    else:
        # Horizontal slats (Premio 4 slats, Forester 2 bold bars, HiAce 2 wide bars)
        n_slats = 4 if kind == 'premio' else 2
        for i in range(n_slats):
            y_off = -gr_h * 0.45 + (gr_h * 0.90) * i / max(1, n_slats - 1)
            bar_mat = 'Chrome' if kind in ('premio', 'hiace') else 'Trim'
            pod(bar_mat, 0.0, gy + y_off, gz - 0.006, gr_w * 0.92, 0.015 if n_slats == 2 else 0.009, 0.018, 0.35)

    # Lower bumper air intake dam + fog light pods
    lx, ly, lz = nose_surface(0.0, 0.26)
    pod('Rubber', 0.0, ly, lz + 0.004, half_w * 0.54, 0.072 if kind != 'hiace' else 0.088, 0.032, 0.28)
    for j in (-0.022, 0.022):
        pod('Trim', 0.0, ly + j, lz - 0.008, half_w * 0.50, 0.009, 0.014, 0.35)

    # Headlamps (distinct BeamL / BeamR + SignalL / SignalR + clear outer Lens!)
    for s in (-1, 1):
        hx, hy, hz = nose_surface(s * 0.72, 0.76)
        beam_mat = 'BeamL' if s < 0 else 'BeamR'
        sig_mat = 'SignalL' if s < 0 else 'SignalR'
        hl_w = spec['hl_w']
        hl_h = spec['hl_h']
        # Chrome reflector bowl inside carved pocket
        pod('Chrome', hx, hy, hz + 0.010, hl_w, hl_h, 0.044, 0.38, 0.24 * s)
        # Main projector bulb + inner high-beam reflector
        pod(beam_mat, hx - s * hl_w * 0.22, hy, hz - 0.010, hl_w * 0.42, hl_h * 0.58, 0.026, 0.55, 0.18 * s)
        pod(sig_mat, hx + s * hl_w * 0.48, hy - hl_h * 0.08, hz + 0.018, hl_w * 0.24, hl_h * 0.48, 0.028, 0.48, 0.32 * s)
        # Flush clear outer headlamp lens
        pod('Lens', hx, hy, hz - 0.020, hl_w * 1.06, hl_h * 1.06, 0.032, 0.38, 0.24 * s)
        # Lower bumper fog lamp pod
        fx, fy, fz = nose_surface(s * 0.74, 0.27)
        pod('Rubber', fx, fy, fz + 0.004, 0.088, 0.056, 0.026, 0.42, 0.26 * s)
        pod('Chrome', fx, fy, fz - 0.006, 0.048, 0.044, 0.018, 0.55, 0.20 * s)
        pod('Lens', fx, fy, fz - 0.014, 0.052, 0.046, 0.016, 0.55, 0.20 * s)

    # 7. Rear Tail Lamps, Chrome Garnish, Exhaust & Prado Tailgate Spare Wheel
    for s in (-1, 1):
        if kind in ('hiace', 'prado', 'forester'):
            # Tall vertical corner tail lamps (hiace_rear.jpg, prado_front.jpg, forester_rear.jpg)
            tx, ty, tz = rear_surface(s * 0.84, 0.78)
            tl_h = 0.21 if kind == 'hiace' else 0.175
            tl_w = 0.095 if kind == 'hiace' else 0.115
            pod('Rear', tx, ty + tl_h * 0.26, tz + 0.012, tl_w, tl_h * 0.56, 0.036, 0.38, -0.26 * s)
            pod('Stop', tx, ty + tl_h * 0.24, tz + 0.022, tl_w * 0.64, tl_h * 0.34, 0.026, 0.48, -0.22 * s)
            pod('Chrome', tx, ty - tl_h * 0.16, tz + 0.016, tl_w * 0.86, tl_h * 0.24, 0.028, 0.38, -0.24 * s)
            pod('Rear', tx, ty - tl_h * 0.52, tz + 0.014, tl_w * 0.90, tl_h * 0.24, 0.028, 0.38, -0.24 * s)
            pod('Lens', tx, ty, tz + 0.030, tl_w * 1.04, tl_h * 0.96, 0.024, 0.38, -0.26 * s)
        else:
            # Horizontal wrap-around ruby/clear tail lamps (Premio & Harrier)
            tx, ty, tz = rear_surface(s * 0.72, 0.78)
            tl_w = 0.22
            tl_h = 0.092
            pod('Rear', tx, ty, tz + 0.014, tl_w, tl_h, 0.040, 0.38, -0.22 * s)
            pod('Stop', tx - s * 0.03, ty + 0.012, tz + 0.024, tl_w * 0.62, tl_h * 0.48, 0.026, 0.46, -0.18 * s)
            pod('Chrome', tx - s * 0.06, ty - 0.022, tz + 0.022, tl_w * 0.42, tl_h * 0.26, 0.024, 0.36, -0.15 * s)
            pod('Lens', tx, ty, tz + 0.032, tl_w * 1.04, tl_h * 1.04, 0.022, 0.38, -0.22 * s)

    # Chrome tailgate licence garnish bar (Premio, HiAce, Harrier)
    if kind in ('premio', 'hiace', 'harrier'):
        _, py, pz = rear_surface(0.0, 0.66)
        pod('Chrome', 0.0, py + 0.065, pz + 0.018, 0.29, 0.018, 0.018, 0.35)

    # Prado J120 signature tailgate-mounted full-size spare tyre hard cover (prado_front.jpg!)
    if kind == 'prado':
        _, sy, sz = rear_surface(0.18, 0.66)
        # Offset slightly right (+0.14 m) just like real J120 TX so yellow plate sits cleanly on the left!
        pod('Paint', 0.14, sy + 0.04, sz + 0.145, 0.395, 0.395, 0.145, 0.56)
        pod('Trim', 0.14, sy + 0.04, sz + 0.055, 0.405, 0.405, 0.065, 0.55)
        pod('Chrome', 0.14, sy + 0.04, sz + 0.285, 0.125, 0.042, 0.012, 0.35)

    # HiAce rear parking under-mirror on top-left corner (hiace_rear.jpg)
    if kind == 'hiace':
        mx, my, mz = roof_pt(-0.74, 1.0)
        tube('Trim', [(mx, my - 0.02, mz + 0.02), (mx - 0.06, my - 0.12, mz + 0.16)], 0.012, 6)
        pod('Trim', mx - 0.07, my - 0.16, mz + 0.18, 0.068, 0.052, 0.032, 0.45)

    # Exhaust pipe tip
    ex_x = 0.48 if kind != 'prado' else 0.54
    pod('Chrome', ex_x, sill_y + 0.02, z_r + tail_depth * 0.72, 0.040 if kind == 'forester' else 0.030, 0.036, 0.085, 0.6)
    pod('Rubber', ex_x, sill_y + 0.02, z_r + tail_depth * 0.72 + 0.06, 0.032 if kind == 'forester' else 0.022, 0.028, 0.03, 0.6)

    # 8. Build the Wheel asset
    build_wheel(w_rad, spec['tyre_w'], spec['spokes'])

    out_path = root / 'public' / 'rally' / f"{spec['file']}.glb"
    mesh.build(palette)
    mesh.export_glb(out_path, palette)
    print(f"Built {out_path.name}: {out_path.stat().st_size / 1024:.1f} KB")


SPECS = [
    dict(
        kind='premio',
        file='premio-t260',
        paint='eceee8',
        stripe='c8ced6',
        rim='cfd5dd',
        front=1.35,
        rear=1.35,
        radius=0.312,
        tyre_w=0.205,
        spokes=10,
        z_f=-2.08,
        z_r=2.10,
        nose_depth=0.22,
        tail_depth=0.18,
        half_w=0.855,
        sill_y=0.175,
        belt_base=0.915,
        roof_h=1.455,
        roof_w_ratio=0.77,
        ws_base=-0.94,
        roof_f=-0.26,
        roof_b=0.88,
        rear_base=1.64,
        grille_w=0.40,
        grille_h=0.105,
        hl_w=0.22,
        hl_h=0.088,
        door_zs=[-0.86, 0.08, 1.02],
        handle_zs=[-0.04, 0.86],
        pillars=[(0.48, 'Trim', 0.028), (0.86, 'Trim', 0.022)],
    ),
    dict(
        kind='forester',
        file='forester-sg5',
        paint='1646a8',
        stripe='232933',
        rim='e0a83e',
        front=1.265,
        rear=1.26,
        radius=0.334,
        tyre_w=0.215,
        spokes=5,
        z_f=-1.98,
        z_r=2.04,
        nose_depth=0.20,
        tail_depth=0.17,
        half_w=0.875,
        sill_y=0.225,
        belt_base=0.975,
        roof_h=1.565,
        roof_w_ratio=0.81,
        ws_base=-0.88,
        roof_f=-0.24,
        roof_b=1.48,
        rear_base=2.04,
        grille_w=0.38,
        grille_h=0.108,
        hl_w=0.21,
        hl_h=0.098,
        door_zs=[-0.82, 0.06, 0.96],
        handle_zs=[-0.06, 0.82],
        pillars=[(0.38, 'Trim', 0.028), (0.72, 'Trim', 0.028)],
    ),
    dict(
        kind='harrier',
        file='harrier-xu30',
        paint='f0f1ec',
        stripe='b8b4a6',
        rim='cfd5dc',
        front=1.358,
        rear=1.357,
        radius=0.358,
        tyre_w=0.235,
        spokes=5,
        z_f=-2.10,
        z_r=2.14,
        nose_depth=0.22,
        tail_depth=0.18,
        half_w=0.925,
        sill_y=0.245,
        belt_base=1.055,
        roof_h=1.665,
        roof_w_ratio=0.79,
        ws_base=-0.94,
        roof_f=-0.22,
        roof_b=1.38,
        rear_base=2.14,
        grille_w=0.40,
        grille_h=0.118,
        hl_w=0.23,
        hl_h=0.102,
        door_zs=[-0.86, 0.06, 1.00],
        handle_zs=[-0.05, 0.88],
        pillars=[(0.38, 'Trim', 0.028)],
    ),
    dict(
        kind='hiace',
        file='hiace-h200',
        paint='f2f3ee',
        stripe='1152a8',
        rim='c8cfd6',
        front=1.32,
        rear=1.25,
        radius=0.338,
        tyre_w=0.205,
        spokes=6,
        z_f=-2.08,
        z_r=2.18,
        nose_depth=0.16,
        tail_depth=0.14,
        half_w=0.86,
        sill_y=0.215,
        belt_base=1.10,
        roof_h=1.96,
        roof_w_ratio=0.89,
        ws_base=-1.92,
        roof_f=-1.36,
        roof_b=1.96,
        rear_base=2.18,
        grille_w=0.45,
        grille_h=0.128,
        hl_w=0.19,
        hl_h=0.135,
        door_zs=[-0.68, 0.42],
        handle_zs=[-0.82, 0.30],
        pillars=[(0.26, 'Paint', 0.036), (0.60, 'Trim', 0.022)],
    ),
    dict(
        kind='prado',
        file='prado-j120',
        paint='c9cfd4',
        stripe='5c636b',
        rim='cfd5dd',
        front=1.395,
        rear=1.395,
        radius=0.388,
        tyre_w=0.265,
        spokes=6,
        z_f=-2.08,
        z_r=2.14,
        nose_depth=0.21,
        tail_depth=0.16,
        half_w=0.94,
        sill_y=0.295,
        belt_base=1.16,
        roof_h=1.855,
        roof_w_ratio=0.83,
        ws_base=-0.92,
        roof_f=-0.30,
        roof_b=1.74,
        rear_base=2.14,
        grille_w=0.42,
        grille_h=0.145,
        hl_w=0.21,
        hl_h=0.125,
        door_zs=[-0.86, 0.08, 1.04],
        handle_zs=[-0.04, 0.90],
        pillars=[(0.36, 'Trim', 0.030), (0.68, 'Trim', 0.030)],
    ),
]

if __name__ == '__main__':
    for s in SPECS:
        build_vehicle(s)
