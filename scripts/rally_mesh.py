"""Shared surface primitives for Blender rally assets. Input axes match Three.js."""
from math import copysign, sin, cos, pi
import bpy
from mathutils import Vector

batches = {}
prefix = 'Body'
def seq(n):
    return [i/n for i in range(n+1)]

def grid(mat, us, vs, point, flip=False):
    verts, faces = batches.setdefault((prefix, mat), ([], []))
    start, stride = len(verts), len(us)
    for j, v in enumerate(vs):
        for i, u in enumerate(us):
            x,y,z = point(u,v)
            verts.append((x,-z,y))
            if i and j:
                k = start+j*stride+i
                f = (k-stride-1, k-stride, k, k-1)
                faces.append(f[::-1] if flip else f)

def tube(mat, path, r, n=8):
    rings = []
    pts = list(map(Vector, path))
    axis = Vector((0,1,0))
    for i,p in enumerate(pts):
        d = (pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
        if abs(d.dot(axis))>.995:
            axis = Vector((1,0,0))
        b = d.cross(axis).normalized()
        axis = b.cross(d)
        rings.append((p,axis,b))
    def pt(u,i):
        p,a,b = rings[i]
        return p+r*(cos(u*2*pi)*a+sin(u*2*pi)*b)
    grid(mat,seq(n),range(len(pts)),pt)

def oval(mat, center, scale, n=20, m=10, slope=0, power=1):
    def shp(x):
        return copysign(abs(x)**power,x)
    def pt(u,v):
        a,b = u*2*pi,(v-.5)*pi
        x = scale[0]*shp(cos(b)*cos(a))
        return (center[0]+x,center[1]+scale[1]*shp(sin(b)),center[2]+scale[2]*shp(cos(b)*sin(a))+slope*x)
    grid(mat,seq(n),seq(m),pt,True)

def build(palette):
    for (group,finish),(verts,faces) in batches.items():
        name=group+'_'+finish
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(verts,[],faces)
        mesh.validate()
        mesh.update()
        for poly in mesh.polygons:
            poly.use_smooth=True
        obj=bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(obj)
        mat=bpy.data.materials.get(finish) or bpy.data.materials.new(finish)
        c=bytes.fromhex(palette[finish])
        mat.diffuse_color=(*(max(.001,(v/255)**2.2) for v in c),.62 if finish=='Glass' else .24 if finish=='Lens' else 1)
        mat.metallic=.72 if finish in ('Alloy','Chrome','Onyx') else .05
        mat.roughness=.2 if finish in ('Glass','Onyx','Chrome','Lens') else .5
        mesh.materials.append(mat)
