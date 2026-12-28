"""Blender 4.x/5.x headless automotive generator for the five real Ugandan vehicles.
Uses real Blender bmesh + Catmull-Clark Subdivision Surface (SUBSURF) + Weighted Normals +
meter-scale triplanar UVs + glTF 2.0 (.glb) export so every vehicle has Class-A reflections,
solid stamped-steel pillars, recessed flush glass, fitted passenger compartments, jewel lamps,
and crisp metallic-flake / tyre-grain UV mapping in Three.js.

Run with:
  blender -b -P scripts/blender_uganda_cars.py
"""
import sys
from math import atan2, cos, exp, hypot, pi, sin, sqrt
from mathutils.bvhtree import BVHTree
from pathlib import Path

import bpy
import bmesh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import rally_mesh as mesh
import uganda_cars as ug


def add_triplanar_uvs(obj, scale=1.0):
    """Assign clean meter-scale triplanar UVs in bmesh so Three.js normalMap & bumpMap render sharply."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        # Axle-local UVs for grooved treads and concentric disc machining.
        # Unwrap around the face centre to avoid stretching the seam at pi.
        centre = face.calc_center_median()
        origin = atan2(centre.z, centre.y)/(2*pi)
        for loop in face.loops:
            co = loop.vert.co
            if obj.name == 'Wheel_Tread':
                turn = atan2(co.z,co.y)/(2*pi)
                u, v = co.x, turn + round(origin-turn)
            elif obj.name == 'Wheel_Rotor':
                u, v = co.x, hypot(co.y,co.z)
            elif az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay and ax >= az:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(me)
    bm.free()


def weld_and_polish_object(obj, subsurf_levels=0, merge_dist=0.0018, uv_scale=1.0):
    """Weld panel seams, apply optional Catmull-Clark Subsurf, Weighted Normals, and triplanar UVs."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge_dist)
    bm.to_mesh(me)
    bm.free()

    for poly in me.polygons:
        poly.use_smooth = True

    if subsurf_levels > 0:
        mod = obj.modifiers.new(name='Subsurf', type='SUBSURF')
        mod.subdivision_type = 'CATMULL_CLARK'
        mod.levels = subsurf_levels
        mod.render_levels = subsurf_levels

    # Area weighting on a continuous curved skin produces pinched highlights
    # beside small corner faces. Keep interpolated subdivision normals there.
    if not subsurf_levels:
        wn = obj.modifiers.new(name='WeightedNormal', type='WEIGHTED_NORMAL')
        wn.keep_sharp = False
        wn.weight = 35

    # Bake modifiers onto mesh data cleanly
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(depsgraph)
    new_me = bpy.data.meshes.new_from_object(eval_obj)
    obj.modifiers.clear()
    old_me = obj.data
    obj.data = new_me
    bpy.data.meshes.remove(old_me)

    add_triplanar_uvs(obj, scale=uv_scale)


def sculpt_shell(obj, spec):
    """Apply the same smooth metre-scale deformation to panels and attached trim.
    Blender coordinates here are X right, Y forward, Z up.
    """
    if not obj.name.startswith('Body_'):
        return
    # End taper, shoulder roll, roof crown, front windscreen rake.
    taper, roll, crown, rake = {
        'premio': (.098, .049, .036, .082),
        'harrier': (.118, .057, .042, .093),
        'forester': (.068, .038, .023, .045),
        'prado': (.062, .035, .025, .032),
        'hiace': (.049, .026, .018, .024),
    }[spec['kind']]
    width, belt, roof = spec['half_w'], spec['belt_base'], spec['roof_h']
    def ease(t):
        t = max(0., min(1., t))
        return t*t*(3.-2.*t)
    for vertex in obj.data.vertices:
        x, forward, y = vertex.co
        u = abs(x)/width
        side = ease((u-.4)/.6)
        front = ease((forward+spec['z_f']+.49)/.71)
        rear = ease((-forward-spec['z_r']+.42)/.62)
        # Leave the central registration plinths flat and the arch centres fixed.
        setback = taper * (front-.72*rear) * side**2
        shoulder = ease((y-belt+.16)/.30)
        top = ease((y-belt)/(roof-belt))
        screen = exp(-((forward+spec['roof_f'])/.53)**2)
        waist = .017 * exp(-((y-belt+.22)/.23)**2)
        x += (1 if x>0 else -1)*side*(waist-roll*shoulder-.024*(front+rear))
        y -= crown * (u**4*top + .82*side*front*shoulder)
        # The van has an almost flush nose. The crossover's lamps and
        # outer bumper wrap further back into the front quarter.
        forward -= setback + rake*top*screen
        if spec['kind']=='hiace':
            forward += .053*ease((forward-1.58)/.46)*ease((y-.97)/.32)*(1-top)
        if spec['kind'] in ('harrier','premio'):
            y -= .028*side*front*ease((y-.55)/.28)
        vertex.co = (x,forward,y)
    obj.data.update()


