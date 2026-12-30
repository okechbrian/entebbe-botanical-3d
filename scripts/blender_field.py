"""Run with Blender in background mode. Input is the original project ranger."""
import sys
import bpy
import bmesh
from math import sin, cos, tau
from mathutils import Vector
from pathlib import Path

out = Path(__file__).resolve().parents[1] / 'public' / 'models'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out / 'ranger.glb'))
body = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
body.name = 'Ranger'
bpy.context.view_layer.objects.active = body
bm = bmesh.new()
bm.from_mesh(body.data)
bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.000005)
bm.to_mesh(body.data)
bm.free()
sub = body.modifiers.new('Tailoring', 'SUBSURF')
sub.levels = 1
sub.render_levels = 1
bpy.ops.object.modifier_apply(modifier=sub.name)
# Add local resolution for lips, orbital rims and the nasal wings only.
bm = bmesh.new()
bm.from_mesh(body.data)
facial_edges = [e for e in bm.edges if all(
    abs(v.co.x)<.069 and .292<v.co.z<.419 and v.co.y<-.025 for v in e.verts)]
bmesh.ops.subdivide_edges(bm, edges=facial_edges, cuts=1, use_grid_fill=True, smooth=.24)
# Refine curvature where the underlying anatomy bends. Preserve the existing
# UV seams, broad fabric panels and the original joint centres.
def refine(p):
    x,y,z = abs(p.x),p.y,p.z
    return ((x<.052 and .308<z<.401 and y<-.042)
            or (.258<z<.291 and x<.072)
            or (.186<z<.237 and .115<x<.189)
            or (.222<x<.279 and .002<z<.071)
            or (-.283<z<-.231 and .034<x<.126))
local_edges = [e for e in bm.edges if all(refine(v.co) for v in e.verts)]
bmesh.ops.subdivide_edges(bm, edges=local_edges, cuts=1, use_grid_fill=True, smooth=.31)
bm.to_mesh(body.data)
bm.free()
body.data.update()
for poly in body.data.polygons:
    poly.use_smooth = True

def export(name):
    bpy.ops.export_scene.gltf(filepath=str(out / name), export_format='GLB',
        export_yup=True, export_vertex_color='ACTIVE', export_apply=False, export_morph=True, export_morph_normal=False, export_try_sparse_sk=True, export_animations=False, export_cameras=False,
        export_lights=False, export_image_format='AUTO')

def finish(name, rgb, rough=.8, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = (*rgb, 1)
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    return m

canvas = finish('WaxedOlive', (.085,.113,.052))
trim = finish('Leather', (.094,.041,.017), .56)
brass = finish('Brass', (.56,.31,.09), .32, .79)
linen = finish('Linen', (.50,.33,.14))
parts = []
# Metric spine-local coordinates, +Y behind the back in Blender.
def piece(mat, xyz, size, radius=.005, roll=False, pitch=0):
    if roll:
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=1, depth=2, rotation=(0,tau/4,0))
    else:
        bpy.ops.mesh.primitive_cube_add()
    obj = bpy.context.object
    obj.dimensions = (size[2], size[1], size[0]) if roll else size
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.location = xyz
    obj.rotation_euler.x = pitch
    obj.data.materials.append(mat)
    bevel = obj.modifiers.new('Piping','BEVEL')
    bevel.segments = 3 if radius > .01 else 2
    bevel.width = radius
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.modifiers.new('Fabric normals','WEIGHTED_NORMAL')
    bpy.ops.object.modifier_apply(modifier=obj.modifiers[-1].name)
    parts.append(obj)

piece(canvas,(0,.201,.096),(.316,.148,.345),.048)
piece(trim,(0,.203,-.045),(.32,.15,.073),.024)
piece(canvas,(0,.278,.045),(.237,.055,.135),.021)
piece(canvas,(0,.257,.192),(.324,.061,.144),.023)
piece(trim,(0,.288,.132),(.286,.011,.014))
piece(linen,(0,.207,.296),(.368,.093,.093),.007,True)
for side in (-1,1):
    x = side*.093
    piece(trim,(x,.208,.296),(.027,.1,.1),.003,True)
    piece(trim,(x,.296,.168),(.023,.013,.167))
    piece(brass,(x,.305,.119),(.032,.009,.033))
    piece(trim,(x,.311,.119),(.019,.005,.018))
    piece(canvas,(side*.162,.207,.03),(.073,.106,.162),.023)
    piece(trim,(side*.162,.209,.091),(.078,.115,.031),.01)
    piece(trim,(side*.135,.104,.25),(.043,.19,.035),.012,pitch=-.21)
    piece(linen,(side*.185,.211,.094),(.009,.066,.009),.002)
