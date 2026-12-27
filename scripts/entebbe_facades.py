"""Run with Blender's bpy module. Local coordinates are right, up, streetward."""
from pathlib import Path
from math import sin, cos
import bpy
import runpy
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
            shade = min(1, .64 + max(0, height) * .68) if name not in ('Casement', 'VentWindow') else 1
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

# Shop units sit on the raised apron. Recessed shelves behind folded doors
# give depth without rendering a whole interior or requiring alpha glass.
for trade, name in enumerate(['Duka', 'Produce', 'CashWindow', 'Workshop']):
    block(0, 1.29, .055, 3.02, 2.26, .105, 0x211f19)
    for side in (-1, 1):
        block(side*1.49, 1.29, .19, .155, 2.36, .42, cream, .012)
        block(side*1.37, 1.29, .18, .054, 2.26, .22, metal)
        # Hinged concertina leaves and exposed hinge straps.
        for j in range(3):
            block(side*(1.18+j*.061), 1.29, .27, .046, 2.17, .34,
                  [0x4b8279, 0x997349, 0x953b24, 0x456075][trade])
        for y in (.44, 1.98):
            block(side*1.25, y, .45, .23, .058, .045, dark)
    block(0, 2.3, .24, 2.72, .24, .35, 0x8c897e, .024)
    for y in (2.13, 2.07, 2.01):
        block(0, y, .33, 2.69, .047, .046, metal)
    if trade in (0, 1):
        # Goods behind the counter, a walk-in gap at the right.
        for row in range(3):
            h = .72+row*.41
            block(-.31, h, .215, 1.61, .047, .224, 0xaa7046)
            for j in range(7):
                size = .13+.049*((j+row*2) % 4)
                block(-.98+j*.22, h+.026+size/2, .212, .165, size, .123,
                      [0xb76032, 0xcfb581, 0x718043, 0x8d3230, 0x587c80][(j+row*3)%5])
        block(-.32, .50, .5, 1.66, .7, .51, 0x865332, .016)
        block(-.32, .875, .5, 1.78, .069, .63, 0xe0bf86, .014)
        if trade == 1:
            for j in range(3):
                x = -.88 + j*.56
                block(x, .99, .56, .54, .16, .44, 0x9f7544, pitch=.18)
                for n in range(5):
                    block(x-.19+.097*n, 1.11+(n%2)*.04, .54, .106, .132, .24,
                          [0xc54227, 0x76943c, 0xe0ae3c][j], .037, .27)
    elif trade == 2:
        block(0, 1.19, .14, 2.28, 1.76, .042, glass)
        block(0, .59, .35, 2.28, .89, .53, 0xb44024)
        block(0, 1.06, .41, 2.43, .086, .65, cream, .016)
        for j in range(-7, 8):
            low = 1.45 if abs(j)<2 else 1.1
            block(j*.15, (low+2)/2, .4, .022, 2-low, .032, 0xb1a990)
        block(0, 1.46, .4, 2.24, .034, .045, metal)
    else:
        for j in range(13):
            block(0, 1.93-j*.092, .32, 2.27, .084, .07, 0x697b7c, pitch=.22)
        for j in range(5):
            block(-.9+j*.33, .44, .28, .26, .56, .26, 0x886c47)
    finish(name)

# A deep shade hood with steel brackets, rolled hem and narrow valance.
for j in range(13):
    col = 0xe7d6af if j%2 else 0x9d3421
    block((j-6)*.253, 2.41, .68, .254, .036, 1.32, col, pitch=.22)
    block((j-6)*.253, 2.19, 1.32, .254, .165, .034, col)
for x in (-1.46, 1.46):
    block(x, 2.05, .8, .045, .05, 1.08, dark, pitch=-.39)
finish('Sunshade')

