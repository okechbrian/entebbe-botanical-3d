"""Run with Blender's bpy module. Local coordinates are right, up, streetward."""
from pathlib import Path
from math import sin, cos
import bpy
import bmesh
from mathutils import Matrix

bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
paint = bm.faces.layers.int.new("paint")
cream, metal, dark, glass = 0xe7d9b9, 0x666258, 0x292926, 0x30444a


def block(x, y, z, w, h, d, tone, bevel=0, pitch=0):
    matrix = (Matrix.Translation((x, -z, y)) @ Matrix.Rotation(pitch, 4, 'X')
              @ Matrix.Diagonal((w, d, h, 1)))
    verts = bmesh.ops.create_cube(bm, size=1, matrix=matrix)["verts"]
    edges = {e for v in verts for e in v.link_edges}
    for e in edges:
        for face in e.link_faces:
            face[paint] = tone
    if bevel:
        bmesh.ops.bevel(bm, geom=list(edges) + verts, offset=bevel, segments=1, affect='EDGES')


def finish(name):
    global bm, paint
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    tones = mesh.attributes["paint"]
    colors = mesh.color_attributes.new(name="Color", type='BYTE_COLOR', domain='CORNER')
    for face in mesh.polygons:
        rgb = tones.data[face.index].value
        for i in face.loop_indices:
            height = mesh.vertices[mesh.loops[i].vertex_index].co.z
            shade = min(1, .64 + max(0, height) * .68) if name != 'Casement' else 1
            colors.data[i].color_srgb = [shade * ((rgb >> n) & 255) / 255 for n in (16, 8, 0)] + [1]
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
    print(name, len(mesh.polygons))
    bm = bmesh.new()
    paint = bm.faces.layers.int.new("paint")


# Deep reveals, fanlight, steel mullions and projecting concrete drip ledge.
block(0, 0, .035, 1.63, 1.49, .11, dark)
block(0, 0, .093, 1.48, 1.32, .025, glass)
for x in [-.72, -.24, .24, .72]:
    block(x, 0, .13, .042, 1.36, .055, metal)
block(0, .36, .13, 1.5, .045, .06, metal)
block(0, -.75, .12, 1.8, .11, .32, 0x9c8d7a)
block(0, .81, .21, 1.98, .115, .52, cream)
finish("Casement")

for variant, name in enumerate(["Kiosk", "Shutter", "Glazier"]):
    block(0, 1.26, .046, 2.93, 2.23, .12, dark, .014)
    if variant == 1:
        block(0, 1.23, .11, 2.68, 2.06, .05, 0x645e52)
        for j in range(24):
            block(0, .25 + j*.084, .16, 2.67, .066, .045, 0x9e998a, pitch=.19)
        block(0, .26, .21, .36, .08, .06, dark)
    else:
        block(0, 1.22, .11, 2.72, 2.05, .045, glass)
        for j in range(4):
            block(-1.32+j*.88, 1.24, .15, .061, 2.11, .085, cream)
        for y in [.24, 1.92, 2.26]:
            block(0, y, .15, 2.75, .058, .09, cream)
        if variant == 0:
            block(0, .59, .21, 2.77, .86, .36, 0x986038, .028)
            block(0, 1.05, .3, 2.91, .09, .65, cream, .022)
            for j in range(-8, 9):
                block(.153*j, 1.69 if abs(j)>1 else 1.89, .22, .024,
                      1.22 if abs(j)>1 else .82, .03, dark)
            block(0, 1.47, .23, 2.68, .03, .035, dark)
        else:
            for x in [-.36, .36]:
                block(x, 1.17, .217, .038, .43, .08, 0xc1ac81, .009)
    for x in [-1.49, 1.49]:
        block(x, 1.27, .09, .16, 2.36, .26, cream, .016)
        block(x, 2.18, .55, .045, .052, 1.04, metal, pitch=-.32)
    for j in range(27):
        block((j-13)*.116, 2.384, .6, .118, .035, 1.34,
              0x85887e if j%2 else 0x686e67, pitch=.155)
    block(0, 2.24, 1.26, 3.17, .105, .11, 0x574c40, .02)
    finish(name)

# A concrete inlet with separate metal bars and chipped-looking bevels.
for x in [-.43, .43]:
    block(x, .106, 0, .15, .18, .93, 0x968878, .016)
for j in range(9):
    block(.084*(j-4), .153, 0, .039, .045, .85, 0x474239)
finish("Inlet")

bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[1] /
                          "public/rally/entebbe-fronts.glb"), export_format='GLB',
                          export_materials='NONE', export_vertex_color='ACTIVE',
                          export_active_vertex_color_when_no_material=True)