piece(linen,(0,.291,.201),(.098,.012,.049))
# Botanical insignia on the flap
for s in (-1,1):
    piece(canvas,(s*.011,.299,.202),(.015,.006,.031),.003)
    parts[-1].rotation_euler.y = s*.59
bpy.ops.object.select_all(action='DESELECT')
for part in parts:
    part.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
pack = bpy.context.object
pack.name = 'FieldKit'
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
for mat in body.data.materials:
    shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Metallic'].default_value = 0
    shader.inputs['Roughness'].default_value = .81
# Conform the portrait and uniform trim to the smoothed surface.
from mathutils.bvhtree import BVHTree
surface = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
points, triangles, pigments = [], [], []

def vertex(x, y, lift, pigment):
    # Orthographic coordinates from the 620 x 700 field portrait camera.
    u, z = (x-310)*.6/700, .22+(350-y)*.6/700
    hit = surface.ray_cast(Vector((u,-.4,z)),Vector((0,1,0)))[0]
    if hit is None:
        raise ValueError((x,y))
    points.append((u, hit.y-lift*.00086, z))
    pigments.append((*pigment,1))
    return len(points)-1

def disk(x,y,w,h,lift,pigment,depth=1,slant=0):
    base=vertex(x,y,lift+depth,pigment)
    for j in range(1,5):
        r=j/4
        for k in range(24):
            a=k*tau/24
            vertex(x+w*r*cos(a),y+h*r*sin(a)+slant*r*cos(a),lift+depth*(1-r*r),pigment)
        for k in range(24):
            i=base+1+(j-1)*24
            a,b=i+k,i+(k+1)%24
            if j==1:
                triangles.append((base,b,a))
            else:
                triangles.extend([(a-24,b,a),(a-24,b-24,b)])

def seam(path,width,lift,pigment):
    samples=[]
    for (x,y),(u,v) in zip(path,path[1:]):
        n=max(1,int(((u-x)**2+(v-y)**2)**.5/2.5))
        samples.extend((x+(u-x)*i/n,y+(v-y)*i/n) for i in range(n))
    samples.append(path[-1])
    for j,(x,y) in enumerate(samples):
        a,b=samples[max(j-1,0)],samples[min(j+1,len(samples)-1)]
        nx,ny=-(b[1]-a[1]),b[0]-a[0]
        k=width/max(.01,(nx*nx+ny*ny)**.5)
        for side in (-1,0,1):
            i=vertex(x+side*nx*k,y+side*ny*k,lift+width*(1-abs(side))*.45,pigment)
            if j and side!=-1:
                triangles.extend([(i-4,i-1,i),(i-4,i,i-3)])
umber=(.038,.014,.009)
thread=(.48,.348,.17)
edging=(.11,.072,.027)
for sign in (-1,1):
    # Topstitch the field vest pocket flaps and reinforce the straps.
    xx=310+sign*88
    seam([(xx-22,397),(xx-20,403),(xx,407),(xx+20,403),(xx+21,397)],1.5,1.3,edging)
    seam([(xx-20,400),(xx,404),(xx+20,400)],.62,1.8,thread)
    disk(xx,397,4.2,4.2,1.4,edging)
    disk(xx,397,3,3,2.3,(.41,.25,.07))
    seam([(xx-24,522),(xx,528),(xx+23,522)],1.6,1.7,edging)
    seam([(xx-24,526),(xx,532),(xx+23,526)],.9,1.5,thread)
    seam([(310+sign*54,496),(310+sign*53,542),(310+sign*55,584),(310+sign*60,606)],1.4,1.4,edging)
    seam([(310+sign*52,313),(310+sign*48,328),(310+sign*43,355)],2.4,2,umber)
disk(398,369,19,19,1.5,thread)
disk(398,369,16.8,16.8,2.6,(.023,.089,.045))
disk(395,367,4.5,8,4,thread,1,4)
disk(402,371,4,6,4,thread,1,-4)
seam([(398,379),(397,366)],.8,5,thread)
for y in [365,397,502,536,573]:
    disk(310,y,3.8,3.8,1,edging)
    disk(310,y,2.8,2.8,2,thread)
detail=bpy.data.meshes.new('FieldDetail')
detail.from_pydata(points,[],triangles)
colors=detail.color_attributes.new(name='COLOR_0',type='FLOAT_COLOR',domain='POINT')
for item,rgba in zip(colors.data,pigments):
    item.color=rgba
