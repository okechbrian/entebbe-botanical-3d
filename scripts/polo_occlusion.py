"""Blender background bake for the WebGPU showroom. Run at repository root."""
import base64
import json
import struct
from math import sqrt, cos, sin
from pathlib import Path
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree

folder = Path('public/rally')
raw = (folder / 'polo-studio.glb').read_bytes()
size = struct.unpack_from('<I', raw, 12)[0]
doc = json.loads(raw[20:20+size])
binary = memoryview(raw)[28+size:]


def read(index):
    a = doc['accessors'][index]
    view = doc['bufferViews'][a['bufferView']]
    fmt = {5123:'H', 5125:'I', 5126:'3f'}[a['componentType']]
    stride = struct.calcsize('<'+fmt)
    assert view.get('byteStride', stride) == stride
    start = view.get('byteOffset',0) + a.get('byteOffset',0)
    return list(struct.iter_unpack('<'+fmt, binary[start:start+stride*a['count']]))


# Keep glTF vertex order and Y-up coordinates. Include mirrored wheels.
points, faces = [], []
for node in doc['nodes']:
    if 'mesh' not in node:
        continue
    assert 'matrix' not in node and 'children' not in node
    x,y,z,w = node.get('rotation',(0,0,0,1))
    transform = Matrix.LocRotScale(Vector(node.get('translation',(0,0,0))),
                                   Quaternion((w,x,y,z)),Vector(node.get('scale',(1,1,1))))
    for part in doc['meshes'][node['mesh']]['primitives']:
        mat = doc['materials'][part['material']]['name']
        if mat in ('Glass','Lens'):
            continue
        base = len(points)
        positions = [transform @ Vector(p) for p in read(part['attributes']['POSITION'])]
        points.extend(positions)
        indices = [i+base for i, in read(part['indices'])]
        faces.extend(zip(indices[::3],indices[1::3],indices[2::3]))
        if mat == 'Black':
            body = positions
            normals = [Vector(n).normalized() for n in read(part['attributes']['NORMAL'])]

tree = BVHTree.FromPolygons(points, faces, all_triangles=True)


def samples(count):
    for i in range(count):
        t = (i+.5)/count
        yield Vector((sqrt(t)*cos(i*2.399963),sqrt(1-t),sqrt(t)*sin(i*2.399963)))


up = Vector((0,1,0))
rays = list(samples(32))
ao = bytearray()
for p,n in zip(body,normals):
    rot = up.rotation_difference(n)
    start = p+n*.003
    blocked = 0
    for ray in rays:
        dist = tree.ray_cast(start,rot @ ray,.32)[3]
        if dist is not None:
            blocked += (1-dist/.32)**2
    ao.append(round(255*(1-blocked/len(rays))))

# Area key and diffuse sky visibility on a six metre square, centred on the car.
# Blend the four wheel contacts independently of the broader body penumbra.
width = 256
plane = bytearray()
sky = list(samples(48))
light = [Vector((.67+.88*v.x,1,-.83+.88*v.z)).normalized() for v in samples(24)]
for j in range(width):
    z = (j+.5)*6/width-3
    for i in range(width):
        x = (i+.5)*6/width-3
        p = Vector((x,-.007,z))
        shade = 0
        for rays,weight in [(sky,.87),(light,.34)]:
            for ray in rays:
                dist = tree.ray_cast(p,ray,2.8)[3]
                if dist is not None:
                    shade += weight*(1-dist/2.8)**2/len(rays)
        contact = ((abs(x)-.719)/.135)**2 + ((abs(z)-1.227)/.157)**2
        edge = min(1,(3-max(abs(x),abs(z)))*2)
        plane.append(round(255*min(.97,shade+.34*max(0,1-contact))*edge))

# Smooth only the floor. Vertex occlusion must retain the panel seams.
for _ in range(3):
    blur = bytearray(plane)
    for k in range(width+1,len(plane)-width-1):
        blur[k] = (4*plane[k]+plane[k-1]+plane[k+1]+plane[k-width]+plane[k+width]+4)//8
    plane = blur
target = Path('src/app/rally/showroom/polo-occlusion.json')
target.write_text(json.dumps({'visibility':base64.b64encode(ao+plane).decode('ascii')}))
print(len(ao),len(plane),min(ao),max(ao),max(plane))
