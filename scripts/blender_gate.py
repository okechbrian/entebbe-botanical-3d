"""blender -b -t 2 -P scripts/blender_gate.py. Metres, park interior along +Z in Three."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(1898)
pi, sin, cos = math.pi, math.sin, math.cos
parts = {}


def material(name, rgb, rough=.8, metal=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = tuple((c / 255)**2.2 for c in bytes.fromhex(rgb)) + (1,)
    m.roughness, m.metallic = rough, metal
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = m.diffuse_color
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    parts[m] = bmesh.new()
    return m


lime = material("Limewash", "f6e9cb")
stone = material("Footing", "907e69")
iron = material("Ivory enamel", "e4decd", .37, .25)
metal = material("Galvanised", "8c9192", .4, .55)
green = material("Forest green", "154338", .49)
wood = material("Mahogany", "784532")
glass = material("Smoked glazing", "293f42", .18, .4)
canvas = material("Canvas", "fffaed")
blue = material("Check-in chairs", "214891", .4)
tile = [material("Roof %d" % i, col) for i, col in enumerate(["873f27","a35435","753927"])]


def pos(x, y, z):
    return Vector((x, -z, y))


def box(mat, x, y, z, w, h, d, yaw=0, bevel=0):
    bm = parts[mat]
    transform = Matrix.Translation(pos(x,y,z)) @ Matrix.Rotation(yaw,4,'Z')
    verts = bmesh.ops.create_cube(bm, size=1, matrix=transform @ Matrix.Diagonal((w,d,h,1)))['verts']
    if bevel:
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=verts+edges, offset=bevel, segments=2, affect='EDGES')


def rod(mat, a, b, r, end=None, n=8):
    start, delta = pos(*a), pos(*b)-pos(*a)
    rot = delta.to_track_quat('Z','Y').to_matrix().to_4x4()
    bmesh.ops.create_cone(parts[mat], cap_ends=True, segments=n, radius1=r,
        radius2=end if end is not None else r, depth=delta.length,
        matrix=Matrix.Translation(start+delta/2) @ rot)


# Stepped coping, drip mouldings, hinge straps, open leaves with forged finials.
for side in (-1,1):
    x = 3.65*side
    for mat,y,w,h in [(stone,.04,.84,.6),(lime,.39,.76,.14),(lime,1.57,.66,2.27),
                      (stone,2.71,.72,.09),(lime,2.81,.84,.13),(lime,2.93,.69,.13)]:
        box(mat,x,y,0,w,h,w,bevel=.018)
    for face in [-1,1]:
        box(stone,x,1.58,.331*face,.45,1.86,.012)
        box(lime,x,1.58,.34*face,.413,1.815,.02)
    for h in [.42,1.96]:
        box(metal,x-side*.32,h,.28,.23,.12,.24)
        rod(metal,(x-side*.38,h-.125,.39),(x-side*.38,h+.125,.39),.056)
    def leaf(t,h):
        return (side*(3.27+.25*t),h,.39+.968*t)
    for h in [.28,.47,1.8,1.98]:
        rod(iron,leaf(0,h),leaf(3.18,h),.042,n=4)
    rod(iron,leaf(0,.28),leaf(3.18,1.98),.029,n=4)
    for i in range(21):
        t = 3.18*i/20
        h = 2.12+.18*(i/20)**3
        rod(iron,leaf(t,.18),leaf(t,h),.021 if i%20 else .052,n=6)
        rod(iron,leaf(t,h),leaf(t,h+.14),.055,.002,4)
    for i in range(9):
        box(stone,side*(4.48+i*1.02),.025-.007*side*i,-.29,1,.32,.34,bevel=.022)

# Independent welcome sign, underside rails and brass-coloured border in the sign texture.
for x in [-8.15,-4.65]:
    box(green,x,1.26,-1.06,.13,2.97,.13,bevel=.01)
    box(stone,x,.09,-1.06,.28,.49,.28)
box(green,-6.4,1.87,-1.16,4.43,1.66,.14,bevel=.027)
box(wood,-6.4,2.73,-1.16,4.59,.078,.32,bevel=.014)

# Octagonal booth on a raised plinth. Tiered courses and hip flashings.
cx, cz = -6.1, 4.15
for mat,y,h,r in [(stone,-.31,.45,1.98),(lime,.14,.89,1.65),(wood,1.03,.1,1.79),
                  (glass,1.13,1.11,1.59),(lime,2.24,.28,1.66),(wood,2.52,.17,2.2)]:
    rod(mat,(cx,y,cz),(cx,y+h,cz),r)
for i in range(8):
    a = i*pi/4
    x,z = cx+1.61*cos(a),cz+1.61*sin(a)
    box(wood,x,1.72,z,.13,1.26,.13,-a)
    rod(wood,(x,2.08,z),(cx+2.07*cos(a),2.56,cz+2.07*sin(a)),.067,n=4)
    rod(tile[1],(cx+2.22*cos(a),2.68,cz+2.22*sin(a)),(cx,3.99,cz),.055)
for i in range(12):
    r=2.24-i*.18
    y=2.67+i*.106
    rod(rng.choice(tile),(cx,y,cz),(cx,y+.13,cz),r,r-.22)
rod(wood,(cx,3.94,cz),(cx,4.23,cz),.13,.012)

# Stretched fabric canopy, edge valances and folding furniture.
cx,cz=6.08,4.12
for i in [-1,1]:
    for j in [-1,1]:
        x,z=cx+i*1.54,cz+j*1.54
        rod(metal,(x,-.33,z),(x,2.36,z),.039)
        for dx,dz in [(i,0),(0,j)]:
            rod(metal,(x,1.83,z),(x-.52*dx,2.32,z-.52*dz),.019)
    box(canvas,cx+i*1.61,2.27,cz,.035,.215,3.24)
    box(canvas,cx,2.27,cz+i*1.61,3.24,.215,.035)
    x=cx+i*.54
    box(blue,x,.36,cz+.3,.48,.085,.46,bevel=.03)
    box(blue,x,.59,cz+.51,.48,.47,.075,bevel=.032)
    for dx in [-.2,.2]:
        for dz in [-.18,.18]:
            rod(blue,(x+dx*1.18,-.22,cz+.3+dz*1.23),(x+dx,.34,cz+.3+dz),.028)
        rod(metal,(x+dx,-.21,cz-.8),(x-dx,.72,cz-.36),.024)
box(wood,cx,.72,cz-.58,2.12,.085,.65,bevel=.02)
bm=parts[canvas]
rings=[]
for k in range(10):
    f=1-.999*k/9
    rings.append([bm.verts.new(pos(cx+dx*f,2.37+1.45*(1-f)**2,cz+dz*f))
                  for dx,dz in [(-1.64,-1.64),(-1.64,1.64),(1.64,1.64),(1.64,-1.64)]])
for low,high in zip(rings,rings[1:]):
    for i in range(4):
        bm.faces.new((low[i-1],low[i],high[i],high[i-1]))
rod(metal,(cx,3.79,cz),(cx,3.99,cz),.04)
rod(metal,(5.4,-.21,-1.1),(5.4,6.25,-1.1),.09,.045)
for i in [-1,1]:
    rod(metal,(5.4,5.52,-1.1),(5.4+i*.78,5.93,-1.1),.038)
    box(metal,5.4+i*.81,5.94,-1.1,.5,.09,.26)
    box(canvas,5.4+i*.81,5.89,-1.1,.42,.025,.21)
box(metal,5.4,6.26,-1.1,1.24,.05,.76)
box(glass,5.4,6.295,-1.1,1.18,.03,.71)

# Batch by finish and project UVs at metre scale for the shared Three.js material.
for mat,bm in parts.items():
    bm.normal_update()
    uv=bm.loops.layers.uv.new()
    for face in bm.faces:
        axis=max(range(3),key=lambda i:abs(face.normal[i]))
        for loop in face.loops:
            loop[uv].uv=tuple(c for i,c in enumerate(loop.vert.co) if i!=axis)
    mesh=bpy.data.meshes.new(mat.name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    bpy.context.collection.objects.link(bpy.data.objects.new(mat.name,mesh))
target=Path(__file__).resolve().parents[1]/'public/models/berkeley-gate.glb'
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True)
