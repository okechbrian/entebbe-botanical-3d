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
from math import log, sin, cos, sqrt, exp, pi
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
    Lens='d4e2ea', Reflector='697785',
    Chrome='dfe5eb',
    Stop='dc121c',
    Rear='7d0614',
    BrakeBar='ee2022',
    BeamL='fffade',
    BeamR='fffade',
    SignalL='d87a1c',
    SignalR='d87a1c',
    Leather='242830', Cloth='555966', Piping='ae9b83', Dial='e4e9ef', Needle='ff3118', Reverse='eeeef5',
    Rotor='7a7d82', Caliper='505158',
    Tyre='1d1e21',
    Tread='141518',
)


def pod(mat, x, y, z, w, h, l, p=0.46, sl=0.0):
    oval(mat, (x, y, z), (w, h, l), 16, 10, sl, p)


def build_wheel(radius, width, spokes, kind, hub_r=0.068):
    """Build a single right-side wheel (mirrored in Three.js via wheel.scale.x = side)."""
    mesh.prefix = 'Wheel'
    w_half = width * 0.5
    inner_r = radius * dict(premio=.626,forester=.65,harrier=.66,hiace=.584,prado=.60)[kind]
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
    bolts = 6 if kind in ('prado','hiace') else 5
    for k in range(bolts):
        ang = k * 2 * pi / bolts
        pod('Trim',w_half*.91,hub_r*.70*cos(ang),hub_r*.70*sin(ang),.009,.015,.015,.48)
        pod('Chrome', w_half * 1.0, hub_r * 0.70 * cos(ang), hub_r * 0.70 * sin(ang), 0.010, 0.011, 0.011, 0.4)
    # Rounded forged sections with a recessed web and a machined shoulder.
    for k in range(spokes):
        angle = k*2*pi/spokes
        def spoke_point(u,v):
            a = 2*pi*u
            r = hub_r*.68+(inner_r*.995-hub_r*.68)*v
            span = dict(hiace=.037,prado=.043,harrier=.033,premio=.014,forester=.023)[kind]
            t = span*(1-.22*sin(v*pi))*sin(a)
            bow = .20*sin(v*pi) if kind in ('premio','harrier') else .13
            x = w_half*(.72+bow+.09*v)+.014*cos(a)
            return x,r*cos(angle)-t*sin(angle),r*sin(angle)+t*cos(angle)
        grid('Alloy',seq(10),[0,.1,.4,.75,.94,1],spoke_point)
        if kind in ('harrier','prado','hiace'):
            tube('Trim',[(x+.001,y,z) for x,y,z in
                         [spoke_point(0,.15+.76*t) for t in seq(6)]],.005,5)
    for factor in (.69,.83):
        tube('Tyre',[(w_half*1.042,radius*factor*cos(2*pi*u),radius*factor*sin(2*pi*u))
                     for u in seq(48)],.003,5)
    tube('Alloy',[(w_half*.93,inner_r*cos(2*pi*u),inner_r*sin(2*pi*u)) for u in seq(48)],.006,6)
    # Turned rim bead, recessed hat, friction band and ventilated disc edge.
    def lathe(mat,profile):
        grid(mat,seq(48),range(len(profile)),lambda u,i: (
            profile[i][0],profile[i][1]*cos(2*pi*u),profile[i][1]*sin(2*pi*u)),True)
    lathe('Chrome',[(w_half*.94,inner_r*.955),(w_half*.978,inner_r*.974),
                    (w_half*.978,inner_r*.993),(w_half*.94,inner_r*1.01)])
    rotor_r = inner_r*.76
    face = w_half*.25
    lathe('Rotor',[(face+.013,.035),(face+.013,rotor_r*.49),(face,rotor_r*.54),
                   (face,rotor_r),(face-.006,rotor_r),(face-.006,rotor_r*.91),
                   (face-.018,rotor_r*.91),(face-.018,rotor_r),(face-.024,rotor_r)])
    for r in (.55,.96):
        lathe('Trim',[(face+.001,rotor_r*r),(face+.001,rotor_r*r+.002)])
    # Cast bridge kept independent from the rotating disc in Three.js.
    for a in (-.38,0,.38):
        pod('Caliper',face-.003,rotor_r*.74*sin(a),rotor_r*.83*cos(a),
            .022,rotor_r*.22,rotor_r*.21,.48)
    pod('Caliper',face+.016,0,rotor_r*.85,.008,rotor_r*.32,.016,.4)


pivots = {}


