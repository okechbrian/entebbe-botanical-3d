"""Build the authentic 2006 five-door VW Polo 9N3 1.6 BTS Automatic for Red Earth Rally.
Run with either `python scripts/polo.py` (pure-Python glTF 2.0 .glb export)
or `blender -b -P scripts/polo.py` (exports both .glb and editable Polo9N3.blend).
Dimensions in metres. Input axes match Three.js (X right, Y up, -Z forward).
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
    'Onyx': '151922', 'Glass': '31435a', 'Rubber': '101319', 'Chrome': 'd7dce0',
    'Trim': '292d32', 'Rear': '900317', 'Stop': 'ce0a13', 'BrakeBar': 'ea2022',
    'Lens': 'b6ced9', 'BeamL': 'fff9de', 'BeamR': 'fff9de',
    'SignalL': 'bc641e', 'SignalR': 'bc641e', 'Cloth': '454852', 'Leather': '232731',
    'Tyre': '202022', 'Alloy': 'c3c8d0', 'Rotor': '77797c', 'Tread': '151518',
}


# Continuous 9N3 shoulder line, crisp crease, and rolled wheel arches.
def belt(z):
    return 0.931 + 0.036 * z - 0.132 * max(0, -z - 0.91) - 0.052 * max(0, z - 1.42)


def width(z):
    return 0.825 - 0.038 * (z / 1.8) ** 6 + 0.012 * exp(-((abs(z) - 1.23) / 0.35) ** 2)


def bottom(z):
    dz = abs(abs(z) - 1.227)
    return 0.294 + sqrt(max(0, 0.343 ** 2 - dz ** 2)) if dz <= 0.343001 else 0.17


def flank(s, z, t):
    h = bottom(z)
    y = h + (belt(z) - h) * t
    bulge = 0.021 * exp(-((sqrt((abs(z) - 1.227) ** 2 + (y - 0.294) ** 2) - 0.35) / 0.04) ** 2)
    # Crisp 9N3 shoulder line at handle height and subtle concave rocker panel.
    shoulder = 0.011 * exp(-((y - 0.785 - 0.033 * z) / 0.046) ** 2)
    rocker = 0.016 * exp(-((y - 0.354) / 0.088) ** 2) * exp(-(z / 0.854) ** 6)
    x = width(z) - 0.051 * (1 - t) ** 7 - 0.062 * t ** 8 + 0.009 * sin(t * pi) + bulge + (shoulder - rocker) * sin(pi * t)
    return (s * x, y, z)


levels = [0, 0.025, 0.06, 0.12, 0.22, 0.36, 0.49, 0.6, 0.73, 0.8, 0.86, 0.9, 0.94, 0.97, 0.99, 1]
zs = set([-1.8 + 3.6 * i / 60 for i in range(61)])
for a in [-1.227, 1.227]:
    zs.update(a + 0.343 * cos(t * pi) for t in seq(38))
    zs.update([a - 0.345, a + 0.345])

for s in [-1, 1]:
    grid('Onyx', sorted(zs), levels, lambda z, t: flank(s, z, t), s > 0)
    for a in [-1.227, 1.227]:
        arch = [flank(s, a + 0.343 * cos(t * pi), 0) for t in seq(38)]
        tube('Onyx', arch, 0.013)
        grid('Rubber', range(len(arch)), [0, 1], lambda i, k: (arch[i][0] * (1 - 0.38 * k), *arch[i][1:]), s < 0)
    # Five-door shutlines
    for z in [-0.838, 0.195, 1.128]:
        tube('Rubber', [
            (x + s * 0.002, y, Z) for x, y, Z in [
                flank(s, z - (0.275 * (1 - t) ** 2 if z > 1 else 0.035 * sin(t * pi)), t) for t in levels
            ]
        ], 0.0038)
    # Crisp 9N3 body-colored pull door handles (tighter super-ellipsoid profile)
    for z in [0.035, 0.94]:
        oval('Trim', (s * 0.832, 0.805 + 0.035 * z, z), (0.009, 0.038, 0.082), power=0.42)
        oval('Onyx', (s * 0.850, 0.816 + 0.035 * z, z), (0.017, 0.016, 0.082), power=0.40)
        tube('Chrome', [(s * 0.866, 0.822 + 0.035 * z, z - 0.062), (s * 0.866, 0.822 + 0.035 * z, z + 0.052)], 0.0024)
    # Crisp body-side rub strip & lower sill trim (no pre-facelift 9N fender repeaters!)
    oval('Trim', (s * 0.836, 0.456, 0), (0.010, 0.020, 0.848), power=0.22)
    oval('Onyx', (s * 0.794, 0.185, 0), (0.035, 0.029, 0.871), power=0.30)


# Radiused 9N3 bumper corners and sculpted V-crease hood.
us = [sin(pi * (u - 0.5)) for u in seq(44)]


def end(s, u, t):
    x, y, z = flank(1, s * 1.8, t)
    depth = 0.158 - 0.042 * (1 - t) ** 6 - 0.024 * t ** 9 + 0.022 * exp(-((t - 0.36) / 0.088) ** 2)
    return (u * x, y + 0.039 * t ** 4 * (1 - u * u), z + s * depth * max(0, 1 - u ** 4) ** 0.42)


for s in [-1, 1]:
    grid('Onyx', us, levels, lambda u, t: end(s, u, t), s < 0)

    def deck(u, v):
        x, y, z = end(s, u, 1)
        Z = s * 1.8 * (1 - v) + (-0.99 if s < 0 else 1.77) * v
        X, Y, _ = flank(1, Z, 1)
        crown = (1 - u * u) * (0.039 + 0.026 * sin(v * pi))
        if s < 0:
            # 2006 9N3 signature V-shaped hood power-dome creases sweeping from A-pillars to grille
            v_line = 0.45 + 0.33 * v
            v_ridge = 0.021 * exp(-((abs(u) - v_line) / 0.085) ** 2) * sin(v * pi)
            center_dome = 0.009 * max(0, 1 - (abs(u) / max(0.05, v_line)) ** 2) * sin(v * pi)
            crown += v_ridge + center_dome
        return (u * X, Y + crown, Z + (z - s * 1.8) * (1 - v) + s * 0.034 * (1 - u * u) * v)

    grid('Onyx', us, seq(20), deck, s < 0)
    for side in [-1, 1]:
        if s < 0:
            # Crisp hood V-crease shutline & character line
            tube('Rubber', [deck(side * (0.45 + 0.33 * t), t) for t in seq(22)], 0.0036)
    if s < 0:
        # 2006 9N3 corner rub-strips frame the outer bumper cheeks without cutting a seam through the V-mask nose
        for side in [-1, 1]:
            cheek_us = [side * (0.42 + 0.56 * q) for q in seq(14)]
            tube('Trim', [end(s, u, 0.42) for u in cheek_us], 0.017, 10)
    else:
        tube('Trim', [end(s, u, 0.42) for u in us], 0.019, 12)
    tube('Rubber', [end(s, u, 0.035) for u in us], 0.031, 10)


# Tapered greenhouse + 2006 9N3 aerodynamic wing mirrors with integrated turn-signal strips!
def rail(z):
    return 1.404 - 0.052 * (z - 0.51) ** 2


def side(s, z, t):
    y = belt(z) * (1 - t) + rail(z) * t
    x = (width(z) - 0.062) * (1 - t) + (0.635 - 0.018 * (z - 0.51) ** 2) * t + 0.023 * sin(pi * t)
    return s * x, y, z


def ends(t):
    return -0.99 + 0.684 * t - 0.028 * sin(pi * t), 1.77 - 0.347 * t + 0.028 * sin(pi * t)


def pane(s, u, t):
    z = ends(t)[s > 0]
    x, y, _ = side(1, z, t)
    return x * u, y + (0.039 + 0.013 * t) * (1 - u * u) + 0.014 * sin(t * pi) * (1 - u * u), z + s * (1 - u * u) * (0.034 + 0.062 * sin(t * pi))


for s in [-1, 1]:
    for a, b, mat in [(0, 0.048, 'Onyx'), (0.048, 0.074, 'Rubber'), (0.074, 0.91, 'Glass'), (0.91, 0.933, 'Rubber'), (0.933, 1, 'Onyx')]:
        ts = [a + (b - a) * i for i in seq(14 if mat == 'Glass' else 3)]
        for lo, hi, finish in [(-1, -0.954, 'Onyx'), (-0.954, -0.928, 'Rubber'), (-0.928, 0.928, mat), (0.928, 0.954, 'Rubber'), (0.954, 1, 'Onyx')]:
            grid(finish, [lo + (hi - lo) * q for q in seq(24 if hi - lo > 1 else 2)], ts, lambda u, t: pane(s, u, t), s < 0)

    def splits(t):
        f, r = ends(t)
        return [f, f + 0.079, f + 0.098, 0.146, 0.249, 1.169 - 0.065 * t, 1.198 - 0.065 * t, 1.43 - 0.155 * t, 1.454 - 0.155 * t, r]

    for i, mat in enumerate(['Onyx', 'Rubber', 'Glass', 'Rubber', 'Glass', 'Rubber', 'Glass', 'Rubber', 'Onyx']):
        for a, b, m in [(0, 0.049, 'Onyx'), (0.049, 0.077, 'Rubber'), (0.077, 0.9, mat), (0.9, 0.926, 'Rubber'), (0.926, 1, 'Onyx')]:
            def point(u, t):
                aa, bb = splits(t)[i:i + 2]
                return side(s, aa + (bb - aa) * u, t)
            grid(m, seq(10 if mat == 'Glass' else 3), [a + (b - a) * q for q in seq(10 if b - a > 0.5 else 2)], point, s > 0)

    tube('Onyx', [side(s, ends(t)[0], t) for t in seq(16)], 0.019)
    tube('Onyx', [side(s, ends(t)[1], t) for t in seq(16)], 0.021)

    # 2006 9N3 Wing Mirror housing with integrated flush outer turn-signal strip (SignalL/SignalR)
    sig_mat = 'SignalL' if s < 0 else 'SignalR'
    tube('Rubber', [(s * 0.742, 0.942, -0.738), (s * 0.858, 0.978, -0.692)], 0.027)
    oval('Onyx', (s * 0.896, 1.002, -0.706), (0.108, 0.056, 0.074), power=0.52)
    oval('Trim', (s * 0.896, 0.955, -0.706), (0.098, 0.016, 0.066), power=0.45)
    # Signature 9N3 clear/amber mirror blinker strip wrapping the leading/outer cap
    tube(sig_mat, [
        (s * 0.818, 0.972, -0.768),
        (s * 0.905, 0.974, -0.780),
        (s * 0.988, 0.976, -0.742),
        (s * 1.002, 0.978, -0.692),
    ], 0.0085, 8)
    tube('Lens', [
        (s * 0.822, 0.972, -0.774),
        (s * 0.908, 0.974, -0.786),
        (s * 0.994, 0.976, -0.746),
        (s * 1.008, 0.978, -0.694),
    ], 0.006, 8)
    oval('Lens', (s * 0.902, 1.000, -0.648), (0.090, 0.044, 0.020), power=0.55)


def roof(u, v):
    f, r = ends(1)
    x, y, z = side(1, f + (r - f) * v, 1)
    return (u * x, y + 0.052 * (1 - u * u), z + 0.034 * (2 * v - 1) * (1 - u * u))


grid('Onyx', us, seq(26), roof, True)
# Roof bee-sting aerial & tailgate upper spoiler with high-level brake bar
tube('Rubber', [(0, 1.436, 1.138), (0, 1.612, 1.493)], 0.006)
oval('Rubber', (0, 1.441, 1.133), (0.03, 0.022, 0.052))
oval('Onyx', (0, 1.372, 1.483), (0.63, 0.031, 0.082), power=0.45)
oval('BrakeBar', (0, 1.364, 1.563), (0.204, 0.014, 0.008), power=0.40)
tube('Rubber', [pane(1, -0.65 * u, 0.142 + 0.059 * u) for u in seq(14)], 0.012)


# Seat silhouettes, headrests, dash, center console & parcel shelf behind tinted glass.
oval('Rubber', (0, 0.225, 0), (0.625, 0.076, 1.73), power=0.26)
oval('Leather', (0, 0.842, -0.74), (0.744, 0.111, 0.257), power=0.42)
oval('Leather', (0, 0.929, 1.49), (0.69, 0.072, 0.284), power=0.42)
oval('Leather', (0, 0.649, 0.431), (0.719, 0.203, 1.027), power=0.34)
for s in [-1, 1]:
    for z in [0.239, 1.149]:
        oval('Leather', (s * 0.354, 0.832, z), (0.26, 0.248, 0.094), power=0.56)
        oval('Cloth', (s * 0.354, 1.159, z + 0.026), (0.144, 0.101, 0.077), power=0.58)
        for x in [0.295, 0.413]:
            tube('Chrome', [(s * x, 1.01, z), (s * x, 1.133, z + 0.02)], 0.008)
tube('Leather', [(0.355 + 0.177 * cos(t * pi * 2), 0.994 + 0.161 * sin(t * pi * 2), -0.443 - 0.071 * sin(t * pi * 2)) for t in seq(36)], 0.018)


# 2006 9N3 Facelift Front Headlamps (Angular Clear Lens + Lower Circular Teardrop Dip)
# & 2006 9N3 Single-Large-Circle Wraparound Tail Lamps.
for s in [-1, 1]:
    signal = 'SignalL' if s < 0 else 'SignalR'
    beam = 'BeamL' if s < 0 else 'BeamR'

    # Angular main headlamp housing + lower-outer teardrop circular dip into bumper
    oval('Rubber', (s * 0.555, 0.664, -1.918), (0.224, 0.094, 0.044), slope=0.33 * s, power=0.34)
    oval('Chrome', (s * 0.555, 0.664, -1.929), (0.214, 0.086, 0.040), slope=0.33 * s, power=0.38)
    # Teardrop circular lower dip beneath main outer H7 reflector (signature 9N3 silhouette!)
    oval('Rubber', (s * 0.618, 0.612, -1.916), (0.098, 0.088, 0.036), slope=0.33 * s, power=0.92)
    oval('Chrome', (s * 0.618, 0.612, -1.926), (0.090, 0.080, 0.034), slope=0.33 * s, power=0.92)

    # Outer main H7 low-beam bowl (recessed behind clear polycarbonate lens, never protruding!) + inner high-beam bowl
    for x, y_c, r in [(0.618, 0.634, 0.078), (0.445, 0.666, 0.061)]:
        z_lens = -1.946 + (x - 0.54) * 0.33
        for scale, recess, mat in [(0.98, 0.028, 'Trim'), (0.90, 0.022, 'Chrome'), (0.74, 0.016, 'Lens'), (0.56, 0.011, beam), (0.29, 0.007, 'Chrome')]:
            oval(mat, (s * x, y_c, z_lens + recess), (r * scale, r * scale, 0.011), slope=0.33 * s)

    # Integrated upper-outer headlamp indicator reflector (recessed behind cover)
    oval(signal, (s * 0.724, 0.706, -1.894), (0.030, 0.040, 0.011), slope=0.33 * s, power=0.45)
    # Flush clear angular outer polycarbonate headlamp cover + teardrop glass lobe
    oval('Lens', (s * 0.555, 0.665, -1.948), (0.222, 0.094, 0.046), slope=0.33 * s, power=0.38)
    oval('Lens', (s * 0.618, 0.614, -1.941), (0.094, 0.084, 0.036), slope=0.33 * s, power=0.90)

    # Lower bumper outer fog-lamp bezel (crisp 3-slat dark surround + round fog lamp)
    oval('Rubber', (s * 0.562, 0.308, -1.936), (0.168, 0.066, 0.028), slope=0.20 * s, power=0.32)
    oval('Chrome', (s * 0.570, 0.308, -1.958), (0.046, 0.046, 0.010), slope=0.20 * s)
    oval('Lens', (s * 0.570, 0.308, -1.968), (0.041, 0.041, 0.012), slope=0.20 * s)

    # OEM 2006 9N3 Rear Tail-Lamp Cluster: recessed inner reflector bowls behind a flush sculpted outer red/clear lens
    oval('Rear', (s * 0.636, 0.796, 1.912), (0.142, 0.194, 0.056), slope=-s * 0.336, power=0.34)
    for r, recess, mat in [
        (0.104, 0.022, 'Trim'),
        (0.096, 0.017, 'Stop'),
        (0.066, 0.013, 'Chrome'),
        (0.052, 0.009, signal),
        (0.030, 0.005, 'Lens'),
    ]:
        oval(mat, (s * 0.634, 0.838, 1.962 - recess), (r, r, 0.011), slope=-s * 0.336)
    # Flush outer translucent red/clear polycarbonate tail-lamp cover
    oval('Lens', (s * 0.636, 0.796, 1.964), (0.138, 0.188, 0.022), slope=-s * 0.336, power=0.36)
    # Lower horizontal red brake/reflector segment beneath the big circle
    oval('Stop', (s * 0.635, 0.678, 1.975), (0.106, 0.042, 0.011), slope=-s * 0.336, power=0.35)
    for j in range(5):
        y = 0.652 + j * 0.013
        tube('Rear', [(s * x, y, 1.992 - 0.336 * (x - 0.636)) for x in [0.548, 0.720]], 0.0018, 5)
    # Lower rear bumper red reflector strip
    oval('Rear', (s * 0.623, 0.303, 1.936), (0.098, 0.017, 0.016), slope=-s * 0.24, power=0.32)
    # Tailgate shutline
    tube('Rubber', [(s * 0.508, 0.977, 1.937), (s * 0.493, 0.58, 1.955), (s * 0.46, 0.554, 1.955), (0, 0.554, 1.96)], 0.0048)

# Crisp rear bumper step, lower valence & tailgate handle recess
tube('Trim', [(u * 0.74, 0.517, 1.973 - 0.053 * u ** 4) for u in us], 0.011)
tube('Onyx', [(u * 0.73, 0.372, 1.97 - 0.054 * u ** 4) for u in us], 0.017)
for s in [-1, 1]:
    tube('Trim', [(s * 0.59, 0.231, 1.934), (s * 0.4, 0.21, 1.949), (0, 0.206, 1.952)], 0.017)
oval('Trim', (0, 0.647, 1.956), (0.299, 0.083, 0.012), power=0.32)
oval('Trim', (0, 0.741, 1.965), (0.12, 0.018, 0.012), power=0.38)
# Single left-hand chrome exhaust tailpipe
oval('Chrome', (-0.487, 0.175, 1.932), (0.047, 0.036, 0.078))
oval('Rubber', (-0.487, 0.175, 2.002), (0.041, 0.031, 0.014))


# Signature 2006 9N3 V-Mask Trapezoidal Upper Grille + Lower Center Bumper Intake
def grille_pt(u, v):
    # v=0 bottom (narrower), v=1 top (wider) forming the signature VW 9N3 V-trapezoid
    w = 0.295 + 0.095 * v
    y = 0.525 + 0.215 * v
    z = -1.962 + 0.022 * (u * u) - 0.018 * v
    return (u * w, y, z)


grid('Rubber', [u for u in seq(20) for u in [u * 2 - 1]], seq(8), grille_pt, True)
# Bold 2006 9N3 Highline Chrome V-Mask surround (clean trapezoidal surround without lower bumper seam)
for s in [-1, 1]:
    tube('Chrome', [grille_pt(s * 0.99, v) for v in seq(10)], 0.011, 10)
tube('Chrome', [grille_pt(u * 2 - 1, 1.0) for u in seq(16)], 0.011, 10)
tube('Chrome', [grille_pt(u * 2 - 1, 0.0) for u in seq(16)], 0.010, 10)
# Four horizontal 9N3 radiator grille slats with bright chrome leading-edge bars
for row in [0.18, 0.40, 0.62, 0.82]:
    tube('Chrome', [grille_pt((u * 2 - 1) * 0.95, row) for u in seq(18)], 0.007, 8)
# Lower center slatted bumper intake & front plate plinth
oval('Rubber', (0, 0.305, -1.968), (0.378, 0.072, 0.024), power=0.28)
for i in [-2, -1, 0, 1, 2]:
    tube('Trim', [(0.362 * u, 0.305 + 0.022 * i, -1.993 + 0.009 * u * u) for u in us], 0.006)
oval('Trim', (0, 0.47, -1.992), (0.279, 0.065, 0.014), power=0.32)


# One right-hand 5-twin-spoke alloy wheel, reflected at runtime. Axis is local X.
mesh.prefix = 'Wheel'


def lathe(mat, profile, n=48):
    def pt(t, i):
        x, r = profile[i]
        return x, r * cos(t * 2 * pi), r * sin(t * 2 * pi)
    grid(mat, seq(n), range(len(profile)), pt)


lathe('Tyre', [
    (-0.083, 0.185), (-0.097, 0.211), (-0.101, 0.247), (-0.096, 0.279), (-0.085, 0.292),
    (-0.068, 0.297), (0.068, 0.297), (0.085, 0.292), (0.096, 0.279), (0.101, 0.247), (0.097, 0.211), (0.083, 0.185),
])
for i in range(42):
    a = i * 2 * pi / 42
    for h in [-1, 1]:
        grid(
            'Tread',
            [0, 0.5, 1],
            [0, 1],
            lambda u, v: (
                h * (0.008 + 0.076 * u),
                (0.298 - 0.005 * u ** 4) * cos(a + 0.065 * v + 0.062 * u),
                (0.298 - 0.005 * u ** 4) * sin(a + 0.065 * v + 0.062 * u),
            ),
        )
lathe('Alloy', [(-0.083, 0.189), (0.078, 0.189), (0.097, 0.199), (0.101, 0.193), (0.096, 0.183), (0.069, 0.178)])
lathe('Rotor', [(0.032, 0.001), (0.032, 0.145), (0.051, 0.145), (0.051, 0.001)])
lathe('Alloy', [(0.058, 0.001), (0.067, 0.061), (0.096, 0.063), (0.107, 0.046), (0.108, 0.001)])
for i in range(5):
    a = i * 0.4 * pi
    oval('Rubber', (0.108, 0.042 * cos(a), 0.042 * sin(a)), (0.005, 0.008, 0.008), 10, 6)
    for h in [-1, 1]:
        def spoke(t, u):
            ang = a + h * (0.109 + u * 0.104)
            r = 0.048 + 0.141 * u
            b = 0.018 - 0.005 * u + 0.004 * u ** 4
            lateral = b * copysign(abs(cos(t * 2 * pi)) ** 0.55, cos(t * 2 * pi))
            return (0.082 + 0.009 * sin(u * pi) + 0.012 * sin(t * pi * 2), r * cos(ang) - lateral * sin(ang), r * sin(ang) + lateral * cos(ang))
        grid('Alloy', seq(12), seq(7), spoke)
for r in [0.224, 0.268]:
    tube('Tread', [(0.101, r * cos(t * 2 * pi), r * sin(t * 2 * pi)) for t in seq(48)], 0.002)
oval('Trim', (0.109, 0, 0), (0.005, 0.026, 0.026))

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
