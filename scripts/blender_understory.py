"""Run from the repository root with Blender 5.3 in background mode."""
import bpy
import random
from math import sin, cos
from pathlib import Path

rng = random.Random(381)
bpy.ops.wm.read_factory_settings(use_empty=True)
verts, faces, colors = [], [], []


def point(x, y, z, tint, shade):
    verts.append((x, y, z))
    colors.append((*[c * shade for c in tint], 1))


def leaf(x, y, z, a, length, height, width, arch, tint, steps=4):
    # Three rails form a folded blade with a raised, pale midrib.
    for j in range(steps + 1):
        t = j / steps
        r = length * t
        bend = arch * sin(3.14159 * t)
        w = width * (.018 + sin(3.14159 * t) ** .76)
        n = len(verts)
        for k in (-1, 0, 1):
            point(x + cos(a)*r - sin(a)*w*k, y + sin(a)*r + cos(a)*w*k,
                  z + height*t + bend - abs(k)*w*.32 + k*w*t*.24,
                  tint, (.32 + t*.74) * (1.24 if k == 0 else .87))
        if j:
            for i in (n, n+1):
                faces.append((i-3, i-2, i+1, i))


def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    attr = mesh.color_attributes.new(name="Color", type='FLOAT_COLOR', domain='POINT')
    for dst, color in zip(attr.data, colors):
        dst.color = color
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    verts.clear()
    faces.clear()
    colors.clear()


for i in range(14):
    a = 2.4*i
    t = i/14
    leaf(0, 0, -.09, a, .95-.67*t, .18+.94*t, rng.uniform(.083,.154),
         .24-.11*t, rng.choice([(.115,.32,.041), (.07,.24,.055), (.22,.41,.06)]))
for i in range(16):
    a, r = rng.uniform(0,6.28), rng.uniform(.22,1.04)
    leaf(cos(a)*r, sin(a)*r, -.03, a+i, .26, .056, .065, .053,
         rng.choice([(.36,.17,.036), (.18,.074,.023), (.32,.28,.062)]), 2)
finish("Rosette")

# A woody climbing stem, a trailing shoot and alternating heart-shaped leaves.
for j in range(23):
    t = j/22
    x, y, z = .15*sin(t*9), .11*cos(t*8), 5.5-11*t
    n = len(verts)
    for k in range(4):
        point(x+.043*cos(k*1.5708), y+.043*sin(k*1.5708), z, (.12,.08,.022), 1)
    if j:
        for k in range(4):
            a, b = n+k, n+(k+1)%4
            faces.append((a-4, a, b, b-4))
for j in range(19):
    t = j/22
    leaf(.15*sin(t*9), .11*cos(t*8), 5.5-11*t, j*2.4, rng.uniform(.22,.58),
         -.33, .14, .12, (.14,.32,.037), 3)
finish("Liana")

bpy.ops.export_scene.gltf(filepath=str(Path.cwd() / "public/models/forest-floor.glb"),
                          export_vertex_color='ACTIVE', export_materials='NONE',
                          export_all_vertex_colors=True, export_yup=True)