def cabin(spec):
    kind = spec['kind']
    w, h, z = spec['half_w'], spec['belt_base'], spec['ws_base']
    back, roof = spec['rear_base'], spec['roof_h']
    mesh.prefix = 'Cabin'
    mid = (back + z) / 2
    pod('Rubber',0,h-.48,mid,w*.88,.055,(back-z)*.49,.18)
    for side in (-1,1):
        pod('Leather',side*w*.88,h-.23,mid,.035,.226,(back-z)*.49,.2)
        pod('Piping',side*w*.83,h-.055,mid,.014,.012,(back-z)*.46,.2)
        pod('Leather',side*w*.8,h-.16,z+.74,.066,.03,.28,.35)
    rows = [z+.99,z+1.78]
    if kind == 'hiace':
        rows += [z+2.56,z+3.36]
    if kind == 'prado':
        rows.append(z+2.53)
    for row, depth in enumerate(rows):
        for x in (-w*.42,w*.42):
            width = w*(.267 if row == 0 else .34)
            pod('Leather',x,h-.32,depth-.19,width,.081,.26,.42)
            pod('Leather',x,h-.045,depth,width,.306,.083,.4)
            pod('Cloth',x,h-.043,depth-.071,width*.66,.245,.026,.45)
            for sign in (-1,1):
                px = x+sign*width*.82
                pod('Leather',px,h-.063,depth-.06,.049,.254,.073,.55)
                tube('Piping',[(px,h-.26,depth-.112),(px,h-.04,depth-.134),
                               (px,h+.15,depth-.12)],.003,5)
                tube('Chrome',[(x+sign*.065,h+.2,depth),(x+sign*.065,h+.34,depth)],.008,6)
            pod('Leather',x,h+.319,depth,.135,.091,.074,.54)
    pod('Leather',0,h-.073,z+.272,w*.89,.114,.237,.38)
    pod('Piping',0,h-.071,z+.505,w*.85,.014,.008,.3)
    pod('Trim',0,h-.152,z+.505,.144,.158,.057,.26)
    pod('Glass',0,h-.11,z+.565,.112,.064,.006,.25)
    for x in (-.088,0,.088):
        pod('Chrome',x,h-.221,z+.568,.029,.029,.015,.8)
    pod('Leather',0,h-.291,z+.809,.133,.091,.338,.27)
    for x in (-.62,-.18,.18,.62):
        pod('Rubber',x,h-.02,z+.498,.062,.035,.012,.31)
        for i in (-1,0,1):
            tube('Chrome',[(x-.05,h-.02+i*.015,z+.511),(x+.05,h-.02+i*.015,z+.511)],.002,5)
    tube('Trim',[(0,roof-.02,spec['roof_f']+.045),(0,roof-.12,spec['roof_f']+.025)],.01)
    pod('Trim',0,roof-.123,spec['roof_f']+.025,.122,.039,.018,.3)
    x = w*.42
    pod('Trim',x,h+.01,z+.404,.197,.091,.124,.5)
    for role, cx in [('Tach',x-.078),('Speed',x+.078)]:
        mesh.prefix = 'Cabin'
        cy, cz = h+.013,z+.532
        pod('Rubber',cx,cy,cz,.073,.073,.012,.9)
        tube('Chrome',[(cx+.069*cos(t*2*pi),cy+.069*sin(t*2*pi),cz+.011) for t in seq(36)],.004)
        for i in range(25):
            a = 3.93-i*4.72/24
            tube('Dial',[(cx+r*cos(a),cy+r*sin(a),cz+.014) for r in (.049 if i%3==0 else .055,.061)],.0018,4)
        mesh.prefix = role
        pivots[role] = (cx,cy,cz+.018)
        tube('Needle',[pivots[role],(cx-.038,cy-.038,cz+.018)],.003,6)
    mesh.prefix = 'Helm'
    y, depth = h-.032,z+.717
    pivots['Helm'] = (x,y,depth)
    tube('Leather',[(x+.175*cos(a*2*pi),y+.17*sin(a*2*pi),depth-.04*sin(a*2*pi)) for a in seq(56)],.019,10)
    pod('Leather',x,y,depth,.093,.073,.038,.48)
    for a in ([.1,3.04,4.71] if kind in ('harrier','forester') else [.1,3.04,4.14,5.28]):
        tube('Trim',[(x,y,depth),(x+.169*cos(a),y+.168*sin(a),depth-.04*sin(a))],.023)
    pod('Chrome',x,y,depth+.04,.028,.018,.004,.7)
    mesh.prefix = 'Shifter'
    pivots['Shifter'] = (0,h-.204,z+.738)
    tube('Chrome',[pivots['Shifter'],(0,h-.085,z+.738)],.013)
    pod('Leather',0,h-.075,z+.738,.034,.044,.034,.66)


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
            return belt_base + .008*z + nose_drop + .081*exp(-((z+2.10)/.40)**2)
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
            return belt_base + .046*z + nose_drop + rear_tuck + .036*max(0,z-.84)**1.6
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

    def height_fraction(z, y):
        return (y - sill_floor(z)) / max(.01, belt(z) - sill_floor(z))

    # Shoulder height, rising swage, lower-door scallop and arch fullness (metres).
    shoulder, rise_rate, scallop, haunch = {
        'premio': (.77,.033,.011,.013), 'forester': (.80,.009,.007,.017),
        'harrier': (.74,.054,.019,.024), 'hiace': (.68,0,.003,.005),
        'prado': (.81,.012,.014,.029),
    }[kind]

    # Blend the front wing into the bonnet with a rolled shoulder. Return
    # to the stock cross section before the lamps and windscreen mounts.
    roll_width, roll_height = dict(premio=(.118,.035),forester=(.091,.024),
        harrier=(.149,.048),hiace=(.046,.013),prado=(.109,.032))[kind]
    def wing_blend(z):
        t = max(0,min(1,(z-z_f)/(ws_base-z_f)))
        return sin(pi*t)**2

    def flank(s, z, t):
        h0 = sill_floor(z)
        h1 = belt(z)
        y = h0 + (h1 - h0) * t
        # Pressing lines continue past the arches at a constant body datum.
        t = (y-sill_y)/(h1-sill_y)
        w = width(z)
        lower_tuck = (0.032 if kind == 'hiace' else 0.054) * (1.0 - t) ** 5.0
        upper_tuck = (0.028 if kind in ('hiace', 'prado') else 0.048) * t ** 4.8
        belly = (0.008 if kind == 'hiace' else 0.018) * sin(t * pi)
        arch_lip = 0.0
        lip_amp = 0.032 if kind == 'prado' else 0.020 if kind in ('harrier', 'forester') else 0.015
        for ax in (ax_f, ax_r):
            r = sqrt((z - ax) ** 2 + (y - w_rad) ** 2)
            arch_lip += lip_amp * exp(-((r - (arch_r + 0.016)) / 0.046) ** 2)
        line = shoulder + rise_rate*z
        crease = (.006 if kind=='hiace' else .014)*exp(-((t-line)/.067)**2)
        crease -= scallop*exp(-((t-line+.16)/.13)**2)*exp(-(z/1.03)**4)
        # Rounded outer shoulders over each axle, fading into the door skin.
        for axle, strength in ((ax_f,.72),(ax_r,1)):
            crease += haunch*strength*exp(-((z-axle)/.50)**2-((t-.69)/.27)**2)
        if kind != 'hiace':
            crease -= .011 * exp(-((t-.39)/.18)**2)
            crease += .009 * exp(-((t-.135)/.055)**2)
        x = w - lower_tuck - upper_tuck + belly + arch_lip + crease
        y -= roll_height*wing_blend(z)*max(0,t)**8
        return (s * x, y, z)

    zs_set = set(z_f + (z_r - z_f) * u for u in seq(64))
    for ax in (ax_f, ax_r):
        zs_set.update(ax + arch_r * cos(pi * u) for u in seq(32))
        zs_set.update([ax - arch_r - 0.006, ax + arch_r + 0.006])
    zs = sorted(zs_set)
    levels = [0.0, 0.03, 0.08, 0.16, 0.28, 0.42, 0.56, 0.69, 0.745, 0.79, 0.835, 0.88, 0.94, 0.98, 1.0]
    us = [sin((u - 0.5) * pi) for u in seq(44)]

    # 1. Body flanks + enclosed wheelhouses + doors + side features
    for s in (-1, 1):
        # Separate wing / door / quarter skins. Roll the last few millimetres
        # inward at each cut and bridge the cavity with a recessed weather seal.
        cuts = [z_f, *spec['door_zs'], z_r]
        gap = .003 if kind == 'hiace' else .002
        for left, right in zip(cuts, cuts[1:]):
            stations = [z for z in zs if left+.014 < z < right-.014]
            stations = ([left] if left==z_f else [left+gap,left+gap+.003,left+.012]) + stations
            stations += [right] if right==z_r else [right-.012,right-gap-.003,right-gap]
            def skin(z,t):
                x,y,z = flank(s,z,t)
                distance = min(z-left if left!=z_f else 1,right-z if right!=z_r else 1)
                return x-s*.006*max(0,1-(distance-gap)/.006)**2,y,z
            grid('Paint',stations,levels,skin,s>0)
        for cut in cuts[1:-1]:
            def seal(offset,t):
                x,y,z = flank(s,cut+offset,t)
                return x-s*.005,y,z
            grid('Rubber',[-.006,0,.006],levels,seal,s>0)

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
            stripe_zs = [z for z in zs if z_f+.06 < z < z_r-.06]
            def taxi_stripe(z, t):
                y = belt_base - .30 + .078*t
                x = flank(s,z,height_fraction(z,y))[0]
                return x+s*.008, y, z
            grid('Stripe',stripe_zs,[0,.08,.5,.92,1],taxi_stripe,s>0)
            # Sliding-door horizontal track groove on rear flank (hiace_rear.jpg)
            track_zs = [0.20 + (z_r - 0.24) * u for u in seq(20)]
            tube('Rubber', [(flank(s,z,height_fraction(z,.97))[0]+s*.006, .97, z) for z in track_zs], 0.007, 6)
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
        # A recessed pull cup with a tapered bridge and separate end caps.
        for z_h in spec['handle_zs']:
            hx, hy, _ = flank(s,z_h,height_fraction(z_h,belt(z_h)-.13))
            h_mat = 'Chrome' if kind in ('premio', 'hiace') else 'Paint' if kind in ('harrier', 'prado') else 'Trim'
            def handle_seat(a,r):
                z = z_h+.087*r*cos(2*pi*a)
                y = hy+.039*r*sin(2*pi*a)
                x = flank(s,z,height_fraction(z,y))[0]
                return x+s*(.003+.007*r**3),y,z
            grid('Trim',seq(20),[.002,.4,.8,1],handle_seat,s<0)
            tube('Paint',[handle_seat(a,1) for a in seq(20)],.004,6)
            def pull(a,t):
                z = z_h+.19*(t-.5)
                y = hy+.003+.005*sin(pi*t)
                return (hx+s*(.007+.032*sin(t*pi)**.57+.011*cos(2*pi*a)),
                        y+.013*sin(2*pi*a),z)
            grid(h_mat,seq(10),seq(10),pull,s<0)
            for end in (-1,1):
                pod(h_mat,hx+s*.011,hy,z_h+end*.091,.013,.015,.014,.6)

        # Rolled rocker returns, door bottoms and inset carrier under each mirror.
        rock = [ax_f+arch_r+.028+(ax_r-ax_f-2*arch_r-.056)*u for u in seq(26)]
        tube('Rubber', [(flank(s,z,.094)[0]+s*.004,flank(s,z,.094)[1],z) for z in rock], .003,6)
        tube('Trim', [(flank(s,z,.025)[0]+s*.004,flank(s,z,.025)[1],z) for z in rock], .011,8)
        if kind in ('prado','harrier','forester'):
            for ax in (ax_f,ax_r):
                def flare(u,v):
                    radius = arch_r + .006 + v*(.109 if kind=='prado' else .061)
                    z = ax + radius*cos(pi*u)
                    y = w_rad+radius*sin(pi*u)
                    x = flank(s,z,height_fraction(z,y))[0]
                    return x+s*(.005+(.025 if kind=='prado' else .016)*sin(v*pi)), y,z
                grid('Paint',seq(32),[0,.1,.42,.88,1],flare,s>0)
        # Wing mirrors
        mz = ws_base + (0.05 if kind == 'hiace' else 0.18)
        mx, my, _ = flank(s, mz, 0.98)
        m_mat = 'Trim' if kind == 'hiace' else 'Paint'
        if kind=='hiace':
            tube('Trim',[(mx,my-.049,mz),(mx+s*.14,my+.016,mz),(mx+s*.158,my+.13,mz)],.018,8)
            pod('Trim',mx+s*.16,my+.165,mz,.084,.130,.054,.42)
            pod('Chrome',mx+s*.16,my+.165,mz+.048,.074,.117,.012,.42)
            continue
        # Swept mirror shell with a dark return, gasket and an inset mirror.
        mw,mh,back = dict(premio=(.101,.058,.048),forester=(.098,.066,.035),
                          harrier=(.111,.063,.061),prado=(.115,.081,.029))[kind]
        tube('Trim',[(mx-s*.016,my+.01,mz),(mx+s*.038,my+.049,mz),
                     (mx+s*.103,my+.067,mz+.024)],.024,8)
        def mirror(a,r,d):
            c,q = cos(2*pi*a),sin(2*pi*a)
            u = (1 if c>0 else -1)*abs(c)**.69
            v = (1 if q>0 else -1)*abs(q)**.69
            return (mx+s*(.154+mw*r*u),my+.098+mh*r*v*(1-.13*u)+.009*u,
                    mz+.026+back*r*u+d)
        shell = [(.005,-.069),(.55,-.061),(.91,-.036),(1,0),(1,.044),(.96,.054)]
        grid(m_mat,seq(24),range(len(shell)),lambda a,i:mirror(a,*shell[i]),s<0)
        tube('Trim',[mirror(a,.926,.053) for a in seq(24)],.008,6)
        grid('Chrome',seq(24),[.002,.48,.91],
             lambda a,r:mirror(a,r,.055-.006*r*r),s>0)

    # Japanese-market passenger-side wing mirror on the Harrier and Prado.
    if kind in ('harrier','prado'):
        x,y,z = flank(-1,z_f+.32,.99)
        pod('Trim',x+.039,y+.01,z,.043,.018,.055)
        tube('Paint',[(x+.04,y,z),(x+.015,y+.089,z+.02),(x-.032,y+.14,z+.042)],.021)
        pod('Paint',x-.04,y+.154,z+.045,.069,.048,.044,.51)
        pod('Chrome',x-.04,y+.154,z+.083,.056,.036,.009,.51)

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
        y_crown = (0.018 if kind == 'hiace' else 0.030) * (t ** 2.6) * (1.0 - u * u)
        return (u * x1, y1 + y_crown, z1 - prof*plan_curve)

    def rear_surface(u, t):
        x1, y1, z1 = flank(1, z_r, t)
        plan_pow = 6.2 if kind in ('hiace', 'prado') else 3.8
        plan_curve = max(0.0, 1.0 - abs(u) ** plan_pow) ** 0.45
        step_shelf = 0.045 * (1.0 / (1.0 + exp((t - 0.46) / 0.055)))
        prof = tail_depth + step_shelf - 0.032 * (1.0 - t) ** 4.5 - 0.018 * t ** 4.5
        # Rolled boot lip above the licence recess and convex lower bumper.
        prof += (.017*exp(-((t-.91)/.088)**2)+.014*exp(-((t-.26)/.12)**2))*(1-u*u)
        y_crown = 0.020 * (t ** 2.6) * (1.0 - u * u)
        return (u * x1, y1 + y_crown, z1 + prof * plan_curve)

    hx = nose_surface(.72,.76)[0]
    lamp_y = dict(premio=.648,forester=.745,harrier=.735,hiace=.788,prado=.916)[kind]
    hl_w = min(spec['hl_w'],abs(hx)*.345)
    hl_h = spec['hl_h']
    # Outer bezel follows the corner of the wing, with more sweep on the crossover.
    lamp_sweep = dict(premio=.029,forester=.016,harrier=.031,hiace=.004,prado=.017)[kind]
    rise = .009
    # The upper edge narrows into the wing on the saloon and crossover.
    pinch = dict(premio=.11,harrier=.10,forester=.04,hiace=.02,prado=.04)[kind]
    slant, lift, depth = {
        'premio': (.15,.023,.013), 'forester': (.077,.005,.012),
        'harrier': (.225,.045,.015), 'hiace': (.033,0,.010),
        'prado': (.19,.042,.014),
    }[kind]
    # Invert the swept lamp outline to sink the bumper beneath the reflector.
    # Keep nose_surface as the uncut datum for mounting all the optical layers.
    def fascia(a,t):
        x,y,z = nose_surface(a,t)
        w = flank(1,z_f,t)[0]
        fraction = abs(a)
        if fraction >= .967:
            return x,y,z
        if fraction > .87:
            fraction = .87-.097*log(1-(fraction-.87)/.097)
        u = (fraction*w-hx)/hl_w
        v = (y-lamp_y)/hl_h
        for _ in range(3):
            u = (fraction*w-hx)/hl_w-slant*v*(1-.17*u*u)
            v = (y-lamp_y-rise-(lamp_sweep+lift)*u)/hl_h
        d = max(abs(u)+.12*min(1,abs(v))**6,abs(v)+.23*abs(u)**5+pinch*max(0,u))
        blend = min(1,max(0,(1.14-d)/.29))
        # The pocket must return to the bonnet seam even on swept lamps.
        return x,y,z+.052*blend*blend*(3-2*blend)*min(1,(1-t)/.055)
    # Concentrate subdivision on the lamp cavities. Avoid near-duplicate
    # support loops where the regular bumper grid meets the lamp grid.
    corners = [sign*(.39+.58*t) for sign in (-1,1) for t in seq(24)]
    columns = sorted(corners+[a for a in us if abs(a)<.38 or abs(a)>.98])
    rows = [t for t in levels if t<.36]+[.39+.61*t for t in seq(23)]
    grid('Paint',columns,rows,fascia,True)
    # Form the plate pocket in the tailgate, including the offset J120 mount.
    plate_x,plate_y,pocket_w,pocket_h = dict(premio=(0,.655,.317,.095),
        forester=(0,.725,.322,.101),harrier=(0,.765,.343,.111),
        hiace=(0,.785,.301,.093),prado=(-.47,.745,.25,.089))[kind]
    def tail_skin(u,t):
        x,y,z = rear_surface(u,t)
        vertical = (y-plate_y)/pocket_h
        lateral = (x-plate_x)/(pocket_w*(1+.05*max(-1,min(1,vertical))))
        rim = (lateral**6+vertical**6)**(1/6)
        blend = max(0,min(1,(1.16-rim)/.38))
        z -= .034*blend*blend*(3-2*blend)
        z += .011*exp(-((vertical-1.16)/.19)**2)*exp(-(lateral/.98)**8)
        return x,y,z
    grid('Paint', sorted(set(us+[(plate_x+pocket_w*a)/half_w
         for a in (-1.2,-1,-.77,.77,1,1.2)])),seq(30),tail_skin,False)

    # 3. Seamless Welded Bonnet (bonnet(u, 0) === nose_surface(u, 1.0) identically!)
    def bonnet_pt(u, v):
        nx, ny, nz = nose_surface(u, 1.0)
        z = nz + (ws_base - nz) * v
        bw = u * (width(z) - (0.028 if kind in ('hiace', 'prado') else 0.048))
        # Match the upper wing at every station, including the wheel flare.
        edge = min(1,abs(u)**3)
        x = (nx + (bw - nx) * v)*(1-edge) + edge*u*flank(1,max(z_f,z),1)[0]
        y_end = belt(ws_base) + (0.042 if kind != 'hiace' else 0.022) * (1.0 - u * u)
        crown = (0.032 if kind != 'hiace' else 0.014) * sin(v * pi) * (1.0 - u * u)
        y = ny + (y_end - ny) * v + crown
        y += edge * (belt(max(z_f,z))-y)*min(1,v*8)
        y += .026*sin(pi*v)*(1-u*u) if kind in ('harrier','premio') else .009*sin(pi*v)*(1-u*u)
        inner, outer, relief = {
            'premio':(.40,.69,.014), 'forester':(.47,.61,.021),
            'harrier':(.32,.73,.024), 'hiace':(.72,.79,.003),
            'prado':(.52,.67,.028),
        }[kind]
        ridge = inner+(outer-inner)*v
        y -= .32*relief*sin(pi*v)*exp(-((abs(u)-ridge-.128)/.105)**2)
        y += relief*exp(-((abs(u)-ridge)/.114)**2)*sin(v*pi)
        # Match the wing height at u=1 and soften the stamped bonnet ridges.
        inset = (1-abs(u))*half_w/roll_width
        y -= roll_height*wing_blend(z)*max(0,1-inset)**2.4
        # Subaru Forester XT functional intercooler bonnet scoop!
        if kind == 'forester':
            sc_u = exp(-(u / 0.24) ** 4)
            sc_v = exp(-((v - 0.48) / 0.22) ** 4)
            y += 0.072 * sc_u * sc_v
        return (x, y, z)

    # Split the bonnet from the wings along a model-specific tapered reveal.
    lead, cowl = dict(premio=(.62,.885),forester=(.71,.86),harrier=(.54,.91),
                      hiace=(.82,.88),prado=(.66,.81))[kind]
    def reveal(v):
        return lead+(cowl-lead)*v
    rows = seq(28)
    for panel in (-1,0,1):
        def hood_skin(a,v):
            cut = reveal(v)
            u = a*cut if not panel else panel*(cut+(1-cut)*a)
            distance = abs(abs(u)-cut)*half_w
            edge = max(0,1-distance/.012)
            direction = panel if panel else -a
            x,y,z = bonnet_pt(u,v)
            return x+.002*direction*edge,y-.005*edge**3,z
        samples = [-1,-.994,-.978,*[a for a in us if abs(a)<.968],.978,.994,1] if not panel else [0,.023,.075,*seq(10)[1:]]
        grid('Paint',samples,rows,hood_skin,panel!=-1)
    for sign in (-1,1):
        def hood_seal(offset,v):
            x,y,z = bonnet_pt(sign*reveal(v),v)
            return x+offset,y-.005,z
        grid('Rubber',[-.007,.007],rows,hood_seal,True)
    tube('Rubber',[(x,y+.001,z-.001) for x,y,z in
         [bonnet_pt(u*lead,.006) for u in us]],.0024,6)

    if kind == 'forester':
        # SG5 scoop: a curved inlet with a rolled lip, tapering into the
        # bonnet. The black throat sits behind the painted leading edge.
        sx,sy,sz = bonnet_pt(0,.30)
        def scoop(u,t):
            span = .249-.046*t
            x = u*span
            y = sy+.071-.014*u*u-.008*t+.018*sin(pi*t)
            z = sz-.094+.359*t+.026*u*u
            return x,y,z
        grid('Paint',us,seq(12),scoop,True)
        for side in (-1,1):
            def cheek(t,h):
                x,y,z = scoop(side,t)
                return x+side*.016*h,y-.085*h,z+.029*h
            grid('Paint',seq(12),[0,.08,.8,1],cheek,side<0)
        tube('Paint',[scoop(u,0) for u in us],.009,8)
        def throat(u,t):
            x,y,z = scoop(u,0)
            return x,y-.064*t,z+.012+.016*t
        grid('Rubber',us,[0,1],throat)
        for u in (-.63,-.22,.22,.63):
            tube('Trim',[(x,y,z-.006) for x,y,z in [throat(u,t) for t in (0,1)]],.004,6)

    # 4. Rear Deck / Trunk (Premio saloon only) or Direct Tailgate (SUVs/Wagon/Van)
    if kind == 'premio':
        def deck_pt(u, v):
            rx, ry, rz = rear_surface(u, 1.0)
            z = rear_base + (rz - rear_base) * v
            bw = u * (width(z) - 0.048)
            x = bw + (rx - bw) * v
            y0 = belt(rear_base) + 0.038 * (1.0 - u * u)
            y = y0 + (ry - y0) * v + 0.016 * sin(v * pi) * (1.0 - u * u)
            return (x, y, z)
        grid('Paint', us, seq(10), deck_pt, True)
        # Short raised boot pressing with a bright edge between the tail lamps.
        def boot_lip(u,t):
            x,y,z = deck_pt(.83*u,.74+.26*t)
            return x,y+.022*(1-u**4)*sin(.8*pi*t),z+.012*t
        grid('Paint',us,seq(8),boot_lip,True)
        tube('Chrome',[(x,y,z+.003) for x,y,z in [boot_lip(u,1) for u in us]],.005,6)
        for side in (-1,1):
            tube('Rubber',[deck_pt(side*(.79+.04*t),t) for t in seq(14)],.003,6)

    # 5. Greenhouse: Roof, Windshield, Rear Window, Side Windows & Pillars
    roof_w = half_w * spec['roof_w_ratio']

    def roof_pt(u, v):
        z = roof_f + (roof_b - roof_f) * v
        taper = (.022 if kind in ('prado','hiace') else .044) * (2*v-1)**2
        x = u * (roof_w - taper)
        arch = (0.042 if kind != 'hiace' else 0.055) * (1.0 - u * u)
        # Rounded transitions into the screens. The saloon has a shorter
        # tangent at the header than the long, nearly level van roof.
        drop_f, drop_r, radius = {
            'premio': (.086,.104,.23), 'forester': (.061,.044,.12),
            'harrier': (.097,.084,.19), 'hiace': (.066,.032,.066),
            'prado': (.060,.050,.105),
        }[kind]
        curve = .024*sin(v*pi) - drop_f*exp(-v/radius) - drop_r*exp(-(1-v)/radius)
        fall = dict(premio=.025,harrier=.086,forester=.008,prado=.008,hiace=.002)[kind]
        return (x, roof_h + arch + curve - fall*v**3, z)

    grid('Paint', us, seq(32), roof_pt, True)
    if kind=='hiace':
        # Long pressed strengthening ribs fade out before both roof headers.
        for rib in range(-3,4):
            def pressing(u,t):
                x,y,z = roof_pt(.20*rib+.047*u,.10+.82*t)
                return x,y+.016*(1-u*u)*min(1,t*14,(1-t)*14),z
            grid('Paint',[-1,-.7,0,.7,1],seq(16),pressing,True)
    mesh.prefix = 'Cabin'
    def liner(u,v):
        x,y,z = roof_pt(u*.975,.015+.97*v)
        return x,y-.025,z
    grid('Cloth',us,seq(12),liner)
    mesh.prefix = 'Body'

    # Windshield (seamless join from bonnet(u, 1) to roof_pt(u, 0))
    def ws_pt(u, v):
        x0, y0, z0 = bonnet_pt(u, 1.0)
        x1, y1, z1 = roof_pt(u, 0.0)
        bulge = (.025 if kind=='hiace' else .048)*4*v*(1-v)*(1-u*u)
        bow = (.012 if kind=='hiace' else .024)*4*v*(1-v)
        return (x0+(x1-x0)*v, y0+(y1-y0)*v+bow, z0+(z1-z0)*v-bulge)

    grid('Glass', us, seq(10), ws_pt, True)

    # Rear Window (joins roof_pt(u, 1) to trunk/tailgate)
    def rw_pt(u, v):
        x0, y0, z0 = roof_pt(u, 1.0)
        if kind == 'premio':
            x1, y1, z1 = (u * (width(rear_base) - 0.048), belt(rear_base) + 0.038 * (1.0 - u * u), rear_base)
        else:
            x1, y1, z1 = rear_surface(u, 1.0)
        bulge = 0.026 * sin(v * pi) * (1.0 - u * u)
        return (x0 + (x1 - x0) * v, y0 + (y1 - y0) * v + .032*sin(v*pi), z0 + (z1 - z0) * v + bulge)

    grid('Glass', us, seq(10), rw_pt, True)
    for window, direction in [(ws_pt,-1),(rw_pt,1)]:
        # Bonded glass has a ceramic border under the rubber seal.
        def frit(u,v):
            x,y,z = window(u,v)
            return x,y+.002,z+.004*direction
        for edge in (0,1):
            grid('Rubber',us,[edge,edge+.043*(1-2*edge)],frit,edge==0)
        for side in (-1,1):
            grid('Rubber',[side*.93,side*.98],seq(12),frit,side>0)
        for v in (0,1):
            tube('Rubber',[(x,y,z+direction*.006) for x,y,z in
                           [window(u,v) for u in us]],.014,8)
        for sign in (-1,1):
            tube('Rubber',[(x,y,z+direction*.006) for x,y,z in
                            [window(sign*.935,v) for v in seq(16)]],.012,6)
    for base in (-.24,.69):
        tube('Trim', [(x,y+.009,z-.022) for x,y,z in
                      [ws_pt(base-.78*u,.048+.052*u) for u in seq(12)]],.008,6)
    for i in range(1,9):
        tube('Trim',[(x,y,z+.003) for x,y,z in [rw_pt(.90*u,.1+.089*i) for u in us]],.0014,4)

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
            bow = .042*(1-u)+.032*u if kind!='hiace' else .019+.013*u
            y = y_lo + (ry-y_lo)*v+bow*sin(pi*v)
            x += s*.014*sin(pi*v)
            return (x, y, z)

        grid('Glass', seq(32), seq(10), side_win, s > 0)
        # The rear quarter is pressed sheet metal. Close the gap from the
        # quarter glass to the curved rear screen with a continuous panel.
        def quarter(u,v):
            start = dict(premio=.84,forester=.91,hiace=.945,harrier=.87,prado=.90)[kind]
            inset = (.11 if kind=='harrier' else .04)*v
            a = side_win(start-inset-.021*(2*v-1)**6,v)
            b = rw_pt(s,1-v)
            z = a[2]+(b[2]-a[2])*u
            crown = sin(pi*u)
            return (a[0]+(b[0]-a[0])*u+s*(.019+.018*crown),
                    a[1]+(b[1]-a[1])*u-.02*(1-v), z)
        grid('Paint',seq(10),seq(12),quarter,s>0)
        for edge in (0,1):
            tube('Rubber',[(x+s*.011,y,z) for x,y,z in
                           [side_win(u,edge) for u in seq(32)]],.014,8)
        if kind in ('premio','harrier','prado'):
            tube('Chrome',[(x+s*.026,y-.005,z) for x,y,z in
                           [side_win(u,0) for u in seq(36)]],.006,6)

        # A triangular mirror sail closes the lower windscreen corner.
        grid('Trim',seq(5),seq(5),lambda u,v:(
            side_win(.054*u*(1-v),.26*v)[0]+s*.027,
            side_win(.054*u*(1-v),.26*v)[1],
            side_win(.054*u*(1-v),.26*v)[2]),s>0)
        # Body-colored A-pillar, roof cantrail, and D/C pillar framing
        a_path = [ws_pt(s * 0.99, v) for v in seq(8)]
        tube('Paint', a_path, 0.034 if kind != 'hiace' else 0.040, 8)
        cant_path = [roof_pt(s * 0.99, v) for v in seq(12)]
        tube('Paint', cant_path, 0.032, 8)
        d_path = [rw_pt(s * 0.99, v) for v in seq(8)]
        tube('Paint', d_path, 0.042 if kind in ('harrier', 'prado') else 0.036, 8)

        # Place the mullions on the actual door shut lines. Interpolating
        # at constant glass UV otherwise leans short-roof pillars rearwards.
        for foot, head, finish, thickness in spec['pillars']:
            def mullion(u,v):
                start = ws_base+(roof_f-ws_base)*v
                end = rear_base+(roof_b-rear_base)*v
                section = (foot+(head-foot)*v+thickness*u-start)/(end-start)
                x,y,z = side_win(section,v)
                return x+s*(.023+.004*(1-u*u)),y,z
            grid(finish,[-1,-.89,0,.89,1],seq(10),mullion,s>0)
            for edge in (-1,1):
                tube('Rubber',[mullion(edge,v) for v in seq(12)],.006,6)
        # Upper door frames, with a deeper pressed surround on the van.
        for edge in (0,1):
            def surround(u,t):
                depth = .052 if kind=='hiace' else .021
                if kind=='hiace' and edge==0:
                    depth += .066*min(1,max(0,(u-.29)*20))
                v = edge+(1-2*edge)*t*depth/(roof_h-belt_base)
                x,y,z = side_win(u,v)
                return x+s*.022,y,z
            grid('Paint',seq(32),[0,.15,.8,1],surround,(s>0)==(edge==0))
            tube('Rubber',[surround(u,1) for u in seq(32)],.008,6)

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
        # Fit a swept wing to the actual trailing roof arc. Its underside
        # and brake insert follow the same curve even on the raked Harrier.
        length, wing_sweep, rake, span = {
            'forester':(.164,.026,.015,.91), 'harrier':(.225,.098,-.021,.97),
            'prado':(.146,.031,-.009,.95), 'hiace':(.077,.009,-.017,.92),
        }[kind]
        def wing(u,t):
            x,y,z = roof_pt(span*u,.99)
            return x,y+.011+.019*sin(pi*t)+rake*t,z+t*(length-wing_sweep*u*u)
        grid('Paint',us,seq(8),wing,True)
        def underside(u,t):
            x,y,z = wing(u,t)
            return x,y-.032,z
        grid('Trim',us,[0,.5,1],underside)
        def lip(u,v):
            x,y,z = wing(u,1)
            return x,y-.032*v,z+.008*sin(pi*v)
        grid('Paint',us,seq(5),lip,True)
        for side in (-1,1):
            def endcap(t,v):
                x,y,z = wing(side,t)
                return x,y-.032*v,z
            grid('Paint',seq(8),[0,1],endcap,side<0)
        tube('BrakeBar',[(x,y,z+.004) for x,y,z in [lip(u*.34,.54) for u in us]],.012,8)
    else:  # premio saloon rear parcel-shelf third brake bar
        pod('BrakeBar', 0.0, belt(rear_base) + 0.055, rear_base - 0.08, 0.17, 0.016, 0.018, 0.35)

    cabin(spec)
    mesh.prefix = 'Body'

    # 6. Front Grille, Recessed Headlamps, Indicators & Lower Air Dams (Real Photo Details!)
    # Profile the grille in the front elevation. The narrowest section is
    # at the bottom on the Toyotas and at the top on the SG5.
    width_top,width_bottom,gr_h,gy = {
        'premio': (.396,.320,.105,.659),
        'forester': (.302,.354,.126,.719),
        'harrier': (.443,.291,.125,.780),
        'hiace': (.383,.368,.103,.792),
        'prado': (.434,.360,.144,.908),
    }[kind]
    gz = nose_surface(0,.74)[2]
    def grille(u,v,depth=0):
        w = width_bottom+(width_top-width_bottom)*(.5+.5*v)
        x = w*u*(1-.044*abs(v)**8)
        y = gy+gr_h*v*(1-.093*abs(u)**8)+.013*u*u
        return x,y,gz-.026+.014*u*u+depth
    samples = [2*t-1 for t in seq(28)]
    if kind=='hiace':
        for v in (-.49,.49):
            pod('Rubber',0,gy+v*gr_h,gz-.012,.373,.034,.026,.32)
            tube('Chrome',[(x,y,z-.018) for x,y,z in
                           [grille(u,v+.31) for u in samples]],.008,6)
        gy += .136
    else:
        grid('Rubber',samples,samples,grille,True)
        for edge in (-1,1):
            tube('Chrome',[grille(u,edge,-.006) for u in samples],.012,8)
            tube('Chrome',[grille(edge,v,-.006) for v in samples],.012,8)
            grid('Trim',samples,[0,.055],lambda u,d:grille(u,edge,d))
            grid('Trim',samples,[0,.055],lambda v,d:grille(edge,v,d))
        if kind in ('prado','harrier'):
            n = 9 if kind=='prado' else 21
            for i in range(n):
                u = .91*(2*i/(n-1)-1)
                tube('Chrome',[grille(u,v,-.007) for v in samples[::4]],
                     .014 if kind=='prado' else .005,8)
        else:
            for v in (-.65,-.22,.22,.65):
                tube('Chrome',[grille(u,v,-.007) for u in samples],
                     .011 if kind=='premio' else .007,8)

    # Lower bumper air intake dam + fog light pods
    # Follow the bumper radius across the entire lower intake.
    intake = dict(premio=.189,forester=.168,harrier=.153,hiace=.35,prado=.182)[kind]
    _,_,lz = nose_surface(0,.26)
    def duct(u,v):
        top, bottom = dict(premio=(.54,.61),forester=(.51,.48),harrier=(.50,.62),
                           hiace=(.55,.52),prado=(.58,.48))[kind]
        width = (.5*(top+bottom)+.5*v*(top-bottom))*(1-.09*abs(v)**5)
        x,y,z = nose_surface(u*width,intake+(.073 if kind=='hiace' else .083)*v)
        return x,y,z-.009
    grid('Rubber',samples,samples,duct,True)
    for v in (-1,1):
        tube('Trim',[duct(u,v) for u in samples],.006,6)
    for v in (-.40,.40):
        tube('Trim',[(x,y,z-.003) for x,y,z in [duct(u,v) for u in samples]],.005,6)

    # Recess dividers and the moulded lip underneath the cooling intake.
    count = dict(premio=7,forester=13,harrier=9,hiace=5,prado=6)[kind]
    for i in range(1,count):
        tube('Trim',[(x,y,z-.004) for x,y,z in [duct(2*i/count-1,v) for v in samples[::4]]],
             .006 if kind in ('prado','hiace') else .003,5)
    def chin(u,t):
        h = dict(premio=.076,forester=.063,harrier=.054,hiace=.155,prado=.089)[kind]
        x,y,z = nose_surface(.94*u,h+.031*t+.044*u**4)
        return x,y,z-.014-.012*sin(pi*t)
    grid('Trim' if kind in ('hiace','forester','prado') else 'Paint',us,seq(5),chin,True)
    if kind in ('premio','harrier'):
        tube('Chrome',[chin(u,1) for u in us],.005,6)
    if kind=='prado':
        # Ribbed skid-plate return between the bumper ends.
        for i in range(-3,4):
            x,y,z = chin(i*.11,0)
            tube('Trim',[(x,y,z),(x,y-.043,z+.038),(x,y-.066,z+.19)],.016,8)

    # Project the mount faces past the grille slats and bumper lip.
    print('Mounts',kind,round(gy,4),round(gz-.054,4),round(lz-.049,4))
    pod('Trim', 0, gy, gz-.045, .070, .045, .010, .78)
    seq_signed = [2*u-1 for u in seq(14)]
    # Headlamps (distinct BeamL / BeamR + SignalL / SignalR + clear outer Lens!)
    for s in (-1, 1):
        hx, hy, hz = nose_surface(s * .72, .76)
        hy = lamp_y
        # Apply the same local change of shape to the complete optical stack.
        lamp_start = {key:len(batch[0]) for key,batch in mesh.batches.items()}
        beam_mat = 'BeamL' if s < 0 else 'BeamR'
        sig_mat = 'SignalL' if s < 0 else 'SignalR'
        def lamp_point(u,v,depth):
            corner = (1-.12*abs(v)**6)
            x = hx+s*hl_w*u*corner
            y = hy+rise+lamp_sweep*u+hl_h*v*(1-.23*abs(u)**5-pinch*max(0,u))
            # Retain clearance at the recessed inner bowl, sweeping the end
            # of the lens around the corner rather than past the fender.
            z = hz-.039+.034*u+.089*max(0,u)**2+depth
            return x,y,z
        def bucket(u,v,d):
            x,y,z = lamp_point(u,v,-.036+.118*d)
            return x-s*d*.028*u, y+(hy-y)*d*.24,z
        for edge in (-1,1):
            grid('Trim',seq_signed,[0,.08,.85,1],lambda u,d:bucket(u,edge,d),edge*s>0)
            grid('Trim',seq_signed,[0,.08,.85,1],lambda v,d:bucket(edge,v,d),edge*s<0)
            # Rolled painted lip around the black internal lamp bucket.
            def collar(u,v,d):
                x,y,z = lamp_point(u,v,-.039+.009*d)
                return x+s*.019*u*d,y+.013*v*d,z
            grid('Paint',seq_signed,[0,.18,.66,1],lambda u,d:collar(u,edge,d),edge*s<0)
            grid('Paint',seq_signed,[0,.18,.66,1],lambda v,d:collar(edge,v,d),edge*s>0)
        grid('Reflector',seq_signed,seq_signed,lambda u,v:lamp_point(u,v,0),s>0)
        # Dark gasket around the bonded lens edge.
        for edge in (-1,1):
            tube('Rubber',[lamp_point(u,edge,-.035) for u in seq_signed],.004,6)
            tube('Rubber',[lamp_point(edge,v,-.035) for v in seq_signed],.004,6)
        tube('Chrome',[lamp_point(u,.82,-.026) for u in seq_signed],.008,8)
        grid('Lens',seq_signed,seq_signed,lambda u,v:lamp_point(u,v,-.035-.008*(1-v*v)),s>0)
        for edge in (-1,1):
            tube('Chrome',[lamp_point(u,edge,-.021) for u in seq_signed],.006,6)
            tube('Rubber',[lamp_point(edge,v,-.019) for v in seq_signed],.007,6)
        lamps = [(-.54,.43),(.085,.55)]
        if kind in ('hiace','prado'):
            lamps = [(-.24,.59)]
        for offset,scale in lamps:
            cx,cy,cz = lamp_point(offset,0,-.009)
            radius = min(.060,hl_h*scale)
            slope = (.034+.178*max(offset,0))*s/hl_w
            if kind == 'hiace':
                pod('Chrome',cx,cy,cz-.008,.112,.074,.012,.33,slope)
                for bar in range(-4,5):
                    dx = bar*.021
                    tube('Reflector',[(cx+dx,cy+dy,cz-.023+slope*dx) for dy in (-.053,.053)],.009,6)
                pod(beam_mat,cx,cy,cz-.028,.046,.029,.006,.66,slope)
                continue
            if kind == 'prado':
                pod('Chrome',cx,cy,cz+.004,.107,.091,.012,.44,slope)
                tube(beam_mat,[lamp_point(u,-.76,-.019) for u in (-.72,-.1,.42)],.01,7)
            def parabolic(a,t):
                r = radius*(.32+.74*t)
                dx = r*cos(a*2*pi)
                return cx+dx, cy+r*sin(a*2*pi), cz+.004-.019*t*t+slope*dx
            grid('Chrome',seq(32),seq(5),parabolic,True)
            for r,mat,thickness in [(1.1,'Chrome',.006),(.85,'Trim',.005),(.68,'Chrome',.003)]:
                tube(mat,[(cx+radius*r*cos(a*2*pi),cy+radius*r*sin(a*2*pi),
                           cz-.012+slope*radius*r*cos(a*2*pi)) for a in seq(32)],thickness,6)
            for i in range(16):
                a=i*pi/8
                tube('Chrome',[(cx+r*cos(a),cy+r*sin(a),cz-.013+slope*r*cos(a))
                               for r in (radius*.56,radius*.96)],.0019,5)
            pod(beam_mat,cx,cy,cz-.012,radius*.47,radius*.47,.013,.93,slope)
            pod('Lens',cx,cy,cz-.018,radius*.58,radius*.58,.012,.94,slope)
        for i in range(5):
            u = .49+.072*i
            tube(sig_mat,[lamp_point(u,v,-.016) for v in (-.57,.52)],.006,6)
        # Sweep the housing into the fender, leaving the inner corner low.
        # Normalized coordinates keep the projector and lens co-registered.
        for key,(verts,_) in mesh.batches.items():
            for i in range(lamp_start.get(key,0),len(verts)):
                x,a,b = verts[i]
                y,z = (b,-a) if HAS_BPY else (a,b)
                u,v = (s*x-abs(hx))/hl_w,(y-hy)/hl_h
                x += s*slant*hl_w*v*(1-.17*u*u)
                y += lift*u
                # Keep lens, gasket and reflector offsets while bending their
                # common support surface to the wing at the new x/y station.
                local_depth = z-(hz-.039+.034*u+.089*max(0,u)**2)
                t = min(1,max(0,height_fraction(z_f,y)))
                w = flank(1,z_f,t)[0]
                fraction = abs(x)/w
                if fraction>.87:
                    fraction = .87+.097*(1-exp(-((fraction-.87)/.097)))
                    x = s*w*fraction
                z = nose_surface(fraction,t)[2]+.046-depth+local_depth
                verts[i] = (x,-z,y) if HAS_BPY else (x,y,z)
        # Lower bumper fog lamp pod
        fx, fy, fz = nose_surface(s * 0.74, 0.27)
        if kind == 'hiace':
            for dy in (-.025,0,.025):
                tube('Rubber',[(fx+dx,fy+dy,fz-.048+.18*s*dx) for dx in (-.062,.062)],.005,6)
            pod('Trim',fx,fy,fz-.013,.097,.064,.035,.37,.18*s)
            continue
        if kind == 'harrier':
            pod('Rubber',fx,fy,fz-.01,.116,.048,.023,.44,.22*s)
            pod('Reflector',fx,fy,fz-.032,.104,.034,.014,.48,.22*s)
            continue
        # Three different fog lamp surrounds on the sedan, wagon and 4x4.
        surround, fw, fh, power = dict(premio=('Paint',.12,.068,.52),
            forester=('Trim',.099,.082,.78),prado=('Trim',.118,.087,.38))[kind]
        pod(surround,fx,fy,fz-.002,fw,fh,.033,power,.26*s)
        tube('Chrome' if kind!='forester' else 'Paint',
             [(fx+.061*cos(a*2*pi),fy+.054*sin(a*2*pi),fz-.04+.013*s*cos(a*2*pi))
              for a in seq(28)],.006,6)
        pod('Rubber', fx, fy, fz - .018,.063,.055,.022,.93,.22*s)
        pod('Chrome', fx, fy, fz - 0.036, 0.046, 0.044, 0.018, 1.0, 0.20 * s)
        pod('Lens', fx, fy, fz - 0.044, 0.052, 0.046, 0.016, 0.55, 0.20 * s)

    # Fascia shut lines, lower valance and a narrow return along the bumper lip.
    for surface,direction in [(nose_surface,-1),(rear_surface,1)]:
        shut = .435 if direction < 0 and kind in ('hiace','prado') else .519
        for t,r,mat in [(.055,.012,'Trim'),(shut,.0026,'Rubber')]:
            tube(mat,[(x,y,z+direction*.003) for x,y,z in
                      [surface(u,t) for u in us]],r,6)
    for side in (-1,1):
        tube('Rubber',[(x,y,z+.004) for x,y,z in
                      [rear_surface(side*.60,t) for t in (.53,.62,.75,.84,.95,1)]],.003,6)
    # 7. Rear Tail Lamps, Chrome Garnish, Exhaust & Prado Tailgate Spare Wheel
    for s in (-1, 1):
        # Map each optic onto the rear pressing so the outboard edge follows
        # the corner. Depth is measured from the sheet metal, toward the viewer.
        center, span, height, sweep = {
            'premio': (.71,.265,.127,.037),
            'harrier': (.704,.273,.136,.065),
            'forester': (.835,.138,.202,.013),
            'hiace': (.869,.108,.233,0),
            'prado': (.832,.144,.204,.016),
        }[kind]
        tall = kind in ('hiace','forester','prado')
        def tail(u,v,depth):
            a = center+span*u*(1-.12*abs(v)**5)
            b = .741+sweep*u+height*v*(1-.12*abs(u)**6)
            x,y,z = rear_surface(s*a,b)
            return x,y,z+depth+.007*(1-u*u)*(1-v*v)
        def panel(mat,left,right,bottom,top,depth):
            grid(mat,[left+(right-left)*f for f in seq(14)],
                 [bottom+(top-bottom)*f for f in seq(8)],
                 lambda u,v:tail(u,v,depth),s<0)
        panel('Rear',-1,1,-1,1,.012)
        panel('Lens',-1,1,-1,1,.034)
        for edge in (-1,1):
            grid('Rear',seq_signed,[0,.034],lambda u,d:tail(u,edge,d))
            grid('Rear',seq_signed,[0,.034],lambda v,d:tail(edge,v,d))
            tube('Rubber',[tail(u,edge,.013) for u in seq_signed],.005,6)
            tube('Rubber',[tail(edge,v,.013) for v in seq_signed],.005,6)
        sig = 'SignalL' if s<0 else 'SignalR'
        if tall:
            panel('Reflector',-.91,.91,-.39,.11,.016)
            panel('Reverse',-.86,.86,-.35,-.15,.021)
            panel(sig,-.86,.86,-.11,.075,.021)
            for v in (.25,.43,.61,.79,-.57,-.75):
                tube('Stop',[tail(u*.78,v,.023) for u in seq_signed],.009,7)
        else:
            panel('Reflector',-.89,.89,-.72,-.225,.017)
            panel('Reverse',-.85,-.04,-.65,-.30,.022)
            panel(sig,.03,.85,-.65,-.30,.022)
            for cx in (-.45,.45):
                for r in (.27,.40):
                    tube('Stop',[tail(cx+r*.78*cos(a*2*pi),.326+r*1.16*sin(a*2*pi),.024)
                                 for a in seq(32)],.006,6)
        # Prismatic ribs behind the clear cover.
        for i in range(17):
            u = -.8+.1*i
            tube('Chrome',[tail(u,v,.026) for v in ((-.32,.06) if tall else (-.62,-.31))],.0015,4)

    # Curved garnish over the recessed mounting panel.
    if kind != 'prado':
        def garnish(t):
            x = t*pocket_w
            y = plate_y+pocket_h+.012-.014*t*t
            z = rear_surface(x/half_w,height_fraction(z_r,y))[2]
            return x,y,z+.018
        tube('Trim' if kind=='forester' else 'Chrome',
             [garnish(2*t-1) for t in seq(24)],.012,8)

    # Prado J120 signature tailgate-mounted full-size spare tyre hard cover (prado_front.jpg!)
    if kind == 'prado':
        _, sy, sz = rear_surface(0.22, 0.66)
        # Offset right (+0.20 m) just like real J120 TX so the yellow rear plate sits cleanly on the left!
        # Circular moulded shell, stepped locking band and inset face.
        def cover(mat,profile):
            grid(mat,seq(52),range(len(profile)),lambda t,i: (
                .20+profile[i][0]*cos(2*pi*t),sy+.04+profile[i][0]*sin(2*pi*t),
                sz+profile[i][1]))
        cover('Trim',[(.374,-.014),(.377,.052),(.377,.095),(.35,.099)])
        cover('Chrome',[(.378,.092),(.378,.102),(.37,.106)])
        cover('Paint',[(.372,.099),(.374,.156),(.368,.212),(.345,.252),
                       (.31,.266),(.283,.266),(.276,.253),(.26,.252),(.178,.266),(.001,.27)])
        pod('Chrome', 0.20, sy + 0.04, sz + 0.275, 0.125, 0.042, 0.012, 0.35)

    # HiAce rear parking under-mirror on top-left corner (hiace_rear.jpg)
    if kind == 'hiace':
        mx, my, mz = roof_pt(-0.74, 1.0)
        tube('Trim', [(mx, my - 0.02, mz + 0.02), (mx - 0.06, my - 0.12, mz + 0.16)], 0.012, 6)
        pod('Trim', mx - 0.07, my - 0.16, mz + 0.18, 0.068, 0.052, 0.032, 0.45)

    # Split bumper valance, reflectors and a parked rear wiper.
    for s in (-1,1):
        px,py,pz = rear_surface(s*.7,.17)
        pod('Trim',px,py,pz+.007,.134,.039,.018,.35)
        pod('Rear',px,py,pz+.024,.104,.018,.008,.42)
    _,by,bz = rear_surface(0,.065)
    pod('Trim',0,by,bz+.006,half_w*.78,.024,.021,.28)
    if kind != 'premio':
        tube('Trim',[(x,y,z+.023) for x,y,z in [rw_pt(u,.92) for u in (0,-.18,-.38,-.6)]],.01,7)
        x,y,z = rw_pt(0,.92)
        pod('Rubber',x,y,z+.022,.026,.026,.017,.65)
    # Exhaust pipe tip
    ex_x = 0.48 if kind != 'prado' else 0.54
    pod('Chrome', ex_x, sill_y + 0.02, z_r + tail_depth * 0.72, 0.040 if kind == 'forester' else 0.030, 0.036, 0.085, 0.6)
    pod('Rubber', ex_x, sill_y + 0.02, z_r + tail_depth * 0.72 + 0.06, 0.032 if kind == 'forester' else 0.022, 0.028, 0.03, 0.6)

    # 8. Build the Wheel asset
    build_wheel(w_rad, spec['tyre_w'], spec['spokes'],kind)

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
        roof_w_ratio=.804,
        ws_base=-0.94,
        roof_f=-0.20,
        roof_b=.91,
        rear_base=1.70,
        hl_w=0.22,
        hl_h=0.088,
        door_zs=[-0.86, 0.08, 1.02],
        handle_zs=[-0.04, 0.86],
        pillars=[(.08,.13,'Trim',.051),(.93,.64,'Trim',.013)],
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
        roof_w_ratio=.835,
        ws_base=-0.88,
        roof_f=-0.24,
        roof_b=1.77,
        rear_base=2.04,
        hl_w=0.21,
        hl_h=0.098,
        door_zs=[-0.82, 0.06, 0.96],
        handle_zs=[-0.06, 0.82],
        pillars=[(.06,.055,'Trim',.021),(.96,.925,'Paint',.057)],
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
        roof_w_ratio=.812,
        ws_base=-1.025,
        roof_f=-.115,
        roof_b=1.41,
        rear_base=2.14,
        hl_w=0.23,
        hl_h=0.102,
        door_zs=[-0.86, 0.06, 1.00],
        handle_zs=[-0.05, 0.88],
        pillars=[(.06,.12,'Trim',.048),(1.00,.83,'Trim',.033)],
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
        ws_base=-2.01,
        roof_f=-1.61,
        roof_b=2.045,
        rear_base=2.18,
        hl_w=0.19,
        hl_h=0.135,
        door_zs=[-0.68, 0.42],
        handle_zs=[-0.82, 0.30],
        pillars=[(-.68,-.72,'Paint',.102),(.42,.46,'Trim',.033)],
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
        roof_f=-.285,
        roof_b=1.89,
        rear_base=2.14,
        hl_w=0.21,
        hl_h=0.125,
        door_zs=[-0.86, 0.08, 1.04],
        handle_zs=[-0.04, 0.90],
        pillars=[(.08,.045,'Trim',.056),(1.04,.917,'Trim',.045)],
    ),
]

if __name__ == '__main__':
    for s in SPECS:
        build_vehicle(s)