# Residential compound: twin steel gate, inset panels, grille and latch.
for side in (-1, 1):
    x = side*.821
    block(x, .86, 0, 1.627, 1.66, .12, 0x495c55)
    for j in range(4):
        block(x-.585+j*.39, .88, .073, .34, 1.38, .055, 0x65786f, .019)
    for y in (.14, 1.6, 1.99):
        block(x, y, .076, 1.63, .095, .069, dark)
    for j in range(9):
        block(x-.72+j*.18, 1.8, .04, .032, .39, .047, dark)
    block(side*.12, 1.03, .13, .044, .23, .065, cream)
finish('CompoundGate')

block(0, 1.18, .06, 1.59, 2.35, .12, dark)
for side in (-1, 1):
    block(side*.35, 1, .14, .675, 1.95, .085, 0x76442b)
    for y in (.5, 1.45):
        block(side*.35, y, .2, .53, .77, .068, 0x925938, .028)
    block(side*.085, 1.09, .263, .04, .16, .066, 0xd4b572)
for i in range(8):
    block(-.61+i*.175, 2.12, .16, .043, .25, .055, metal)
block(0, 2.5, .49, 2.28, .13, 1.18, cream, .02, .075)
for side in (-1, 1):
    block(side*.97, 1.19, .84, .142, 2.4, .145, cream, .012)
block(0, .049, .52, 2.31, .12, 1.14, 0x927f69, .015)
finish('Porch')

block(0, 0, .05, 1.7, 1.46, .12, dark)
for i in range(8):
    block(0, -.53+i*.143, .15, 1.52, .145, .047, 0x53696a, pitch=.49)
for x in (-.75, -.48, -.24, 0, .24, .48, .75):
    block(x, 0, .24, .029, 1.4, .033, 0x282e2e)
block(0, -.73, .17, 1.82, .106, .37, 0xa08e7a)
block(0, .8, .28, 1.96, .1, .62, cream, pitch=.1)
finish('VentWindow')

# Repeatable 3.6 m market bay. Open gallery rails, beam ends, ventilation
# blocks and a ribbed metal roof all follow the mapped perimeter.
for x in (-1.68, 1.68):
    block(x, 3.61, 1.64, .21, 7.42, .28, 0xe3ba86, .018)
    block(x, .46, 1.64, .32, 1, .36, 0x944e35)
    block(x, 7.03, .89, .11, .18, 2.21, 0x725244)
block(0, 3.63, .83, 3.6, .24, 2.21, 0xcd8759)
block(0, 5.26, .08, 3.46, 2.96, .14, 0x3b3930)
for y in (3.9, 4.74):
    block(0, y, 1.69, 3.36, .073, .082, 0x425e58)
for j in range(14):
    block(-1.53+j*.235, 4.29, 1.69, .032, .86, .04, 0x516863)
for j in range(7):
    block(-1.42+j*.47, 6.38, .21, .155, .82, .32, cream)
for j in range(15):
    block((j-7)*.24, 7.31, 1, .241, .06, 2.54, 0xa3462d if j%2 else 0xc1613b, pitch=.105)
block(0, 7.15, 2.25, 3.6, .22, .086, 0x84391e)
finish('MarketGallery')

# A shadowed pedestrian entrance, with folded steel gates either side
# and a louvred fanlight. The market remains a drive-by landmark.
block(0, 1.58, .055, 3.5, 3.16, .1, 0x211e1b)
for side in (-1, 1):
    block(side*1.54, 1.61, .35, .23, 3.22, .64, 0xd8af79)
    for i in range(4):
        block(side*(1.15+i*.068), 1.48, .31, .045, 2.89, .46, 0x39645f)
    for y in (.45, 1.54, 2.53):
        block(side*1.26, y, .556, .3, .048, .043, metal)
block(0, 3.01, .33, 3.08, .15, .62, cream)
for j in range(4):
    block(0, 3.14+.085*j, .15, 3.37, .078, .13, 0x685e50, pitch=.35)
finish('MarketEntry')

runpy.run_path(str(Path(__file__).with_name('kitooro_plants.py')))
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[1] /
                          "public/rally/entebbe-fronts.glb"), export_format='GLB',
                          export_materials='NONE', export_vertex_color='ACTIVE',
                          export_active_vertex_color_when_no_material=True)
