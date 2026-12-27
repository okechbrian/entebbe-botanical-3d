"""Original verge meshes in metres. Called by entebbe_facades.py before GLB export."""
from math import cos, sin, pi
from random import Random
import bpy
from mathutils import Vector


def grow():
    rng = Random(431)
    rand = rng.uniform
    points, faces, colours = [], [], []

    def point(p, colour, light=1):
        points.append((p.x, -p.z, p.y))
        colours.append([min(1, light * ((colour >> n) & 255) / 255)
                        for n in (16, 8, 0)] + [1])
        return len(points) - 1

    def save(name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(points, [], faces)
        mesh.update()
        tint = mesh.color_attributes.new(name="Color", type='BYTE_COLOR', domain='POINT')
        for vertex, rgba in zip(tint.data, colours):
            vertex.color_srgb = rgba
        bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
        points.clear()
        faces.clear()
        colours.clear()

    up = Vector((0, 1, 0))

    def axes(angle):
        return Vector((cos(angle), 0, sin(angle))), Vector((-sin(angle), 0, cos(angle)))

    # Folded, pointed leaves, with a raised midrib and a shaded heart.
    for i in range(12):
        along, across = axes(2.4*i)
        length = rand(.36, .63)
        tall = rand(.43, .68)
        colour = rng.choice([0x729641, 0x496e31, 0x5d8434, 0x87a444])
        for j, width in enumerate([.005, .012, .095, .122, .083, .002]):
            t = j/5
            mid = along*(length*t**1.6) + up*(tall*(1.9*t-1.23*t*t))
            row = [point(mid + across*(k*width) - up*(abs(k)*width*.36),
                         colour, (.48+.65*t) * (1.18 if not k else 1)) for k in (-1, 0, 1)]
            if j:
                for k in (0, 1):
                    faces.append((prev[k], row[k], row[k+1], prev[k+1]))
            prev = row
    save('VergeRosette')

    for i in range(42):
        along, across = axes(rand(0, 2*pi))
        root = along*rand(0, .18)
        height = rand(.14, .46)
        curl = rand(.04, .19)
        tone = rng.choice([0x84923f, 0xb6af5b, 0x728233, 0xc2a462])
        for j, width in enumerate([.012, .009, .005, 0]):
            t = j/3
            mid = root + along*(curl*t*t) + up*(height*(1.62*t-.76*t*t))
            a = point(mid-across*width, tone, .44+.76*t)
            if j == 3:
                faces.append((a-2, a-1, a))
            else:
                point(mid+across*width, tone, .49+.68*t)
                if j:
                    faces.append((a-2, a-1, a+1, a))
    save('SeedGrass')

    # Fallen curled leaf litter and chipped laterite aggregate in a small patch.
    for i in range(13):
        along, across = axes(rand(0, 2*pi))
        origin = Vector((rand(-.29, .29), 0, rand(-.14, .14)))
        r = rand(.017, .054)
        tone = rng.choice([0xbc8052, 0x8a5b3a, 0x926147, 0xb29b7a])
        peak = point(origin+up*r*.69, tone, 1.16)
        ring = [point(origin+axes(n*1.257)[0]*r*rand(.75, 1.35)-up*.008, tone, .64)
                for n in range(5)]
        for n in range(5):
            faces.append((ring[n-1], peak, ring[n]))
    for i in range(5):
        along, across = axes(rand(0, 2*pi))
        origin = Vector((rand(-.24, .24), .012, rand(-.105, .105)))
        tone = rng.choice([0xb48742, 0x87532a, 0xbca355])
        a = point(origin-along*.074, tone)
        point(origin-across*.029+up*.013, tone, .74)
        point(origin+along*.081+up*.016, tone)
        point(origin+across*.03, tone, 1.18)
        faces.extend([(a, a+1, a+2), (a+2, a+3, a)])
    save('LateriteScatter')

    # One arching crown. Staggered ranks of pinnae hang from each curved rachis.
    for i in range(12):
        along, across = axes(i*2.4)
        rise, length = .45+i*.14, 2.54-i*.075
        colour = rng.choice([0x668137, 0x95a745, 0x517335, 0x79933a])
        def rib(t):
            return along*(length*t) + up*(rise*t-1.53*t*t)
        for j in range(11):
            t = j/10
            root = rib(t)
            a = point(root-across*.033, 0x899145)
            b = point(root+across*.033, 0x899145)
            if j:
                faces.append((pa, pb, b, a))
            pa, pb = a, b
            if j == 0:
                continue
            for side in (-1, 1):
                reach = (.17+.36*sin(pi*t))*rand(.8, 1.16)
                tip = root+along*.27+across*(side*reach)-up*reach*.87
                start = point(rib(t-.11), colour, .75)
                point(root, colour, 1.04)
                point(tip, colour, 1.18)
                faces.append((start, start+1, start+2))
    save('FeatherPalm')


grow()