for face in detail.polygons:
    face.use_smooth=True
stitched = finish('Embroidery',(1,1,1),.64)
nodes = stitched.node_tree.nodes
pigment = nodes.new('ShaderNodeVertexColor')
pigment.layer_name = 'COLOR_0'
shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
stitched.node_tree.links.new(pigment.outputs['Color'], shader.inputs['Base Color'])
detail.materials.append(stitched)
detail_obj=bpy.data.objects.new('FieldDetail',detail)
bpy.context.collection.objects.link(detail_obj)
import runpy
surface_pass = runpy.run_path(str(Path(__file__).with_name('ranger_surface.py')))
for mesh in (body.data, detail):
    surface_pass['shape'](mesh)
performance = runpy.run_path(str(Path(__file__).with_name('ranger_performance.py')))
head = runpy.run_path(str(Path(__file__).with_name('ranger_head.py')))
if '--licensed' in sys.argv:
    import numpy as np
    atlas = next(n.image for n in body.data.materials[0].node_tree.nodes if n.type=='TEX_IMAGE')
    skin_maps = (np.zeros(tuple(reversed(atlas.size)),np.float32),)*3
else:
    skin_maps = head['resurface'](body)
surface_pass['surfaces'](body.data.materials[0],skin_maps)
if '--licensed' in sys.argv:
    licensed = runpy.run_path(str(Path(__file__).with_name('ranger_licensed.py')))
    licensed['build'](body,detail_obj,performance,head,stitched)
    export(licensed['CACHE']/('candidate-mobile.glb' if '--mobile' in sys.argv else 'candidate.glb'))
    sys.exit(0)
head['rebuild'](body,performance,stitched)
performance['build'](body,detail_obj,stitched)
# Keep the old generator available without replacing the licensed default.
export('ranger-legacy.glb')

bpy.ops.wm.read_factory_settings(use_empty=True)
verts, faces, tex = [], [], []
def geometry(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    uv = mesh.uv_layers.new()
    for i, loop in enumerate(mesh.loops):
        uv.data[i].uv = tex[loop.vertex_index]
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    verts.clear()
    faces.clear()
    tex.clear()

def limb(points, sides):
    centers = [Vector(pt[:3]) for pt in points]
    for i, center in enumerate(centers):
        axis = (centers[min(i+1,len(points)-1)] - centers[max(i-1,0)]).normalized()
        u = axis.cross(Vector((0,1,0))).normalized()
        v = axis.cross(u)
        for k in range(sides+1):
            a = tau*k/sides
            r = points[i][3]*(1+.065*cos(5*a+i*.28))
            verts.append(center+r*(u*cos(a)+v*sin(a)))
            tex.append((k/sides,i*.42))
            if i and k:
                n = len(verts)-1
                faces.append((n-sides-2,n-sides-1,n,n-1))

limb([(0,0,-.24,.72),(0,0,.38,.504),(.07,.05,1.32,.435),
      (.19,-.03,3.3,.373),(.12,-.06,4.93,.326),(-.16,.12,6.3,.235),
      (-.14,.25,7.6,.147),(.2,.17,8.9,.045)],12)
for i in range(7):
    a = i*2.4
    x,y = cos(a),sin(a)
    limb([(.19*x,.19*y,.95,.18),(.47*x,.47*y,.28,.22),(.94*x,.94*y,.04,.13),
          (1.37*x,1.37*y,-.18,.036)],5)
    h = 4.5+i*.38
    limb([(.08,0,h,.19),(.68*x,.68*y,h+.8,.155),
          (1.46*x-.21*y,1.46*y+.21*x,h+1.27,.09),(2.47*x,2.47*y,h+2.2,.017)],6)
geometry('Hardwood')
# Bent, overlapping sprays use the project's transparent fig photograph.
for i in range(15):
    a = i*2.4
    r = 2.1 if i<9 else .94
    h = -.56+.36*sin(4*a) if i<9 else .92+.4*cos(a)
    w = 1.72+.31*cos(7*a)
    start = len(verts)
    for j in range(3):
        for k in range(3):
            x = (k-1)*w
            y = r+.44*(j-1)-.32*abs(k-1)
            verts.append((y*cos(a)-x*sin(a),y*sin(a)+x*cos(a),h+(j-1)*w*.89))
            tex.append((k/2,j/2))
            if j and k:
                n = len(verts)-1
                faces.append((n-4,n-3,n,n-1))
geometry('Crown')
export('woodland.glb')