def bake_panel_cavities():
    """Trace short, cosine-weighted rays against the finished coachwork.
    Keep this separate from the live sky light and contact shadow in Three.
    """
    points, polygons, panels = [], [], []
    for obj in bpy.data.objects:
        if obj.type != 'MESH' or not obj.name.startswith('Body_'):
            continue
        if obj.name in ('Body_Glass', 'Body_Lens'):
            continue
        base = len(points)
        points.extend(v.co.copy() for v in obj.data.vertices)
        polygons.extend(tuple(base+i for i in p.vertices) for p in obj.data.polygons)
        if obj.name in ('Body_Paint','Body_Stripe'):
            panels.append(obj.data)
    tree = BVHTree.FromPolygons(points, polygons)
    disk = []
    for i in range(12):
        r = sqrt((i+.5)/12)
        phase = 2.399963*i
        disk.append((r*cos(phase),r*sin(phase),sqrt(1-r*r)))
    reach = .105
    for me in panels:
        values = []
        for vertex in me.vertices:
            n = vertex.normal
            axis = n.orthogonal().normalized()
            cross = n.cross(axis)
            origin = vertex.co+n*.002
            shade = 0
            for a,b,c in disk:
                hit = tree.ray_cast(origin,axis*a+cross*b+n*c,reach)[3]
                if hit is not None:
                    shade += (1-hit/reach)**2
            values.append(1-.72*shade/len(disk))
        # A single scalar per vertex, consumed before the runtime batches merge.
        attr = me.attributes.new('_CAVITY','FLOAT','POINT')
        attr.data.foreach_set('value', values)


def build_uganda_car_in_blender(spec):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mesh.batches.clear()
    mesh.prefix = 'Body'

    # Generate base parametric geometry via uganda_cars.py (now running with HAS_BPY=True!)
    # We call build_vehicle's geometry pipeline, add window trim, then polish in Blender!
    palette = dict(ug.BASE_PALETTE, Paint=spec['paint'], Stripe=spec['stripe'], Alloy=spec['rim'])

    # Temporarily intercept export_glb so we can add Blender modifiers & UVs before exporting!
    orig_export = mesh.export_glb
    orig_build = mesh.build
    mesh.export_glb = lambda *_a, **_kw: None
    mesh.build = lambda *_a, **_kw: None
    try:
        ug.build_vehicle(spec)
    finally:
        mesh.export_glb = orig_export
        mesh.build = orig_build

    # Materialize all meshes into Blender scene
    mesh.build(palette)

    for obj in bpy.data.objects:
        role = obj.name.split('_')[0]
        if role in ug.pivots:
            obj['pivot'] = list(ug.pivots[role])

    # Apply real Blender welding, Catmull-Clark Subsurf, Weighted Normals & triplanar UVs!
    for obj in list(bpy.data.objects):
        if obj.type != 'MESH':
            continue
        name = obj.name
        sculpt_shell(obj, spec)
        if name in ('Body_Paint', 'Body_Stripe'):
            weld_and_polish_object(obj, subsurf_levels=1, merge_dist=0.0008, uv_scale=1.2)
        elif name in ('Wheel_Alloy', 'Wheel_Tyre', 'Wheel_Tread'):
            weld_and_polish_object(obj, subsurf_levels=1, merge_dist=0.0015, uv_scale=2.2)
        else:
            weld_and_polish_object(obj, subsurf_levels=0, merge_dist=0.0012, uv_scale=1.4)

    bake_panel_cavities()
    out_path = ROOT / 'public' / 'rally' / f"{spec['file']}.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_extras=True,
        export_normals=True,
        export_attributes=True,
        export_cameras=False,
        export_lights=False,
    )
    print(f"[Blender] Exported {out_path.name}: {out_path.stat().st_size / 1024:.1f} KB")


if __name__ == '__main__':
    for spec in ug.SPECS:
        build_uganda_car_in_blender(spec)
